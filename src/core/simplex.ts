import {
  EPSILON,
  areEqual,
  formatNumber,
  isNegative,
  isPositive,
  isZero,
  sanitizeZero,
} from './numbers';
import type {
  ConstraintOperator,
  LPProblem,
  PivotInfo,
  RatioTestEntry,
  SimplexPhase,
  SolverResult,
  TableauStep,
} from './types';

const MAX_ITERATIONS = 1000;
const DEGENERATE_BLAND_THRESHOLD = 3;

interface WorkingTableau {
  columnHeaders: string[];
  basisCols: number[];
  artificialCols: Set<number>;
  matrix: number[][];
  objectiveRow: number[];
  numDecisionVars: number;
}

interface NormalizedConstraint {
  coefficients: number[];
  operator: ConstraintOperator;
  rhs: number;
}

interface PhaseOutcome {
  status: 'optimal' | 'unbounded' | 'iteration-limit';
  nextIteration: number;
}

function makeUniqueName(prefix: string, index: number, used: Set<string>): string {
  let candidate = `${prefix}${index}`;
  let suffix = 1;
  while (used.has(candidate)) {
    candidate = `${prefix}${index}_${suffix}`;
    suffix += 1;
  }
  used.add(candidate);
  return candidate;
}

function validateProblem(problem: LPProblem): void {
  const numVars = problem.variableNames.length;
  if (numVars === 0) {
    throw new Error('LPProblem must define at least one decision variable.');
  }
  if (problem.objective.length !== numVars) {
    throw new Error(
      `Objective length (${problem.objective.length}) must match variableNames length (${numVars}).`
    );
  }
  if (problem.objective.some((c) => !Number.isFinite(c))) {
    throw new Error('Objective coefficients must be finite numbers.');
  }

  for (const constraint of problem.constraints) {
    if (constraint.coefficients.length !== numVars) {
      throw new Error(
        `Constraint "${constraint.id}" has ${constraint.coefficients.length} coefficients, expected ${numVars}.`
      );
    }
    if (constraint.coefficients.some((c) => !Number.isFinite(c)) || !Number.isFinite(constraint.rhs)) {
      throw new Error(`Constraint "${constraint.id}" contains non-finite numbers.`);
    }
  }
}

function normalizeConstraints(problem: LPProblem): NormalizedConstraint[] {
  return problem.constraints.map((c) => {
    if (isNegative(c.rhs)) {
      const flippedOperator: ConstraintOperator =
        c.operator === '<=' ? '>=' : c.operator === '>=' ? '<=' : '=';
      return {
        coefficients: c.coefficients.map((v) => sanitizeZero(-v)),
        operator: flippedOperator,
        rhs: sanitizeZero(-c.rhs),
      };
    }
    return {
      coefficients: c.coefficients.map((v) => sanitizeZero(v)),
      operator: c.operator,
      rhs: sanitizeZero(c.rhs),
    };
  });
}

function buildMaxObjectiveCoeffs(problem: LPProblem): number[] {
  const sign = problem.sense === 'max' ? 1 : -1;
  return problem.objective.map((c) => sanitizeZero(sign * c));
}

function canonicalizeObjectiveRow(tableau: WorkingTableau): void {
  const rhsCol = tableau.columnHeaders.length;
  for (let row = 0; row < tableau.matrix.length; row += 1) {
    const basicCol = tableau.basisCols[row];
    const coeff = tableau.objectiveRow[basicCol];
    if (!isZero(coeff)) {
      for (let col = 0; col <= rhsCol; col += 1) {
        tableau.objectiveRow[col] = sanitizeZero(
          tableau.objectiveRow[col] - coeff * tableau.matrix[row][col]
        );
      }
    }
  }
}

