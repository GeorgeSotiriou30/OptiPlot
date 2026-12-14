import { formatNumber } from '../core/numbers';
import type { SolverResult, SolverStatus } from '../core/types';

interface ResultSummaryProps {
  result: SolverResult;
  isStale: boolean;
}

const STATUS_META: Record<SolverStatus, { label: string; className: string }> = {
  optimal: { label: 'Optimal', className: 'status-badge--optimal' },
  'multiple-optimal': { label: 'Multiple Optimal', className: 'status-badge--multiple' },
  unbounded: { label: 'Unbounded', className: 'status-badge--unbounded' },
  infeasible: { label: 'Infeasible', className: 'status-badge--infeasible' },
};

export function ResultSummary({ result, isStale }: ResultSummaryProps) {
  const statusInfo = STATUS_META[result.status];

  return (
    <section className="card result-summary" aria-label="Solution Summary">
      <div className="result-header">
        <div className="result-title-group">
          <h2>Solution Summary</h2>
          <span className={`status-badge ${statusInfo.className}`}>{statusInfo.label}</span>
          {isStale && <span className="stale-pill">Showing last valid input</span>}
        </div>
        <span className="steps-pill">
          {result.steps.length} {result.steps.length === 1 ? 'tableau' : 'tableaux'}
        </span>
      </div>

      <div className="metrics-grid">
        <div className="metric-box">
          <span className="metric-label">
            Optimal Z ({result.sense === 'max' ? 'Max' : 'Min'})
          </span>
          <strong className="metric-value">
            {result.objectiveValue !== null ? formatNumber(result.objectiveValue) : '—'}
          </strong>
        </div>

        <div className="metric-box">
          <span className="metric-label">Decision Variables</span>
          <strong className="metric-value">
            {result.solution
              ? result.variableNames
                  .map((name, idx) => `${name} = ${formatNumber(result.solution![idx])}`)
                  .join(', ')
              : '—'}
          </strong>
        </div>

        {result.alternativeSolution && (
          <div className="metric-box metric-box--wide">
            <span className="metric-label">Alternative Optimal Point</span>
            <strong className="metric-value">
              {result.variableNames
                .map(
                  (name, idx) => `${name} = ${formatNumber(result.alternativeSolution![idx])}`
                )
                .join(', ')}
            </strong>
          </div>
        )}
      </div>

      <p className="result-description">{result.summary}</p>
    </section>
  );
}
