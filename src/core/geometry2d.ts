import {
  EPSILON,
  areEqual,
  formatNumber,
  isGreaterOrEqual,
  isLessOrEqual,
  isPositive,
  isZero,
  roundToPrecision,
  sanitizeZero,
} from './numbers';
import type {
  Constraint,
  ConstraintLine2D,
  Geometry2DResult,
  LPProblem,
  LineSegment2D,
  Point2D,
  SolverResult,
  ViewBounds2D,
} from './types';

interface LineEquation2D {
  a: number;
  b: number;
  c: number;
}

function assertTwoVariables(problem: LPProblem): void {
  if (problem.variableNames.length !== 2 || problem.objective.length !== 2) {
    throw new Error(
      `2D geometry requires exactly 2 decision variables, received ${problem.variableNames.length}.`
    );
  }
  for (const constraint of problem.constraints) {
    if (constraint.coefficients.length !== 2) {
      throw new Error(
        `Constraint "${constraint.id}" has ${constraint.coefficients.length} coefficients, expected 2 for 2D geometry.`
      );
    }
  }
}

export function formatLinearExpression(
  coefficients: readonly number[],
  variableNames: readonly string[]
): string {
  const parts: string[] = [];
  for (let i = 0; i < coefficients.length; i += 1) {
    const coeff = sanitizeZero(coefficients[i]);
    if (isZero(coeff)) continue;

    const absCoeff = Math.abs(coeff);
    const isNeg = coeff < 0;
    const coeffStr = areEqual(absCoeff, 1) ? '' : formatNumber(absCoeff);
    const term = `${coeffStr}${variableNames[i]}`;

    if (parts.length === 0) {
      parts.push(isNeg ? `-${term}` : term);
    } else {
      parts.push(isNeg ? `- ${term}` : `+ ${term}`);
    }
  }

  return parts.length > 0 ? parts.join(' ') : '0';
}

function formatConstraintLabel(constraint: Constraint, variableNames: readonly string[]): string {
  if (constraint.label && constraint.label.trim().length > 0) {
    return constraint.label.trim();
  }
  const lhs = formatLinearExpression(constraint.coefficients, variableNames);
  return `${lhs} ${constraint.operator} ${formatNumber(constraint.rhs)}`;
}

function intersectLines(l1: LineEquation2D, l2: LineEquation2D): Point2D | null {
  const det = l1.a * l2.b - l2.a * l1.b;
  if (isZero(det)) {
    return null;
  }
  const x = roundToPrecision((l1.c * l2.b - l2.c * l1.b) / det, 9);
  const y = roundToPrecision((l1.a * l2.c - l2.a * l1.c) / det, 9);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  return { x, y };
}

function isPointFeasible(point: Point2D, constraints: readonly Constraint[]): boolean {
  if (!isGreaterOrEqual(point.x, 0) || !isGreaterOrEqual(point.y, 0)) {
    return false;
  }

  for (const constraint of constraints) {
    const lhs = constraint.coefficients[0] * point.x + constraint.coefficients[1] * point.y;
    if (constraint.operator === '<=') {
      if (!isLessOrEqual(lhs, constraint.rhs)) return false;
    } else if (constraint.operator === '>=') {
      if (!isGreaterOrEqual(lhs, constraint.rhs)) return false;
    } else {
      if (!areEqual(lhs, constraint.rhs)) return false;
    }
  }
  return true;
}

function isPointInBox(point: Point2D, bounds: ViewBounds2D): boolean {
  return (
    isGreaterOrEqual(point.x, bounds.minX) &&
    isLessOrEqual(point.x, bounds.maxX) &&
    isGreaterOrEqual(point.y, bounds.minY) &&
    isLessOrEqual(point.y, bounds.maxY)
  );
}

function deduplicatePoints(points: readonly Point2D[]): Point2D[] {
  const unique: Point2D[] = [];
  for (const pt of points) {
    const exists = unique.some((u) => areEqual(u.x, pt.x) && areEqual(u.y, pt.y));
    if (!exists) {
      unique.push({ x: sanitizeZero(pt.x), y: sanitizeZero(pt.y) });
    }
  }
  return unique;
}

function cross(o: Point2D, a: Point2D, b: Point2D): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Reduces a set of feasible points to its extreme vertices in counter-clockwise (CCW) order.
 * - 0 points -> []
 * - 1 point  -> [P]
 * - collinear points -> [minEndpoint, maxEndpoint]
 * - 2D polygon -> convex hull vertices ordered CCW
 */
