import { describe, expect, it } from 'vitest';
import { EPSILON, areEqual } from '../numbers';
import { getPresetById } from '../presets';
import { solveLP } from '../simplex';
import type { LPProblem, SolverResult } from '../types';

function evaluateObjective(problem: LPProblem, point: number[]): number {
  return problem.objective.reduce((acc, coeff, idx) => acc + coeff * point[idx], 0);
}

function assertFeasible(problem: LPProblem, point: number[]): void {
  for (const val of point) {
    expect(val).toBeGreaterThanOrEqual(-EPSILON);
  }
  for (const c of problem.constraints) {
    const lhs = c.coefficients.reduce((acc, coeff, idx) => acc + coeff * point[idx], 0);
    if (c.operator === '<=') {
      expect(lhs).toBeLessThanOrEqual(c.rhs + EPSILON);
    } else if (c.operator === '>=') {
      expect(lhs).toBeGreaterThanOrEqual(c.rhs - EPSILON);
    } else {
      expect(Math.abs(lhs - c.rhs)).toBeLessThanOrEqual(EPSILON);
    }
  }
}

function assertStepIntegrity(result: SolverResult): void {
  expect(result.steps.length).toBeGreaterThan(0);

  result.steps.forEach((step, idx) => {
    expect(step.iteration).toBe(idx);
    expect(step.explanation.trim().length).toBeGreaterThan(0);
    expect(step.basis).toHaveLength(step.matrix.length);
    expect(step.objectiveRow).toHaveLength(step.columnHeaders.length + 1);

    for (const row of step.matrix) {
      expect(row).toHaveLength(step.columnHeaders.length + 1);
      for (const cell of row) {
        expect(Number.isFinite(cell)).toBe(true);
        expect(Object.is(cell, -0)).toBe(false);
      }
    }

    for (const cell of step.objectiveRow) {
      expect(Number.isFinite(cell)).toBe(true);
      expect(Object.is(cell, -0)).toBe(false);
    }

    if (step.pivot) {
      expect(step.pivot.row).toBeGreaterThanOrEqual(0);
      expect(step.pivot.row).toBeLessThan(step.matrix.length);
      expect(step.pivot.col).toBeGreaterThanOrEqual(0);
      expect(step.pivot.col).toBeLessThan(step.columnHeaders.length);
      expect(step.pivot.enteringVar).toBe(step.columnHeaders[step.pivot.col]);
      expect(step.pivot.leavingVar).toBe(step.basis[step.pivot.row]);
      expect(step.ratioTest).toHaveLength(step.matrix.length);
      expect(step.ratioTest.filter((r) => r.isWinner)).toHaveLength(1);
      expect(step.ratioTest[step.pivot.row].isWinner).toBe(true);
    }
  });
}

