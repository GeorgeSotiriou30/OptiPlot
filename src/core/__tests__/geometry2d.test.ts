import { describe, expect, it } from 'vitest';
import { computeGeometry2D, formatLinearExpression } from '../geometry2d';
import { areEqual } from '../numbers';
import { getPresetById } from '../presets';
import { solveLP } from '../simplex';
import type { LPProblem, Point2D } from '../types';

function signedArea(polygon: readonly Point2D[]): number {
  let area2 = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    area2 += a.x * b.y - b.x * a.y;
  }
  return area2 / 2;
}

function hasPoint(points: readonly Point2D[], target: Point2D): boolean {
  return points.some((p) => areEqual(p.x, target.x) && areEqual(p.y, target.y));
}

describe('formatLinearExpression', () => {
  it('formats signs, unit coefficients, and zero terms cleanly', () => {
    expect(formatLinearExpression([3, -2], ['x1', 'x2'])).toBe('3x1 - 2x2');
    expect(formatLinearExpression([1, -1], ['x1', 'x2'])).toBe('x1 - x2');
    expect(formatLinearExpression([-1, 1], ['x1', 'x2'])).toBe('-x1 + x2');
    expect(formatLinearExpression([0, 2], ['x1', 'x2'])).toBe('2x2');
    expect(formatLinearExpression([0, -1], ['x1', 'x2'])).toBe('-x2');
    expect(formatLinearExpression([0, 0], ['x1', 'x2'])).toBe('0');
  });
});