function reduceToExtremePointsCCW(points: readonly Point2D[]): Point2D[] {
  const unique = deduplicatePoints(points);
  if (unique.length <= 1) {
    return unique;
  }

  const sorted = [...unique].sort((p1, p2) => {
    if (!areEqual(p1.x, p2.x)) {
      return p1.x - p2.x;
    }
    return p1.y - p2.y;
  });

  if (sorted.length === 2) {
    return sorted;
  }

  // Check if all points are collinear
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const span = dist(first, last);
  const allCollinear = sorted.every((pt) => {
    const areaTol = EPSILON * Math.max(1, span * dist(first, pt));
    return Math.abs(cross(first, last, pt)) <= areaTol;
  });

  if (allCollinear) {
    return [first, last];
  }

  // Andrew's monotone chain for strictly convex CCW hull
  const lower: Point2D[] = [];
  for (const pt of sorted) {
    while (lower.length >= 2) {
      const o = lower[lower.length - 2];
      const a = lower[lower.length - 1];
      const tol = EPSILON * Math.max(1, dist(o, a) * dist(a, pt));
      if (cross(o, a, pt) <= tol) {
        lower.pop();
      } else {
        break;
      }
    }
    lower.push(pt);
  }

  const upper: Point2D[] = [];
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const pt = sorted[i];
    while (upper.length >= 2) {
      const o = upper[upper.length - 2];
      const a = upper[upper.length - 1];
      const tol = EPSILON * Math.max(1, dist(o, a) * dist(a, pt));
      if (cross(o, a, pt) <= tol) {
        upper.pop();
      } else {
        break;
      }
    }
    upper.push(pt);
  }

  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

function getConstraintLineEquations(constraints: readonly Constraint[]): LineEquation2D[] {
  const lines: LineEquation2D[] = [];
  for (const c of constraints) {
    const a = c.coefficients[0];
    const b = c.coefficients[1];
    if (!isZero(a) || !isZero(b)) {
      lines.push({ a, b, c: c.rhs });
    }
  }
  return lines;
}

function collectFeasibleIntersections(
  lines: readonly LineEquation2D[],
  constraints: readonly Constraint[],
  bounds?: ViewBounds2D
): Point2D[] {
  const feasible: Point2D[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    for (let j = i + 1; j < lines.length; j += 1) {
      const pt = intersectLines(lines[i], lines[j]);
      if (!pt) continue;
      if (bounds && !isPointInBox(pt, bounds)) continue;
      if (isPointFeasible(pt, constraints)) {
        feasible.push(pt);
      }
    }
  }
  return reduceToExtremePointsCCW(feasible);
}

function computeViewBounds(
  problem: LPProblem,
  realVertices: readonly Point2D[],
  optimalPoint: Point2D | null
): ViewBounds2D {
  const xs: number[] = [];
  const ys: number[] = [];

  for (const v of realVertices) {
    xs.push(v.x);
    ys.push(v.y);
  }

  if (optimalPoint) {
    xs.push(optimalPoint.x);
    ys.push(optimalPoint.y);
  }

  for (const c of problem.constraints) {
    const [a, b] = c.coefficients;
    if (!isZero(a)) {
      const xInt = c.rhs / a;
      if (isPositive(xInt) && Number.isFinite(xInt)) {
        xs.push(xInt);
      }
    }
    if (!isZero(b)) {
      const yInt = c.rhs / b;
      if (isPositive(yInt) && Number.isFinite(yInt)) {
        ys.push(yInt);
      }
    }
  }

  const rawMaxX = xs.length > 0 ? Math.max(...xs) : 0;
  const rawMaxY = ys.length > 0 ? Math.max(...ys) : 0;

  let baseX = rawMaxX;
  let baseY = rawMaxY;
  if (isZero(baseX) && isZero(baseY)) {
    baseX = 8;
    baseY = 8;
  } else if (isZero(baseX)) {
    baseX = baseY;
  } else if (isZero(baseY)) {
    baseY = baseX;
  }

  const maxX = Math.max(5, Math.ceil(baseX * 1.25 + 1));
  const maxY = Math.max(5, Math.ceil(baseY * 1.25 + 1));

  return {
    minX: 0,
    maxX,
    minY: 0,
    maxY,
  };
}