function buildStandardForm(problem: LPProblem): {
  tableau: WorkingTableau;
  needsPhase1: boolean;
} {
  const numDecisionVars = problem.variableNames.length;
  const normalized = normalizeConstraints(problem);
  const usedNames = new Set<string>(problem.variableNames);
  const columnHeaders = [...problem.variableNames];

  const slackCols = new Map<number, number>();
  const surplusCols = new Map<number, number>();
  const artificialColByRow = new Map<number, number>();
  const artificialCols = new Set<number>();

  // Assign slack, surplus, and artificial variable columns
  normalized.forEach((c, rowIndex) => {
    const oneBased = rowIndex + 1;
    if (c.operator === '<=') {
      const col = columnHeaders.length;
      columnHeaders.push(makeUniqueName('s', oneBased, usedNames));
      slackCols.set(rowIndex, col);
    } else if (c.operator === '>=') {
      const surplusCol = columnHeaders.length;
      columnHeaders.push(makeUniqueName('e', oneBased, usedNames));
      surplusCols.set(rowIndex, surplusCol);

      const artCol = columnHeaders.length;
      columnHeaders.push(makeUniqueName('a', oneBased, usedNames));
      artificialColByRow.set(rowIndex, artCol);
      artificialCols.add(artCol);
    } else {
      const artCol = columnHeaders.length;
      columnHeaders.push(makeUniqueName('a', oneBased, usedNames));
      artificialColByRow.set(rowIndex, artCol);
      artificialCols.add(artCol);
    }
  });

  const numTotalCols = columnHeaders.length;
  const basisCols: number[] = [];
  const matrix: number[][] = normalized.map((c, rowIndex) => {
    const row = new Array<number>(numTotalCols + 1).fill(0);
    for (let j = 0; j < numDecisionVars; j += 1) {
      row[j] = c.coefficients[j];
    }

    const slackCol = slackCols.get(rowIndex);
    if (slackCol !== undefined) {
      row[slackCol] = 1;
      basisCols.push(slackCol);
    }

    const surplusCol = surplusCols.get(rowIndex);
    if (surplusCol !== undefined) {
      row[surplusCol] = -1;
    }

    const artCol = artificialColByRow.get(rowIndex);
    if (artCol !== undefined) {
      row[artCol] = 1;
      basisCols.push(artCol);
    }

    row[numTotalCols] = c.rhs;
    return row;
  });

  const needsPhase1 = artificialCols.size > 0;
  const objectiveRow = new Array<number>(numTotalCols + 1).fill(0);

  if (needsPhase1) {
    // Maximize W = -sum(a_k) => W + sum(a_k) = 0
    for (const artCol of artificialCols) {
      objectiveRow[artCol] = 1;
    }
  } else {
    // Maximize Z_max = sum(c_j * x_j) => Z_max - sum(c_j * x_j) = 0
    const maxCoeffs = buildMaxObjectiveCoeffs(problem);
    for (let j = 0; j < numDecisionVars; j += 1) {
      objectiveRow[j] = sanitizeZero(-maxCoeffs[j]);
    }
  }

  const tableau: WorkingTableau = {
    columnHeaders,
    basisCols,
    artificialCols,
    matrix,
    objectiveRow,
    numDecisionVars,
  };

  canonicalizeObjectiveRow(tableau);
  return { tableau, needsPhase1 };
}

function snapshotStep(
  tableau: WorkingTableau,
  iteration: number,
  phase: SimplexPhase,
  pivot: PivotInfo | null,
  ratioTest: RatioTestEntry[],
  explanation: string
): TableauStep {
  return {
    iteration,
    phase,
    columnHeaders: [...tableau.columnHeaders],
    basis: tableau.basisCols.map((col) => tableau.columnHeaders[col]),
    matrix: tableau.matrix.map((row) => row.map((v) => sanitizeZero(v))),
    objectiveRow: tableau.objectiveRow.map((v) => sanitizeZero(v)),
    pivot: pivot ? { ...pivot } : null,
    ratioTest: ratioTest.map((entry) => ({ ...entry })),
    explanation,
  };
}

function selectEnteringColumn(objectiveRow: number[], numCols: number, useBland: boolean): number {
  if (useBland) {
    for (let col = 0; col < numCols; col += 1) {
      if (isNegative(objectiveRow[col])) {
        return col;
      }
    }
    return -1;
  }

  let bestCol = -1;
  let mostNegative = 0;
  for (let col = 0; col < numCols; col += 1) {
    const val = objectiveRow[col];
    if (!isNegative(val)) continue;
    if (bestCol === -1 || val < mostNegative - EPSILON) {
      mostNegative = val;
      bestCol = col;
    }
  }
  return bestCol;
}