describe('Two-Phase Simplex solver (solveLP)', () => {
  describe('built-in presets', () => {
    it('solves bounded-max preset to (2, 6), Z = 36', () => {
      const preset = getPresetById('bounded-max');
      expect(preset).toBeDefined();

      const result = solveLP(preset!.problem);
      expect(result.status).toBe('optimal');
      expect(result.objectiveValue).toBeCloseTo(36, 6);
      expect(result.solution).toHaveLength(2);
      expect(result.solution![0]).toBeCloseTo(2, 6);
      expect(result.solution![1]).toBeCloseTo(6, 6);
      expect(result.steps.every((s) => s.phase === 2)).toBe(true);
      assertFeasible(preset!.problem, result.solution!);
      assertStepIntegrity(result);
    });

    it('solves min-ge preset via Two-Phase Simplex to (4, 2), Z = 14', () => {
      const preset = getPresetById('min-ge');
      expect(preset).toBeDefined();

      const result = solveLP(preset!.problem);
      expect(result.status).toBe('optimal');
      expect(result.objectiveValue).toBeCloseTo(14, 6);
      expect(result.solution).toHaveLength(2);
      expect(result.solution![0]).toBeCloseTo(4, 6);
      expect(result.solution![1]).toBeCloseTo(2, 6);

      // Must have both Phase 1 and Phase 2 steps
      expect(result.steps.some((s) => s.phase === 1)).toBe(true);
      const firstPhase2Step = result.steps.find((s) => s.phase === 2);
      expect(firstPhase2Step).toBeDefined();

      // Verify Phase 2 objective row is canonicalized (0 reduced cost for basic vars)
      for (const basicVar of firstPhase2Step!.basis) {
        const colIdx = firstPhase2Step!.columnHeaders.indexOf(basicVar);
        expect(colIdx).toBeGreaterThanOrEqual(0);
        expect(Math.abs(firstPhase2Step!.objectiveRow[colIdx])).toBeLessThanOrEqual(EPSILON);
      }

      assertFeasible(preset!.problem, result.solution!);
      assertStepIntegrity(result);
    });

    it('detects unbounded preset', () => {
      const preset = getPresetById('unbounded');
      expect(preset).toBeDefined();

      const result = solveLP(preset!.problem);
      expect(result.status).toBe('unbounded');
      expect(result.solution).toBeNull();
      expect(result.objectiveValue).toBeNull();
      assertStepIntegrity(result);
    });

    it('detects infeasible preset', () => {
      const preset = getPresetById('infeasible');
      expect(preset).toBeDefined();

      const result = solveLP(preset!.problem);
      expect(result.status).toBe('infeasible');
      expect(result.solution).toBeNull();
      expect(result.objectiveValue).toBeNull();
      expect(result.steps.every((s) => s.phase === 1)).toBe(true);
      assertStepIntegrity(result);
    });
  });

  describe('constraints & negative RHS handling', () => {
    it('handles negative RHS by flipping signs and inequality operators', () => {
      // Minimize Z = 3x1 + 2x2 subject to -x1 - x2 <= -6 (i.e. x1 + x2 >= 6) and x2 <= 4
      // Optimal: x1 = 2, x2 = 4 => Z = 6 + 8 = 14
      const problem: LPProblem = {
        sense: 'min',
        variableNames: ['x1', 'x2'],
        objective: [3, 2],
        constraints: [
          { id: 'c1', coefficients: [-1, -1], operator: '<=', rhs: -6 },
          { id: 'c2', coefficients: [0, 1], operator: '<=', rhs: 4 },
        ],
      };

      const result = solveLP(problem);
      expect(result.status).toBe('optimal');
      expect(result.objectiveValue).toBeCloseTo(14, 6);
      expect(result.solution![0]).toBeCloseTo(2, 6);
      expect(result.solution![1]).toBeCloseTo(4, 6);
      assertFeasible(problem, result.solution!);
      assertStepIntegrity(result);
    });

    it('detects infeasibility when negative RHS contradicts non-negativity', () => {
      const problem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [1, 1],
        constraints: [{ id: 'c1', coefficients: [1, 1], operator: '<=', rhs: -2 }],
      };

      const result = solveLP(problem);
      expect(result.status).toBe('infeasible');
      expect(result.solution).toBeNull();
      assertStepIntegrity(result);
    });

    it('solves problems with equality (=) and mixed (<=, >=, =) constraints', () => {
      // Maximize Z = 2x1 + 5x2 s.t. x1 + x2 = 6, x1 >= 1, x2 <= 4
      // Optimal: x1 = 2, x2 = 4 => Z = 24
      const problem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [2, 5],
        constraints: [
          { id: 'c1', coefficients: [1, 1], operator: '=', rhs: 6 },
          { id: 'c2', coefficients: [1, 0], operator: '>=', rhs: 1 },
          { id: 'c3', coefficients: [0, 1], operator: '<=', rhs: 4 },
        ],
      };

      const result = solveLP(problem);
      expect(result.status).toBe('optimal');
      expect(result.objectiveValue).toBeCloseTo(24, 6);
      expect(result.solution![0]).toBeCloseTo(2, 6);
      expect(result.solution![1]).toBeCloseTo(4, 6);
      assertFeasible(problem, result.solution!);
      assertStepIntegrity(result);
    });
  });

  describe('multiple optimal solutions & degeneracy', () => {
    it('detects multiple optimal solutions along a bounded edge', () => {
      // Maximize Z = 2x1 + 4x2 s.t. x1 + 2x2 <= 8, x1 <= 4, x2 <= 3
      // Optimal edge between (2, 3) and (4, 2), both with Z = 16
      const problem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [2, 4],
        constraints: [
          { id: 'c1', coefficients: [1, 2], operator: '<=', rhs: 8 },
          { id: 'c2', coefficients: [1, 0], operator: '<=', rhs: 4 },
          { id: 'c3', coefficients: [0, 1], operator: '<=', rhs: 3 },
        ],
      };

      const result = solveLP(problem);
      expect(result.status).toBe('multiple-optimal');
      expect(result.objectiveValue).toBeCloseTo(16, 6);
      expect(result.solution).not.toBeNull();
      expect(result.alternativeSolution).toBeDefined();

      // Both solutions must be feasible, distinct, and achieve Z = 16
      assertFeasible(problem, result.solution!);
      assertFeasible(problem, result.alternativeSolution!);
      expect(evaluateObjective(problem, result.solution!)).toBeCloseTo(16, 6);
      expect(evaluateObjective(problem, result.alternativeSolution!)).toBeCloseTo(16, 6);

      const isDistinct = result.solution!.some(
        (v, idx) => !areEqual(v, result.alternativeSolution![idx])
      );
      expect(isDistinct).toBe(true);
      assertStepIntegrity(result);
    });

    it('detects multiple optimal solutions along an unbounded optimal ray (no positive pivot)', () => {
      // Maximize Z = x1 s.t. x1 <= 4 (x2 >= 0 is free to grow with c2 = 0)
      const problem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [1, 0],
        constraints: [{ id: 'c1', coefficients: [1, 0], operator: '<=', rhs: 4 }],
      };

      const result = solveLP(problem);
      expect(result.status).toBe('multiple-optimal');
      expect(result.objectiveValue).toBeCloseTo(4, 6);
      expect(result.solution).not.toBeNull();
      expect(result.alternativeSolution).toBeDefined();
      assertFeasible(problem, result.solution!);
      assertFeasible(problem, result.alternativeSolution!);
      expect(evaluateObjective(problem, result.alternativeSolution!)).toBeCloseTo(4, 6);
      expect(
        result.solution!.some((v, idx) => !areEqual(v, result.alternativeSolution![idx]))
      ).toBe(true);
      assertStepIntegrity(result);
    });

    it('does not misclassify a degenerate unique optimum as multiple-optimal', () => {
      // Unique optimal at (2, 6), Z = 36, with an extra constraint passing right through (2, 6)
      const problem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [3, 5],
        constraints: [
          { id: 'c1', coefficients: [1, 0], operator: '<=', rhs: 4 },
          { id: 'c2', coefficients: [0, 2], operator: '<=', rhs: 12 },
          { id: 'c3', coefficients: [3, 2], operator: '<=', rhs: 18 },
          { id: 'c4', coefficients: [1, 1], operator: '<=', rhs: 8 },
        ],
      };

      const result = solveLP(problem);
      expect(result.status).toBe('optimal');
      expect(result.alternativeSolution).toBeUndefined();
      expect(result.objectiveValue).toBeCloseTo(36, 6);
      expect(result.solution![0]).toBeCloseTo(2, 6);
      expect(result.solution![1]).toBeCloseTo(6, 6);
      assertStepIntegrity(result);
    });

    it('handles degenerate pivots with ratio ties and RHS = 0 without cycling', () => {
      // Classic degenerate LP with ratio ties at the origin
      // Max Z = 3x1 + 9x2 s.t. x1 + 4x2 <= 8, x1 + 2x2 <= 4, x1 <= 0? No, use RHS = 0 tie:
      // x1 - x2 <= 0, x1 + x2 <= 6, x2 <= 4 -> optimal at (2, 4), Z = 6 + 36 = 42
      const problem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [3, 9],
        constraints: [
          { id: 'c1', coefficients: [1, -1], operator: '<=', rhs: 0 },
          { id: 'c2', coefficients: [1, 1], operator: '<=', rhs: 6 },
          { id: 'c3', coefficients: [0, 1], operator: '<=', rhs: 4 },
        ],
      };

      const result = solveLP(problem);
      expect(result.status).toBe('optimal');
      expect(result.objectiveValue).toBeCloseTo(42, 6);
      expect(result.solution![0]).toBeCloseTo(2, 6);
      expect(result.solution![1]).toBeCloseTo(4, 6);
      assertFeasible(problem, result.solution!);
      assertStepIntegrity(result);
    });

    it('handles redundant equality constraint leaving a degenerate artificial variable in Phase 1', () => {
      // 2x1 + 2x2 = 10 is redundant with x1 + x2 = 5
      // Maximize Z = 4x1 + x2 s.t. x1 + x2 = 5, 2x1 + 2x2 = 10, x1 <= 3
      // Optimal: x1 = 3, x2 = 2 => Z = 14
      const problem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [4, 1],
        constraints: [
          { id: 'c1', coefficients: [1, 1], operator: '=', rhs: 5 },
          { id: 'c2', coefficients: [2, 2], operator: '=', rhs: 10 },
          { id: 'c3', coefficients: [1, 0], operator: '<=', rhs: 3 },
        ],
      };

      const result = solveLP(problem);
      expect(result.status).toBe('optimal');
      expect(result.objectiveValue).toBeCloseTo(14, 6);
      expect(result.solution![0]).toBeCloseTo(3, 6);
      expect(result.solution![1]).toBeCloseTo(2, 6);
      assertFeasible(problem, result.solution!);
      assertStepIntegrity(result);
    });
  });

  describe('zero coefficients, origin optimal, unbounded min, and n > 2', () => {
    it('handles zero coefficients in objective and trivial/contradictory constraint rows', () => {
      const feasibleProblem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [0, 3],
        constraints: [
          { id: 'c1', coefficients: [0, 0], operator: '<=', rhs: 5 },
          { id: 'c2', coefficients: [1, 1], operator: '<=', rhs: 4 },
        ],
      };

      const feasibleRes = solveLP(feasibleProblem);
      expect(feasibleRes.status).toBe('optimal');
      expect(feasibleRes.objectiveValue).toBeCloseTo(12, 6);
      expect(feasibleRes.solution![0]).toBeCloseTo(0, 6);
      expect(feasibleRes.solution![1]).toBeCloseTo(4, 6);
      assertStepIntegrity(feasibleRes);

      const contradictoryZeroRow: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [1, 1],
        constraints: [{ id: 'c1', coefficients: [0, 0], operator: '<=', rhs: -1 }],
      };
      const infeasibleRes = solveLP(contradictoryZeroRow);
      expect(infeasibleRes.status).toBe('infeasible');
      assertStepIntegrity(infeasibleRes);
    });

    it('recognizes immediate optimal solution at origin with zero pivots', () => {
      const problem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [-2, -3],
        constraints: [{ id: 'c1', coefficients: [1, 1], operator: '<=', rhs: 5 }],
      };

      const result = solveLP(problem);
      expect(result.status).toBe('optimal');
      expect(result.objectiveValue).toBe(0);
      expect(result.solution).toEqual([0, 0]);
      expect(result.steps).toHaveLength(1);
      expect(result.steps[0].pivot).toBeNull();
      assertStepIntegrity(result);
    });

    it('detects unbounded minimization problems', () => {
      // Minimize Z = -2x1 - x2 s.t. x1 - x2 <= 2 (x1, x2 >= 0 can both grow to +infinity)
      const problem: LPProblem = {
        sense: 'min',
        variableNames: ['x1', 'x2'],
        objective: [-2, -1],
        constraints: [{ id: 'c1', coefficients: [1, -1], operator: '<=', rhs: 2 }],
      };

      const result = solveLP(problem);
      expect(result.status).toBe('unbounded');
      expect(result.solution).toBeNull();
      expect(result.objectiveValue).toBeNull();
      assertStepIntegrity(result);
    });

    it('solves 3-variable LP problems accurately (n > 2)', () => {
      // Maximize Z = 5x1 + 4x2 + 3x3
      // s.t. 2x1 + 3x2 + x3 <= 5, 4x1 + x2 + 2x3 <= 11, 3x1 + 4x2 + 2x3 <= 8
      // Classic textbook LP: optimal x1 = 2, x2 = 0, x3 = 1 => Z = 13
      const problem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2', 'x3'],
        objective: [5, 4, 3],
        constraints: [
          { id: 'c1', coefficients: [2, 3, 1], operator: '<=', rhs: 5 },
          { id: 'c2', coefficients: [4, 1, 2], operator: '<=', rhs: 11 },
          { id: 'c3', coefficients: [3, 4, 2], operator: '<=', rhs: 8 },
        ],
      };

      const result = solveLP(problem);
      expect(result.status).toBe('optimal');
      expect(result.objectiveValue).toBeCloseTo(13, 6);
      expect(result.solution).toHaveLength(3);
      expect(result.solution![0]).toBeCloseTo(2, 6);
      expect(result.solution![1]).toBeCloseTo(0, 6);
      expect(result.solution![2]).toBeCloseTo(1, 6);
      assertFeasible(problem, result.solution!);
      assertStepIntegrity(result);
    });

    it('handles unconstrained problems gracefully', () => {
      const unbounded: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [1, 2],
        constraints: [],
      };
      expect(solveLP(unbounded).status).toBe('unbounded');

      const originOpt: LPProblem = {
        sense: 'min',
        variableNames: ['x1', 'x2'],
        objective: [3, 4],
        constraints: [],
      };
      const originRes = solveLP(originOpt);
      expect(originRes.status).toBe('optimal');
      expect(originRes.objectiveValue).toBe(0);
      expect(originRes.solution).toEqual([0, 0]);
    });

    it('validates invalid problem definitions', () => {
      expect(() =>
        solveLP({
          sense: 'max',
          variableNames: ['x1', 'x2'],
          objective: [1],
          constraints: [],
        })
      ).toThrow();

      expect(() =>
        solveLP({
          sense: 'max',
          variableNames: ['x1', 'x2'],
          objective: [1, Number.NaN],
          constraints: [],
        })
      ).toThrow();
    });
  });
});
