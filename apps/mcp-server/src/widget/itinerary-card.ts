import {
  registerAppResource,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

/**
 * The widget URI both sides agree on. Must EXACTLY match
 * `build_itinerary`'s `_meta.ui.resourceUri` (Plan 02) — the contract string
 * the host uses to resolve which widget renders this tool's output (MCP-04).
 */
export const ITINERARY_CARD_URI = "ui://roamy/itinerary-card.html";

/**
 * Self-contained itinerary-card widget (FEATURES.md "ChatGPT MCP App Guidance").
 *
 * Security (T-02-06 / MCP-06): this HTML is HOST-VISIBLE — it runs in the host's
 * sandboxed iframe. It therefore:
 *   - makes ZERO network requests (no remote loads, no external script/link tags),
 *   - embeds ZERO secret/data — it renders ONLY from the host-provided structured
 *     content exposed on the Apps-SDK host bridge (`window.openai.toolOutput`).
 *
 * UX (single-purpose, FEATURES.md):
 *   - Title = destination + N days.
 *   - Per-day vertical list of timed items: time, type icon (from the closed
 *     PlaceType enum), title, durationMin, priceLevel chip.
 *   - Auto-fit / no internal scroll inline; a "Show more" affordance reveals the
 *     remaining days. At most one primary action ("Open in Roamy").
 */
export const itineraryCardHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Roamy itinerary</title>
<style>
  :root {
    --bg: #ffffff;
    --fg: #1c1c1e;
    --muted: #6b7280;
    --line: #e5e7eb;
    --chip: #f3f4f6;
    --accent: #2563eb;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #1c1c1e; --fg: #f5f5f7; --muted: #9ca3af;
      --line: #38383a; --chip: #2c2c2e; --accent: #4f8cff;
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: var(--fg);
    background: var(--bg);
    font-size: 14px;
    line-height: 1.4;
  }
  .card { padding: 16px; }
  header { margin-bottom: 12px; }
  h1 { font-size: 18px; margin: 0; font-weight: 600; }
  .subtitle { color: var(--muted); font-size: 13px; margin-top: 2px; }
  .day { padding-top: 12px; border-top: 1px solid var(--line); margin-top: 12px; }
  .day:first-of-type { border-top: 0; margin-top: 0; padding-top: 0; }
  .day-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; }
  .day-num { font-weight: 600; }
  .day-area { color: var(--muted); font-size: 13px; }
  .item { display: flex; gap: 10px; padding: 6px 0; align-items: flex-start; }
  .time { width: 52px; flex: 0 0 auto; color: var(--muted); font-variant-numeric: tabular-nums; font-size: 13px; }
  .icon { flex: 0 0 auto; width: 20px; text-align: center; }
  .body { flex: 1 1 auto; min-width: 0; }
  .title { font-weight: 500; }
  .meta { color: var(--muted); font-size: 12px; margin-top: 1px; display: flex; gap: 6px; flex-wrap: wrap; }
  .chip { background: var(--chip); border-radius: 999px; padding: 0 7px; font-size: 11px; line-height: 18px; display: inline-block; }
  .show-more {
    margin-top: 12px; background: none; border: 0; color: var(--accent);
    font: inherit; cursor: pointer; padding: 4px 0;
  }
  .actions { margin-top: 16px; }
  .primary {
    display: inline-block; background: var(--accent); color: #fff; border: 0;
    border-radius: 8px; padding: 9px 16px; font: inherit; font-weight: 600; cursor: pointer;
  }
  .empty { color: var(--muted); padding: 8px 0; }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<div class="card" id="root"><div class="empty">Loading itinerary…</div></div>
