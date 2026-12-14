import type { LPProblem, PresetProblem } from './types';

export const PRESETS: readonly PresetProblem[] = [
  {
    id: 'bounded-max',
    name: 'Bounded Maximization',
    description: 'Classic bounded LP with a unique optimal vertex at (2, 6), Z = 36.',
    expectedStatus: 'optimal',
    problem: {
      sense: 'max',
      variableNames: ['x1', 'x2'],
      objective: [3, 5],
      constraints: [
        { id: 'c1', coefficients: [1, 0], operator: '<=', rhs: 4, label: 'x1 <= 4' },
        { id: 'c2', coefficients: [0, 2], operator: '<=', rhs: 12, label: '2x2 <= 12' },
        { id: 'c3', coefficients: [3, 2], operator: '<=', rhs: 18, label: '3x1 + 2x2 <= 18' },
      ],
    },
  },
  {
    id: 'min-ge',
    name: 'Minimization (>= Constraints)',
    description: 'Two-Phase Simplex minimization with >= constraints, optimal at (4, 2), Z = 14.',
    expectedStatus: 'optimal',
    problem: {
      sense: 'min',
      variableNames: ['x1', 'x2'],
      objective: [2, 3],
      constraints: [
        { id: 'c1', coefficients: [2, 1], operator: '>=', rhs: 8, label: '2x1 + x2 >= 8' },
        { id: 'c2', coefficients: [1, 1], operator: '>=', rhs: 6, label: 'x1 + x2 >= 6' },
        { id: 'c3', coefficients: [1, 3], operator: '>=', rhs: 10, label: 'x1 + 3x2 >= 10' },
      ],
    },
  },
  {
    id: 'unbounded',
    name: 'Unbounded Region',
    description: 'Feasible region extends infinitely in the direction of increasing Z.',
    expectedStatus: 'unbounded',
    problem: {
      sense: 'max',
      variableNames: ['x1', 'x2'],
      objective: [2, 1],
      constraints: [
        { id: 'c1', coefficients: [1, -2], operator: '<=', rhs: 2, label: 'x1 - 2x2 <= 2' },
        { id: 'c2', coefficients: [-1, 1], operator: '<=', rhs: 3, label: '-x1 + x2 <= 3' },
      ],
    },
  },
  {
    id: 'infeasible',
    name: 'Infeasible Problem',
    description: 'Contradictory constraints leave an empty feasible region.',
    expectedStatus: 'infeasible',
    problem: {
      sense: 'max',
      variableNames: ['x1', 'x2'],
      objective: [3, 2],
      constraints: [
        { id: 'c1', coefficients: [1, 1], operator: '<=', rhs: 4, label: 'x1 + x2 <= 4' },
        { id: 'c2', coefficients: [1, 1], operator: '>=', rhs: 7, label: 'x1 + x2 >= 7' },
      ],
    },
  },
];

export function cloneProblem(problem: LPProblem): LPProblem {
  return {
    sense: problem.sense,
    variableNames: [...problem.variableNames],
    objective: [...problem.objective],
    constraints: problem.constraints.map((c) => ({
      ...c,
      coefficients: [...c.coefficients],
    })),
  };
}

export function getPresetById(id: string): PresetProblem | undefined {
  return PRESETS.find((preset) => preset.id === id);
}
