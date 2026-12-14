import { PRESETS } from './core/presets';

export function App() {
  return (
    <main className="app-shell">
      <header className="app-header">
        <h1>OptiPlot</h1>
        <p>Linear Programming Solver &amp; 2D Visualizer</p>
      </header>
      <section className="card">
        <h2>Built-in Presets Ready ({PRESETS.length})</h2>
        <ul>
          {PRESETS.map((preset) => (
            <li key={preset.id}>
              <strong>{preset.name}</strong> — {preset.description}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

export default App;