function computeRatioTest(
  tableau: WorkingTableau,
  enteringCol: number
): { entries: RatioTestEntry[]; leavingRow: number; minRatio: number } {
  const rhsCol = tableau.columnHeaders.length;
  let leavingRow = -1;
  let minRatio = Number.POSITIVE_INFINITY;

  const entries: RatioTestEntry[] = tableau.matrix.map((row, rowIndex) => {
    const rhs = sanitizeZero(row[rhsCol]);
    const pivotColValue = sanitizeZero(row[enteringCol]);
    const basicVar = tableau.columnHeaders[tableau.basisCols[rowIndex]];

    if (isPositive(pivotColValue)) {
      const ratio = sanitizeZero(rhs / pivotColValue);
      if (
        leavingRow === -1 ||
        ratio < minRatio - EPSILON ||
        (areEqual(ratio, minRatio) &&
          tableau.basisCols[rowIndex] < tableau.basisCols[leavingRow])
      ) {
        minRatio = ratio;
        leavingRow = rowIndex;
      }
      return {
        rowIndex,
        basicVar,
        rhs,
        pivotColValue,
        ratio,
        isWinner: false,
      };
    }

    return {
      rowIndex,
      basicVar,
      rhs,
      pivotColValue,
      ratio: null,
      isWinner: false,
    };
  });

  if (leavingRow !== -1) {
    entries[leavingRow].isWinner = true;
  }

  return { entries, leavingRow, minRatio };
}

function pivotTableau(
  matrix: number[][],
  objectiveRow: number[] | null,
  basisCols: number[],
  pivotRow: number,
  pivotCol: number
): void {
  const totalCols = matrix[pivotRow].length;
  const pivotVal = matrix[pivotRow][pivotCol];

  // Normalize pivot row
  for (let col = 0; col < totalCols; col += 1) {
    matrix[pivotRow][col] = sanitizeZero(matrix[pivotRow][col] / pivotVal);
  }
  matrix[pivotRow][pivotCol] = 1;

  // Eliminate pivot column from all other constraint rows
  for (let row = 0; row < matrix.length; row += 1) {
    if (row === pivotRow) continue;
    const factor = matrix[row][pivotCol];
    if (isZero(factor)) continue;

    for (let col = 0; col < totalCols; col += 1) {
      matrix[row][col] = sanitizeZero(matrix[row][col] - factor * matrix[pivotRow][col]);
    }
    matrix[row][pivotCol] = 0;
  }

  // Eliminate pivot column from objective row
  if (objectiveRow) {
    const objFactor = objectiveRow[pivotCol];
    if (!isZero(objFactor)) {
      for (let col = 0; col < totalCols; col += 1) {
        objectiveRow[col] = sanitizeZero(objectiveRow[col] - objFactor * matrix[pivotRow][col]);
      }
      objectiveRow[pivotCol] = 0;
    }
  }

  basisCols[pivotRow] = pivotCol;
}

function runSimplexPhase(
  tableau: WorkingTableau,
  phase: SimplexPhase,
  startIteration: number,
  steps: TableauStep[]
): PhaseOutcome {
  const numCols = tableau.columnHeaders.length;
  let iteration = startIteration;
  let consecutiveDegenerate = 0;

  for (let iterCount = 0; iterCount < MAX_ITERATIONS; iterCount += 1) {
    const useBland = consecutiveDegenerate >= DEGENERATE_BLAND_THRESHOLD;
    const enteringCol = selectEnteringColumn(tableau.objectiveRow, numCols, useBland);

    if (enteringCol === -1) {
      return { status: 'optimal', nextIteration: iteration };
    }

    const enteringVar = tableau.columnHeaders[enteringCol];
    const reducedCost = sanitizeZero(tableau.objectiveRow[enteringCol]);
    const { entries, leavingRow, minRatio } = computeRatioTest(tableau, enteringCol);

    if (leavingRow === -1) {
      steps.push(
        snapshotStep(
          tableau,
          iteration,
          phase,
          null,
          entries,
          `Phase ${phase}: ${enteringVar} has negative reduced cost (${formatNumber(reducedCost)}), but no constraint row has a positive entry in its column. The problem is unbounded.`
        )
      );
      return { status: 'unbounded', nextIteration: iteration + 1 };
    }

    const leavingVar = tableau.columnHeaders[tableau.basisCols[leavingRow]];
    const pivotValue = sanitizeZero(tableau.matrix[leavingRow][enteringCol]);
    const pivot: PivotInfo = {
      row: leavingRow,
      col: enteringCol,
      value: pivotValue,
      enteringVar,
      leavingVar,
    };

    const explanation =
      `Phase ${phase}, Iteration ${iteration + 1}: ${enteringVar} enters the basis ` +
      `(reduced cost ${formatNumber(reducedCost)}). Minimum ratio test selects ` +
      `${leavingVar} (ratio ${formatNumber(minRatio)}), pivoting at row ${leavingRow + 1}, ` +
      `column ${enteringVar} (value ${formatNumber(pivotValue)}).`;

    steps.push(snapshotStep(tableau, iteration, phase, pivot, entries, explanation));
    iteration += 1;

    const prevObjVal = tableau.objectiveRow[numCols];
    pivotTableau(tableau.matrix, tableau.objectiveRow, tableau.basisCols, leavingRow, enteringCol);
    const nextObjVal = tableau.objectiveRow[numCols];

    if (areEqual(prevObjVal, nextObjVal)) {
      consecutiveDegenerate += 1;
    } else {
      consecutiveDegenerate = 0;
    }
  }

  return { status: 'iteration-limit', nextIteration: iteration };
}

