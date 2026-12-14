import { useState } from 'react';
import { areEqual, formatNumber } from '../core/numbers';
import type {
  ConstraintLine2D,
  Geometry2DResult,
  LPProblem,
  Point2D,
  SolverResult,
} from '../core/types';

interface Plot2DProps {
  problem: LPProblem;
  solverResult: SolverResult;
  geometry: Geometry2DResult;
}

interface PlacedLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

const SVG_W = 640;
const SVG_H = 460;
const PAD_LEFT = 56;
const PAD_RIGHT = 24;
const PAD_TOP = 26;
const PAD_BOTTOM = 46;
const PLOT_W = SVG_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = SVG_H - PAD_TOP - PAD_BOTTOM;

const LINE_COLORS = [
  '#2563eb',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#ea580c',
  '#059669',
];

const STAGGER_POSITIONS = [0.28, 0.52, 0.72, 0.38, 0.62, 0.22];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function generateTicks(maxVal: number): number[] {
  if (maxVal <= 0) return [0];
  const rawStep = maxVal / 6;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;

  let niceStep = magnitude;
  if (normalized > 5) {
    niceStep = 10 * magnitude;
  } else if (normalized > 2) {
    niceStep = 5 * magnitude;
  } else if (normalized > 1) {
    niceStep = 2 * magnitude;
  }

  const ticks: number[] = [];
  for (let v = 0; v <= maxVal + 1e-9; v += niceStep) {
    ticks.push(Number(v.toFixed(6)));
  }
  return ticks;
}

function pointsMatch(a: Point2D | null, b: Point2D | null): boolean {
  if (!a || !b) return false;
  return areEqual(a.x, b.x) && areEqual(a.y, b.y);
}

