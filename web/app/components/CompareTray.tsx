"use client";

// CompareTray — a small floating bar (bottom-left of the globe) listing the ZIPs
// picked for comparison, with the button that opens <CompareView />.

import { clearCompare, COMPARE_MAX, removeFromCompare } from "../lib/useCompare";
import Icon from "./Icon";

export default function CompareTray({ zips, onOpen }: { zips: string[]; onOpen: () => void }) {
  if (zips.length === 0) return null;
  const need = 2 - zips.length;

  return (
    <div className="cmpt" role="region" aria-label="Compare list">
      <style>{TRAY_CSS}</style>
      <div className="cmpt-chips">
        {zips.map((z) => (
          <span key={z} className="cmpt-chip">
            {z}
            <button type="button" onClick={() => removeFromCompare(z)} aria-label={`Remove ${z} from compare`}>
              <Icon name="x" size={11} />
            </button>
          </span>
        ))}
        {Array.from({ length: COMPARE_MAX - zips.length }, (_, i) => (
          <span key={`empty-${i}`} className="cmpt-chip cmpt-chip--empty" aria-hidden="true">+</span>
        ))}
      </div>
      <button
        type="button"
        className="niq-btn niq-btn--sm cmpt-go"
        onClick={onOpen}
        disabled={need > 0}
        title={need > 0 ? "Add one more ZIP to compare" : undefined}
      >
        <Icon name="compare" size={14} />
        {need > 0 ? "Add 1 more" : `Compare ${zips.length}`}
      </button>
      <button type="button" className="cmpt-clear" onClick={clearCompare} aria-label="Clear compare list">
        Clear
      </button>
    </div>
  );
}

const TRAY_CSS = `
.cmpt {
  position: fixed; z-index: 29; left: 20px; bottom: 20px;
  display: flex; align-items: center; gap: 10px;
  padding: 8px 10px 8px 12px;
  background: rgba(10,18,32,0.92); backdrop-filter: blur(12px);
  border: 1px solid var(--border-strong); border-radius: 999px;
  box-shadow: var(--shadow-lg); color: var(--ink);
  animation: cmptIn 0.3s cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes cmptIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .cmpt { animation: none; } }
/* On phones the ZIP panel is a bottom sheet, so the tray moves up under the nav. */
@media (max-width: 720px) { .cmpt { bottom: auto; top: 120px; left: 8px; } }
.cmpt-chips { display: flex; gap: 6px; }
.cmpt-chip {
  display: inline-flex; align-items: center; gap: 4px;
  height: 28px; padding: 0 6px 0 10px; border-radius: 999px;
  background: var(--surface); border: 1px solid var(--border);
  font-size: 12.5px; font-weight: 700; font-variant-numeric: tabular-nums;
}
.cmpt-chip button {
  width: 18px; height: 18px; display: grid; place-items: center; border-radius: 50%;
  background: transparent; border: 0; color: var(--ink-muted); cursor: pointer;
}
.cmpt-chip button:hover { color: var(--ink); background: var(--accent-soft); }
.cmpt-chip--empty {
  width: 28px; padding: 0; justify-content: center;
  border-style: dashed; color: var(--ink-faint); font-weight: 500; background: transparent;
}
.cmpt-go { display: inline-flex; align-items: center; gap: 6px; }
.cmpt-clear {
  background: none; border: 0; padding: 4px 6px; font: inherit; font-size: 12px;
  color: var(--ink-muted); cursor: pointer;
}
.cmpt-clear:hover { color: var(--ink); }
`;
