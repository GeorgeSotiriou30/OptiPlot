import { formatNumber } from '../core/numbers';
import type { TableauStep } from '../core/types';

interface SimplexStepperProps {
  steps: readonly TableauStep[];
  currentIndex: number;
  onChangeIndex: (index: number) => void;
}

export function SimplexStepper({
  steps,
  currentIndex,
  onChangeIndex,
}: SimplexStepperProps) {
  if (steps.length === 0) {
    return (
      <section className="card stepper-card" aria-label="Simplex Tableau Stepper">
        <div className="stepper-header">
          <h2>Simplex Tableau Stepper</h2>
        </div>
        <p className="empty-stepper">No Simplex iterations are available for this problem.</p>
      </section>
    );
  }

  const safeIndex = Math.max(0, Math.min(currentIndex, steps.length - 1));
  const step = steps[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === steps.length - 1;
  const hasRatioColumn = step.ratioTest.length > 0;
  const numCols = step.columnHeaders.length;
  const objLabel = step.phase === 1 ? 'W' : 'Z';

  return (
    <section className="card stepper-card" aria-label="Simplex Tableau Stepper">
      <div className="stepper-header">
        <div className="stepper-title-group">
          <h2>Simplex Tableau Stepper</h2>
          <span
            className={`phase-badge ${
              step.phase === 1 ? 'phase-badge--phase1' : 'phase-badge--phase2'
            }`}
          >
            {step.phase === 1 ? 'Phase 1 · Auxiliary W' : 'Phase 2 · Objective Z'}
          </span>
          <span className="steps-pill">
            Step {safeIndex + 1} / {steps.length}
          </span>
        </div>

        <div className="stepper-controls" role="group" aria-label="Tableau navigation">
          <button
            type="button"
            className="step-btn"
            onClick={() => onChangeIndex(0)}
            disabled={isFirst}
            aria-label="First iteration"
          >
            ⏮ First
          </button>
          <button
            type="button"
            className="step-btn"
            onClick={() => onChangeIndex(safeIndex - 1)}
            disabled={isFirst}
            aria-label="Previous iteration"
          >
            ◀ Prev
          </button>
          <button
            type="button"
            className="step-btn"
            onClick={() => onChangeIndex(safeIndex + 1)}
            disabled={isLast}
            aria-label="Next iteration"
          >
            Next ▶
          </button>
          <button
            type="button"
            className="step-btn"
            onClick={() => onChangeIndex(steps.length - 1)}
            disabled={isLast}
            aria-label="Last iteration"
          >
            Last ⏭
          </button>
        </div>
      </div>

      {step.pivot && (
        <div className="pivot-meta" aria-label="Pivot details">
          <span className="pivot-pill pivot-pill--entering">
            Entering: <strong>{step.pivot.enteringVar}</strong>
          </span>
          <span className="pivot-pill pivot-pill--leaving">
            Leaving: <strong>{step.pivot.leavingVar}</strong>
          </span>
          <span className="pivot-pill pivot-pill--element">
            Pivot: <strong>{formatNumber(step.pivot.value)}</strong> (R{step.pivot.row + 1}, C
            {step.pivot.col + 1})
          </span>
        </div>
      )}

      <div className="tableau-scroll">
        <table className="tableau-table">
          <thead>
            <tr>
              <th scope="col" className="tableau-basis-col">
                Basis
              </th>
              {step.columnHeaders.map((header, colIdx) => {
                const isPivotCol = step.pivot?.col === colIdx;
                return (
                  <th
                    key={header}
                    scope="col"
                    className={isPivotCol ? 'tableau-pivot-col-header' : undefined}
                  >
                    {header}
                  </th>
                );
              })}
              <th scope="col" className="tableau-rhs-header">
                RHS
              </th>
              {hasRatioColumn && (
                <th scope="col" className="tableau-ratio-header">
                  Ratio
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {step.matrix.map((row, rowIdx) => {
              const isPivotRow = step.pivot?.row === rowIdx;
              const ratioEntry = hasRatioColumn ? step.ratioTest[rowIdx] : undefined;

              return (
                <tr
                  key={`row-${rowIdx}-${step.basis[rowIdx] ?? rowIdx}`}
                  className={isPivotRow ? 'tableau-pivot-row' : undefined}
                >
                  <th scope="row" className="tableau-basis-cell">
                    {step.basis[rowIdx] ?? '—'}
                  </th>
                  {row.slice(0, numCols).map((val, colIdx) => {
                    const isPivotCol = step.pivot?.col === colIdx;
                    const isPivotCell = isPivotRow && isPivotCol;
                    const cellClass = isPivotCell
                      ? 'tableau-pivot-cell'
                      : isPivotCol
                        ? 'tableau-pivot-col'
                        : undefined;

                    return (
                      <td key={`cell-${rowIdx}-${colIdx}`} className={cellClass}>
                        {formatNumber(val)}
                      </td>
                    );
                  })}
                  <td className="tableau-rhs-cell">{formatNumber(row[numCols])}</td>
                  {hasRatioColumn && (
                    <td
                      className={
                        ratioEntry?.isWinner
                          ? 'tableau-ratio-cell tableau-ratio-winner'
                          : 'tableau-ratio-cell tableau-ratio-muted'
                      }
                    >
                      {ratioEntry && ratioEntry.ratio !== null
                        ? formatNumber(ratioEntry.ratio)
                        : '—'}
                    </td>
                  )}
                </tr>
              );
            })}

            <tr className="tableau-obj-row">
              <th scope="row" className="tableau-basis-cell">
                {objLabel}
              </th>
              {step.objectiveRow.slice(0, numCols).map((val, colIdx) => {
                const isPivotCol = step.pivot?.col === colIdx;
                return (
                  <td
                    key={`obj-${colIdx}`}
                    className={isPivotCol ? 'tableau-pivot-col' : undefined}
                  >
                    {formatNumber(val)}
                  </td>
                );
              })}
              <td className="tableau-rhs-cell">{formatNumber(step.objectiveRow[numCols])}</td>
              {hasRatioColumn && <td className="tableau-ratio-cell tableau-ratio-muted">—</td>}
            </tr>
          </tbody>
        </table>
      </div>

      <p className="stepper-explanation">{step.explanation}</p>
    </section>
  );
}