describe('2D Geometry Engine (computeGeometry2D)', () => {
  describe('built-in presets', () => {
    it('computes bounded-max polygon, CCW ordering, binding lines, and iso-profit line', () => {
      const preset = getPresetById('bounded-max')!;
      const solverResult = solveLP(preset.problem);
      const geo = computeGeometry2D(preset.problem, solverResult);

      expect(geo.isFeasible).toBe(true);
      expect(geo.isBounded).toBe(true);
      expect(geo.vertices).toHaveLength(5);
      expect(geo.feasiblePolygon).toHaveLength(5);
      expect(signedArea(geo.vertices)).toBeGreaterThan(0);
      expect(signedArea(geo.feasiblePolygon)).toBeGreaterThan(0);

      for (const expected of [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 3 },
        { x: 2, y: 6 },
        { x: 0, y: 6 },
      ]) {
        expect(hasPoint(geo.vertices, expected)).toBe(true);
      }

      expect(geo.optimalPoint).toEqual({ x: 2, y: 6 });

      // c2 (2x2 <= 12) and c3 (3x1 + 2x2 <= 18) bind at (2, 6); c1 (x1 <= 4) does not
      const c1 = geo.constraintLines.find((l) => l.constraintId === 'c1');
      const c2 = geo.constraintLines.find((l) => l.constraintId === 'c2');
      const c3 = geo.constraintLines.find((l) => l.constraintId === 'c3');
      expect(c1?.isBinding).toBe(false);
      expect(c2?.isBinding).toBe(true);
      expect(c3?.isBinding).toBe(true);

      // Iso-profit line 3x + 5y = 36
      expect(geo.isoProfitLine).not.toBeNull();
      const { start, end } = geo.isoProfitLine!;
      expect(3 * start.x + 5 * start.y).toBeCloseTo(36, 6);
      expect(3 * end.x + 5 * end.y).toBeCloseTo(36, 6);
    });

    it('computes min-ge unbounded region with real finite vertices separate from clipped box corners', () => {
      const preset = getPresetById('min-ge')!;
      const solverResult = solveLP(preset.problem);
      const geo = computeGeometry2D(preset.problem, solverResult);

      expect(geo.isFeasible).toBe(true);
      expect(geo.isBounded).toBe(false);

      // vertices must contain ONLY the 4 finite LP corners (no artificial clipping-box corners)
      expect(geo.vertices).toHaveLength(4);
      for (const expected of [
        { x: 0, y: 8 },
        { x: 2, y: 4 },
        { x: 4, y: 2 },
        { x: 10, y: 0 },
      ]) {
        expect(hasPoint(geo.vertices, expected)).toBe(true);
      }
      expect(hasPoint(geo.vertices, { x: geo.bounds.maxX, y: geo.bounds.maxY })).toBe(false);

      // feasiblePolygon includes clipped box boundary points and has positive CCW area
      expect(geo.feasiblePolygon.length).toBeGreaterThan(geo.vertices.length);
      expect(signedArea(geo.feasiblePolygon)).toBeGreaterThan(0);
      expect(hasPoint(geo.feasiblePolygon, { x: geo.bounds.maxX, y: geo.bounds.maxY })).toBe(true);

      expect(geo.optimalPoint).toEqual({ x: 4, y: 2 });
      expect(geo.isoProfitLine).not.toBeNull();
      expect(2 * geo.isoProfitLine!.start.x + 3 * geo.isoProfitLine!.start.y).toBeCloseTo(14, 6);
    });

    it('computes unbounded preset with clipped polygon and null optimal point', () => {
      const preset = getPresetById('unbounded')!;
      const solverResult = solveLP(preset.problem);
      const geo = computeGeometry2D(preset.problem, solverResult);

      expect(geo.isFeasible).toBe(true);
      expect(geo.isBounded).toBe(false);
      expect(geo.vertices).toHaveLength(3);
      for (const expected of [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 0, y: 3 },
      ]) {
        expect(hasPoint(geo.vertices, expected)).toBe(true);
      }
      expect(geo.feasiblePolygon.length).toBeGreaterThanOrEqual(4);
      expect(signedArea(geo.feasiblePolygon)).toBeGreaterThan(0);
      expect(geo.optimalPoint).toBeNull();
      expect(geo.isoProfitLine).toBeNull();
    });

    it('computes infeasible preset with empty polygon while retaining constraint lines', () => {
      const preset = getPresetById('infeasible')!;
      const solverResult = solveLP(preset.problem);
      const geo = computeGeometry2D(preset.problem, solverResult);

      expect(geo.isFeasible).toBe(false);
      expect(geo.vertices).toEqual([]);
      expect(geo.feasiblePolygon).toEqual([]);
      expect(geo.optimalPoint).toBeNull();
      expect(geo.isoProfitLine).toBeNull();
      expect(geo.constraintLines).toHaveLength(2);
    });
  });

  describe('degenerate 2D regions', () => {
    it('handles a single feasible point defined by two equality constraints', () => {
      const problem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [1, 1],
        constraints: [
          { id: 'c1', coefficients: [1, 1], operator: '=', rhs: 4 },
          { id: 'c2', coefficients: [1, -1], operator: '=', rhs: 0 },
        ],
      };

      const res = solveLP(problem);
      const geo = computeGeometry2D(problem, res);

      expect(geo.isFeasible).toBe(true);
      expect(geo.isBounded).toBe(true);
      expect(geo.vertices).toEqual([{ x: 2, y: 2 }]);
      expect(geo.feasiblePolygon).toEqual([{ x: 2, y: 2 }]);
      expect(geo.optimalPoint).toEqual({ x: 2, y: 2 });
    });

    it('handles a bounded line segment from an equality constraint', () => {
      // x1 + x2 = 6, x1 >= 1, x2 <= 4 => segment from (2, 4) to (6, 0)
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

      const res = solveLP(problem);
      const geo = computeGeometry2D(problem, res);

      expect(geo.isFeasible).toBe(true);
      expect(geo.isBounded).toBe(true);
      expect(geo.vertices).toHaveLength(2);
      expect(hasPoint(geo.vertices, { x: 2, y: 4 })).toBe(true);
      expect(hasPoint(geo.vertices, { x: 6, y: 0 })).toBe(true);
      expect(geo.feasiblePolygon).toHaveLength(2);
    });

    it('handles opposing <= and >= inequalities forming a line segment without collapsing', () => {
      const problem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [3, 1],
        constraints: [
          { id: 'c1', coefficients: [1, 1], operator: '<=', rhs: 4 },
          { id: 'c2', coefficients: [1, 1], operator: '>=', rhs: 4 },
        ],
      };

      const res = solveLP(problem);
      const geo = computeGeometry2D(problem, res);

      expect(geo.isFeasible).toBe(true);
      expect(geo.isBounded).toBe(true);
      expect(geo.vertices).toHaveLength(2);
      expect(hasPoint(geo.vertices, { x: 0, y: 4 })).toBe(true);
      expect(hasPoint(geo.vertices, { x: 4, y: 0 })).toBe(true);
      expect(geo.feasiblePolygon).toHaveLength(2);
    });

    it('handles an unbounded ray defined by an equality constraint', () => {
      // x1 - x2 = 0, x1 >= 1 => ray starting at (1, 1) going to (+inf, +inf)
      const problem: LPProblem = {
        sense: 'min',
        variableNames: ['x1', 'x2'],
        objective: [1, 1],
        constraints: [
          { id: 'c1', coefficients: [1, -1], operator: '=', rhs: 0 },
          { id: 'c2', coefficients: [1, 0], operator: '>=', rhs: 1 },
        ],
      };

      const res = solveLP(problem);
      const geo = computeGeometry2D(problem, res);

      expect(geo.isFeasible).toBe(true);
      expect(geo.isBounded).toBe(false);
      expect(geo.vertices).toEqual([{ x: 1, y: 1 }]);
      expect(geo.feasiblePolygon).toHaveLength(2);
      expect(hasPoint(geo.feasiblePolygon, { x: 1, y: 1 })).toBe(true);
    });
  });

  describe('edge cases & guards', () => {
    it('handles zero objective, negative RHS, and contradictory zero-coefficient rows', () => {
      const zeroObjProblem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [0, 0],
        constraints: [{ id: 'c1', coefficients: [-1, -1], operator: '<=', rhs: -4 }],
      };
      const zeroObjRes = solveLP(zeroObjProblem);
      const zeroObjGeo = computeGeometry2D(zeroObjProblem, zeroObjRes);
      expect(zeroObjGeo.isFeasible).toBe(true);
      expect(zeroObjGeo.isBounded).toBe(false);
      expect(zeroObjGeo.isoProfitLine).toBeNull();

      const contradictoryZero: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2'],
        objective: [1, 1],
        constraints: [{ id: 'c1', coefficients: [0, 0], operator: '<=', rhs: -1 }],
      };
      const badGeo = computeGeometry2D(contradictoryZero);
      expect(badGeo.isFeasible).toBe(false);
      expect(badGeo.vertices).toEqual([]);
      expect(badGeo.feasiblePolygon).toEqual([]);
    });

    it('throws a descriptive error when given a problem with n !== 2 variables', () => {
      const threeVarProblem: LPProblem = {
        sense: 'max',
        variableNames: ['x1', 'x2', 'x3'],
        objective: [1, 2, 3],
        constraints: [{ id: 'c1', coefficients: [1, 1, 1], operator: '<=', rhs: 5 }],
      };

      expect(() => computeGeometry2D(threeVarProblem)).toThrow(/exactly 2 decision variables/i);
    });
  });
});
