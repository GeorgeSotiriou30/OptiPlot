import { useEffect, useRef, useState } from 'react';
import { exportToJson, exportToMarkdown } from '../core/export';
import type { LPProblem, SolverResult } from '../core/types';

interface ExportControlsProps {
  problem: LPProblem;
  result: SolverResult;
}

const FEEDBACK_DURATION_MS = 2200;

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to textarea fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function ExportControls({ problem, result }: ExportControlsProps) {
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  function showFeedback(text: string, isError = false): void {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    setFeedback({ text, isError });
    timerRef.current = window.setTimeout(() => {
      setFeedback(null);
      timerRef.current = null;
    }, FEEDBACK_DURATION_MS);
  }

  async function handleCopyMarkdown(): Promise<void> {
    const markdown = exportToMarkdown(problem, result);
    const copied = await copyTextWithFallback(markdown);
    if (copied) {
      showFeedback('Copied Markdown to clipboard.');
    } else {
      showFeedback('Could not copy to clipboard. Use Download .md instead.', true);
    }
  }

  function handleDownloadMarkdown(): void {
    const markdown = exportToMarkdown(problem, result);
    triggerDownload(markdown, 'optiplot-solution.md', 'text/markdown;charset=utf-8');
    showFeedback('Downloaded optiplot-solution.md.');
  }

  async function handleCopyJson(): Promise<void> {
    const json = exportToJson(problem, result);
    const copied = await copyTextWithFallback(json);
    if (copied) {
      showFeedback('Copied JSON to clipboard.');
    } else {
      showFeedback('Could not copy to clipboard. Use Download .json instead.', true);
    }
  }

  function handleDownloadJson(): void {
    const json = exportToJson(problem, result);
    triggerDownload(json, 'optiplot-solution.json', 'application/json;charset=utf-8');
    showFeedback('Downloaded optiplot-solution.json.');
  }

  return (
    <section className="card export-card" aria-label="Export Solution and Tableaux">
      <div className="export-header">
        <div>
          <h2>Export Solution &amp; Tableaux</h2>
          <p className="export-subtitle">
            Copy or download the LP model, optimal result, and step-by-step Simplex iterations.
          </p>
        </div>

        <div className="export-actions" role="group" aria-label="Export actions">
          <button
            type="button"
            className="btn-export"
            onClick={() => {
              void handleCopyMarkdown();
            }}
          >
            Copy Markdown
          </button>
          <button type="button" className="btn-export" onClick={handleDownloadMarkdown}>
            Download .md
          </button>
          <button
            type="button"
            className="btn-export"
            onClick={() => {
              void handleCopyJson();
            }}
          >
            Copy JSON
          </button>
          <button type="button" className="btn-export" onClick={handleDownloadJson}>
            Download .json
          </button>
        </div>
      </div>

      {feedback && (
        <p
          className={`export-feedback${feedback.isError ? ' export-feedback--error' : ''}`}
          role="status"
          aria-live="polite"
        >
          {feedback.text}
        </p>
      )}
    </section>
  );
}
