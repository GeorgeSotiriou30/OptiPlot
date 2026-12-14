import { useMemo, useRef, useState } from 'react';
import { ExportControls } from './components/ExportControls';
import { Plot2D } from './components/Plot2D';
import { ProblemForm } from './components/ProblemForm';
import type { ConstraintDraft, ProblemDraft } from './components/ProblemForm';
import { ResultSummary } from './components/ResultSummary';
import { SimplexStepper } from './components/SimplexStepper';
import { computeGeometry2D } from './core/geometry2d';
import { formatNumber } from './core/numbers';
import { PRESETS, cloneProblem, getPresetById } from './core/presets';
import { solveLP } from './core/simplex';
import type { ConstraintOperator, LPProblem, OptimizationSense } from './core/types';

function problemToDraft(problem: LPProblem): ProblemDraft {
  return {
    sense: problem.sense,
    c1: formatNumber(problem.objective[0]),
    c2: formatNumber(problem.objective[1]),
    constraints: problem.constraints.map((c) => ({
      id: c.id,
      a: formatNumber(c.coefficients[0]),
      b: formatNumber(c.coefficients[1]),
      operator: c.operator,
      rhs: formatNumber(c.rhs),
    })),
  };
}

function parseNumberInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

interface ParsedDraft {
  problem: LPProblem | null;
  invalidFields: Set<string>;
  errorMessage: string | null;
}

function parseDraft(draft: ProblemDraft): ParsedDraft {
  const invalidFields = new Set<string>();

  const c1 = parseNumberInput(draft.c1);
  if (c1 === null) invalidFields.add('c1');

  const c2 = parseNumberInput(draft.c2);
  if (c2 === null) invalidFields.add('c2');

  const constraints = draft.constraints.map((c) => {
    const a = parseNumberInput(c.a);
    const b = parseNumberInput(c.b);
    const rhs = parseNumberInput(c.rhs);

    if (a === null) invalidFields.add(`c-${c.id}-a`);
    if (b === null) invalidFields.add(`c-${c.id}-b`);
    if (rhs === null) invalidFields.add(`c-${c.id}-rhs`);

    return {
      id: c.id,
      coefficients: [a ?? 0, b ?? 0],
      operator: c.operator,
      rhs: rhs ?? 0,
    };
  });

  if (invalidFields.size > 0 || c1 === null || c2 === null) {
    return {
      problem: null,
      invalidFields,
      errorMessage:
        'Enter valid finite numbers for all highlighted objective and constraint fields.',
    };
  }

  return {
    problem: {
      sense: draft.sense,
      variableNames: ['x1', 'x2'],
      objective: [c1, c2],
      constraints,
    },
    invalidFields,
    errorMessage: null,
  };
}

export function App() {
  const initialPreset = PRESETS[0];
  const nextConstraintId = useRef(100);

  const [activePresetId, setActivePresetId] = useState<string | null>(initialPreset.id);
  const [draft, setDraft] = useState<ProblemDraft>(() => problemToDraft(initialPreset.problem));
  const [lastValidProblem, setLastValidProblem] = useState<LPProblem>(() =>
    cloneProblem(initialPreset.problem)
  );
  const [stepIndex, setStepIndex] = useState<number>(0);

  const parsed = useMemo(() => parseDraft(draft), [draft]);
  const activeProblem = parsed.problem ?? lastValidProblem;

  const { solverResult, geometry } = useMemo(() => {
    const solved = solveLP(activeProblem);
    const geo = computeGeometry2D(activeProblem, solved);
    return { solverResult: solved, geometry: geo };
  }, [activeProblem]);

  function applyDraft(nextDraft: ProblemDraft, presetId: string | null): void {
    setDraft(nextDraft);
    setActivePresetId(presetId);
    const nextParsed = parseDraft(nextDraft);
    if (nextParsed.problem) {
      setLastValidProblem(nextParsed.problem);
      setStepIndex(0);
    }
  }

  function handleSelectPreset(presetId: string): void {
    const preset = getPresetById(presetId);
    if (!preset) return;
    const cloned = cloneProblem(preset.problem);
    setActivePresetId(preset.id);
    setDraft(problemToDraft(cloned));
    setLastValidProblem(cloned);
    setStepIndex(0);
  }

  function handleSenseChange(sense: OptimizationSense): void {
    applyDraft({ ...draft, sense }, null);
  }

  function handleObjectiveChange(field: 'c1' | 'c2', value: string): void {
    applyDraft({ ...draft, [field]: value }, null);
  }

  function handleConstraintChange(
    id: string,
    field: 'a' | 'b' | 'operator' | 'rhs',
    value: string
  ): void {
    const updated: ConstraintDraft[] = draft.constraints.map((c) => {
      if (c.id !== id) return c;
      if (field === 'operator') {
        return { ...c, operator: value as ConstraintOperator };
      }
      return { ...c, [field]: value };
    });
    applyDraft({ ...draft, constraints: updated }, null);
  }

  function handleAddConstraint(): void {
    nextConstraintId.current += 1;
    const newConstraint: ConstraintDraft = {
      id: `c${nextConstraintId.current}`,
      a: '1',
      b: '1',
      operator: '<=',
      rhs: '10',
    };
    applyDraft({ ...draft, constraints: [...draft.constraints, newConstraint] }, null);
  }

  function handleRemoveConstraint(id: string): void {
    const remaining = draft.constraints.filter((c) => c.id !== id);
    applyDraft({ ...draft, constraints: remaining }, null);
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-row">
          <h1>OptiPlot</h1>
          <span className="brand-tag">LP Solver &amp; 2D Visualizer</span>
        </div>
        <p className="brand-subtitle">
          Define an objective function and linear constraints to explore the 2D feasible region
          and Simplex solution interactively.
        </p>
      </header>

      <main className="main-stack">
        <div className="workspace-grid">
          <div className="workspace-left">
            <ProblemForm
              presets={PRESETS}
              activePresetId={activePresetId}
              draft={draft}
              invalidFields={parsed.invalidFields}
              errorMessage={parsed.errorMessage}
              onSelectPreset={handleSelectPreset}
              onSenseChange={handleSenseChange}
              onObjectiveChange={handleObjectiveChange}
              onConstraintChange={handleConstraintChange}
              onAddConstraint={handleAddConstraint}
              onRemoveConstraint={handleRemoveConstraint}
            />
          </div>

          <div className="workspace-right">
            <ResultSummary result={solverResult} isStale={parsed.problem === null} />
            <Plot2D problem={activeProblem} solverResult={solverResult} geometry={geometry} />
          </div>
        </div>

        <SimplexStepper
          steps={solverResult.steps}
          currentIndex={stepIndex}
          onChangeIndex={setStepIndex}
        />

        <ExportControls problem={activeProblem} result={solverResult} />
      </main>
    </div>
  );
}

export default App;
