import { describe, expect, it } from 'vitest';
import { exportToJson, exportToMarkdown } from '../export';
import type { ExportPayload } from '../export';
import { getPresetById } from '../presets';
import { solveLP } from '../simplex';
import type { LPProblem } from '../types';

describe('export formatters (Markdown & JSON)', () => {
  it('exports optimal bounded-max solution and tableaux to clean Markdown', () => {
    const preset = getPresetById('bounded-max')!;
    const result = solveLP(preset.problem);
    const md = exportToMarkdown(preset.problem, result);

    expect(md).toContain('# OptiPlot — Linear Programming Solution');
    expect(md).toContain('Maximize Z = 3x1 + 5x2');
    expect(md).toContain('3x1 + 2x2 <= 18');
    expect(md).toContain('x1, x2 >= 0');
    expect(md).toContain('**Status:** Optimal');
    expect(md).toContain('**Optimal Value:** Z = 36');
    expect(md).toContain('**Optimal Point:** x1 = 2, x2 = 6');
    expect(md).toContain('| Basis |');
    expect(md).toContain('| **Z** |');
    expect(md).toContain('**Pivot:**');
    expect(md).not.toContain('-0 ');
    expect(md).not.toContain('NaN');
  });

  it('formats negative signs cleanly in Markdown (no "+ -") and includes Phase 1 & 2', () => {
    const unboundedPreset = getPresetById('unbounded')!;
    const unboundedResult = solveLP(unboundedPreset.problem);
    const unboundedMd = exportToMarkdown(unboundedPreset.problem, unboundedResult);

    expect(unboundedMd).toContain('x1 - 2x2 <= 2');
    expect(unboundedMd).toContain('-x1 + x2 <= 3');
    expect(unboundedMd).not.toContain('+ -');
    expect(unboundedMd).toContain('**Status:** Unbounded');
    expect(unboundedMd).not.toContain('**Optimal Value:**');

    const minPreset = getPresetById('min-ge')!;
    const minResult = solveLP(minPreset.problem);
    const minMd = exportToMarkdown(minPreset.problem, minResult);

    expect(minMd).toContain('Minimize Z = 2x1 + 3x2');
    expect(minMd).toContain('### Phase 1 — Iteration 0');
    expect(minMd).toContain('| **W** |');
    expect(minMd).toContain('| **Z** |');
    expect(minMd).toContain('**Optimal Value:** Z = 14');
  });

  it('includes alternative optimal point in Markdown for multiple-optimal problems', () => {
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
    const md = exportToMarkdown(problem, result);

    expect(md).toContain('**Status:** Multiple Optimal Solutions');
    expect(md).toContain('**Optimal Value:** Z = 16');
    expect(md).toContain('**Alternative Optimal Point:**');
  });

  it('exports infeasible problems cleanly to Markdown', () => {
    const infeasiblePreset = getPresetById('infeasible')!;
    const result = solveLP(infeasiblePreset.problem);
    const md = exportToMarkdown(infeasiblePreset.problem, result);

    expect(md).toContain('**Status:** Infeasible');
    expect(md).not.toContain('**Optimal Value:**');
    expect(md).toContain('### Phase 1 — Iteration 0');
  });

  it('exports valid, deterministic JSON preserving problem and full solver steps', () => {
    const preset = getPresetById('min-ge')!;
    const result = solveLP(preset.problem);
    const fixedTimestamp = '2026-12-14T16:00:00.000Z';

    const jsonStr = exportToJson(preset.problem, result, fixedTimestamp);
    const parsed = JSON.parse(jsonStr) as ExportPayload;

    expect(parsed.exportedAt).toBe(fixedTimestamp);
    expect(parsed.problem).toEqual(preset.problem);
    expect(parsed.result.status).toBe('optimal');
    expect(parsed.result.objectiveValue).toBeCloseTo(14, 6);
    expect(parsed.result.solution).toEqual(result.solution);
    expect(parsed.result.steps).toHaveLength(result.steps.length);
  });
});