<script>
(function () {
  // Closed PlaceType enum -> emoji icon. Falls back to a generic pin.
  var ICONS = {
    sight: "\\uD83C\\uDFDB\\uFE0F", food: "\\uD83C\\uDF7D\\uFE0F", activity: "\\uD83C\\uDFAF",
    transport: "\\uD83D\\uDE86", rest: "\\u2615", lodging: "\\uD83D\\uDECF\\uFE0F", other: "\\uD83D\\uDCCD"
  };
  var INLINE_DAYS = 2; // auto-fit: show first N days, reveal the rest on demand.

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function renderItem(it) {
    var icon = ICONS[it && it.type] || ICONS.other;
    var meta = [];
    if (it && it.durationMin != null) meta.push('<span>' + esc(it.durationMin) + ' min</span>');
    if (it && it.priceLevel) meta.push('<span class="chip">' + esc(it.priceLevel) + '</span>');
    return '<div class="item">'
      + '<div class="time">' + esc(it && it.time ? it.time : "") + '</div>'
      + '<div class="icon">' + icon + '</div>'
      + '<div class="body"><div class="title">' + esc(it && it.title ? it.title : "") + '</div>'
      + (meta.length ? '<div class="meta">' + meta.join("") + '</div>' : '')
      + '</div></div>';
  }

  function renderDay(d) {
    var items = (d && Array.isArray(d.items)) ? d.items : [];
    var head = '<div class="day-head"><span class="day-num">Day ' + esc(d && d.day != null ? d.day : "") + '</span>'
      + (d && d.area ? '<span class="day-area">' + esc(d.area) + '</span>' : '') + '</div>';
    return '<div class="day">' + head + items.map(renderItem).join("") + '</div>';
  }

  function render(itin) {
    var root = document.getElementById("root");
    if (!itin || !Array.isArray(itin.days) || itin.days.length === 0) {
      root.innerHTML = '<div class="empty">No itinerary to show yet.</div>';
      return;
    }
    var days = itin.days;
    var title = esc(itin.title || itin.destination || "Itinerary");
    var sub = esc(itin.destination || "") + " \\u00B7 " + days.length + (days.length === 1 ? " day" : " days");

    var visible = days.slice(0, INLINE_DAYS).map(renderDay).join("");
    var hidden = days.length > INLINE_DAYS
      ? '<div id="more" hidden>' + days.slice(INLINE_DAYS).map(renderDay).join("") + '</div>'
        + '<button class="show-more" id="show-more">Show ' + (days.length - INLINE_DAYS) + ' more day(s)</button>'
      : "";

    root.innerHTML = '<header><h1>' + title + '</h1><div class="subtitle">' + sub + '</div></header>'
      + visible + hidden
      + '<div class="actions"><button class="primary" id="open">Open in Roamy</button></div>';

    var btn = document.getElementById("show-more");
    if (btn) btn.addEventListener("click", function () {
      var more = document.getElementById("more");
      if (more) more.hidden = false;
      btn.hidden = true;
    });
  }

  // Read the itinerary from the host bridge ONLY — never bake in data, never fetch.
  function currentItinerary() {
    var host = (typeof window !== "undefined") ? window.openai : undefined;
    return host && host.toolOutput ? host.toolOutput : null;
  }

  function update() { render(currentItinerary()); }

  update();
  // Re-render when the host pushes new tool output.
  window.addEventListener("openai:set_globals", update);
})();
</script>
</body>
</html>`;

/**
 * Register the itinerary-card widget resource on the server.
 *
 * Uses the `RESOURCE_MIME_TYPE` constant (never a hardcoded MIME literal) at
 * `ITINERARY_CARD_URI`, the exact URI `build_itinerary` references in its
 * `_meta.ui.resourceUri` (MCP-04).
 */
export function registerWidget(server: McpServer): void {
  registerAppResource(
    server,
    "Itinerary Card",
    ITINERARY_CARD_URI,
    { description: "Day-by-day itinerary widget." },
    async () => ({
      contents: [
        {
          uri: ITINERARY_CARD_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: itineraryCardHtml,
        },
      ],
    }),
  );
}
