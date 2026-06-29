/**
 * VLM hazard analysis for all rooms.
 *
 * Flow per room:
 *   1. Capture Three.js canvas screenshot
 *   2. POST to /api/rooms/{roomId}/vlm-analyze  (Gemini 2.0 Flash / Groq fallback)
 *   3. Build summary   → stored in RECREATE_GLOBAL.roomHazardAnalysisByZone
 *   4. Optionally POST to /api/rooms/{roomId}/vlm-report for narrative
 *
 * Designed to be called after each room's hazard scene is generated.
 * Silently no-ops when the backend is unreachable.
 */

const BACKEND_BASE = "http://localhost:8001";
const ANALYZE_TIMEOUT_MS = 45_000;
const REPORT_TIMEOUT_MS  = 30_000;

/** Capture the current Three.js render target as a base64 JPEG data-URL. */
export function captureRoomScreenshot(renderer, quality = 0.82) {
  if (!renderer?.domElement) return null;
  try {
    return renderer.domElement.toDataURL("image/jpeg", quality);
  } catch {
    return null;
  }
}

/**
 * Build a flat summary object from the normalised hazard list returned by the backend.
 * Mirrors summarizeGroupedHazards() in vlmHazardPipeline.js so the badge can display it.
 */
function summariseHazards(hazards = []) {
  const summary = {
    total: hazards.length,
    by_category: {},
    by_severity: {},
    immediate_danger: 0,
    repair_needed: 0,
  };
  for (const h of hazards) {
    const cat = h.category || "general";
    const sev = h.severity  || "medium";
    summary.by_category[cat] = (summary.by_category[cat] || 0) + 1;
    summary.by_severity[sev] = (summary.by_severity[sev] || 0) + 1;
    if (h.immediate_danger) summary.immediate_danger += 1;
    if (h.repair_needed)    summary.repair_needed    += 1;
  }
  return summary;
}

/** POST helper with timeout. Returns parsed JSON or null on failure. */
async function postJson(url, body, timeoutMs) {
  const ctrl  = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Run VLM hazard analysis for a room.
 *
 * @param {object} opts
 * @param {string}          opts.roomId      - room ID string (used as backend key)
 * @param {object}          opts.zone        - THREE room zone (must have .id, .bounds)
 * @param {object}          opts.renderer    - THREE.WebGLRenderer
 * @param {Map}             opts.resultStore - Map to write { grouped, summary, … } into (keyed by zone.id)
 * @param {function}        [opts.onStatus]  - optional (msg: string) => void for status bar
 * @returns {Promise<object|null>}           analysis object or null if skipped
 */
export async function runVlmAnalysisForRoom({ roomId, zone, renderer, resultStore, onStatus }) {
  const status = typeof onStatus === "function" ? onStatus : () => {};
  const zoneId = zone?.id || roomId;

  const imageDataUrl = captureRoomScreenshot(renderer);
  if (!imageDataUrl) {
    status("VLM: screenshot capture failed — skipping analysis.");
    return null;
  }

  status(`Analyzing ${zone?.name || roomId} with AI vision…`);

  const url  = `${BACKEND_BASE}/api/rooms/${encodeURIComponent(roomId)}/vlm-analyze`;
  const data = await postJson(url, { image_base64: imageDataUrl }, ANALYZE_TIMEOUT_MS);

  if (!data || !Array.isArray(data.hazards)) {
    status("VLM analysis unavailable (backend not running or no API key set).");
    return null;
  }

  const summary  = summariseHazards(data.hazards);
  const analysis = {
    hazards:          data.hazards,
    grouped:          data.hazards,   // already normalised by backend
    summary,
    room_summary:     data.room_summary     || "",
    safety_rating:    data.safety_rating    || "medium",
    immediate_actions: data.immediate_actions || [],
    source:           data.source           || "fallback",
    notes:            data.notes            || [],
  };

  if (resultStore instanceof Map) {
    resultStore.set(zoneId, analysis);
  }

  const s = summary;
  status(
    `AI analysis complete for "${zone?.name || roomId}": `
    + `${s.total} hazard(s) — ${s.immediate_danger} immediate, `
    + `${s.repair_needed} repair-needed. `
    + `Rating: ${data.safety_rating || "medium"}. Source: ${data.source || "?"}.`
  );

  return analysis;
}

/**
 * Generate a formal safety report for a room from already-grouped hazards.
 *
 * @param {object} opts
 * @param {string}   opts.roomId
 * @param {object[]} opts.groupedHazards  - grouped hazard list
 * @param {string}   [opts.safetyRating]
 * @param {string}   [opts.roomSummary]
 * @returns {Promise<object|null>} report or null
 */
export async function generateVlmReport({ roomId, groupedHazards, safetyRating = "medium", roomSummary = "" }) {
  const url  = `${BACKEND_BASE}/api/rooms/${encodeURIComponent(roomId)}/vlm-report`;
  return postJson(
    url,
    { grouped_hazards: groupedHazards, safety_rating: safetyRating, room_summary: roomSummary },
    REPORT_TIMEOUT_MS,
  );
}