function transitionPhase1ToPhase2(tableau: WorkingTableau, problem: LPProblem): void {
  const numCols = tableau.columnHeaders.length;
  const rowsToRemove: number[] = [];

  // Drive out any artificial variables remaining in the basis at level 0
  for (let row = 0; row < tableau.matrix.length; row += 1) {
    const basicCol = tableau.basisCols[row];
    if (!tableau.artificialCols.has(basicCol)) continue;

    let replacementCol = -1;
    for (let col = 0; col < numCols; col += 1) {
      if (tableau.artificialCols.has(col)) continue;
      if (!isZero(tableau.matrix[row][col])) {
        replacementCol = col;
        break;
      }
    }

    if (replacementCol !== -1) {
      pivotTableau(tableau.matrix, null, tableau.basisCols, row, replacementCol);
    } else {
      // Redundant constraint (all non-artificial entries and RHS are 0)
      rowsToRemove.push(row);
    }
  }

  // Remove redundant rows from bottom to top so indices remain valid
  for (let i = rowsToRemove.length - 1; i >= 0; i -= 1) {
    const rowIdx = rowsToRemove[i];
    tableau.matrix.splice(rowIdx, 1);
    tableau.basisCols.splice(rowIdx, 1);
  }

  // Strip artificial variable columns
  const keptOldCols: number[] = [];
  const oldToNewCol = new Map<number, number>();
  for (let col = 0; col < numCols; col += 1) {
    if (!tableau.artificialCols.has(col)) {
      oldToNewCol.set(col, keptOldCols.length);
      keptOldCols.push(col);
    }
  }

  const newColumnHeaders = keptOldCols.map((oldCol) => tableau.columnHeaders[oldCol]);
  const newMatrix = tableau.matrix.map((row) => [
    ...keptOldCols.map((oldCol) => sanitizeZero(row[oldCol])),
    sanitizeZero(row[numCols]),
  ]);
  const newBasisCols = tableau.basisCols.map((oldCol) => {
    const mapped = oldToNewCol.get(oldCol);
    if (mapped === undefined) {
      throw new Error('Internal error: artificial variable remained in basis after Phase 1 cleanup.');
    }
    return mapped;
  });

  // Build and canonicalize the true Phase 2 objective row
  const newNumCols = newColumnHeaders.length;
  const newObjectiveRow = new Array<number>(newNumCols + 1).fill(0);
  const maxCoeffs = buildMaxObjectiveCoeffs(problem);
  for (let j = 0; j < tableau.numDecisionVars; j += 1) {
    newObjectiveRow[j] = sanitizeZero(-maxCoeffs[j]);
  }

  tableau.columnHeaders = newColumnHeaders;
  tableau.matrix = newMatrix;
  tableau.basisCols = newBasisCols;
  tableau.artificialCols = new Set<number>();
  tableau.objectiveRow = newObjectiveRow;

  canonicalizeObjectiveRow(tableau);
}

function extractSolution(
  matrix: number[][],
  basisCols: number[],
  numDecisionVars: number,
  rhsCol: number
): number[] {
  const solution = new Array<number>(numDecisionVars).fill(0);
  for (let row = 0; row < matrix.length; row += 1) {
    const basicCol = basisCols[row];
    if (basicCol < numDecisionVars) {
      solution[basicCol] = sanitizeZero(matrix[row][rhsCol]);
    }
  }
  return solution;
}

