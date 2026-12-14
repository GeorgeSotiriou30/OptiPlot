# OptiPlot

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-2563eb?style=for-the-badge)](https://georgesotiriou30.github.io/OptiPlot/)
[![Deploy to GitHub Pages](https://github.com/GeorgeSotiriou30/OptiPlot/actions/workflows/deploy.yml/badge.svg)](https://github.com/GeorgeSotiriou30/OptiPlot/actions/workflows/deploy.yml)

**OptiPlot** is a client-side web application for solving and visualizing Linear Programming (LP) problems. Define an objective function and linear constraints, inspect the 2D feasible region interactively, step through every Standard / Two-Phase Simplex tableau, and export the solution as Markdown or JSON.

🔗 **Live Demo:** [https://georgesotiriou30.github.io/OptiPlot/](https://georgesotiriou30.github.io/OptiPlot/)

![OptiPlot — 2D Feasible Region and Simplex Stepper](./docs/screenshot.png)

## Implemented Features

- **Problem Input & Built-in Presets**
  - Toggle between **Maximize** and **Minimize** objectives (`Z = c1*x1 + c2*x2`, extensible to `n` variables in the solver core).
  - Add, edit, and remove linear constraints with `<=`, `>=`, and `=` operators (with implicit non-negativity `x1, x2 >= 0`) and live inline input validation.
  - Four built-in presets:
    1. **Bounded Maximization** (`Z = 36` at `(2, 6)`)
    2. **Minimization (`>=` Constraints)** via Two-Phase Simplex (`Z = 14` at `(4, 2)`)
    3. **Unbounded Region**
    4. **Infeasible Problem**
- **Two-Phase Simplex Solver Engine (`src/core/simplex.ts`)**
  - Pure TypeScript with zero React or DOM dependencies, using a shared `EPSILON = 1e-9` tolerance.
  - Handles standard and Two-Phase Simplex, negative RHS normalization, `<=` / `>=` / `=` constraints, anti-cycling (Bland's rule fallback + `MAX_ITERATIONS` guard), and accurate status classification (`optimal`, `multiple-optimal`, `unbounded`, `infeasible`).
  - Records every iteration (tableau matrix, basis, entering/leaving variables, pivot coordinates, minimum ratio test, and plain-language explanation).
- **2D Geometry Engine & Interactive SVG Plot (`src/core/geometry2d.ts`, `src/components/Plot2D.tsx`)**
  - Computes finite LP corner vertices in counter-clockwise order, clips unbounded regions to the viewport, and handles degenerate regions (single point, 1D line segment, unbounded ray) as well as infeasible problems.
  - Renders labeled constraint lines, shaded feasible region (with diagonal hatch overlay for unbounded regions), iso-profit line, optimal and alternative-optimal markers, and hover/focus tooltips with coordinates and `Z` values.
- **Simplex Tableau Stepper (`src/components/SimplexStepper.tsx`)**
  - Navigate through iterations with **First / Prev / Next / Last** controls.
  - Highlights pivot column, pivot row, pivot element, and minimum ratio test winner alongside each step's explanation.
- **Markdown & JSON Export (`src/core/export.ts`, `src/components/ExportControls.tsx`)**
  - Copy to clipboard or download the complete LP formulation, solution summary, and step-by-step Simplex tableaux in `.md` or `.json` format.

## Tech Stack

- **UI:** React 19 + TypeScript (strict mode) via Vite 6
- **Styling:** Plain responsive CSS with CSS custom properties (no external CSS frameworks)
- **Visualization:** Interactive SVG
- **Testing:** Vitest (44 unit tests covering `src/core/`)

## Project Structure

```text
src/
├── core/                  # Pure TypeScript math, geometry & export modules (no React/DOM imports)
│   ├── types.ts           # Shared LP, tableau, solver, and 2D geometry interfaces
│   ├── numbers.ts         # EPSILON = 1e-9 comparisons, zero sanitization, number formatting
│   ├── presets.ts         # 4 built-in LP presets
│   ├── simplex.ts         # Standard & Two-Phase Simplex solver with iteration recording
│   ├── geometry2d.ts      # 2D intersections, CCW feasible polygon, clipping, iso-profit line
│   ├── export.ts          # Markdown & JSON export formatters
│   └── __tests__/         # Vitest unit tests
├── components/            # Modular, typed React components
│   ├── ProblemForm.tsx
│   ├── ResultSummary.tsx
│   ├── Plot2D.tsx
│   ├── SimplexStepper.tsx
│   └── ExportControls.tsx
├── styles/
│   └── global.css
├── App.tsx
└── main.tsx
```

## Getting Started

### Prerequisites
- Node.js (LTS) and npm

### Install & Run Locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173/`).

### Run Unit Tests

```bash
npm test
```

### Build for Production

```bash
npm run build
```

## Deploying to GitHub Pages

`vite.config.ts` is configured with `base: './'`, so the static output in `dist/` can be deployed directly to GitHub Pages (for example via GitHub Actions or publishing the `dist/` directory to a `gh-pages` branch).
