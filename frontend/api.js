// Tiny fetch wrapper for the FastAPI backend on http://localhost:8001.
// All endpoints are documented in backend/README.md.
// In frontend-only mode we keep local static asset URLs and skip backend fetches.

const DEFAULT_BASE_URL = "http://localhost:8001";
let BASE_URL = DEFAULT_BASE_URL;
let FRONTEND_ONLY_MODE = true;

export function setFrontendOnlyMode(enabled) {
  FRONTEND_ONLY_MODE = !!enabled;
}

export function isFrontendOnlyMode() {
  return FRONTEND_ONLY_MODE;
}

export function setBaseUrl(url) {
  if (typeof url === "string" && url.length > 0) {
    BASE_URL = url.replace(/\/$/, "");
  }
}

export function getBaseUrl() {
  return BASE_URL;
}

export function absoluteAssetUrl(path) {
  if (!path) return null;
  if (/^https?:/i.test(path)) return path;
  if (FRONTEND_ONLY_MODE) return path.startsWith("/") ? path : `/${path.replace(/^\/+/, "")}`;
  return `${BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

async function asJson(response) {
  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      detail = body?.detail || JSON.stringify(body);
    } catch (_) {
      detail = await response.text();
    }
    throw new Error(`HTTP ${response.status}: ${detail || response.statusText}`);
  }
  return response.json();
}

export async function fetchHealth() {
  if (FRONTEND_ONLY_MODE) {
    return {
      ok: true,
      yolo: false,
      depth: false,
      sam: false,
      text_to_3d: false,
      ai_repair_video: false,
      notes: ["frontend-only mode"],
    };
  }
  const response = await fetch(`${BASE_URL}/api/health`);
  return asJson(response);
}

/**
 * Blocking AI repair clip (Replicate text-to-video). Requires backend + REPLICATE_API_TOKEN.
 * @param {{ title?: string, list_label?: string, steps?: string[], room_id?: string, image_base64?: string }} body
 */
export async function fetchHazardRepairVideo(body) {
  if (FRONTEND_ONLY_MODE) {
    return { video_url: null, source: "skipped", notes: ["frontend-only mode"] };
  }
  const opts = {};
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    opts.signal = AbortSignal.timeout(240000);
  }
  const response = await fetch(`${BASE_URL}/api/hazard-repair-video`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
    ...opts,
  });
  return asJson(response);
}

/** Optional: depth stats and/or base64 screenshot for `/api/toilet-scene/hints` (VLM when API key set). */
export async function fetchToiletSceneHints(payload = {}) {
  if (FRONTEND_ONLY_MODE) {
    return {
      bricks: 8,
      planks: 2,
      show_coil: true,
      tool_clusters: 1,
      notes: ["frontend-only mode"],
    };
  }
  const response = await fetch(`${BASE_URL}/api/toilet-scene/hints`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  return asJson(response);
}

export async function fetchHazardTypes() {
  if (FRONTEND_ONLY_MODE) {
    return { types: [] };
  }
  const response = await fetch(`${BASE_URL}/api/hazards/types`);
  return asJson(response);
}

export async function fetchHazardRules() {
  const response = await fetch("/config/hazard-rules.json");
  return asJson(response);
}

export async function pushRoomPayload(roomId, payload) {
  if (FRONTEND_ONLY_MODE) {
    return { ok: true, room_id: roomId, local_only: true, payload };
  }
  const response = await fetch(`${BASE_URL}/api/rooms/${encodeURIComponent(roomId)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  return asJson(response);
}

export async function analyzeImage({ roomId, imageFile, cameraPose, intrinsics, anchors }) {
  if (FRONTEND_ONLY_MODE) {
    return {
      room_id: roomId,
      image_id: 0,
      pose_id: 0,
      proposals: [],
      notes: ["frontend-only mode: backend analyze disabled"],
    };
  }
  const form = new FormData();
  form.append("image", imageFile, imageFile.name || "reference.png");
  form.append("room_id", roomId);
  form.append("camera_pose_json", JSON.stringify(cameraPose));
  if (intrinsics) form.append("intrinsics_json", JSON.stringify(intrinsics));
  if (anchors) form.append("anchors_json", JSON.stringify(anchors));
  const response = await fetch(`${BASE_URL}/api/analyze`, {
    method: "POST",
    body: form
  });
  return asJson(response);
}

export async function listProposals(roomId, status = "proposed") {
  if (FRONTEND_ONLY_MODE) {
    return { room_id: roomId, proposals: [], status, local_only: true };
  }
  const url = new URL(`${BASE_URL}/api/proposals/${encodeURIComponent(roomId)}`);
  if (status) url.searchParams.set("status", status);
  const response = await fetch(url);
  return asJson(response);
}

export async function confirmProposal({ proposalId, position, rotation }) {
  if (FRONTEND_ONLY_MODE) {
    return {
      id: proposalId || 0,
      room_id: "local-only",
      hazard_type: "room_hazard",
      position: position || { x: 0, y: 0, z: 0 },
      rotation: rotation || { x: 0, y: 0, z: 0 },
      asset_path: null,
    };
  }
  const response = await fetch(`${BASE_URL}/api/hazards/confirm`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ proposal_id: proposalId, position, rotation })
  });
  return asJson(response);
}

