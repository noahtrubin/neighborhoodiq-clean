"use client";

// CompareView — up to three ZIPs side by side, floated over the landing globe.
// One overlaid price chart (dollars, or growth indexed to a shared start year so
// a $1.2M and a $250K ZIP are readable on one axis) and a row-by-row stat table
// built from the same helpers as the single-ZIP panel, so the numbers match.

import { useEffect, useState, type ReactNode } from "react";
import type { SeriesBundle, ZipData } from "../lib/types";
import { removeFromCompare } from "../lib/useCompare";
import {
  changeColor,
  fiveYrChange,
  fmtMoney,
  fmtMonth,
  fmtPct,
  getColor,
} from "../lib/zip-format";
import Icon from "./Icon";

// One line color per compare slot. Deliberately NOT the green/amber/grey score
// tiers, which already mean something in this app.
const SLOT = ["var(--cmp-1)", "var(--cmp-2)", "var(--cmp-3)"];

type Item = { data: ZipData; series: SeriesBundle | null };
type Settled = { key: string; items: Item[]; error: string | null };
type Mode = "value" | "growth";

function CompareChart({ items, mode }: { items: Item[]; mode: Mode }) {
  const withSeries = items.filter((it) => it.series && it.series.zip.some((v) => v != null));
  if (withSeries.length === 0) return <div className="cmp-note">No price history for these ZIPs.</div>;

  const { years, national } = withSeries[0].series!;
  const lines = withSeries.map((it) => ({ zip: it.data.zip, slot: items.indexOf(it), values: it.series!.zip }));

  // Growth mode indexes every line to the first year all ZIPs have a value.
  let base = years.findIndex((_, i) => lines.every((l) => l.values[i] != null));
  if (base < 0) base = 0;
  const shape = (arr: (number | null)[]): (number | null)[] =>
    mode === "value"
      ? arr
      : arr.map((v, i) => (i < base || v == null || arr[base] == null || arr[base] === 0 ? null : (v / arr[base]! - 1) * 100));

  const shaped = lines.map((l) => ({ ...l, values: shape(l.values) }));
  const nat = shape(national);

  const W = 760, H = 260, padL = 58, padR = 20, padT = 16, padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const all = [...shaped.flatMap((l) => l.values), ...nat].filter((v): v is number => v != null);
  if (all.length < 2) return null;
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  const pad = (hi - lo) * 0.1 || Math.abs(hi) * 0.1 || 1;
  lo = mode === "value" ? Math.max(0, lo - pad) : lo - pad;
  hi += pad;

  const X = (i: number) => padL + (years.length <= 1 ? 0 : (i / (years.length - 1)) * plotW);
  const Y = (v: number) => padT + (1 - (v - lo) / (hi - lo || 1)) * plotH;
  const path = (arr: (number | null)[]) => {
    let d = "";
    let pen = false;
    arr.forEach((v, i) => {
      if (v == null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)} `;
      pen = true;
    });
    return d.trim();
  };
  const fmtY = (v: number) => (mode === "value" ? fmtMoney(Math.round(v)) : `${v > 0 ? "+" : ""}${Math.round(v)}%`);

  const grid = Array.from({ length: 4 }, (_, k) => lo + (k / 3) * (hi - lo));
  const start = mode === "growth" ? base : Math.max(0, Math.min(...lines.map((l) => l.values.findIndex((v) => v != null)).filter((i) => i >= 0)));
  const xTicks = Array.from(new Set([start, Math.round((start + years.length - 1) / 2), years.length - 1]));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", height: "auto" }} role="img" aria-label={mode === "value" ? "Home values compared" : "Home value growth compared"}>
      {grid.map((v, k) => (
        <g key={k}>
          <line x1={padL} y1={Y(v)} x2={W - padR} y2={Y(v)} style={{ stroke: "var(--border)" }} strokeWidth="1" />
          <text x={padL - 8} y={Y(v) + 3.5} textAnchor="end" style={{ fill: "var(--ink-faint)", fontFamily: "var(--mono)" }} fontSize="10">{fmtY(v)}</text>
        </g>
      ))}
      {mode === "growth" && lo < 0 && hi > 0 && (
        <line x1={padL} y1={Y(0)} x2={W - padR} y2={Y(0)} style={{ stroke: "var(--border-strong)" }} strokeWidth="1" />
      )}
      {xTicks.map((i) => (
        <text key={i} x={X(i)} y={H - 10} textAnchor="middle" style={{ fill: "var(--ink-faint)", fontFamily: "var(--mono)" }} fontSize="10">{years[i]}</text>
      ))}
      <path d={path(nat)} fill="none" style={{ stroke: "var(--ink-faint)" }} strokeWidth="1.4" strokeDasharray="4 4" opacity="0.7" />
      {shaped.map((l) => {
        const lastIdx = l.values.reduce<number>((acc, v, i) => (v != null ? i : acc), -1);
        return (
          <g key={l.zip}>
            <path d={path(l.values)} fill="none" style={{ stroke: SLOT[l.slot] }} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            {lastIdx >= 0 && (
              <circle cx={X(lastIdx)} cy={Y(l.values[lastIdx]!)} r="3.5" style={{ fill: SLOT[l.slot], stroke: "var(--surface)" }} strokeWidth="2" />
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default function CompareView({
  zips,
  onSelectZip,
  onClose,
}: {
  zips: string[];
  onSelectZip: (zip: string) => void;
  onClose: () => void;
}) {
  const key = zips.join(",");
  const [settled, setSettled] = useState<Settled | null>(null);
  const [mode, setMode] = useState<Mode>("value");

  // Same stale-response guard as ZipAnalysisPanel: results are tagged with the
  // list they answer, so removing a ZIP mid-flight can't paint an old table.
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    fetch(`/api/predict?zips=${encodeURIComponent(key)}&series=1`)
      .then(async (r): Promise<Settled> => {
        if (!r.ok) throw new Error("bad status");
        const j = (await r.json()) as { results: ZipData[]; series?: Record<string, SeriesBundle | null> };
        const byZip = new Map(j.results.map((d) => [d.zip, d]));
        // Keep the user's order (it decides each ZIP's line color).
        const items = key
          .split(",")
          .map((z) => byZip.get(z))
          .filter((d): d is ZipData => Boolean(d))
          .map((d) => ({ data: d, series: j.series?.[d.zip] ?? null }));
        return { key, items, error: null };
      })
      .catch((): Settled => ({ key, items: [], error: "Couldn't load these ZIPs. Try again." }))
      .then((next) => {
        if (!cancelled) setSettled(next);
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  // Escape closes only this view, not the ZIP panel that may be open beneath:
  // capture-phase on window runs before the panel's bubble-phase listener.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const current = settled?.key === key ? settled : null;
  const items = current?.items ?? [];
  const missing = current ? zips.filter((z) => !items.some((it) => it.data.zip === z)) : [];
  const topScore = items.length > 1 ? Math.max(...items.map((it) => it.data.score)) : null;

  const rows: { label: string; sub?: string; cell: (it: Item) => ReactNode }[] = [
    {
      label: "Chance of rising",
      sub: "next 2 years",
      cell: (it) => {
        const c = getColor(it.data);
        return (
          <>
            <span className="cmp-big" style={{ color: c.text }}>{it.data.score}%</span>
            <span className="niq-badge cmp-badge" style={{ background: c.bg, color: c.text }}>{c.label}</span>
            {topScore != null && it.data.score === topScore && <span className="cmp-top">Highest</span>}
          </>
        );
      },
    },
    {
      label: "Median value",
      cell: (it) => (
        <>
          <span className="cmp-big">{fmtMoney(it.series?.latest ?? null)}</span>
          {it.series?.asOf && <span className="cmp-sub">{fmtMonth(it.series.asOf)}</span>}
        </>
      ),
    },
    {
      label: "1-year change",
      cell: (it) => <span className="cmp-val" style={{ color: changeColor(it.series?.yoy ?? null) }}>{fmtPct(it.series?.yoy ?? null)}</span>,
    },
    {
      label: "5-year change",
      cell: (it) => {
        const v = fiveYrChange(it.data, it.series);
        return <span className="cmp-val" style={{ color: changeColor(v) }}>{fmtPct(v)}</span>;
      },
    },
    {
      label: "Price rank in metro",
      sub: "0 = cheapest",
      cell: (it) => <span className="cmp-val">{it.data.pctileMetro == null ? "n/a" : `${it.data.pctileMetro}/100`}</span>,
    },
    {
      label: "Metro",
      cell: (it) => <span className="cmp-text">{it.data.metro || it.data.county || "—"}</span>,
    },
  ];

  return (
    <div className="cmp-backdrop" onClick={onClose} onWheel={(e) => e.stopPropagation()}>
      <style>{CMP_CSS}</style>
      <div
        className="cmp"
        role="dialog"
        aria-modal="true"
        aria-label="Compare ZIPs"
        onClick={(e) => e.stopPropagation()}
        // Keep the globe's +/- zoom keys from firing behind the dialog.
        onKeyDown={(e) => e.stopPropagation()}
      >
        <header className="cmp-head">
          <div>
            <div className="cmp-title">Compare ZIPs</div>
            <div className="cmp-subtitle">Chance of rising, prices, and growth, side by side</div>
          </div>
          <button type="button" className="zap-close cmp-close" onClick={onClose} aria-label="Close compare">
            <Icon name="x" size={16} />
          </button>
        </header>

        <div className="cmp-body">
          {!current && <div className="cmp-note">Loading…</div>}
          {current?.error && (
            <div className="niq-alert">
              <Icon name="alert" size={16} />
              {current.error}
            </div>
          )}
          {missing.length > 0 && !current?.error && (
            <div className="cmp-note">No forecast for {missing.join(", ")}.</div>
          )}

          {items.length > 0 && (
            <>
              <section className="niq-card cmp-card">
                <div className="cmp-cardhead">
                  <div className="niq-chart-legend">
                    {items.map((it, i) => (
                      <span key={it.data.zip} className="niq-leg">
                        <i style={{ background: SLOT[i] }} /> {it.data.zip}
                      </span>
                    ))}
                    <span className="niq-leg"><i className="niq-leg--dash" /> U.S.</span>
                  </div>
                  <div className="niq-tabs" role="group" aria-label="Chart mode">
                    <button type="button" className="niq-tab" data-active={mode === "value"} onClick={() => setMode("value")}>Value</button>
                    <button type="button" className="niq-tab" data-active={mode === "growth"} onClick={() => setMode("growth")}>Growth</button>
                  </div>
                </div>
                <CompareChart items={items} mode={mode} />
              </section>

              <div className="cmp-tablewrap">
                <div className="cmp-table" style={{ gridTemplateColumns: `minmax(120px, 0.8fr) repeat(${items.length}, minmax(150px, 1fr))` }}>
                  <div className="cmp-corner" />
                  {items.map((it, i) => (
                    <div key={it.data.zip} className="cmp-colhead" style={{ borderTopColor: SLOT[i] }}>
                      <div className="cmp-colzip">
                        <span>{it.data.zip}</span>
                        <button
                          type="button"
                          className="cmp-x"
                          onClick={() => removeFromCompare(it.data.zip)}
                          aria-label={`Remove ${it.data.zip} from compare`}
                        >
                          <Icon name="x" size={13} />
                        </button>
                      </div>
                      <div className="cmp-colplace">{it.data.city}, {it.data.state}</div>
                      <button type="button" className="cmp-open" onClick={() => onSelectZip(it.data.zip)}>
                        Full analysis <Icon name="arrow-right" size={12} />
                      </button>
                    </div>
                  ))}
                  {rows.map((row) => (
                    <div key={row.label} className="cmp-row">
                      <div className="cmp-rowlabel">
                        {row.label}
                        {row.sub && <span>{row.sub}</span>}
                      </div>
                      {items.map((it) => (
                        <div key={it.data.zip} className="cmp-cell">{row.cell(it)}</div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              {items.length < 2 && (
                <div className="cmp-note">Open another ZIP on the globe and press Compare to add it here.</div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const CMP_CSS = `
.cmp-backdrop {
  --cmp-1: #60a5fa; --cmp-2: #f472b6; --cmp-3: #c4b5fd;
  position: fixed; inset: 0; z-index: 40;
  background: rgba(3,7,15,0.6); backdrop-filter: blur(3px);
  display: grid; place-items: center; padding: 16px;
  animation: cmpFade 0.2s ease both;
}
@keyframes cmpFade { from { opacity: 0; } to { opacity: 1; } }
.cmp {
  width: min(880px, 100%); max-height: min(88vh, 900px);
  display: flex; flex-direction: column;
  background: rgba(10,18,32,0.97);
  border: 1px solid var(--border-strong); border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg); color: var(--ink); text-align: left;
  animation: cmpIn 0.3s cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes cmpIn { from { opacity: 0; transform: translateY(10px) scale(0.99); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .cmp, .cmp-backdrop { animation: none; } }

.cmp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 18px 18px 14px 22px; border-bottom: 1px solid var(--border); }
.cmp-title { font-size: 18px; font-weight: 700; letter-spacing: -0.02em; }
.cmp-subtitle { font-size: 12.5px; color: var(--ink-muted); margin-top: 3px; }
.cmp-close {
  flex-shrink: 0; width: 32px; height: 32px; display: grid; place-items: center;
  background: transparent; border: 1px solid var(--border); border-radius: 9px;
  color: var(--ink-soft); cursor: pointer;
}
.cmp-close:hover { background: var(--accent-soft); }

.cmp-body { overflow-y: auto; overscroll-behavior: contain; padding: 16px 18px 20px; display: flex; flex-direction: column; gap: 14px; }
.cmp-note { font-size: 13px; color: var(--ink-muted); }
.cmp-card { padding: 16px 18px; }
.cmp-cardhead { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.cmp-cardhead .niq-tab { padding: 5px 12px; font-size: 12px; }

.cmp-tablewrap { overflow-x: auto; }
.cmp-table { display: grid; min-width: min-content; }
.cmp-row { display: contents; }
.cmp-corner { border-bottom: 1px solid var(--border); }
.cmp-colhead {
  padding: 12px 14px; border-top: 3px solid transparent; border-bottom: 1px solid var(--border);
  background: var(--surface); border-radius: 10px 10px 0 0; margin: 0 3px;
}
.cmp-colzip { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; }
.cmp-colplace { font-size: 12px; color: var(--ink-muted); margin-top: 2px; }
.cmp-x {
  width: 24px; height: 24px; display: grid; place-items: center; border-radius: 7px;
  background: transparent; border: 1px solid var(--border); color: var(--ink-muted); cursor: pointer;
}
.cmp-x:hover { color: var(--ink); background: var(--accent-soft); }
.cmp-open {
  margin-top: 8px; display: inline-flex; align-items: center; gap: 4px;
  background: none; border: 0; padding: 0; font: inherit; font-size: 12px; font-weight: 600;
  color: var(--accent-ink); cursor: pointer;
}
.cmp-open:hover { text-decoration: underline; }
.cmp-rowlabel {
  padding: 12px 10px 12px 2px; border-bottom: 1px solid var(--border);
  font-size: 12.5px; font-weight: 600; color: var(--ink-soft);
  display: flex; flex-direction: column; justify-content: center; gap: 2px;
}
.cmp-rowlabel span { font-size: 11px; font-weight: 400; color: var(--ink-faint); }
.cmp-cell {
  padding: 12px 17px; border-bottom: 1px solid var(--border);
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px;
}
.cmp-big { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.cmp-val { font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
.cmp-sub { font-size: 11px; color: var(--ink-faint); }
.cmp-text { font-size: 12.5px; color: var(--ink-soft); line-height: 1.4; }
.cmp-badge { font-size: 9.5px; }
.cmp-top {
  font-size: 10px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
  color: var(--accent-ink); border: 1px solid var(--accent-soft); border-radius: 999px; padding: 2px 7px;
}
`;
