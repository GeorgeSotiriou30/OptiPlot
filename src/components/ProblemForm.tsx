import type { ConstraintOperator, OptimizationSense, PresetProblem } from '../core/types';

export interface ConstraintDraft {
  id: string;
  a: string;
  b: string;
  operator: ConstraintOperator;
  rhs: string;
}

export interface ProblemDraft {
  sense: OptimizationSense;
  c1: string;
  c2: string;
  constraints: ConstraintDraft[];
}

interface ProblemFormProps {
  presets: readonly PresetProblem[];
  activePresetId: string | null;
  draft: ProblemDraft;
  invalidFields: ReadonlySet<string>;
  errorMessage: string | null;
  onSelectPreset: (presetId: string) => void;
  onSenseChange: (sense: OptimizationSense) => void;
  onObjectiveChange: (field: 'c1' | 'c2', value: string) => void;
  onConstraintChange: (
    id: string,
    field: 'a' | 'b' | 'operator' | 'rhs',
    value: string
  ) => void;
  onAddConstraint: () => void;
  onRemoveConstraint: (id: string) => void;
}

const OPERATORS: readonly ConstraintOperator[] = ['<=', '>=', '='];

export function ProblemForm({
  presets,
  activePresetId,
  draft,
  invalidFields,
  errorMessage,
  onSelectPreset,
  onSenseChange,
  onObjectiveChange,
  onConstraintChange,
  onAddConstraint,
  onRemoveConstraint,
}: ProblemFormProps) {
  return (
    <section className="card problem-form" aria-label="Linear Programming Problem Input">
      <div className="form-section">
        <div className="section-heading">
          <h2>Presets</h2>
          <span className="section-hint">Load a sample problem</span>
        </div>
        <div className="preset-grid" role="group" aria-label="Built-in LP presets">
          {presets.map((preset) => {
            const isActive = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                className={`preset-btn${isActive ? ' preset-btn--active' : ''}`}
                aria-pressed={isActive}
                onClick={() => onSelectPreset(preset.id)}
                title={preset.description}
              >
                {preset.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="form-section">
        <div className="section-heading">
          <h2>Objective Function</h2>
          <div className="sense-toggle" role="group" aria-label="Optimization sense">
            <button
              type="button"
              className={`sense-btn${draft.sense === 'max' ? ' sense-btn--active' : ''}`}
              aria-pressed={draft.sense === 'max'}
              onClick={() => onSenseChange('max')}
            >
              Maximize
            </button>
            <button
              type="button"
              className={`sense-btn${draft.sense === 'min' ? ' sense-btn--active' : ''}`}
              aria-pressed={draft.sense === 'min'}
              onClick={() => onSenseChange('min')}
            >
              Minimize
            </button>
          </div>
        </div>

        <div className="equation-row objective-row">
          <span className="eq-label">Z =</span>
          <input
            type="text"
            inputMode="decimal"
            aria-label="Objective coefficient for x1"
            aria-invalid={invalidFields.has('c1')}
            className={`num-input${invalidFields.has('c1') ? ' num-input--invalid' : ''}`}
            value={draft.c1}
            onChange={(e) => onObjectiveChange('c1', e.target.value)}
          />
          <span className="var-label">x₁ +</span>
          <input
            type="text"
            inputMode="decimal"
            aria-label="Objective coefficient for x2"
            aria-invalid={invalidFields.has('c2')}
            className={`num-input${invalidFields.has('c2') ? ' num-input--invalid' : ''}`}
            value={draft.c2}
            onChange={(e) => onObjectiveChange('c2', e.target.value)}
          />
          <span className="var-label">x₂</span>
        </div>
      </div>

      <div className="form-section">
        <div className="section-heading">
          <h2>Constraints</h2>
          <button type="button" className="btn-secondary" onClick={onAddConstraint}>
            + Add Constraint
          </button>
        </div>

        {draft.constraints.length === 0 ? (
          <p className="empty-constraints">
            No explicit constraints defined. Only non-negativity (x₁, x₂ ≥ 0) applies.
          </p>
        ) : (
          <div className="constraints-list">
            {draft.constraints.map((c, idx) => {
              const aKey = `c-${c.id}-a`;
              const bKey = `c-${c.id}-b`;
              const rhsKey = `c-${c.id}-rhs`;

              return (
                <div key={c.id} className="equation-row constraint-row">
                  <span className="constraint-index" aria-hidden="true">
                    C{idx + 1}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Constraint ${idx + 1} coefficient for x1`}
                    aria-invalid={invalidFields.has(aKey)}
                    className={`num-input${invalidFields.has(aKey) ? ' num-input--invalid' : ''}`}
                    value={c.a}
                    onChange={(e) => onConstraintChange(c.id, 'a', e.target.value)}
                  />
                  <span className="var-label">x₁ +</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Constraint ${idx + 1} coefficient for x2`}
                    aria-invalid={invalidFields.has(bKey)}
                    className={`num-input${invalidFields.has(bKey) ? ' num-input--invalid' : ''}`}
                    value={c.b}
                    onChange={(e) => onConstraintChange(c.id, 'b', e.target.value)}
                  />
                  <span className="var-label">x₂</span>
                  <select
                    aria-label={`Constraint ${idx + 1} operator`}
                    className="op-select"
                    value={c.operator}
                    onChange={(e) =>
                      onConstraintChange(c.id, 'operator', e.target.value as ConstraintOperator)
                    }
                  >
                    {OPERATORS.map((op) => (
                      <option key={op} value={op}>
                        {op === '<=' ? '≤' : op === '>=' ? '≥' : '='}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Constraint ${idx + 1} right-hand side`}
                    aria-invalid={invalidFields.has(rhsKey)}
                    className={`num-input${invalidFields.has(rhsKey) ? ' num-input--invalid' : ''}`}
                    value={c.rhs}
                    onChange={(e) => onConstraintChange(c.id, 'rhs', e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-icon-remove"
                    onClick={() => onRemoveConstraint(c.id)}
                    aria-label={`Remove constraint ${idx + 1}`}
                    title="Remove constraint"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <p className="non-negativity-note">Implicit non-negativity: x₁ ≥ 0, x₂ ≥ 0</p>
      </div>

      {errorMessage && (
        <div className="validation-alert" role="alert">
          {errorMessage}
        </div>
      )}
    </section>
  );
}
