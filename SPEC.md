# OptiPlot — Project Specification

## Overview
OptiPlot is a client-side web application for solving and visualizing Linear Programming (LP) problems. Users define an objective function and linear constraints, explore the 2D feasible region interactively, and step through each Simplex tableau iteration.

## Tech Stack
- **Framework:** React + TypeScript (strict mode) via Vite
- **Testing:** Vitest (unit tests for math & geometry engine)
- **Styling:** Clean responsive CSS (or Tailwind CSS)
- **Visualization:** Interactive SVG (2D coordinate plane, constraint lines, feasible polygon, optimal vertex)
- **Deployment:** Static build hosted on GitHub Pages

## MVP Features

### 1. Problem Input & Presets
- Select optimization type: **Maximize** or **Minimize**.
- Input objective function coefficients (`Z = c1*x1 + c2*x2`, extensible to `n` variables in the solver core).
- Add, edit, and remove linear constraints supporting `<=`, `>=`, and `=` operators, with implicit non-negativity (`x_i >= 0`).
- Include 4 built-in presets:
  1. Standard bounded maximization
  2. Minimization with `>=` constraints
  3. Unbounded problem
  4. Infeasible problem

### 2. Core Math Engine (`src/core/`)
Pure TypeScript modules with zero React or DOM dependencies:
- **Simplex Solver:** Supports standard and Two-Phase Simplex, recording every iteration (tableau matrix, basis variables, entering variable, leaving variable, pivot coordinates, minimum ratio test).
- **Status Detection:** Accurately classifies `optimal`, `unbounded`, `infeasible`, and `multiple-optimal` solutions.
- **2D Geometry Engine:** Computes constraint intersections, filters feasible points, orders vertices clockwise/counter-clockwise to form the feasible polygon, and highlights the optimal vertex and iso-profit line.

### 3. Interactive Visualization & Stepper (`src/components/`)
- Split-screen desktop layout (stacks cleanly on smaller screens).
- **2D Plot:** Renders axes, labeled constraint lines, shaded feasible region, corner points with coordinates, and the optimal solution marker.
- **Simplex Stepper:** Controls for First / Previous / Next / Last iteration, highlighting the pivot row, pivot column, and pivot element with a brief plain-language explanation of each pivot.
- **Export:** Copy or download the final solution and step-by-step tableaux as Markdown or JSON.

## Non-Goals (Out of Scope for MVP)
- No backend server, database, or user accounts.
- No 3D plotting or Integer Linear Programming (Branch & Bound).
- No symbolic algebra / LaTeX parser for arbitrary free-text equations.

## Acceptance Criteria
- All unit tests in `src/core/` pass via `npm test`.
- `npm run build` succeeds with zero TypeScript or bundler errors.
- All 4 presets solve accurately and render cleanly in the browser without console errors.