function areSolutionsDistinct(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i += 1) {
    if (!areEqual(a[i], b[i])) {
      return true;
    }
  }
  return false;
}

function detectMultipleOptimal(
  tableau: WorkingTableau,
  currentSolution: number[]
): number[] | undefined {
  const numCols = tableau.columnHeaders.length;
  const basicSet = new Set<number>(tableau.basisCols);

  for (let col = 0; col < numCols; col += 1) {
    if (basicSet.has(col)) continue;
    if (!isZero(tableau.objectiveRow[col])) continue;

    const { leavingRow, minRatio } = computeRatioTest(tableau, col);

    if (leavingRow === -1) {
      // No positive pivot in this zero-reduced-cost column: infinite optimal solutions along a ray
      const raySolution = new Array<number>(tableau.numDecisionVars).fill(0);
      if (col < tableau.numDecisionVars) {
        raySolution[col] = 1;
      }
      for (let row = 0; row < tableau.matrix.length; row += 1) {
        const basicCol = tableau.basisCols[row];
        if (basicCol < tableau.numDecisionVars) {
          raySolution[basicCol] = sanitizeZero(
            tableau.matrix[row][numCols] - tableau.matrix[row][col]
          );
        }
      }

      if (areSolutionsDistinct(currentSolution, raySolution)) {
        return raySolution;
      }
      continue;
    }

    // Only treat as an alternative optimal vertex if the pivot actually moves to a distinct x
    if (!isPositive(minRatio)) {
      continue;
    }

    const clonedMatrix = tableau.matrix.map((row) => [...row]);
    const clonedBasis = [...tableau.basisCols];
    pivotTableau(clonedMatrix, null, clonedBasis, leavingRow, col);

    const altSolution = extractSolution(
      clonedMatrix,
      clonedBasis,
      tableau.numDecisionVars,
      numCols
    );

    if (areSolutionsDistinct(currentSolution, altSolution)) {
      return altSolution;
    }
  }

  return undefined;
}

function solveUnconstrainedProblem(problem: LPProblem): SolverResult {
  const maxCoeffs = buildMaxObjectiveCoeffs(problem);
  const numVars = problem.variableNames.length;
  const objectiveRow = [...maxCoeffs.map((c) => sanitizeZero(-c)), 0];

  const unboundedVarIndex = maxCoeffs.findIndex((c) => isPositive(c));
  if (unboundedVarIndex !== -1) {
    const varName = problem.variableNames[unboundedVarIndex];
    const step: TableauStep = {
      iteration: 0,
      phase: 2,
      columnHeaders: [...problem.variableNames],
      basis: [],
      matrix: [],
      objectiveRow,
      pivot: null,
      ratioTest: [],
      explanation: `No upper-bounding constraints exist and ${varName} improves the objective without bound.`,
    };
    return {
      status: 'unbounded',
      sense: problem.sense,
      variableNames: [...problem.variableNames],
      solution: null,
      objectiveValue: null,
      steps: [step],
      summary: `Problem is unbounded along ${varName} (no constraints bound the objective).`,
    };
  }

  const zeroSolution = new Array<number>(numVars).fill(0);
  const zeroCoeffIndex = maxCoeffs.findIndex((c) => isZero(c));
  let alternativeSolution: number[] | undefined;
  if (zeroCoeffIndex !== -1) {
    alternativeSolution = [...zeroSolution];
    alternativeSolution[zeroCoeffIndex] = 1;
  }

  const status = alternativeSolution ? 'multiple-optimal' : 'optimal';
  const step: TableauStep = {
    iteration: 0,
    phase: 2,
    columnHeaders: [...problem.variableNames],
    basis: [],
    matrix: [],
    objectiveRow,
    pivot: null,
    ratioTest: [],
    explanation:
      status === 'multiple-optimal'
        ? 'Optimal value Z = 0 is achieved at the origin and along at least one non-negative axis.'
        : 'All reduced costs are non-negative. Optimal solution reached at the origin with Z = 0.',
  };

  return {
    status,
    sense: problem.sense,
    variableNames: [...problem.variableNames],
    solution: zeroSolution,
    objectiveValue: 0,
    ...(alternativeSolution ? { alternativeSolution } : {}),
    steps: [step],
    summary:
      status === 'multiple-optimal'
        ? 'Multiple optimal solutions found with Z = 0.'
        : 'Optimal solution found at the origin with Z = 0.',
  };
}