export function Plot2D({ problem, solverResult, geometry }: Plot2DProps) {
  const [hoveredVertex, setHoveredVertex] = useState<Point2D | null>(null);
  const [hoveredLineId, setHoveredLineId] = useState<string | null>(null);

  const { bounds, feasiblePolygon, vertices, constraintLines, optimalPoint, isoProfitLine } =
    geometry;

  const toSvgX = (x: number): number => PAD_LEFT + (x / bounds.maxX) * PLOT_W;
  const toSvgY = (y: number): number => PAD_TOP + PLOT_H - (y / bounds.maxY) * PLOT_H;

  const xTicks = generateTicks(bounds.maxX);
  const yTicks = generateTicks(bounds.maxY);

  const alternativePoint: Point2D | null =
    solverResult.status === 'multiple-optimal' &&
    solverResult.alternativeSolution &&
    solverResult.alternativeSolution.length === 2
      ? {
          x: solverResult.alternativeSolution[0],
          y: solverResult.alternativeSolution[1],
        }
      : null;

  const alternativeInBounds =
    alternativePoint !== null &&
    alternativePoint.x >= 0 &&
    alternativePoint.x <= bounds.maxX + 1e-9 &&
    alternativePoint.y >= 0 &&
    alternativePoint.y <= bounds.maxY + 1e-9;

  // Compute clamped, non-overlapping label positions for constraint lines
  const placedLabels: PlacedLabel[] = [];
  constraintLines.forEach((line: ConstraintLine2D, idx: number) => {
    const color = LINE_COLORS[idx % LINE_COLORS.length];
    const x1 = toSvgX(line.segment.start.x);
    const y1 = toSvgY(line.segment.start.y);
    const x2 = toSvgX(line.segment.end.x);
    const y2 = toSvgY(line.segment.end.y);

    const t = STAGGER_POSITIONS[idx % STAGGER_POSITIONS.length];
    const mx = x1 + (x2 - x1) * t;
    const my = y1 + (y2 - y1) * t;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    // Perpendicular offset away from the line
    const nx = -dy / len;
    const ny = dx / len;

    const width = Math.max(54, line.label.length * 6.4 + 14);
    const height = 20;
    const minX = PAD_LEFT + width / 2 + 6;
    const maxX = PAD_LEFT + PLOT_W - width / 2 - 6;
    const minY = PAD_TOP + height / 2 + 6;
    const maxY = PAD_TOP + PLOT_H - height / 2 - 6;

    const cx = clamp(mx + nx * 14, minX, maxX);
    let cy = clamp(my + ny * 14, minY, maxY);

    // Avoid overlapping previously placed labels
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const collides = placedLabels.some(
        (prev) =>
          Math.abs(cx - prev.x) < (width + prev.width) / 2 + 4 &&
          Math.abs(cy - prev.y) < height + 4
      );
      if (!collides) break;
      const shift = attempt % 2 === 0 ? 24 : -24;
      cy = clamp(cy + shift, minY, maxY);
    }

    placedLabels.push({
      id: line.constraintId,
      text: line.label,
      x: cx,
      y: cy,
      width,
      height,
      color,
    });
  });

  // Collect interactive vertex list (real vertices + alternative optimal if in bounds & not listed)
  const displayVertices: Point2D[] = [...vertices];
  if (
    optimalPoint &&
    !displayVertices.some((v) => pointsMatch(v, optimalPoint))
  ) {
    displayVertices.push(optimalPoint);
  }
  if (
    alternativePoint &&
    alternativeInBounds &&
    !displayVertices.some((v) => pointsMatch(v, alternativePoint))
  ) {
    displayVertices.push(alternativePoint);
  }

  const polygonPointsAttr = feasiblePolygon
    .map((pt) => `${toSvgX(pt.x).toFixed(2)},${toSvgY(pt.y).toFixed(2)}`)
    .join(' ');

  // Compute clamped hover tooltip geometry
  let tooltip: {
    x: number;
    y: number;
    width: number;
    height: number;
    line1: string;
    line2: string;
  } | null = null;

  if (hoveredVertex) {
    const vx = toSvgX(hoveredVertex.x);
    const vy = toSvgY(hoveredVertex.y);
    const zVal =
      problem.objective[0] * hoveredVertex.x + problem.objective[1] * hoveredVertex.y;
    const isOpt = pointsMatch(hoveredVertex, optimalPoint);
    const isAltOpt = pointsMatch(hoveredVertex, alternativePoint);
    const tag = isOpt ? ' ★ Optimal' : isAltOpt ? ' ★ Alt Optimal' : '';
    const line1 = `(${formatNumber(hoveredVertex.x)}, ${formatNumber(hoveredVertex.y)})${tag}`;
    const line2 = `Z = ${formatNumber(zVal)}`;
    const width = Math.max(132, Math.max(line1.length, line2.length) * 7.2 + 22);
    const height = 44;

    let tx = vx + 12;
    if (tx + width > SVG_W - 8) {
      tx = vx - width - 12;
    }
    let ty = vy - height - 10;
    if (ty < 8) {
      ty = vy + 14;
    }

    tx = clamp(tx, 8, SVG_W - width - 8);
    ty = clamp(ty, 8, SVG_H - height - 8);

    tooltip = { x: tx, y: ty, width, height, line1, line2 };
  }

  const regionBadge = !geometry.isFeasible
    ? null
    : !geometry.isBounded
      ? feasiblePolygon.length === 2
        ? 'Unbounded ray (clipped to view)'
        : 'Unbounded region (clipped to view)'
      : feasiblePolygon.length === 1
        ? 'Single feasible point'
        : feasiblePolygon.length === 2
          ? 'Feasible line segment'
          : null;

  return (
    <section className="card plot-card" aria-label="2D Feasible Region Plot">
      <div className="plot-header">
        <h2>2D Feasible Region</h2>
        {regionBadge && <span className="plot-badge">{regionBadge}</span>}
      </div>

      <div className="plot-wrapper">
        <svg
          className="plot-svg"
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          role="img"
          aria-label="2D coordinate plane displaying LP constraints, feasible region, and optimal vertex"
        >
          <defs>
            <clipPath id="optiplot-inner-clip">
              <rect x={PAD_LEFT} y={PAD_TOP} width={PLOT_W} height={PLOT_H} />
            </clipPath>
            <pattern
              id="optiplot-unbounded-hatch"
              width="10"
              height="10"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="10"
                stroke="#2563eb"
                strokeOpacity="0.22"
                strokeWidth="2"
              />
            </pattern>
          </defs>

          {/* Plot background */}
          <rect
            x={PAD_LEFT}
            y={PAD_TOP}
            width={PLOT_W}
            height={PLOT_H}
            fill="#f8fafc"
            stroke="#cbd5e1"
            strokeWidth="1"
          />

          {/* Gridlines & Axis Ticks */}
          {xTicks.map((tick) => {
            const x = toSvgX(tick);
            return (
              <g key={`xtick-${tick}`}>
                <line
                  x1={x}
                  y1={PAD_TOP}
                  x2={x}
                  y2={PAD_TOP + PLOT_H}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={PAD_TOP + PLOT_H + 18}
                  textAnchor="middle"
                  className="svg-tick"
                >
                  {formatNumber(tick)}
                </text>
              </g>
            );
          })}

          {yTicks.map((tick) => {
            const y = toSvgY(tick);
            return (
              <g key={`ytick-${tick}`}>
                <line
                  x1={PAD_LEFT}
                  y1={y}
                  x2={PAD_LEFT + PLOT_W}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                />
                <text
                  x={PAD_LEFT - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="svg-tick"
                >
                  {formatNumber(tick)}
                </text>
              </g>
            );
          })}

          {/* Clipped geometric layers */}
          <g clipPath="url(#optiplot-inner-clip)">
            {/* Feasible Region */}
            {geometry.isFeasible && feasiblePolygon.length >= 3 && (
              <g>
                <polygon
                  points={polygonPointsAttr}
                  fill="#3b82f6"
                  fillOpacity="0.16"
                  stroke="#2563eb"
                  strokeWidth="1.75"
                />
                {!geometry.isBounded && (
                  <polygon
                    points={polygonPointsAttr}
                    fill="url(#optiplot-unbounded-hatch)"
                    stroke="none"
                  />
                )}
              </g>
            )}

            {/* Degenerate 1D Feasible Segment / Ray */}
            {geometry.isFeasible && feasiblePolygon.length === 2 && (
              <line
                x1={toSvgX(feasiblePolygon[0].x)}
                y1={toSvgY(feasiblePolygon[0].y)}
                x2={toSvgX(feasiblePolygon[1].x)}
                y2={toSvgY(feasiblePolygon[1].y)}
                stroke="#2563eb"
                strokeWidth="5"
                strokeLinecap="round"
                strokeOpacity="0.85"
              />
            )}

            {/* Degenerate Single Feasible Point */}
            {geometry.isFeasible && feasiblePolygon.length === 1 && (
              <circle
                cx={toSvgX(feasiblePolygon[0].x)}
                cy={toSvgY(feasiblePolygon[0].y)}
                r="11"
                fill="#3b82f6"
                fillOpacity="0.22"
                stroke="#2563eb"
                strokeWidth="2"
              />
            )}

            {/* Iso-Profit Line */}
            {isoProfitLine && (
              <line
                x1={toSvgX(isoProfitLine.start.x)}
                y1={toSvgY(isoProfitLine.start.y)}
                x2={toSvgX(isoProfitLine.end.x)}
                y2={toSvgY(isoProfitLine.end.y)}
                stroke="#d97706"
                strokeWidth="2.25"
                strokeDasharray="7 5"
              />
            )}

            {/* Multiple-Optimal Highlighted Edge */}
            {optimalPoint && alternativePoint && (
              <line
                x1={toSvgX(optimalPoint.x)}
                y1={toSvgY(optimalPoint.y)}
                x2={toSvgX(alternativePoint.x)}
                y2={toSvgY(alternativePoint.y)}
                stroke="#16a34a"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeOpacity="0.85"
              />
            )}

            {/* Constraint Lines */}
            {constraintLines.map((line, idx) => {
              const color = LINE_COLORS[idx % LINE_COLORS.length];
              const isHovered = hoveredLineId === line.constraintId;
              const isDimmed = hoveredLineId !== null && !isHovered;

              return (
                <g
                  key={line.constraintId}
                  onMouseEnter={() => setHoveredLineId(line.constraintId)}
                  onMouseLeave={() => setHoveredLineId(null)}
                >
                  <line
                    x1={toSvgX(line.segment.start.x)}
                    y1={toSvgY(line.segment.start.y)}
                    x2={toSvgX(line.segment.end.x)}
                    y2={toSvgY(line.segment.end.y)}
                    stroke={color}
                    strokeWidth={isHovered ? 3.5 : line.isBinding ? 2.4 : 1.75}
                    strokeOpacity={isDimmed ? 0.25 : 0.9}
                  />
                  {/* Invisible wider hit area for smooth hover */}
                  <line
                    x1={toSvgX(line.segment.start.x)}
                    y1={toSvgY(line.segment.start.y)}
                    x2={toSvgX(line.segment.end.x)}
                    y2={toSvgY(line.segment.end.y)}
                    stroke="transparent"
                    strokeWidth="14"
                    style={{ cursor: 'pointer' }}
                  />
                </g>
              );
            })}

            {/* Constraint Line Labels */}
            {placedLabels.map((lbl) => {
              const isHovered = hoveredLineId === lbl.id;
              const isDimmed = hoveredLineId !== null && !isHovered;
              return (
                <g
                  key={`label-${lbl.id}`}
                  opacity={isDimmed ? 0.3 : 1}
                  onMouseEnter={() => setHoveredLineId(lbl.id)}
                  onMouseLeave={() => setHoveredLineId(null)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={lbl.x - lbl.width / 2}
                    y={lbl.y - lbl.height / 2}
                    width={lbl.width}
                    height={lbl.height}
                    rx="5"
                    fill="#ffffff"
                    fillOpacity="0.9"
                    stroke={lbl.color}
                    strokeWidth={isHovered ? 1.5 : 1}
                  />
                  <text
                    x={lbl.x}
                    y={lbl.y + 4}
                    textAnchor="middle"
                    fill={lbl.color}
                    className="svg-line-label"
                  >
                    {lbl.text}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Primary Coordinate Axes */}
          <line
            x1={PAD_LEFT}
            y1={PAD_TOP + PLOT_H}
            x2={PAD_LEFT + PLOT_W}
            y2={PAD_TOP + PLOT_H}
            stroke="#334155"
            strokeWidth="1.75"
          />
          <line
            x1={PAD_LEFT}
            y1={PAD_TOP}
            x2={PAD_LEFT}
            y2={PAD_TOP + PLOT_H}
            stroke="#334155"
            strokeWidth="1.75"
          />

          {/* Axis Labels */}
          <text
            x={PAD_LEFT + PLOT_W / 2}
            y={SVG_H - 10}
            textAnchor="middle"
            className="svg-axis-label"
          >
            {problem.variableNames[0]}
          </text>
          <text
            x={16}
            y={PAD_TOP + PLOT_H / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${PAD_TOP + PLOT_H / 2})`}
            className="svg-axis-label"
          >
            {problem.variableNames[1]}
          </text>

          {/* Infeasible Overlay Banner */}
          {!geometry.isFeasible && (
            <g>
              <rect
                x={PAD_LEFT + PLOT_W / 2 - 130}
                y={PAD_TOP + PLOT_H / 2 - 22}
                width="260"
                height="44"
                rx="8"
                fill="#fef2f2"
                fillOpacity="0.95"
                stroke="#dc2626"
                strokeWidth="1.5"
              />
              <text
                x={PAD_LEFT + PLOT_W / 2}
                y={PAD_TOP + PLOT_H / 2 + 5}
                textAnchor="middle"
                fill="#b91c1c"
                className="svg-infeasible-text"
              >
                Infeasible — No Feasible Region
              </text>
            </g>
          )}

          {/* Interactive Corner Vertices & Optimal Marker */}
          {displayVertices.map((pt, idx) => {
            const cx = toSvgX(pt.x);
            const cy = toSvgY(pt.y);
            const isOpt = pointsMatch(pt, optimalPoint);
            const isAltOpt = pointsMatch(pt, alternativePoint);
            const isHovered = pointsMatch(pt, hoveredVertex);

            return (
              <g
                key={`vertex-${idx}-${pt.x}-${pt.y}`}
                tabIndex={0}
                role="button"
                aria-label={`Vertex (${formatNumber(pt.x)}, ${formatNumber(pt.y)})${isOpt ? ', optimal solution' : ''}`}
                onMouseEnter={() => setHoveredVertex(pt)}
                onMouseLeave={() => setHoveredVertex(null)}
                onFocus={() => setHoveredVertex(pt)}
                onBlur={() => setHoveredVertex(null)}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                {(isOpt || isAltOpt) && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 12 : 10}
                    fill={isOpt ? '#16a34a' : '#2563eb'}
                    fillOpacity="0.22"
                    stroke={isOpt ? '#16a34a' : '#2563eb'}
                    strokeWidth="2"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isOpt ? 6 : isHovered ? 6 : 4.5}
                  fill={isOpt ? '#16a34a' : isAltOpt ? '#2563eb' : '#1e293b'}
                  stroke="#ffffff"
                  strokeWidth="1.75"
                />
                {/* Generous hit target */}
                <circle cx={cx} cy={cy} r="13" fill="transparent" />
              </g>
            );
          })}

          {/* Clamped Hover Tooltip */}
          {tooltip && (
            <g pointerEvents="none">
              <rect
                x={tooltip.x}
                y={tooltip.y}
                width={tooltip.width}
                height={tooltip.height}
                rx="7"
                fill="#0f172a"
                fillOpacity="0.94"
              />
              <text
                x={tooltip.x + 11}
                y={tooltip.y + 18}
                fill="#f8fafc"
                className="svg-tooltip-title"
              >
                {tooltip.line1}
              </text>
              <text
                x={tooltip.x + 11}
                y={tooltip.y + 34}
                fill="#cbd5e1"
                className="svg-tooltip-sub"
              >
                {tooltip.line2}
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Compact Legend */}
      <div className="plot-legend" aria-label="Plot legend">
        <span className="legend-item">
          <span className="legend-swatch legend-swatch--region" />
          Feasible region
        </span>
        <span className="legend-item">
          <span className="legend-swatch legend-swatch--vertex" />
          Corner vertex (hover for Z)
        </span>
        {optimalPoint && (
          <span className="legend-item">
            <span className="legend-swatch legend-swatch--optimal" />
            Optimal ({formatNumber(optimalPoint.x)}, {formatNumber(optimalPoint.y)})
          </span>
        )}
        {isoProfitLine && solverResult.objectiveValue !== null && (
          <span className="legend-item">
            <span className="legend-swatch legend-swatch--isoprofit" />
            Iso-profit (Z = {formatNumber(solverResult.objectiveValue)})
          </span>
        )}
      </div>
    </section>
  );
}
