export type OptimizationSense = 'max' | 'min';

export type ConstraintOperator = '<=' | '>=' | '=';

export type SolverStatus =
  | 'optimal'
  | 'unbounded'
  | 'infeasible'
  | 'multiple-optimal';

export type SimplexPhase = 1 | 2;

export interface Constraint {
  id: string;
  coefficients: number[];
  operator: ConstraintOperator;
  rhs: number;
  label?: string;
}

export interface LPProblem {
  sense: OptimizationSense;
  variableNames: string[];
  objective: number[];
  constraints: Constraint[];
}

export interface PresetProblem {
  id: string;
  name: string;
  description: string;
  expectedStatus: SolverStatus;
  problem: LPProblem;
}

export interface RatioTestEntry {
  rowIndex: number;
  basicVar: string;
  rhs: number;
  pivotColValue: number;
  ratio: number | null;
  isWinner: boolean;
}

export interface PivotInfo {
  row: number;
  col: number;
  value: number;
  enteringVar: string;
  leavingVar: string;
}

export interface TableauStep {
  iteration: number;
  phase: SimplexPhase;
  columnHeaders: string[];
  basis: string[];
  matrix: number[][];
  objectiveRow: number[];
  pivot: PivotInfo | null;
  ratioTest: RatioTestEntry[];
  explanation: string;
}

export interface SolverResult {
  status: SolverStatus;
  sense: OptimizationSense;
  variableNames: string[];
  solution: number[] | null;
  objectiveValue: number | null;
  alternativeSolution?: number[];
  steps: TableauStep[];
  summary: string;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface LineSegment2D {
  start: Point2D;
  end: Point2D;
}

export interface ConstraintLine2D {
  constraintId: string;
  label: string;
  segment: LineSegment2D;
  isBinding?: boolean;
}

export interface ViewBounds2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface Geometry2DResult {
  isFeasible: boolean;
  isBounded: boolean;
  vertices: Point2D[];
  feasiblePolygon: Point2D[];
  constraintLines: ConstraintLine2D[];
  optimalPoint: Point2D | null;
  isoProfitLine: LineSegment2D | null;
  bounds: ViewBounds2D;
}