function clipLineToBox(line: LineEquation2D, bounds: ViewBounds2D): LineSegment2D | null {
  const boxEdges: LineEquation2D[] = [
    { a: 1, b: 0, c: bounds.minX },
    { a: 1, b: 0, c: bounds.maxX },
    { a: 0, b: 1, c: bounds.minY },
    { a: 0, b: 1, c: bounds.maxY },
  ];

  const hits: Point2D[] = [];
  for (const edge of boxEdges) {
    const pt = intersectLines(line, edge);
    if (pt && isPointInBox(pt, bounds)) {
      hits.push(pt);
    }
  }

  const unique = deduplicatePoints(hits);
  if (unique.length < 2) {
    return null;
  }

  unique.sort((p1, p2) => {
    if (!areEqual(p1.x, p2.x)) return p1.x - p2.x;
    return p1.y - p2.y;
  });

  return {
    start: unique[0],
    end: unique[unique.length - 1],
  };
}

export function computeGeometry2D(
  problem: LPProblem,
  solverResult?: SolverResult
): Geometry2DResult {
  assertTwoVariables(problem);

  const axisLines: LineEquation2D[] = [
    { a: 1, b: 0, c: 0 }, // x = 0
    { a: 0, b: 1, c: 0 }, // y = 0
  ];
  const constraintEqs = getConstraintLineEquations(problem.constraints);

  // 1. Real finite LP corner vertices (never includes clipping-box corners)
  const vertices = collectFeasibleIntersections(
    [...constraintEqs, ...axisLines],
    problem.constraints
  );

  const optimalPoint: Point2D | null =
    solverResult && solverResult.solution && solverResult.solution.length === 2
      ? {
          x: roundToPrecision(solverResult.solution[0], 9),
          y: roundToPrecision(solverResult.solution[1], 9),
        }
      : null;

  // 2. View bounds enclosing all finite vertices, positive intercepts, and optimal point
  const bounds = computeViewBounds(problem, vertices, optimalPoint);

  // 3. Clipped feasible region inside bounds (handles bounded, unbounded, '=', and opposing <=/>=)
  const boxLines: LineEquation2D[] = [
    { a: 1, b: 0, c: bounds.maxX },
    { a: 0, b: 1, c: bounds.maxY },
  ];
  let feasiblePolygon = collectFeasibleIntersections(
    [...constraintEqs, ...axisLines, ...boxLines],
    problem.constraints,
    bounds
  );

  // Safety fallback if degenerate intersections were found in real vertices
  if (feasiblePolygon.length === 0 && vertices.length > 0) {
    feasiblePolygon = [...vertices];
  }

  const isFeasible = feasiblePolygon.length > 0;

  // 4. Determine boundedness by probing an expanded box strictly beyond bounds
  let isBounded = true;
  if (isFeasible) {
    const expandedBounds: ViewBounds2D = {
      minX: 0,
      maxX: bounds.maxX * 2 + 10,
      minY: 0,
      maxY: bounds.maxY * 2 + 10,
    };
    const expandedBoxLines: LineEquation2D[] = [
      { a: 1, b: 0, c: expandedBounds.maxX },
      { a: 0, b: 1, c: expandedBounds.maxY },
    ];
    const expandedPoints = collectFeasibleIntersections(
      [...constraintEqs, ...axisLines, ...expandedBoxLines],
      problem.constraints,
      expandedBounds
    );
    const extendsBeyond = expandedPoints.some(
      (pt) => pt.x > bounds.maxX + EPSILON || pt.y > bounds.maxY + EPSILON
    );
    isBounded = !extendsBeyond;
  }

  // 5. Constraint lines clipped to the viewport
  const constraintLines: ConstraintLine2D[] = [];
  for (const constraint of problem.constraints) {
    const [a, b] = constraint.coefficients;
    if (isZero(a) && isZero(b)) continue;

    const segment = clipLineToBox({ a, b, c: constraint.rhs }, bounds);
    if (!segment) continue;

    const isBinding = optimalPoint
      ? areEqual(a * optimalPoint.x + b * optimalPoint.y, constraint.rhs)
      : false;

    constraintLines.push({
      constraintId: constraint.id,
      label: formatConstraintLabel(constraint, problem.variableNames),
      segment,
      isBinding,
    });
  }

  // 6. Iso-profit line passing through optimal value Z*
  let isoProfitLine: LineSegment2D | null = null;
  const [c1, c2] = problem.objective;
  if (
    isFeasible &&
    optimalPoint !== null &&
    solverResult &&
    solverResult.objectiveValue !== null &&
    (!isZero(c1) || !isZero(c2))
  ) {
    isoProfitLine = clipLineToBox({ a: c1, b: c2, c: solverResult.objectiveValue }, bounds);
  }

  return {
    isFeasible,
    isBounded,
    vertices,
    feasiblePolygon,
    constraintLines,
    optimalPoint: isFeasible ? optimalPoint : null,
    isoProfitLine,
    bounds,
  };
}
