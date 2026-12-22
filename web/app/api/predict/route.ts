// The ML model as an API endpoint (Phase 4). Serves the forward-looking
// gentrification forecast for any U.S. ZIP from the precomputed national bundle.
//
//   GET /api/predict?zip=66607      -> { data, metroPeers }
//   GET /api/predict?zips=11216,02127 -> { results }   (for resolving favorites)
//   GET /api/predict?zips=11216,02127&series=1
//                                     -> { results, series } (for the compare view;
//                                        series only for the first SERIES_MAX ZIPs)
//
// (Today it reads precomputed scores; later this same endpoint can front a live
// Python model on Cloud Run without the client changing.)

import { getManyZips, getMetroPeers, getSeries, getZip } from "../../lib/scores";
import type { SeriesBundle } from "../../lib/types";

// Price histories are a few KB each; cap how many one batch request can pull.
const SERIES_MAX = 5;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const many = searchParams.get("zips");
  if (many !== null) {
    const list = many
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^\d{5}$/.test(s))
      .slice(0, 50);
    const results = await getManyZips(list);
    if (searchParams.get("series") !== "1") return Response.json({ results });

    const series: Record<string, SeriesBundle | null> = {};
    for (const d of results.slice(0, SERIES_MAX)) series[d.zip] = getSeries(d.zip, d.metro);
    return Response.json({ results, series });
  }

  const zip = (searchParams.get("zip") || "").trim();
  if (!/^\d{5}$/.test(zip)) {
    return Response.json({ error: "Provide a 5-digit ?zip=" }, { status: 400 });
  }

  const data = await getZip(zip);
  if (!data) {
    return Response.json(
      { error: `No forecast available for ${zip}.` },
      { status: 404 },
    );
  }
  return Response.json({
    data,
    metroPeers: await getMetroPeers(zip),
    series: getSeries(zip, data.metro),
  });
}