export async function rejectProposal(proposalId) {
  if (FRONTEND_ONLY_MODE) {
    return { ok: true, proposal_id: proposalId, local_only: true };
  }
  const response = await fetch(`${BASE_URL}/api/proposals/${proposalId}`, { method: "DELETE" });
  return asJson(response);
}

export async function listHazards(roomId) {
  if (FRONTEND_ONLY_MODE) {
    return { room_id: roomId, hazards: [], local_only: true };
  }
  const response = await fetch(`${BASE_URL}/api/hazards/${encodeURIComponent(roomId)}`);
  return asJson(response);
}

export async function deleteHazard(hazardId) {
  if (FRONTEND_ONLY_MODE) {
    return { ok: true, hazard_id: hazardId, local_only: true };
  }
  const response = await fetch(`${BASE_URL}/api/hazards/${hazardId}`, { method: "DELETE" });
  return asJson(response);
}

export async function setRoomDefaults(roomId, defaultHazards) {
  if (FRONTEND_ONLY_MODE) {
    return { room_id: roomId, default_hazards: defaultHazards, local_only: true };
  }
  const response = await fetch(`${BASE_URL}/api/room-defaults`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ room_id: roomId, default_hazards: defaultHazards })
  });
  return asJson(response);
}

export async function rerun({ roomId, suppressRadiusM = 0.6, useRoomDefaults = true }) {
  if (FRONTEND_ONLY_MODE) {
    return {
      room_id: roomId,
      proposals: [],
      notes: ["frontend-only mode: backend rerun disabled"],
      suppress_radius_m: suppressRadiusM,
      use_room_defaults: useRoomDefaults,
    };
  }
  const response = await fetch(`${BASE_URL}/api/rerun`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      room_id: roomId,
      suppress_radius_m: suppressRadiusM,
      use_room_defaults: useRoomDefaults
    })
  });
  return asJson(response);
}

export async function logTrainingEvent(event) {
  if (FRONTEND_ONLY_MODE) {
    return { ok: true, local_only: true, event };
  }
  const response = await fetch(`${BASE_URL}/api/training-events`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(event || {}),
  });
  return asJson(response);
}

export async function fetchHazardTutor(body) {
  const response = await fetch(`${BASE_URL}/api/hazard-tutor`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  return asJson(response);
}

export async function fetchVoiceAgent(body) {
  const response = await fetch(`${BASE_URL}/api/voice-agent`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  return asJson(response);
}

export async function fetchWhisperTranscript(audioBlob, filename = "speech.webm") {
  if (FRONTEND_ONLY_MODE) {
    return { source: "skipped", text: "", notes: ["frontend-only mode"] };
  }
  const formData = new FormData();
  formData.append("file", audioBlob, filename);
  const response = await fetch(`${BASE_URL}/api/whisper-stt`, {
    method: "POST",
    body: formData,
  });
  return asJson(response);
}
