// Display helpers shared by the per-ZIP analysis panel and the compare view, so
// both read the same tiers, number formats and 5-year math.

import type { SeriesBundle, ZipData } from "./types";

export type SignalColor = { stroke: string; text: string; bg: string; label: string };

// Colors are CSS variables so they retune automatically between light/dark.
// Tiering is by the calibrated % chance of rising (score = prob*100):
//   >=85% likely to rise · 70-84% leans up · <70% elevated risk of stalling/falling.
export const STRONG: SignalColor = { stroke: "var(--strong)", text: "var(--strong-ink)", bg: "var(--strong-bg)", label: "LIKELY TO RISE" };
export const MODERATE: SignalColor = { stroke: "var(--moderate)", text: "var(--moderate-ink)", bg: "var(--moderate-bg)", label: "LEANS UP" };
export const MODEST: SignalColor = { stroke: "var(--weak)", text: "var(--weak-ink)", bg: "var(--weak-bg)", label: "ELEVATED RISK" };
export function getColor(d: Pick<ZipData, "score">): SignalColor {
  return d.score >= 85 ? STRONG : d.score >= 70 ? MODERATE : MODEST;
}

export const fmtPct = (n: number | null) => (n == null ? "n/a" : `${n > 0 ? "+" : ""}${n}%`);
export const fmtMoney = (n: number | null) =>
  n == null ? "—" : n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : `$${Math.round(n / 1000)}K`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const fmtMonth = (ym: string | null) => {
  if (!ym) return "";
  const [y, m] = ym.split("-");
  return `${MONTHS[+m - 1]} ${y}`;
};
export const changeColor = (n: number | null) =>
  n == null ? "var(--ink)" : n >= 0 ? "var(--strong-ink)" : "var(--danger)";

// The 5-year change, derived from the SAME annual series the chart plots so every
// number in the panel is mutually consistent (the model's own appr5yr uses Jan
// snapshots, which can differ slightly from the chart's endpoints). Falls back to
// the model's appr5yr when the series is unavailable.
export function fiveYrChange(data: ZipData, series: SeriesBundle | null): number | null {
  const zs = series?.zip;
  if (zs && zs.length > 5) {
    const a = zs[zs.length - 1], b = zs[zs.length - 6];
    if (a != null && b != null && b > 0) return Math.round((a / b - 1) * 1000) / 10;
  }
  return data.appr5yr;
}