export function solveLP(problem: LPProblem): SolverResult {
  validateProblem(problem);

  if (problem.constraints.length === 0) {
    return solveUnconstrainedProblem(problem);
  }

  const { tableau, needsPhase1 } = buildStandardForm(problem);
  const steps: TableauStep[] = [];
  let iteration = 0;

  if (needsPhase1) {
    const phase1Outcome = runSimplexPhase(tableau, 1, iteration, steps);
    iteration = phase1Outcome.nextIteration;

    if (phase1Outcome.status === 'iteration-limit') {
      throw new Error(`Simplex Phase 1 exceeded maximum iteration limit (${MAX_ITERATIONS}).`);
    }

    const phase1ObjVal = sanitizeZero(tableau.objectiveRow[tableau.columnHeaders.length]);
    if (isNegative(phase1ObjVal)) {
      steps.push(
        snapshotStep(
          tableau,
          iteration,
          1,
          null,
          [],
          `Phase 1 terminated with auxiliary objective W = ${formatNumber(phase1ObjVal)} < 0. No feasible solution satisfies all constraints.`
        )
      );
      return {
        status: 'infeasible',
        sense: problem.sense,
        variableNames: [...problem.variableNames],
        solution: null,
        objectiveValue: null,
        steps,
        summary: 'The problem is infeasible: no point satisfies all constraints simultaneously.',
      };
    }

    steps.push(
      snapshotStep(
        tableau,
        iteration,
        1,
        null,
        [],
        'Phase 1 complete with auxiliary objective W = 0. Feasible basis found; transitioning to Phase 2.'
      )
    );
    iteration += 1;

    transitionPhase1ToPhase2(tableau, problem);
  }

  const phase2Outcome = runSimplexPhase(tableau, 2, iteration, steps);
  iteration = phase2Outcome.nextIteration;

  if (phase2Outcome.status === 'iteration-limit') {
    throw new Error(`Simplex Phase 2 exceeded maximum iteration limit (${MAX_ITERATIONS}).`);
  }

  if (phase2Outcome.status === 'unbounded') {
    return {
      status: 'unbounded',
      sense: problem.sense,
      variableNames: [...problem.variableNames],
      solution: null,
      objectiveValue: null,
      steps,
      summary: 'The problem is unbounded: the objective function can improve indefinitely.',
    };
  }

  const rhsCol = tableau.columnHeaders.length;
  const rawMaxZ = sanitizeZero(tableau.objectiveRow[rhsCol]);
  const objectiveValue = sanitizeZero(problem.sense === 'max' ? rawMaxZ : -rawMaxZ);
  const solution = extractSolution(
    tableau.matrix,
    tableau.basisCols,
    tableau.numDecisionVars,
    rhsCol
  );
  const alternativeSolution = detectMultipleOptimal(tableau, solution);
  const status = alternativeSolution ? 'multiple-optimal' : 'optimal';

  const formattedSolution = solution
    .map((val, idx) => `${problem.variableNames[idx]} = ${formatNumber(val)}`)
    .join(', ');

  const finalExplanation =
    status === 'multiple-optimal'
      ? `All reduced costs are non-negative, and a non-basic variable has zero reduced cost yielding an alternative optimal point. Optimal value Z = ${formatNumber(objectiveValue)} (${formattedSolution}).`
      : `All reduced costs are non-negative. Optimal solution reached with Z = ${formatNumber(objectiveValue)} (${formattedSolution}).`;

  steps.push(snapshotStep(tableau, iteration, 2, null, [], finalExplanation));

  return {
    status,
    sense: problem.sense,
    variableNames: [...problem.variableNames],
    solution,
    objectiveValue,
    ...(alternativeSolution ? { alternativeSolution } : {}),
    steps,
    summary:
      status === 'multiple-optimal'
        ? `Multiple optimal solutions exist with Z = ${formatNumber(objectiveValue)} (e.g. ${formattedSolution}).`
        : `Optimal solution found: Z = ${formatNumber(objectiveValue)} at (${formattedSolution}).`,
  };
}
