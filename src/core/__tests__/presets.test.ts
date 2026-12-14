import { describe, expect, it } from 'vitest';
import { PRESETS, cloneProblem, getPresetById } from '../presets';

describe('built-in LP presets', () => {
  it('provides all 4 required presets with unique ids', () => {
    expect(PRESETS).toHaveLength(4);
    const ids = PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(4);
    expect(ids).toEqual(['bounded-max', 'min-ge', 'unbounded', 'infeasible']);
  });

  it('covers optimal max, optimal min with >=, unbounded, and infeasible cases', () => {
    const boundedMax = getPresetById('bounded-max');
    const minGe = getPresetById('min-ge');
    const unbounded = getPresetById('unbounded');
    const infeasible = getPresetById('infeasible');

    expect(boundedMax?.problem.sense).toBe('max');
    expect(boundedMax?.expectedStatus).toBe('optimal');

    expect(minGe?.problem.sense).toBe('min');
    expect(minGe?.expectedStatus).toBe('optimal');
    expect(minGe?.problem.constraints.some((c) => c.operator === '>=')).toBe(true);

    expect(unbounded?.expectedStatus).toBe('unbounded');
    expect(infeasible?.expectedStatus).toBe('infeasible');
  });

  it('has consistent variable dimensions and valid constraint structures', () => {
    for (const preset of PRESETS) {
      const { variableNames, objective, constraints } = preset.problem;
      expect(variableNames.length).toBeGreaterThanOrEqual(2);
      expect(objective).toHaveLength(variableNames.length);
      expect(constraints.length).toBeGreaterThan(0);

      const constraintIds = new Set<string>();
      for (const c of constraints) {
        expect(c.coefficients).toHaveLength(variableNames.length);
        expect(['<=', '>=', '=']).toContain(c.operator);
        expect(Number.isFinite(c.rhs)).toBe(true);
        expect(constraintIds.has(c.id)).toBe(false);
        constraintIds.add(c.id);
      }
    }
  });

  it('clones problems deeply without mutating the preset', () => {
    const original = PRESETS[0].problem;
    const copy = cloneProblem(original);

    copy.objective[0] = 999;
    copy.constraints[0].coefficients[0] = 999;
    copy.constraints[0].rhs = 999;

    expect(original.objective[0]).not.toBe(999);
    expect(original.constraints[0].coefficients[0]).not.toBe(999);
    expect(original.constraints[0].rhs).not.toBe(999);
  });
});
