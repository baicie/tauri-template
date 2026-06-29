import {
  closeWindow,
  minimizeWindow,
  toggleMaximizeWindow,
} from '../../lib/platform/window';

export function WindowControls() {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        className="rounded px-2 py-1 text-xs hover:bg-muted"
        aria-label="Minimize window"
        onClick={() => minimizeWindow()}
      >
        —
      </button>

      <button
        type="button"
        className="rounded px-2 py-1 text-xs hover:bg-muted"
        aria-label="Toggle maximize window"
        onClick={() => toggleMaximizeWindow()}
      >
        □
      </button>

      <button
        type="button"
        className="rounded px-2 py-1 text-xs hover:bg-destructive hover:text-destructive-foreground"
        aria-label="Close window"
        onClick={() => closeWindow()}
      >
        ×
      </button>
    </div>
  );
}