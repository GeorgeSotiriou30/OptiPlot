import { formatLinearExpression } from './geometry2d';
import { formatNumber } from './numbers';
import type { LPProblem, SolverResult, SolverStatus, TableauStep } from './types';

export interface ExportPayload {
  exportedAt: string;
  problem: LPProblem;
  result: SolverResult;
}

function formatStatusLabel(status: SolverStatus): string {
  switch (status) {
    case 'optimal':
      return 'Optimal';
    case 'multiple-optimal':
      return 'Multiple Optimal Solutions';
    case 'unbounded':
      return 'Unbounded';
    case 'infeasible':
      return 'Infeasible';
  }
}

function formatPointAssignments(variableNames: readonly string[], values: readonly number[]): string {
  return variableNames
    .map((name, idx) => `${name} = ${formatNumber(values[idx])}`)
    .join(', ');
}

function formatTableauMarkdown(step: TableauStep): string {
  const headers = ['Basis', ...step.columnHeaders, 'RHS'];
  const headerLine = `| ${headers.join(' | ')} |`;
  const separatorLine = `| ${headers.map(() => '---').join(' | ')} |`;

  const bodyLines = step.matrix.map((row, rowIndex) => {
    const basisVar = step.basis[rowIndex] ?? '-';
    const cells = row.map((v) => formatNumber(v));
    return `| ${basisVar} | ${cells.join(' | ')} |`;
  });

  const objLabel = step.phase === 1 ? 'W' : 'Z';
  const objCells = step.objectiveRow.map((v) => formatNumber(v));
  const objLine = `| **${objLabel}** | ${objCells.join(' | ')} |`;

  return [headerLine, separatorLine, ...bodyLines, objLine].join('\n');
}

export function exportToMarkdown(problem: LPProblem, result: SolverResult): string {
  const senseLabel = problem.sense === 'max' ? 'Maximize' : 'Minimize';
  const objectiveExpr = formatLinearExpression(problem.objective, problem.variableNames);

  const lines: string[] = [
    '# OptiPlot — Linear Programming Solution',
    '',
    '## Problem Formulation',
    '',
    `- **Objective:** ${senseLabel} Z = ${objectiveExpr}`,
    '- **Constraints:**',
  ];

  if (problem.constraints.length === 0) {
    lines.push('  - *(none)*');
  } else {
    for (const c of problem.constraints) {
      const lhs = formatLinearExpression(c.coefficients, problem.variableNames);
      lines.push(`  - ${lhs} ${c.operator} ${formatNumber(c.rhs)}`);
    }
  }

  lines.push(`  - ${problem.variableNames.join(', ')} >= 0`);
  lines.push('');
  lines.push('## Solution Summary');
  lines.push('');
  lines.push(`- **Status:** ${formatStatusLabel(result.status)}`);
  lines.push(`- **Summary:** ${result.summary}`);

  if (result.objectiveValue !== null && result.solution !== null) {
    lines.push(`- **Optimal Value:** Z = ${formatNumber(result.objectiveValue)}`);
    lines.push(
      `- **Optimal Point:** ${formatPointAssignments(result.variableNames, result.solution)}`
    );
  }

  if (result.alternativeSolution) {
    lines.push(
      `- **Alternative Optimal Point:** ${formatPointAssignments(
        result.variableNames,
        result.alternativeSolution
      )}`
    );
  }

  lines.push('');
  lines.push('## Simplex Steps');

  for (const step of result.steps) {
    lines.push('');
    lines.push(`### Phase ${step.phase} — Iteration ${step.iteration}`);
    lines.push('');
    lines.push(formatTableauMarkdown(step));
    lines.push('');

    if (step.pivot) {
      lines.push(
        `**Pivot:** Entering \`${step.pivot.enteringVar}\`, Leaving \`${step.pivot.leavingVar}\`, ` +
          `Element = \`${formatNumber(step.pivot.value)}\` (Row ${step.pivot.row + 1}, Column ${step.pivot.col + 1})`
      );
      lines.push('');
    }

    lines.push(`> ${step.explanation}`);
  }

  return lines.join('\n');
}

export function exportToJson(
  problem: LPProblem,
  result: SolverResult,
  exportedAt = new Date().toISOString()
): string {
  const payload: ExportPayload = {
    exportedAt,
    problem,
    result,
  };
  return JSON.stringify(payload, null, 2);
}
