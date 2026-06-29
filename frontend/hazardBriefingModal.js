/**
 * Room hazard list + OSHA-informed training modal for advanced construction rooms.
 * Keeps existing hazard list / numbered tag behavior while replacing the generic
 * advanced-room quiz flow with Identify -> Control training and room-end reports.
 */
import * as THREE from "three";
import {
  OSHA_SIMULATION_DISCLAIMER,
  OSHA_TRAINING_SCORES,
  buildHazardVisualActionPlan,
  evaluateTrainingChoice,
  resolveOshaHazardRecord,
  scoreIgnoredHazard,
  summarizeTrainingEntries,
} from "../src/oshaHazards.js";
import { fetchHazardTutor } from "./api.js";
import { buildGroundTruthBundle, loadGroundTruthHazardRules } from "../src/construction/hazardGroundTruth.js";
import {
  clearHazardStepModelVisuals,
  clearHazardStepPreview,
  previewHazardStepAction,
  syncHazardStepModelVisuals,
} from "./hazardStepModelAnimation.js";

/** @type {THREE.Scene | null} */
let sceneRef = null;
/** @type {(() => void) | null} */
let rerenderRoomList = null;
/** @type {(s: string) => void} */
let setStatusRef = () => {};
/** @type {((entry: any) => void) | null} */
let focusHazardRef = null;
/** @type {((entry: any, stage: string, payload?: any) => void) | null} */
let sceneActionRef = null;
/** @type {(() => void) | null} */
let clearSceneActionRef = null;
/** @type {((eventType: string, payload?: any) => void) | null} */
let trainingEventRef = null;
let trainingProgressRef = null;
let scoreDisplaySyncRef = null;
let groundTruthRulesRef = null;
/** @type {{ id: string, name: string } | null} */
let lastZoneRef = null;

let modalOpen = false;
let idCounter = 0;
let roomHazardPanelDismissed = false;
let hazardTagsVisible = false;
let activeHazardTagEntryId = "";
let hazardTrainingMode = "identify";
let activeFlowEntry = null;
const roomReportsShown = new Set();
const HAZARD_PROGRESS_STORAGE_KEY = "gmodel-hazard-training-progress-v2";
const HAZARD_VOICE_STORAGE_KEY = "gmodel-hazard-voice-enabled-v1";
let hazardVoiceEnabled = true;
let hazardSpeechTimer = null;
let hazardAudioCtx = null;
let hazardHelpPanelVisible = false;

const MOVEMENT_TIP_PATROL =
  "Move: WASD walks the site · drag mouse to look · all hazards stay in the right list · open any hazard manually or walk close to highlight it.";
const MOVEMENT_TIP_IDENTIFY =
  "Identify phase: read the hazard card on this panel · pick the best answer below · the 3D view stays visible on the left.";
const MOVEMENT_TIP_SOLVING =
  "Solving: your worker (orange vest) walks to the hazard automatically · the supervisor points at the risk · hover a step to preview it in 3D · click the correct step in order.";
const MOVEMENT_TIP_READY_CLEAR =
  "Sequence complete: review the selected steps · click Apply fix and clear hazard when ready · WASD works again after you close this panel.";

/** @type {any[]} */
const registry = [];
const hazardTagHeadlinesSeenByZone = new Map();

/** Optional bedroom popup override for legacy bedroom step-ordering hazards. */
let bedroomHazardSolveCallback = null;

const DEFAULT_BRIEFING = {
  title: "Floor / zone hazard",
  steps: [
    "Pause work and keep workers clear of the area.",
    "Identify the source of the hazard.",
    "Choose a control that removes or isolates the hazard first.",
    "Reinspect the area before releasing it back to normal work.",
  ],
};

function inferHazardTagHeadline(title) {
  const t = (title || "").trim();
  if (!t) return "Site hazard: Unspecified risk";
  if (/:/.test(t)) return t;
  const tl = t.toLowerCase();
  const rules = [
    [/electrical|wire|cable|panel|breaker|distribution|junction|socket/, "Electrical hazard"],
    [/ladder|scaffold|fall|plank|railing|guardrail|opening|pit|void/, "Fall hazard"],
    [/fire|spark|grind|solder|ignition|heater|flammable/, "Fire hazard"],
    [/tool|hammer|wrench|drill|rope|bucket/, "Tool hazard"],
    [/material|stack|rubble|brick|cement|debris|bag|plaster|ceiling|slab|lintel/, "Material / structural hazard"],
    [/floor|trip|slip|oil|spill|wet|walkway|housekeeping|cone/, "Work-area hazard"],
  ];
  for (const [re, cat] of rules) {
    if (re.test(tl)) return `${cat}: ${t}`;
  }
  return `Site hazard: ${t}`;
}

function headlineDedupeKey(zoneId, title, subtype = "", category = "") {
  const typeKey = String(subtype || category || inferHazardTagHeadline(title ?? DEFAULT_BRIEFING.title))
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  return `${zoneId}::${typeKey}`;
}

const PROXIMITY_HAZARD_DETECT_RADIUS = 4.25;
const PROXIMITY_HAZARD_VERTICAL_TOLERANCE = 3.6;
const nearHighlightEntryIds = new Set();
const forcedBlinkUntil = new Map();

function triggerHazardBlink(entry, durationMs = 2400) {
  if (!entry?.id || isFinalized(entry)) return;
  forcedBlinkUntil.set(entry.id, performance.now() + durationMs);
  setActiveHazardTagEntry(entry);
}

function getEntryFloorHighlightPosition(entry) {
  const markerPos = getEntryMarkerWorldPosition(entry);
  if (!markerPos) return null;
  return new THREE.Vector3(markerPos.x, markerPos.y - 0.3, markerPos.z);
}

function captureEntryEmissiveState(entry) {
  if (entry.emissiveSnapshot || !entry?.object) return;
  entry.emissiveSnapshot = [];
  entry.object.traverse((child) => {
    if (!child.isMesh) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      if (!mat?.emissive) continue;
      entry.emissiveSnapshot.push({
        material: mat,
        emissive: mat.emissive.clone(),
        emissiveIntensity: Number(mat.emissiveIntensity ?? 1),
      });
    }
  });
}

function ensureEntryHighlightRing(entry) {
  if (entry.highlightRing?.parent || !sceneRef || !entry?.object) return;
  const pos = getEntryFloorHighlightPosition(entry);
  if (!pos) return;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.62, 36),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(pos);
  ring.name = "hazard_highlight_ring";
  ring.visible = false;
  sceneRef.add(ring);
  entry.highlightRing = ring;
  captureEntryEmissiveState(entry);
}

function applyEntryHighlight(entry, intensity) {
  if (!entry) return;
  captureEntryEmissiveState(entry);
  if (Array.isArray(entry.emissiveSnapshot)) {
    for (const snap of entry.emissiveSnapshot) {
      if (!snap.material) continue;
      if (intensity <= 0) {
        snap.material.emissive.copy(snap.emissive);
        snap.material.emissiveIntensity = snap.emissiveIntensity;
      } else {
        snap.material.emissive.setHex(0xf59e0b);
        snap.material.emissiveIntensity = snap.emissiveIntensity + intensity * 0.9;
      }
    }
  }
  if (entry.highlightRing?.material) {
    entry.highlightRing.visible = intensity > 0;
    entry.highlightRing.material.opacity = Math.min(0.9, 0.2 + intensity * 0.7);
  }
}

export function updateHazardProximityHighlights(playerPosition, zoneId) {
  const prevKey = [...nearHighlightEntryIds].sort().join("|");
  nearHighlightEntryIds.clear();
  if (!playerPosition || !zoneId) {
    if (prevKey) rerenderRoomList?.();
    return;
  }
  for (const entry of getRoomEntries(zoneId)) {
    if (isFinalized(entry)) continue;
    const markerPos = getEntryMarkerWorldPosition(entry);
    if (!markerPos) continue;
    const horizontalDist = Math.hypot(playerPosition.x - markerPos.x, playerPosition.z - markerPos.z);
    const verticalDist = Math.abs(playerPosition.y - markerPos.y);
    if (horizontalDist <= PROXIMITY_HAZARD_DETECT_RADIUS && verticalDist <= PROXIMITY_HAZARD_VERTICAL_TOLERANCE) {
      nearHighlightEntryIds.add(entry.id);
    }
  }
  const newKey = [...nearHighlightEntryIds].sort().join("|");
  if (newKey !== prevKey) rerenderRoomList?.();
}

export function updateHazardBlinkEffects(now = performance.now()) {
  for (const [id, until] of forcedBlinkUntil) {
    if (until <= now) forcedBlinkUntil.delete(id);
  }
  for (const entry of registry) {
    const forced = (forcedBlinkUntil.get(entry.id) || 0) > now;
    const near = nearHighlightEntryIds.has(entry.id);
    const active = entry.id === activeHazardTagEntryId || entry.id === activeFlowEntry?.id;
    const shouldHighlight = !isFinalized(entry) && (forced || near || active);
    const pulse = shouldHighlight ? 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(now * 0.014)) : 0;
    applyEntryHighlight(entry, pulse);
  }
}

function getEntryMarkerWorldPosition(entry) {
  const wp = entry?.object?.userData?.hazardListMarkerWorldPos;
  if (wp && Number.isFinite(wp.x) && Number.isFinite(wp.y) && Number.isFinite(wp.z)) {
    return wp;
  }
  if (!entry?.object) return null;
  entry.object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(entry.object);
  if (box.isEmpty()) return null;
  const center = box.getCenter(new THREE.Vector3());
  center.y = box.max.y + 0.34;
  return center;
}

function identifyEntryFromProximity(entry) {
  return markEntryIdentified(entry, "proximity");
}

function identifyEntryManually(entry) {
  return markEntryIdentified(entry, "manual");
}

function markEntryIdentified(entry, source = "proximity") {
  if (!entry || entry.training?.identified || isFinalized(entry)) return false;
  entry.training.identified = true;
  entry.training.state = "identified";
  const prompt = source === "manual"
    ? "Hazard opened manually from the list"
    : "Hazard detected while walking the work area";
  recordScore(entry, OSHA_TRAINING_SCORES.identifyHazard, prompt);
  syncEntryStateMarker(entry);
  saveTrainingStorage();
  emitTrainingEvent("hazard_identified", {
    hazardId: entry.id,
    zoneId: entry.zoneId,
    listLabel: entry.listLabel,
    category: entry.oshaRecord?.category || entry.category || "",
    source,
  });
  triggerHazardBlink(entry, 2800);
  rerenderRoomList?.();
  return true;
}

export function updateProximityHazardDetection(playerPosition, zoneId) {
  if (!playerPosition || !zoneId) return 0;
  let newlyDetected = 0;
  for (const entry of getRoomEntries(zoneId)) {
    if (entry.training?.identified || isFinalized(entry)) continue;
    const markerPos = getEntryMarkerWorldPosition(entry);
    if (!markerPos) continue;
    const horizontalDist = Math.hypot(playerPosition.x - markerPos.x, playerPosition.z - markerPos.z);
    const verticalDist = Math.abs(playerPosition.y - markerPos.y);
    if (horizontalDist <= PROXIMITY_HAZARD_DETECT_RADIUS && verticalDist <= PROXIMITY_HAZARD_VERTICAL_TOLERANCE) {
      if (identifyEntryFromProximity(entry)) newlyDetected += 1;
    }
  }
  return newlyDetected;
}

function shuffleInPlace(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getEls() {
  return {
    overlay: document.getElementById("hazardBriefingOverlay"),
    title: document.getElementById("hazardBriefingTitle"),
    phaseLabel: document.getElementById("hazardBriefingPhaseLabel"),
    category: document.getElementById("hazardBriefingCategory"),
    severity: document.getElementById("hazardBriefingSeverity"),
    observation: document.getElementById("hazardBriefingObservation"),
    risk: document.getElementById("hazardBriefingRisk"),
    oshaReason: document.getElementById("hazardBriefingOshaReason"),
    controlSteps: document.getElementById("hazardBriefingControlSteps"),
    selectedSteps: document.getElementById("hazardBriefingSelectedSteps"),
    learning: document.getElementById("hazardBriefingLearning"),
    wrongFeedback: document.getElementById("hazardBriefingWrongFeedback"),
    disclaimer: document.getElementById("hazardBriefingDisclaimer"),
    score: document.getElementById("hazardBriefingScore"),
    resourceLink: document.getElementById("hazardBriefingResourceLink"),
    quizSection: document.getElementById("hazardQuizSection"),
    quizPrompt: document.getElementById("hazardQuizPrompt"),
    quizOptions: document.getElementById("hazardQuizOptions"),
    quizFeedback: document.getElementById("hazardQuizFeedback"),
    groundTruthSection: document.getElementById("hazardBriefingGroundTruthSection"),
    groundTruth: document.getElementById("hazardBriefingGroundTruth"),
    startBtn: document.getElementById("hazardBriefingStartBtn"),
    nextBtn: document.getElementById("hazardBriefingNextBtn"),
    retryBtn: document.getElementById("hazardBriefingRetryBtn"),
    soundBtn: document.getElementById("hazardBriefingSoundBtn"),
    clearBtn: document.getElementById("hazardBriefingClearBtn"),
    closeBtn: document.getElementById("hazardBriefingCloseBtn"),
    movementTip: document.getElementById("hazardBriefingMovementTip"),
    helpSection: document.getElementById("hazardBriefingHelpSection"),
    helpText: document.getElementById("hazardBriefingHelpText"),
    helpNext: document.getElementById("hazardBriefingHelpNext"),
    helpBtn: document.getElementById("hazardBriefingHelpBtn"),
    roomPanel: document.getElementById("roomHazardPanel"),
    roomTitle: document.getElementById("roomHazardPanelTitle"),
    roomScore: document.getElementById("roomHazardPanelScore"),
    roomCount: document.getElementById("roomHazardPanelCount"),
    roomAuto: document.getElementById("roomHazardPanelAuto"),
    roomList: document.getElementById("roomHazardList"),
    hudBlock: document.getElementById("hudRoomHazards"),
    hudTitle: document.getElementById("hudRoomHazardsTitle"),
    hudCount: document.getElementById("hudRoomHazardsCount"),
    hudAuto: document.getElementById("hudRoomHazardsAuto"),
    hudList: document.getElementById("hudRoomHazardsList"),
    trainingSummary: document.getElementById("hazardTrainingSummary"),
    reportOverlay: document.getElementById("roomTrainingReportOverlay"),
    reportTitle: document.getElementById("roomTrainingReportTitle"),
    reportSummary: document.getElementById("roomTrainingReportSummary"),
    reportMetrics: document.getElementById("roomTrainingReportMetrics"),
    reportWeakAreas: document.getElementById("roomTrainingReportWeakAreas"),
    reportRecommendation: document.getElementById("roomTrainingReportRecommendation"),
    reportCloseBtn: document.getElementById("roomTrainingReportCloseBtn"),
  };
}

function hazardTagRemainingTimeMmSs(index1Based) {
  const m = 10 + ((index1Based * 7) % 11);
  const s = (index1Based * 13) % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function wrapHeadlineLines(ctx, headline, maxW, maxLines) {
  const words = headline.split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const trial = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(trial).width <= maxW) {
      cur = trial;
    } else {
      if (cur) {
        lines.push(cur);
        cur = w;
      } else {
        let piece = w;
        while (piece.length > 3 && ctx.measureText(`${piece}...`).width > maxW) piece = piece.slice(0, -1);
        lines.push(piece + (piece.length < w.length ? "..." : ""));
      }
      if (lines.length >= maxLines) break;
    }
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  if (lines.length > maxLines) lines.length = maxLines;
  return lines;
}

const HAZARD_TAG_TEXT_SCALE = 1.5;
const HAZARD_TAG_WORLD_HEIGHT = 1.16;
const BEDROOM_LIST_MARKER_SCALE = 1.6;

function drawHazardTagPanelTexture(ctx, canvas, { headline, timeMmSs, hazardNum }) {
  const S = HAZARD_TAG_TEXT_SCALE;
  const w = canvas.width;
  const padX = 18 * S;
  const padY = 14 * S;
  const triH = Math.round(26 * S);
  const fzNum = Math.round(13 * S);
  const fzHead = Math.round(17 * S);
  const fzTime = Math.round(14 * S);
  const lineStep = Math.round(22 * S);
  const gapAfterHeadlines = 6 * S;
  const bottomPad = 8 * S;

  const headFont = `bold ${fzHead}px Arial, Helvetica, sans-serif`;
  const numFont = `600 ${fzNum}px Arial, Helvetica, sans-serif`;
  const timeFont = `${fzTime}px Arial, Helvetica, sans-serif`;

  ctx.font = headFont;
  const maxW = w - padX * 2 - Math.round(52 * S);
  const headLines = wrapHeadlineLines(ctx, headline, maxW, 3);
  const headlineBlockH = headLines.length * lineStep;
  const bodyH = Math.ceil(padY + 2 + headlineBlockH + gapAfterHeadlines + fzTime + bottomPad);
  const totalH = bodyH + triH + 4;
  canvas.height = totalH;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(38, 38, 42, 0.88)";
  ctx.fillRect(2, 2, w - 4, bodyH - 4);
  ctx.strokeStyle = "rgba(251, 191, 36, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(2.5, 2.5, w - 5, bodyH - 5);

  ctx.font = numFont;
  ctx.fillStyle = "rgba(148, 163, 184, 0.95)";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(`#${hazardNum}`, w - padX, padY);

  ctx.textAlign = "left";
  ctx.fillStyle = "#fbbf24";
  ctx.font = headFont;
  let y = padY + 2;
  for (const ln of headLines) {
    ctx.fillText(ln, padX, y);
    y += lineStep;
  }

  ctx.fillStyle = "rgba(248, 250, 252, 0.95)";
  ctx.font = timeFont;
  ctx.fillText(`Remaining time: ${timeMmSs}`, padX, y + gapAfterHeadlines);

  const triHalf = 20 * S;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - triHalf, bodyH - 4);
  ctx.lineTo(w * 0.5 + triHalf, bodyH - 4);
  ctx.lineTo(w * 0.5, h - 3);
  ctx.closePath();
  ctx.fillStyle = "#facc15";
  ctx.fill();
}

export function createGeminiStyleHazardTagGroup({ title, hazardNum = 1, timeMmSs = null }) {
  const g = new THREE.Group();
  g.name = "hazard_gemini_tag";
  const index1Based = Math.max(1, Math.floor(Number(hazardNum)) || 1);
  const headline = inferHazardTagHeadline(title || `Hazard ${index1Based}`);
  const time = timeMmSs ?? hazardTagRemainingTimeMmSs(index1Based);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 8;
  const ctx = canvas.getContext("2d");
  if (ctx) drawHazardTagPanelTexture(ctx, canvas, { headline, timeMmSs: time, hazardNum: index1Based });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;

  const spMat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(spMat);
  const aspect = canvas.width / canvas.height;
  const hWorld = HAZARD_TAG_WORLD_HEIGHT;
  sprite.scale.set(hWorld * aspect, hWorld, 1);
  sprite.position.y = hWorld * 0.52;
  g.add(sprite);
  return g;
}

function disposeGroup(group) {
  if (!group) return;
  group.traverse((child) => {
    child.geometry?.dispose?.();
    const material = child.material;
    if (Array.isArray(material)) material.forEach((m) => m?.dispose?.());
    else material?.dispose?.();
    if (material?.map) material.map.dispose?.();
  });
}

function loadTrainingStorage() {
  if (typeof window === "undefined" || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(HAZARD_PROGRESS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveTrainingStorage() {
  if (typeof window === "undefined" || !window.localStorage) return;
  const payload = {};
  for (const entry of registry) {
    payload[entry.storageKey] = {
      state: entry.training.state,
      identified: !!entry.training.identified,
      solving: !!entry.training.solving,
      resolved: !!entry.training.resolved,
      ignored: !!entry.training.ignored,
      cleared: !!entry.cleared,
      selectedSteps: Array.isArray(entry.training.selectedSteps) ? entry.training.selectedSteps.slice() : [],
      score: Number(entry.training.score || 0),
      unsafeActions: Number(entry.training.unsafeActions || 0),
      ruleChecksPassed: Number(entry.training.ruleChecksPassed || 0),
      ruleChecksFailed: Number(entry.training.ruleChecksFailed || 0),
      safeBranchCount: Number(entry.training.safeBranchCount || 0),
      unsafeBranchCount: Number(entry.training.unsafeBranchCount || 0),
      coachHintsUsed: Number(entry.training.coachHintsUsed || 0),
      explainersShown: Number(entry.training.explainersShown || 0),
      pointsAwarded: !!entry.training.pointsAwarded,
      identifyCategoryComplete: !!entry.training.identifyCategoryComplete,
      identifyRiskComplete: !!entry.training.identifyRiskComplete,
    };
  }
  try {
    window.localStorage.setItem(HAZARD_PROGRESS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota / privacy failures.
  }
}

function clearTrainingStorage() {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.removeItem(HAZARD_PROGRESS_STORAGE_KEY);
  } catch {
    // Ignore quota / privacy failures.
  }
}

function loadVoicePreference() {
  if (typeof window === "undefined" || !window.localStorage) return true;
  try {
    const raw = window.localStorage.getItem(HAZARD_VOICE_STORAGE_KEY);
    return raw == null ? true : raw === "true";
  } catch {
    return true;
  }
}

function saveVoicePreference() {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(HAZARD_VOICE_STORAGE_KEY, hazardVoiceEnabled ? "true" : "false");
  } catch {
    // Ignore storage issues.
  }
}

function stopHazardSpeech() {
  if (hazardSpeechTimer) {
    window.clearTimeout(hazardSpeechTimer);
    hazardSpeechTimer = null;
  }
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

function getAudioContext() {
  try {
    if (typeof window === "undefined") return null;
    if (!hazardAudioCtx || hazardAudioCtx.state === "closed") {
      hazardAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (hazardAudioCtx.state === "suspended") hazardAudioCtx.resume();
    return hazardAudioCtx;
  } catch {
    return null;
  }
}

function playHazardTone(kind = "info") {
  if (!hazardVoiceEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const settings = {
    identify: { freq: 540, dur: 0.16, type: "triangle", vol: 0.04 },
    info: { freq: 420, dur: 0.12, type: "sine", vol: 0.035 },
    correct: { freq: 660, dur: 0.14, type: "triangle", vol: 0.05 },
    wrong: { freq: 220, dur: 0.22, type: "sawtooth", vol: 0.04 },
    resolved: { freq: 780, dur: 0.24, type: "triangle", vol: 0.05 },
  }[kind] || { freq: 420, dur: 0.12, type: "sine", vol: 0.035 };

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = settings.type;
  osc.frequency.value = settings.freq;
  gain.gain.setValueAtTime(settings.vol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + settings.dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + settings.dur);
}

function getEnglishVoice(role = "supervisor") {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices().filter((voice) => voice.lang?.startsWith("en"));
  if (voices.length === 0) return null;
  const preferredSupervisor = voices.find((voice) => /david|mark|guy|george|james|microsoft/i.test(voice.name))
    || voices.find((voice) => /google|microsoft/i.test(voice.name))
    || voices[0];
  const preferredWorker = voices.find((voice) => voice !== preferredSupervisor && /zira|aria|jenny|samantha|female|heera|priya/i.test(voice.name))
    || voices.find((voice) => voice !== preferredSupervisor)
    || preferredSupervisor;
  return role === "worker" ? preferredWorker : preferredSupervisor;
}

function speakHazardLine(speaker, text, onDone = null) {
  if (!hazardVoiceEnabled || !text || typeof window === "undefined" || !window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(`${speaker}. ${text}`);
  const worker = speaker === "Worker";
  utterance.rate = worker ? 1.02 : 0.9;
  utterance.pitch = worker ? 1.08 : 0.88;
  utterance.volume = 0.95;
  const voice = getEnglishVoice(worker ? "worker" : "supervisor");
  if (voice) utterance.voice = voice;
  utterance.onend = () => {
    if (typeof onDone === "function") onDone();
  };
  window.speechSynthesis.speak(utterance);
}

function speakHazardSequence(lines, tone = "info") {
  if (!hazardVoiceEnabled || !Array.isArray(lines) || lines.length === 0) return;
  stopHazardSpeech();
  playHazardTone(tone);
  let index = 0;
  const next = () => {
    if (index >= lines.length) return;
    const line = lines[index++];
    if (!line?.text) {
      next();
      return;
    }
    speakHazardLine(line.speaker || "Supervisor", line.text, () => {
      const pauseMs = Number(line.pauseMs || 0);
      if (pauseMs > 0) {
        hazardSpeechTimer = window.setTimeout(() => {
          hazardSpeechTimer = null;
          next();
        }, pauseMs);
      } else {
        next();
      }
    });
  };
  next();
}

function speakHazardConversation(entry, stage, payload = "") {
  sceneActionRef?.(entry, stage, payload);
  const dialogue = entry?.oshaRecord?.dialogue || {};
  const sequence = entry?.oshaRecord?.correctSteps || entry?.oshaRecord?.correctControlSteps || [];
  const payloadObject = payload && typeof payload === "object" ? payload : null;
  const payloadText = typeof payload === "string" ? payload : "";
  if (stage === "identify") {
    speakHazardSequence([
      {
        speaker: "Worker",
        text: dialogue.workerIdentify || `Supervisor, I found ${entry?.oshaRecord?.title || "a hazard"}.`,
        pauseMs: 250,
      },
      {
        speaker: "Supervisor",
        text: dialogue.supervisorIdentify || entry?.oshaRecord?.learningMessage || "Good catch. Review the risk before solving it.",
        pauseMs: 180,
      },
      {
        speaker: "Supervisor",
        text: dialogue.supervisorObserve || "Observe the condition and confirm the source of the hazard before starting controls.",
      },
    ], "identify");
    return;
  }
  if (stage === "start-solving") {
    const firstStep = sequence[0] || "secure the area first";
    speakHazardSequence([
      {
        speaker: "Worker",
        text: dialogue.workerReady || "I understand. Tell me the safe control sequence.",
        pauseMs: 180,
      },
      {
        speaker: "Supervisor",
        text: dialogue.supervisorStartSolving || `Let's control it safely. Start with: ${firstStep}`,
      },
    ], "info");
    return;
  }
  if (stage === "wrong-step") {
    const expected = payloadObject?.expectedStep || sequence[payloadObject?.nextIndex ?? 0] || "the next safe control";
    const chosen = payloadObject?.chosenStep || payloadText;
    speakHazardSequence([
      {
        speaker: "Worker",
        text: chosen ? `I selected: ${chosen}.` : "I think I chose the next step.",
        pauseMs: 140,
      },
      {
        speaker: "Supervisor",
        text: `Wrong order. ${payloadObject?.reason || payloadText || "That control comes too early."}`,
        pauseMs: 150,
      },
      {
        speaker: "Supervisor",
        text: `Reset and choose this next safe action first: ${expected}.`,
      },
    ], "wrong");
    return;
  }
  if (stage === "correct-step") {
    const chosen = payloadObject?.chosenStep || payloadText || "that step";
    const nextIndex = Number(payloadObject?.nextIndex ?? 0);
    const nextStep = sequence[nextIndex] || "";
    const lines = [
      {
        speaker: "Worker",
        text: `Completed: ${chosen}.`,
        pauseMs: 120,
      },
      {
        speaker: "Supervisor",
        text: nextStep
          ? `Correct step. Continue with: ${nextStep}.`
          : "Correct step. Continue in the same safe order.",
      },
    ];
    speakHazardSequence(lines, "correct");
    return;
  }
  if (stage === "resolved") {
    speakHazardSequence([
      {
        speaker: "Worker",
        text: dialogue.workerResolved || "The control steps are complete and the area is ready for final confirmation.",
        pauseMs: 150,
      },
      {
        speaker: "Supervisor",
        text: dialogue.supervisorResolved || "Good work. This hazard is now controlled.",
      },
    ], "resolved");
  }
}

function syncVoiceButton() {
  const btn = getEls().soundBtn;
  if (!btn) return;
  btn.textContent = hazardVoiceEnabled ? "Voice: On" : "Voice: Off";
  btn.setAttribute("aria-pressed", hazardVoiceEnabled ? "true" : "false");
  btn.classList.toggle("active", hazardVoiceEnabled);
}

function trainingStorageKeyForEntry(entry) {
  const stableId =
    entry.object?.userData?.hazardId
    || entry.oshaRecord?.id
    || entry.briefing?.title
    || entry.listLabel
    || entry.id;
  return `${entry.zoneId}::${stableId}`;
}

function createStatusSprite(text, color) {
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 80;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect?.(10, 10, 140, 60, 16);
    if (!ctx.roundRect) {
      ctx.fillRect(10, 10, 140, 60);
    } else {
      ctx.fill();
    }
    ctx.fillStyle = "#04111f";
    ctx.font = "bold 38px Arial, Helvetica, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 80, 40);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
}

function createLabelSprite(text, color = "#0f172a", textColor = "#f8fafc", width = 360, height = 120) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = color;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(10, 10, width - 20, height - 20, 18);
      ctx.fill();
    } else {
      ctx.fillRect(10, 10, width - 20, height - 20);
    }
    ctx.fillStyle = textColor;
    ctx.font = "bold 24px Arial, Helvetica, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const maxChars = 26;
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    for (const word of words) {
      const attempt = line ? `${line} ${word}` : word;
      if (attempt.length <= maxChars) line = attempt;
      else {
        if (line) lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    const renderLines = lines.slice(0, 3);
    const lineHeight = 28;
    const startY = height * 0.5 - ((renderLines.length - 1) * lineHeight * 0.5);
    renderLines.forEach((renderLine, index) => {
      ctx.fillText(renderLine, width * 0.5, startY + index * lineHeight);
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
}

function createActionProp(kind, colorHex) {
  const color = new THREE.Color(colorHex || "#60a5fa");
  const accent = color.clone().offsetHSL(0, 0.05, -0.15);
  const group = new THREE.Group();

  if (kind === "barricade") {
    const coneMaterial = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.08 });
    const stripeMaterial = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    for (const x of [-0.16, 0.16]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 16), coneMaterial);
      cone.position.set(x, 0.11, 0);
      group.add(cone);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.028, 16), stripeMaterial);
      stripe.position.set(x, 0.09, 0);
      group.add(stripe);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.03), new THREE.MeshStandardMaterial({ color: accent }));
    bar.position.set(0, 0.19, 0);
    group.add(bar);
    return group;
  }

  if (kind === "isolate") {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.04), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
    group.add(plate);
    const bolt = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.018, 10, 20), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    bolt.rotation.z = 0.5;
    bolt.position.y = 0.04;
    group.add(bolt);
    return group;
  }

  if (kind === "notify") {
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.04), new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
    board.position.y = 0.02;
    group.add(board);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 14), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    pin.rotation.z = Math.PI / 2;
    pin.position.set(0, 0.12, 0.025);
    group.add(pin);
    return group;
  }

  if (kind === "repair") {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.14), new THREE.MeshStandardMaterial({ color, roughness: 0.62 }));
    box.position.y = 0.07;
    group.add(box);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 10, 18), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    handle.rotation.x = Math.PI / 2;
    handle.position.y = 0.16;
    group.add(handle);
    return group;
  }

  if (kind === "cleanup" || kind === "spill") {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 22), new THREE.MeshStandardMaterial({ color, roughness: 0.88 }));
    pad.position.y = 0.02;
    group.add(pad);
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.12, 16), new THREE.MeshStandardMaterial({ color: accent, roughness: 0.55 }));
    bucket.position.set(0.14, 0.06, 0);
    group.add(bucket);
    return group;
  }

  if (kind === "guard" || kind === "stabilize") {
    for (const x of [-0.14, 0.14]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.035), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
      post.position.set(x, 0.12, 0);
      group.add(post);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.03), new THREE.MeshStandardMaterial({ color: accent, roughness: 0.5 }));
    rail.position.set(0, 0.18, 0);
    group.add(rail);
    return group;
  }

  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 20), new THREE.MeshStandardMaterial({ color, roughness: 0.58 }));
  badge.position.y = 0.02;
  group.add(badge);
  return group;
}

function buildEntryActionVisuals(entry) {
  if (!sceneRef || !entry?.object) return null;
  const completedCount = Array.isArray(entry.training?.selectedSteps) ? entry.training.selectedSteps.length : 0;
  if (entry.training?.resolved) return null;
  if (completedCount <= 0) return null;

  entry.object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(entry.object);
  if (box.isEmpty()) return null;

  const plan = buildHazardVisualActionPlan(entry.oshaRecord, entry.oshaRecord?.category);
  const completedPlan = plan.slice(0, completedCount);
  const group = new THREE.Group();
  group.name = "hazard_action_visuals";
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 0.45) * 0.5 + 0.28;
  const baseY = box.min.y + 0.02;

  completedPlan.forEach((item, index) => {
    const angle = (Math.PI * 0.5) + ((Math.PI * 2) * (index / Math.max(completedPlan.length, 3)));
    const anchor = new THREE.Group();
    anchor.position.set(
      center.x + Math.cos(angle) * radius,
      baseY,
      center.z + Math.sin(angle) * radius,
    );
    const prop = createActionProp(item.kind, item.color);
    anchor.add(prop);
    const label = createLabelSprite(item.shortLabel, item.color, "#04111f", 360, 112);
    label.scale.set(1.36, 0.44, 1);
    label.position.set(0, 0.46, 0);
    anchor.add(label);
    group.add(anchor);
  });
  return group;
}

function getEntrySubtype(entry) {
  return entry?.subtype
    || entry?.object?.userData?.hazardLogic?.subtype
    || entry?.oshaRecord?.id
    || "room_hazard";
}

function createResolvedBadge(label, color = "#22c55e", textColor = "#052e16") {
  const sprite = createLabelSprite(label, color, textColor, 340, 104);
  sprite.scale.set(0.86, 0.24, 1);
  return sprite;
}

function createResolvedAreaVisual(entry, box) {
  const subtype = getEntrySubtype(entry);
  const center = box.getCenter(new THREE.Vector3());
  const baseY = box.min.y + 0.02;
  const spanX = Math.max(box.max.x - box.min.x, 0.35);
  const spanZ = Math.max(box.max.z - box.min.z, 0.35);
  const group = new THREE.Group();
  group.name = "hazard_resolved_visual";

  if (/spill|rubble_cluster|scattered_tools|scattered_fasteners|material_clutter|blocked_path|blocked_exit|rope_trip/.test(subtype)) {
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.max(spanX, spanZ) * 0.55, Math.max(spanX, spanZ) * 0.55, 0.025, 28),
      new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.92, metalness: 0.04, transparent: true, opacity: 0.9 }),
    );
    floor.position.set(center.x, baseY, center.z);
    group.add(floor);
    const badge = createResolvedBadge("Area cleaned");
    badge.position.set(center.x, box.max.y + 0.42, center.z);
    group.add(badge);
    return group;
  }

  if (/open_distribution_panel|improper_wiring|exposed_cable|loose_wire_bundle/.test(subtype)) {
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(spanX * 0.7, 0.28), Math.max(box.max.y - box.min.y, 0.35), 0.05),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.48 }),
    );
    cover.position.set(center.x, center.y, center.z);
    group.add(cover);
    const badge = createResolvedBadge("Panel secured");
    badge.position.set(center.x, box.max.y + 0.42, center.z);
    group.add(badge);
    return group;
  }

  if (/floor_opening/.test(subtype)) {
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(spanX * 0.96, 0.45), 0.05, Math.max(spanZ * 0.96, 0.45)),
      new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.72, metalness: 0.18 }),
    );
    cover.position.set(center.x, baseY + 0.02, center.z);
    group.add(cover);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(spanX * 0.72, 0.28), 0.01, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.8 }),
    );
    stripe.position.set(center.x, baseY + 0.05, center.z);
    group.add(stripe);
    const badge = createResolvedBadge("Opening covered");
    badge.position.set(center.x, box.max.y + 0.42, center.z);
    group.add(badge);
    return group;
  }

  if (/unsafe_ladder/.test(subtype)) {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.58, metalness: 0.28 });
    const rungMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.42, metalness: 0.22 });
    for (const x of [-0.14, 0.14]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.82, 0.04), postMat);
      rail.position.set(center.x + x, baseY + 0.41, center.z);
      group.add(rail);
    }
    for (let i = 0; i < 4; i += 1) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.03), rungMat);
      rung.position.set(center.x, baseY + 0.18 + (i * 0.17), center.z);
      group.add(rung);
    }
    const badge = createResolvedBadge("Ladder secured");
    badge.position.set(center.x, box.max.y + 0.42, center.z);
    group.add(badge);
    return group;
  }

  if (/unsafe_scaffold|unsafe_scaffold_plank/.test(subtype)) {
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.52, metalness: 0.36 });
    const plankMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.82, metalness: 0.08 });
    const width = Math.max(spanX, 0.8);
    const depth = Math.max(spanZ, 0.28);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.05, depth), plankMat);
    plank.position.set(center.x, baseY + 0.14, center.z);
    group.add(plank);
    for (const x of [-width * 0.45, width * 0.45]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.04), railMat);
      post.position.set(center.x + x, baseY + 0.31, center.z);
      group.add(post);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, 0.03), railMat);
    rail.position.set(center.x, baseY + 0.54, center.z);
    group.add(rail);
    const badge = createResolvedBadge("Scaffold secured");
    badge.position.set(center.x, box.max.y + 0.5, center.z);
    group.add(badge);
    return group;
  }

  if (/wall_damage|slab_crack|ceiling_damage|false_ceiling_damage|lintel_damage|lintel_misaligned|spalling_concrete|exposed_rebar/.test(subtype)) {
    const patch = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(spanX * 0.72, 0.28), Math.max(box.max.y - box.min.y, 0.26), Math.max(spanZ * 0.14, 0.04)),
      new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.88, metalness: 0.02 }),
    );
    patch.position.set(center.x, center.y, center.z);
    group.add(patch);
    const badge = createResolvedBadge("Surface repaired");
    badge.position.set(center.x, box.max.y + 0.42, center.z);
    group.add(badge);
    return group;
  }

  const badge = createResolvedBadge("Hazard resolved");
  badge.position.set(center.x, box.max.y + 0.42, center.z);
  group.add(badge);
  return group;
}

function captureOriginalVisualState(entry) {
  if (!entry?.object || entry.originalVisualState) return;
  const meshStates = [];
  entry.object.traverse((child) => {
    if (!child?.isMesh || !child.material) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    meshStates.push({
      mesh: child,
      visible: child.visible,
      materials: materials.map((material) => ({
        color: material.color?.getHex?.() ?? null,
        emissive: material.emissive?.getHex?.() ?? null,
        opacity: Number.isFinite(material.opacity) ? material.opacity : 1,
        transparent: !!material.transparent,
      })),
    });
  });
  entry.originalVisualState = {
    visible: entry.object.visible,
    meshStates,
  };
}

function restoreOriginalVisualState(entry) {
  if (!entry?.object || !entry.originalVisualState) return;
  entry.object.visible = entry.originalVisualState.visible;
  for (const meshState of entry.originalVisualState.meshStates || []) {
    if (!meshState.mesh) continue;
    meshState.mesh.visible = meshState.visible;
    const materials = Array.isArray(meshState.mesh.material) ? meshState.mesh.material : [meshState.mesh.material];
    meshState.materials.forEach((saved, index) => {
      const material = materials[index];
      if (!material) return;
      if (saved.color != null && material.color) material.color.setHex(saved.color);
      if (saved.emissive != null && material.emissive) material.emissive.setHex(saved.emissive);
      material.opacity = saved.opacity;
      material.transparent = saved.transparent;
    });
  }
}

function applyResolvedVisualState(entry) {
  if (!entry?.object || !entry.training?.resolved) return;
  captureOriginalVisualState(entry);
  restoreOriginalVisualState(entry);
  const subtype = getEntrySubtype(entry);
  const hideOriginal = /spill|rubble_cluster|scattered_tools|scattered_fasteners|material_clutter|blocked_path|blocked_exit|rope_trip|open_distribution_panel|improper_wiring|exposed_cable|loose_wire_bundle|floor_opening/.test(subtype);
  if (hideOriginal) {
    entry.object.visible = false;
    entry.object.traverse((child) => {
      child.visible = false;
    });
  } else {
    entry.object.visible = true;
    entry.object.traverse((child) => {
      if (!child?.isMesh || !child.material) return;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => {
        if (material.color) material.color.lerp(new THREE.Color(0xcbd5e1), 0.58);
        if (material.emissive) material.emissive.setHex(0x052e16);
        material.transparent = true;
        material.opacity = Math.min(Number(material.opacity || 1), 0.72);
      });
    });
  }

  if (entry.resolvedVisualGroup?.parent) entry.resolvedVisualGroup.parent.remove(entry.resolvedVisualGroup);
  disposeGroup(entry.resolvedVisualGroup);
  entry.object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(entry.object);
  if (!box.isEmpty()) {
    entry.resolvedVisualGroup = createResolvedAreaVisual(entry, box);
    if (entry.resolvedVisualGroup && sceneRef) sceneRef.add(entry.resolvedVisualGroup);
  }
}

function clearResolvedVisualState(entry) {
  if (!entry) return;
  restoreOriginalVisualState(entry);
  if (entry.resolvedVisualGroup?.parent) entry.resolvedVisualGroup.parent.remove(entry.resolvedVisualGroup);
  disposeGroup(entry.resolvedVisualGroup);
  entry.resolvedVisualGroup = null;
}

function syncEntryActionVisuals(entry) {
  if (!entry) return;
  if (entry.actionVisuals?.parent) entry.actionVisuals.parent.remove(entry.actionVisuals);
  disposeGroup(entry.actionVisuals);
  entry.actionVisuals = buildEntryActionVisuals(entry);
  if (entry.actionVisuals && sceneRef) sceneRef.add(entry.actionVisuals);
  if (entry.training?.resolved) {
    clearHazardStepModelVisuals(entry);
    applyResolvedVisualState(entry);
  } else {
    clearResolvedVisualState(entry);
    syncHazardStepModelVisuals(entry);
  }
}

function buildStatusMarker(entry) {
  if (!sceneRef || !entry?.object) return null;
  entry.object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(entry.object);
  if (box.isEmpty()) return null;
  const group = new THREE.Group();
  group.name = "hazard_state_marker";

  const state = entry.training?.resolved
    ? "resolved"
    : entry.training?.identified || entry.training?.solving
      ? "identified"
      : "visible";

  const color = state === "resolved" ? 0x22c55e : state === "identified" ? 0xfacc15 : 0xf97316;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.09, 0.16, 24),
    new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.01;
  group.add(ring);

  const markerText = state === "resolved" ? "OK" : state === "identified" ? "ID" : "!";
  const sprite = createStatusSprite(markerText, `#${color.toString(16).padStart(6, "0")}`);
  sprite.scale.set(1.04, 0.52, 1);
  sprite.position.y = 0.48;
  group.add(sprite);

  group.position.set((box.min.x + box.max.x) * 0.5, box.max.y + 0.08, (box.min.z + box.max.z) * 0.5);
  group.visible = !!hazardTagsVisible;
  return group;
}

function syncEntryStateMarker(entry) {
  if (!entry) return;
  if (entry.stateMarker?.parent) entry.stateMarker.parent.remove(entry.stateMarker);
  disposeGroup(entry.stateMarker);
  entry.stateMarker = null;
}

function applyStoredTrainingState(entry) {
  const stored = loadTrainingStorage()[entry.storageKey];
  if (!stored) return;
  entry.training.state = stored.state || entry.training.state;
  entry.training.identified = !!stored.identified;
  entry.training.solving = !!stored.solving;
  entry.training.resolved = !!stored.resolved;
  entry.training.ignored = !!stored.ignored;
  entry.cleared = !!stored.cleared;
  entry.training.score = Number(stored.score || 0);
  entry.training.unsafeActions = Number(stored.unsafeActions || 0);
  entry.training.ruleChecksPassed = Number(stored.ruleChecksPassed || 0);
  entry.training.ruleChecksFailed = Number(stored.ruleChecksFailed || 0);
  entry.training.safeBranchCount = Number(stored.safeBranchCount || 0);
  entry.training.unsafeBranchCount = Number(stored.unsafeBranchCount || 0);
  entry.training.coachHintsUsed = Number(stored.coachHintsUsed || 0);
  entry.training.explainersShown = Number(stored.explainersShown || 0);
  entry.training.pointsAwarded = !!stored.pointsAwarded;
  entry.training.selectedSteps = Array.isArray(stored.selectedSteps) ? stored.selectedSteps.slice() : [];
  entry.training.sequenceIndex = entry.training.selectedSteps.length;
  entry.training.firstControlCorrect = entry.training.sequenceIndex > 0;
  entry.training.fullSequenceCorrect = entry.cleared || entry.training.sequenceIndex >= (entry.oshaRecord?.correctSteps?.length || 0);
  entry.training.controlled = !!entry.cleared;
  entry.training.identifyCategoryComplete = !!stored.identifyCategoryComplete;
  entry.training.identifyRiskComplete = !!stored.identifyRiskComplete;
  entry.training.awaitingRetry = false;
}

function syncTrainingModeButtons(mode) {
  const identifyBtn = document.getElementById("identifyHazardModeBtn");
  const controlBtn = document.getElementById("controlHazardModeBtn");
  identifyBtn?.classList.toggle("active", mode !== "control");
  controlBtn?.classList.toggle("active", mode === "control");
}

function buildInitialTrainingState() {
  return {
    state: "visible",
    identified: false,
    solving: false,
    resolved: false,
    controlStarted: false,
    firstControlCorrect: false,
    fullSequenceCorrect: false,
    controlled: false,
    ignored: false,
    awaitingRetry: false,
    pointsAwarded: false,
    sequenceIndex: 0,
    selectedSteps: [],
    score: 0,
    unsafeActions: 0,
    ruleChecksPassed: 0,
    ruleChecksFailed: 0,
    safeBranchCount: 0,
    unsafeBranchCount: 0,
    coachHintsUsed: 0,
    explainersShown: 0,
    scoreEvents: [],
    identifyCategoryComplete: false,
    identifyRiskComplete: false,
  };
}

function resetEntryTrainingState(entry) {
  if (!entry) return;
  entry.cleared = false;
  clearResolvedVisualState(entry);
  if (entry.clearedMarker?.parent) entry.clearedMarker.parent.remove(entry.clearedMarker);
  disposeGroup(entry.clearedMarker);
  entry.clearedMarker = null;
  entry.legacyRoundIndex = 0;
  entry.training = buildInitialTrainingState();
  entry.lastTutorResult = null;
  if (entry.object) {
    entry.object.visible = true;
    entry.object.traverse((child) => {
      child.visible = true;
    });
  }
  if (!entry.listIndexMarker) attachListIndexMarker(entry);
  syncEntryStateMarker(entry);
  syncEntryActionVisuals(entry);
}

function isBedroomHazardListEntry(entry) {
  const id = String(entry?.zoneId || "").toLowerCase();
  const name = String(entry?.zoneName || "").toLowerCase();
  if (id.includes("bedroom") || name.includes("bedroom")) return true;
  if (id === "gmodel-locked-toilet-v1") return true;
  return false;
}

function removeListIndexMarker(entry) {
  if (!entry?.listIndexMarker) return;
  if (entry.listIndexMarker.parent) entry.listIndexMarker.parent.remove(entry.listIndexMarker);
  disposeGroup(entry.listIndexMarker);
  entry.listIndexMarker = null;
}

function attachListIndexMarker(entry) {
  removeListIndexMarker(entry);
  syncEntryStateMarker(entry);
  ensureEntryHighlightRing(entry);
}

function createClearedFloorMarker(centerXZ, floorY) {
  const g = new THREE.Group();
  g.name = "hazard_cleared_marker";

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.62, 40),
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(centerXZ.x, floorY + 0.018, centerXZ.z);
  g.add(ring);

  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 32),
    new THREE.MeshBasicMaterial({
      color: 0x15803d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(centerXZ.x, floorY + 0.02, centerXZ.z);
  g.add(disc);

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 256, 128);
    ctx.fillStyle = "#ecfdf5";
    ctx.font = "bold 44px Arial,Helvetica,sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CLEARED", 128, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(1.35, 0.67, 1);
  sprite.position.set(centerXZ.x, floorY + 0.55, centerXZ.z);
  g.add(sprite);
  return g;
}

function priorBlockingUncleared(_entry) {
  return false;
}

function getVisibleListEntries(zoneId) {
  return getRoomEntries(zoneId).slice().sort((a, b) => a.sortIndex - b.sortIndex);
}

function isEntryListHighlighted(entry) {
  if (!entry || isFinalized(entry)) return false;
  return nearHighlightEntryIds.has(entry.id) || !!entry.training?.identified;
}

function canOpenEntryFromList(entry) {
  return !!entry && !isFinalized(entry);
}

function ensureEntryDetected(entry, { manual = false } = {}) {
  if (!entry || entry.training?.identified || isFinalized(entry)) return true;
  if (nearHighlightEntryIds.has(entry.id)) {
    return identifyEntryFromProximity(entry);
  }
  if (manual) {
    return identifyEntryManually(entry);
  }
  return false;
}

function isFinalized(entry) {
  return !!(entry?.training?.controlled || entry?.training?.ignored || entry?.cleared);
}

function getRoomEntries(zoneId) {
  return registry.filter((entry) => entry.zoneId === zoneId);
}

function recordScore(entry, outcome, prompt = "") {
  if (!entry?.training || !outcome || !Number.isFinite(outcome.delta)) return;
  entry.training.score += outcome.delta;
  entry.training.scoreEvents.push({
    delta: outcome.delta,
    reason: outcome.reason,
    prompt,
    at: Date.now(),
  });
  if (outcome.reason === "unsafeAction") entry.training.unsafeActions += 1;
}

function recordRuleCheck(entry, {
  passed = false,
  prompt = "",
  branch = "",
  coachHintShown = false,
  explainerShown = false,
} = {}) {
  if (!entry?.training) return;
  if (passed) {
    entry.training.ruleChecksPassed += 1;
    entry.training.safeBranchCount += 1;
  } else {
    entry.training.ruleChecksFailed += 1;
    entry.training.unsafeBranchCount += 1;
  }
  if (coachHintShown) entry.training.coachHintsUsed += 1;
  if (explainerShown) entry.training.explainersShown += 1;
  entry.training.scoreEvents.push({
    delta: 0,
    reason: passed ? "ruleCheckPassed" : "ruleCheckFailed",
    prompt,
    branch: branch || (passed ? "safe" : "unsafe"),
    at: Date.now(),
  });
  emitTrainingEvent("hazard_rule_check", {
    hazardId: entry.id,
    zoneId: entry.zoneId,
    listLabel: entry.listLabel,
    prompt,
    passed: !!passed,
    branch: branch || (passed ? "safe" : "unsafe"),
    coachHintShown: !!coachHintShown,
    explainerShown: !!explainerShown,
  });
}

function setQuizFeedback(text, tone = "") {
  const els = getEls();
  if (!els.quizFeedback) return;
  els.quizFeedback.textContent = text || "";
  els.quizFeedback.className = `hazard-quiz-feedback${tone ? ` hazard-quiz-feedback--${tone}` : ""}`;
}

function hideHelpPanel() {
  hazardHelpPanelVisible = false;
  const els = getEls();
  if (els.helpSection) els.helpSection.hidden = true;
  if (els.helpBtn) els.helpBtn.classList.remove("hazard-briefing-btn--help-active");
}

function syncHelpButtonState() {
  const els = getEls();
  if (!els.helpBtn) return;
  els.helpBtn.classList.toggle("hazard-briefing-btn--help-active", hazardHelpPanelVisible);
  els.helpBtn.setAttribute("aria-expanded", hazardHelpPanelVisible ? "true" : "false");
}

function buildStuckHelpContent(entry) {
  if (!entry) {
    return {
      text: "Walk the work area with WASD, look with the mouse, and approach hazards. The full list stays on the right — walk near one until it highlights, then open it to solve.",
      nextLabel: "",
      nextValue: "",
      phase: "general",
    };
  }

  if (entry.workerProfile) {
    const rounds = Array.isArray(entry.quizRounds) ? entry.quizRounds : [];
    const round = rounds[entry.legacyRoundIndex];
    const correct = (round?.options || []).find((item) => item.correct);
    return {
      text: round?.prompt
        ? `Read the question and pick the safest option. If unsure, eliminate choices that skip source controls or PPE-only fixes.`
        : "Complete the quiz rounds, then mark the hazard cleared.",
      nextLabel: correct ? "Suggested answer" : "",
      nextValue: correct?.label || "",
      phase: "legacy-quiz",
    };
  }

  const bundle = ensureEntryGroundTruth(entry);
  const record = bundle?.osha_record || entry.oshaRecord || {};
  const sequence = record.correctSteps || record.correctControlSteps || entry.briefing?.steps || [];
  const selected = Array.isArray(entry.training?.selectedSteps) ? entry.training.selectedSteps : [];
  const hierarchyNote = bundle?.hierarchy_of_controls_note || "Eliminate or isolate the hazard before relying on PPE alone.";

  if (hazardTrainingMode !== "control" && !entry.training?.identified) {
    if (!entry.training?.identifyCategoryComplete) {
      const correct = record.identifyQuestion?.options?.find(
        (item) => item?.id === bundle?.correct_identify?.category_option_id,
      );
      return {
        text: `Match the hazard to the OSHA-inspired category. Read "Short explanation" and "Risk level" above, then pick the category that fits best.`,
        nextLabel: "Try this category",
        nextValue: correct?.label || "Review the hazard description and risk text.",
        phase: "identify-category",
      };
    }
    if (!entry.training?.identifyRiskComplete) {
      const correct = record.riskQuestion?.options?.find(
        (item) => item?.id === bundle?.correct_identify?.risk_option_id,
      );
      return {
        text: `Name the primary risk before controls. Focus on what could injure a worker if nothing is changed.`,
        nextLabel: "Primary risk to select",
        nextValue: correct?.label || "Review the risk description in the card above.",
        phase: "identify-risk",
      };
    }
    return {
      text: "Identification complete. Click Start solving, then choose controls in the correct OSHA-grounded order.",
      nextLabel: "Next action",
      nextValue: "Start solving",
      phase: "identified",
    };
  }

  if (!entry.training?.identified) {
    return {
      text: "Switch to Identify Hazard mode (top bar), walk to the hazard or open it from the list, then answer the category and risk questions.",
      nextLabel: "Next action",
      nextValue: "Identify this hazard first",
      phase: "locked",
    };
  }

  if (entry.training?.awaitingRetry) {
    return {
      text: `Your last choice was out of order or unsafe. Click Retry, then follow source controls first. ${hierarchyNote}`,
      nextLabel: "Next correct step",
      nextValue: sequence[selected.length] || sequence[0] || "Review the control sequence list below.",
      phase: "retry",
    };
  }

  if (!entry.training?.firstControlCorrect) {
    const correct = record.controlQuestion?.firstActionOptions?.find(
      (item) => item?.id === bundle?.correct_control?.first_action_id,
    );
    return {
      text: `Pick the safest FIRST action — secure the area or remove the source hazard before cleanup or PPE-only steps. Hover options to preview each action in 3D.`,
      nextLabel: "Safest first control",
      nextValue: correct?.label || sequence[0] || "Pause work and isolate the hazard.",
      phase: "control-first",
    };
  }

  if (entry.training?.fullSequenceCorrect || selected.length >= sequence.length) {
    return {
      text: "All control steps are in the correct order. Apply the fix in the scene, then clear the hazard to continue the room.",
      nextLabel: "Next action",
      nextValue: "Apply fix and clear hazard",
      phase: "ready-to-clear",
    };
  }

  const nextIndex = selected.length;
  const expectedStep = sequence[nextIndex];
  const completed = selected.length > 0 ? `Completed: ${selected.join(" → ")}. ` : "";
  return {
    text: `${completed}Choose step ${nextIndex + 1} of ${sequence.length} in order. Hover a button to preview that action on the hazard model.`,
    nextLabel: `Step ${nextIndex + 1} to pick now`,
    nextValue: expectedStep || "Review the correct control sequence list below.",
    phase: "control-sequence",
  };
}

function formatHelpNextStep(help) {
  if (!help) return "";
  if (help.nextLabel && help.nextValue) return `${help.nextLabel}: ${help.nextValue}`;
  return help.text || "";
}

export function getPlayerNextStepGuidance(zoneId = null) {
  if (modalOpen && activeFlowEntry) {
    const help = buildStuckHelpContent(activeFlowEntry);
    return {
      nextStep: formatHelpNextStep(help) || "Follow the steps on the right hazard panel.",
      phase: help.phase,
      inPanel: true,
    };
  }

  if (!zoneId) {
    return {
      nextStep: "Pick a room or viewpoint, then walk the route and watch for numbered yellow hazard tags.",
      phase: "explore",
    };
  }

  const entries = getRoomEntries(zoneId).slice().sort((a, b) => a.sortIndex - b.sortIndex);
  const openEntries = entries.filter((entry) => !isFinalized(entry));
  if (openEntries.length === 0) {
    return {
      nextStep: "This area is complete — review the training report or move to another room.",
      phase: "complete",
    };
  }

  const mode = hazardTrainingMode;
  const detected = openEntries.filter((entry) => entry.training?.identified);
  if (detected.length === 0) {
    return {
      nextStep: "All hazards are listed on the right. Open any hazard manually, or walk near one to highlight it.",
      phase: "identify",
    };
  }

  if (mode !== "control") {
    const target = detected.find((entry) => !entry.training?.fullSequenceCorrect && !entry.cleared) || detected[0];
    const hazardTitle = target.oshaRecord?.title || target.listLabel || "detected hazard";
    return {
      nextStep: `Open "${hazardTitle}" from the right list and complete identify + control steps. Solve detected hazards in any order.`,
      phase: "identify",
    };
  }

  const target = detected.find((entry) => !isFinalized(entry)) || detected[0];
  const hazardTitle = target.oshaRecord?.title || target.listLabel || "detected hazard";
  if (!target.training?.identified) {
    return {
      nextStep: "Walk near a hazard until it highlights in the list, then open it to solve.",
      phase: "identify",
    };
  }
  if (target.training?.fullSequenceCorrect) {
    return {
      nextStep: `"${hazardTitle}" is ready — click Apply fix and clear hazard on the right panel.`,
      phase: "ready-to-clear",
    };
  }
  if (target.training?.solving || target.training?.controlStarted) {
    return {
      nextStep: `Continue "${hazardTitle}" — pick the next safe control step in the right panel.`,
      phase: "solving",
    };
  }
  return {
    nextStep: `Open "${hazardTitle}" from the right list and click Start solving. You can solve detected hazards in any order.`,
    phase: "control",
  };
}

function syncMovementTagline(entry) {
  const els = getEls();
  if (!els.movementTip) return;
  if (!entry) {
    els.movementTip.textContent = MOVEMENT_TIP_PATROL;
    return;
  }
  if (entry.workerProfile) {
    els.movementTip.textContent = MOVEMENT_TIP_IDENTIFY;
    return;
  }
  if (entry.training?.fullSequenceCorrect) {
    els.movementTip.textContent = MOVEMENT_TIP_READY_CLEAR;
    return;
  }
  if (hazardTrainingMode === "control" && entry.training?.controlStarted) {
    els.movementTip.textContent = MOVEMENT_TIP_SOLVING;
    return;
  }
  if (!entry.training?.identified || hazardTrainingMode === "identify") {
    els.movementTip.textContent = MOVEMENT_TIP_IDENTIFY;
    return;
  }
  els.movementTip.textContent = MOVEMENT_TIP_IDENTIFY;
}

function showHelpPanel(entry) {
  const els = getEls();
  if (!els.helpSection || !els.helpText) return;
  const help = buildStuckHelpContent(entry);
  els.helpText.textContent = help.text;
  if (els.helpNext) {
    els.helpNext.textContent = help.nextLabel && help.nextValue
      ? `${help.nextLabel}: ${help.nextValue}`
      : "";
  }
  els.helpSection.hidden = false;
  hazardHelpPanelVisible = true;
  syncHelpButtonState();
  if (entry?.training) {
    entry.training.coachHintsUsed = Number(entry.training.coachHintsUsed || 0) + 1;
    entry.training.scoreEvents.push({
      delta: 0,
      reason: "coachHint",
      prompt: "Help requested",
      at: Date.now(),
    });
    saveTrainingStorage();
  }
  emitTrainingEvent("hazard_help_requested", {
    hazardId: entry?.id || "",
    zoneId: entry?.zoneId || "",
    listLabel: entry?.listLabel || "",
    phase: help.phase,
    nextStep: help.nextValue || "",
  });
  setStatusRef("Help shown — follow the suggested next step on the right panel.");
}

function toggleHelpPanel(entry) {
  if (hazardHelpPanelVisible) {
    hideHelpPanel();
    setStatusRef("Help panel hidden.");
    return;
  }
  showHelpPanel(entry);
}

function refreshHelpPanelIfVisible(entry) {
  if (!hazardHelpPanelVisible || !entry) return;
  const help = buildStuckHelpContent(entry);
  const els = getEls();
  if (els.helpText) els.helpText.textContent = help.text;
  if (els.helpNext) {
    els.helpNext.textContent = help.nextLabel && help.nextValue
      ? `${help.nextLabel}: ${help.nextValue}`
      : "";
  }
}

function hideActionButtons() {
  const els = getEls();
  if (els.startBtn) {
    els.startBtn.hidden = true;
    els.startBtn.disabled = true;
  }
  if (els.nextBtn) {
    els.nextBtn.hidden = true;
    els.nextBtn.disabled = true;
  }
  if (els.retryBtn) {
    els.retryBtn.hidden = true;
    els.retryBtn.disabled = true;
  }
  if (els.clearBtn) {
    els.clearBtn.hidden = true;
    els.clearBtn.disabled = true;
  }
}

function setActiveHazardTagEntry(entry) {
  activeHazardTagEntryId = entry?.id || "";
  for (const candidate of registry) {
    if (candidate.listIndexMarker) candidate.listIndexMarker.visible = false;
    if (candidate.stateMarker) candidate.stateMarker.visible = false;
  }
}

function summarizeGroundTruthAnswer(entry) {
  const bundle = ensureEntryGroundTruth(entry);
  const record = bundle?.osha_record || {};
  const categoryAnswer = record.identifyQuestion?.options?.find((item) => item?.id === bundle?.correct_identify?.category_option_id)?.label || "—";
  const riskAnswer = record.riskQuestion?.options?.find((item) => item?.id === bundle?.correct_identify?.risk_option_id)?.label || "—";
  const firstAction = record.controlQuestion?.firstActionOptions?.find((item) => item?.id === bundle?.correct_control?.first_action_id)?.label || "—";
  const steps = Array.isArray(record.correctSteps) && record.correctSteps.length > 0 ? record.correctSteps.join(" -> ") : "—";
  return `Category: ${categoryAnswer}\nRisk: ${riskAnswer}\nFirst control: ${firstAction}\nFull sequence: ${steps}`;
}

function getEntryProgressText(entry) {
  if (!entry || entry.training?.ignored) return "Training skipped before completion.";
  if (entry.cleared || entry.training?.controlled) return "Control steps complete. Hazard cleared.";
  if (entry.training?.solving) return "Solving in progress. Pick the next step in the correct order.";
  if (entry.training?.fullSequenceCorrect) return "Control sequence complete. Apply the fix and clear the hazard.";
  if (entry.training?.identified) return "Detected. Open from the list to review and solve one by one.";
  if (nearHighlightEntryIds.has(entry.id)) return "Nearby — highlighted. Click to identify and solve.";
  return "Click Open hazard to solve manually, or walk closer to auto-highlight.";
}

function populateControlSteps(entry) {
  const els = getEls();
  if (!els.controlSteps) return;
  els.controlSteps.innerHTML = "";
  const steps = entry?.oshaRecord?.correctControlSteps || entry?.briefing?.steps || [];
  for (const line of steps) {
    const li = document.createElement("li");
    li.textContent = line;
    els.controlSteps.appendChild(li);
  }
}

function refreshModalDetails(entry) {
  const els = getEls();
  if (!entry || !els.title) return;
  const osha = entry.oshaRecord;
  els.title.textContent = `${entry.listLabel} - ${osha?.title || entry.briefing.title}`;
  if (els.category) {
    els.category.textContent = `Hazard type: ${osha?.type || osha?.category || "General hazard"}`;
  }
  if (els.severity) {
    els.severity.textContent = osha?.severity || "Medium";
  }
  if (els.observation) {
    const description = osha?.description || (Array.isArray(osha?.observationClues) ? osha.observationClues.join(" ") : "Observe the condition before acting.");
    els.observation.textContent = `Short explanation: ${description}`;
  }
  if (els.risk) {
    els.risk.textContent = `Risk level: ${osha?.severity || "Medium"} - ${osha?.riskDescription || "Review the hazard and select safe controls."}`;
  }
  if (els.oshaReason) {
    els.oshaReason.textContent = `OSHA-related safety reason: ${osha?.oshaReason || osha?.oshaReferenceLabel || "Follow site-safe controls before reopening the area."}`;
  }
  if (els.learning) {
    els.learning.textContent = osha?.learningMessage || "";
  }
  if (els.wrongFeedback) {
    els.wrongFeedback.textContent = `Wrong answer feedback: ${osha?.wrongActionFeedback || "Use source controls before relying on PPE."}`;
  }
  if (els.disclaimer) els.disclaimer.textContent = OSHA_SIMULATION_DISCLAIMER;
  if (els.score) els.score.textContent = `Hazard score: ${entry.training?.score || 0}`;
  if (els.resourceLink) {
    els.resourceLink.href = osha?.resourceLink || "#";
    els.resourceLink.hidden = !osha?.resourceLink;
  }
  const canShowSolvedAnswers = !!(entry.training?.fullSequenceCorrect || entry.training?.controlled || entry.cleared);
  if (els.groundTruthSection) els.groundTruthSection.hidden = !canShowSolvedAnswers;
  if (els.groundTruth) {
    els.groundTruth.textContent = summarizeGroundTruthAnswer(entry);
  }
  if (els.selectedSteps) {
    els.selectedSteps.innerHTML = "";
    const selected = Array.isArray(entry.training?.selectedSteps) ? entry.training.selectedSteps : [];
    for (const step of selected) {
      const li = document.createElement("li");
      li.textContent = step;
      els.selectedSteps.appendChild(li);
    }
  }
  populateControlSteps(entry);
  syncMovementTagline(entry);
  refreshHelpPanelIfVisible(entry);
}

function closeModalUi() {
  stopHazardSpeech();
  clearSceneActionRef?.();
  if (activeFlowEntry) clearHazardStepPreview(activeFlowEntry);
  hazardTagsVisible = false;
  setActiveHazardTagEntry(null);
  hideHelpPanel();
  const els = getEls();
  if (els.overlay) {
    els.overlay.hidden = true;
    els.overlay.setAttribute("aria-hidden", "true");
    els.overlay.classList.remove("hazard-briefing-overlay--side-dock");
  }
  modalOpen = false;
  activeFlowEntry = null;
}

function closeReportUi() {
  const els = getEls();
  if (!els.reportOverlay) return;
  els.reportOverlay.hidden = true;
  els.reportOverlay.setAttribute("aria-hidden", "true");
}

function emitTrainingEvent(eventType, payload = {}) {
  if (typeof trainingEventRef === "function") {
    trainingEventRef(eventType, payload);
  }
  if (typeof trainingProgressRef === "function") {
    trainingProgressRef(eventType, payload);
  }
}

function showReportForZone(zoneId) {
  if (!zoneId || roomReportsShown.has(zoneId)) return null;
  const entries = getRoomEntries(zoneId);
  if (entries.length === 0 || entries.some((entry) => !isFinalized(entry))) return null;
  const summary = summarizeTrainingEntries(entries);
  const els = getEls();
  if (!els.reportOverlay) return summary;

  const roomName = entries[0]?.zoneName || zoneId;
  els.reportTitle.textContent = `${roomName} AI performance report`;
  const reviewTopics = Array.isArray(summary.reviewTopics) && summary.reviewTopics.length > 0
    ? ` Review topics: ${summary.reviewTopics.join(", ")}.`
    : "";
  els.reportSummary.textContent =
    `${OSHA_SIMULATION_DISCLAIMER} Final workflow: patrol, identify, rule check, safe or unsafe branch, score update, and next hazard review.${reviewTopics}`;
  els.reportMetrics.innerHTML = `
    <li>Total hazards: ${summary.totalHazards}</li>
    <li>Hazards identified: ${summary.hazardsIdentified}</li>
    <li>Correct controls selected: ${summary.correctControlsSelected}</li>
    <li>Rule checks passed (Ri): ${summary.ruleChecksPassed}/${summary.totalRuleChecks}</li>
    <li>Safe branch count: ${summary.safeBranchCount}</li>
    <li>Unsafe branch count: ${summary.unsafeBranchCount}</li>
    <li>Coach hints shown: ${summary.coachHintsUsed}</li>
    <li>Explainers shown: ${summary.explainersShown}</li>
    <li>Unsafe actions: ${summary.unsafeActions}</li>
    <li>AccH: ${summary.accHLabel}</li>
    <li>AccA: ${summary.accALabel}</li>
    <li>AccC: ${summary.accCLabel}</li>
    <li>ST: ${summary.totalScore}</li>
    <li>Total score: ${summary.totalScore}</li>
  `;
  els.reportWeakAreas.innerHTML = "";
  if (summary.weakAreas.length === 0) {
    const li = document.createElement("li");
    li.textContent = "Weak areas: none flagged in this room.";
    els.reportWeakAreas.appendChild(li);
  } else {
    for (const area of summary.weakAreas) {
      const li = document.createElement("li");
      li.textContent = `${area.category}: ${area.identified}/${area.total} identified, ${area.controlled}/${area.total} controlled, ${area.unsafeActions} unsafe actions`;
      els.reportWeakAreas.appendChild(li);
    }
  }
  const weaknessTags = summary.weaknessTags.length > 0 ? summary.weaknessTags.join(", ") : "none";
  els.reportRecommendation.textContent =
    `Weakness tags: ${weaknessTags}. Recommended next training topic: ${summary.recommendedNextTrainingTopic}`;
  els.reportOverlay.hidden = false;
  els.reportOverlay.setAttribute("aria-hidden", "false");
  roomReportsShown.add(zoneId);
  emitTrainingEvent("room_training_report_shown", {
    zoneId,
    roomName,
    summary,
  });
  return summary;
}

function maybeShowCompletedRoomReport(zoneId) {
  const entries = getRoomEntries(zoneId);
  if (entries.length === 0) return null;
  if (entries.every((entry) => isFinalized(entry))) {
    return showReportForZone(zoneId);
  }
  return null;
}

function finalizeEntryAsCleared(entry) {
  if (!entry || entry.cleared) return;
  entry.cleared = true;
  entry.training.state = "resolved";
  entry.training.controlled = true;
  entry.training.resolved = true;
  entry.training.solving = false;
  entry.training.fullSequenceCorrect = true;
  sceneActionRef?.(entry, "resolved");
  syncEntryStateMarker(entry);
  syncEntryActionVisuals(entry);
  saveTrainingStorage();
  rerenderRoomList?.();
  emitTrainingEvent("hazard_cleared", {
    hazardId: entry.id,
    zoneId: entry.zoneId,
    listLabel: entry.listLabel,
    score: entry.training?.score || 0,
  });
  maybeShowCompletedRoomReport(entry.zoneId);
}

export function completePhysicalMitigation(manifestId, zoneId) {
  const entry = registry.find((item) => item.zoneId === zoneId && (item.manifestId === manifestId || item.subtype === manifestId));
  if (!entry || isFinalized(entry)) return false;
  if (!entry.training.identified) {
    entry.training.identified = true;
    entry.training.state = "identified";
    recordScore(entry, OSHA_TRAINING_SCORES.identifyHazard, "Hazard identified through site action");
  }
  finalizeEntryAsCleared(entry);
  return true;
}

function markEntryIgnored(entry) {
  if (!entry || isFinalized(entry)) return false;
  entry.training.ignored = true;
  entry.training.state = "ignored";
  recordScore(entry, scoreIgnoredHazard(), "Hazard ignored before control completion");
  syncEntryStateMarker(entry);
  syncEntryActionVisuals(entry);
  saveTrainingStorage();
  rerenderRoomList?.();
  emitTrainingEvent("hazard_ignored", {
    hazardId: entry.id,
    zoneId: entry.zoneId,
    listLabel: entry.listLabel,
  });
  return true;
}

function createOptionButtons(options, onSelect, { entry = null, previewSteps = false } = {}) {
  const els = getEls();
  if (!els.quizOptions) return;
  els.quizOptions.innerHTML = "";
  for (const option of shuffleInPlace(options)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hazard-quiz-option";
    btn.textContent = option.label;
    if (previewSteps && entry) {
      btn.addEventListener("mouseenter", () => {
        previewHazardStepAction(entry, option.label, { hover: true });
        focusHazardRef?.(entry);
      });
      btn.addEventListener("mouseleave", () => {
        clearHazardStepPreview(entry, { hoverOnly: true });
      });
      btn.addEventListener("focus", () => {
        previewHazardStepAction(entry, option.label, { hover: true });
        focusHazardRef?.(entry);
      });
      btn.addEventListener("blur", () => {
        clearHazardStepPreview(entry, { hoverOnly: true });
      });
    }
    btn.addEventListener("click", () => {
      if (previewSteps && entry) {
        previewHazardStepAction(entry, option.label);
        focusHazardRef?.(entry);
      }
      onSelect(option);
    });
    els.quizOptions.appendChild(btn);
  }
}

function ensureEntryGroundTruth(entry) {
  if (!entry) return null;
  if (!entry.groundTruthBundle) {
    entry.groundTruthBundle = buildGroundTruthBundle(entry, groundTruthRulesRef);
  }
  return entry.groundTruthBundle;
}

function buildTutorFallback(entry, phase, option, outcome) {
  const bundle = ensureEntryGroundTruth(entry);
  const record = bundle?.osha_record || {};
  const hierarchyNote = bundle?.hierarchy_of_controls_note || "Eliminate or isolate before PPE-only controls.";
  const chosen = option?.label || option?.id || "No answer";
  let correctAnswer = "Review the stored OSHA record for the correct answer.";
  if (phase === "identify-category") {
    const correct = record.identifyQuestion?.options?.find((item) => item?.id === bundle?.correct_identify?.category_option_id);
    correctAnswer = correct?.label || correctAnswer;
  } else if (phase === "identify-risk") {
    const correct = record.riskQuestion?.options?.find((item) => item?.id === bundle?.correct_identify?.risk_option_id);
    correctAnswer = correct?.label || correctAnswer;
  } else if (phase === "control-first") {
    const correct = record.controlQuestion?.firstActionOptions?.find((item) => item?.id === bundle?.correct_control?.first_action_id);
    correctAnswer = correct?.label || correctAnswer;
  } else if (phase === "control-sequence") {
    correctAnswer = Array.isArray(record.correctSteps) ? record.correctSteps.join(" -> ") : correctAnswer;
  }
  if (outcome?.delta > 0) {
    return {
      source: "fallback",
      feedback: `Correct. "${chosen}" matches the stored ground truth for ${record.title || entry.listLabel}.`,
      coaching_tip: "Keep following the OSHA-grounded sequence in order.",
      correct_answer: correctAnswer,
      hierarchy_note: hierarchyNote,
      notes: [bundle?.osha_reference || ""].filter(Boolean),
    };
  }
  return {
    source: "fallback",
    feedback: `Not correct. "${chosen}" does not match the stored ground truth for ${record.title || entry.listLabel}.`,
    coaching_tip: "Use the OSHA record shown in this hazard, and pick source control before PPE-only actions.",
    correct_answer: correctAnswer,
    hierarchy_note: hierarchyNote,
    notes: [bundle?.osha_reference || ""].filter(Boolean),
  };
}

async function requestTutorGuidance(entry, phase, option, outcome) {
  const bundle = ensureEntryGroundTruth(entry);
  const fallback = buildTutorFallback(entry, phase, option, outcome);
  try {
    const result = await fetchHazardTutor({
      ground_truth: bundle,
      phase,
      learner_answer: {
        id: option?.id || "",
        label: option?.label || "",
      },
      score_delta: Number(outcome?.delta || 0),
      was_correct: Number(outcome?.delta || 0) > 0,
    });
    entry.lastTutorResult = result?.feedback ? result : fallback;
    return entry.lastTutorResult;
  } catch {
    entry.lastTutorResult = fallback;
    return fallback;
  }
}

function renderLegacyQuiz(entry) {
  const els = getEls();
  if (!els.quizPrompt || !els.quizSection || !entry) return;
  const rounds = Array.isArray(entry.quizRounds) && entry.quizRounds.length > 0 ? entry.quizRounds : [];
  if (entry.legacyRoundIndex >= rounds.length) {
    els.phaseLabel.textContent = "Legacy training complete - confirm and clear";
    els.quizPrompt.textContent = "Quiz complete. Confirm the training item is cleared.";
    els.quizOptions.innerHTML = "";
    setQuizFeedback("Correct. Confirm with Mark hazard cleared.", "good");
    if (els.nextBtn) {
      els.nextBtn.hidden = true;
      els.nextBtn.disabled = true;
    }
    if (els.clearBtn) {
      els.clearBtn.hidden = false;
      els.clearBtn.disabled = false;
      els.clearBtn.textContent = "Mark hazard cleared";
    }
    return;
  }
  const round = rounds[entry.legacyRoundIndex];
  els.phaseLabel.textContent = `Training question ${entry.legacyRoundIndex + 1} of ${rounds.length}`;
  els.quizPrompt.textContent = round.prompt || "Choose the best answer.";
  setQuizFeedback("");
  createOptionButtons(round.options || [], (option) => {
    if (!option.correct) {
      setQuizFeedback("Not quite - choose the safer answer.", "bad");
      return;
    }
    entry.legacyRoundIndex += 1;
    setQuizFeedback("Correct.", "good");
    renderLegacyQuiz(entry);
  });
}

function renderIdentifyQuestion(entry) {
  const els = getEls();
  if (!els.quizPrompt || !entry) return;
  const bundle = ensureEntryGroundTruth(entry);
  const categoryQuestion = bundle?.osha_record?.identifyQuestion || entry.oshaRecord?.identifyQuestion || {};
  const riskQuestion = bundle?.osha_record?.riskQuestion || entry.oshaRecord?.riskQuestion || {};
  refreshModalDetails(entry);
  hideActionButtons();

  if (!entry.training.identifyCategoryComplete) {
    els.phaseLabel.textContent = "Identify hazard category";
    els.quizPrompt.textContent = categoryQuestion.prompt || "Which OSHA-inspired category best fits this hazard?";
    setQuizFeedback("");
    createOptionButtons(categoryQuestion.options || [], async (option) => {
      const isCorrect = option?.id === bundle?.correct_identify?.category_option_id;
      const outcome = evaluateTrainingChoice({ phase: "identify-category", isCorrect, option });
      recordScore(entry, outcome, categoryQuestion.prompt || "Identify category");
      if (!isCorrect) {
        recordRuleCheck(entry, {
          passed: false,
          prompt: categoryQuestion.prompt || "Identify category",
          branch: "unsafe",
          coachHintShown: true,
          explainerShown: true,
        });
        const tutor = await requestTutorGuidance(entry, "identify-category", option, outcome);
        els.phaseLabel.textContent = "Rule check Ri: unsafe branch";
        setQuizFeedback(`${tutor.feedback} Correct answer: ${tutor.correct_answer}`, "bad");
        refreshModalDetails(entry);
        saveTrainingStorage();
        rerenderRoomList?.();
        return;
      }
      entry.lastTutorResult = null;
      recordRuleCheck(entry, {
        passed: true,
        prompt: categoryQuestion.prompt || "Identify category",
        branch: "safe",
      });
      entry.training.identifyCategoryComplete = true;
      saveTrainingStorage();
      rerenderRoomList?.();
      renderIdentifyQuestion(entry);
    });
    return;
  }

  if (!entry.training.identifyRiskComplete) {
    els.phaseLabel.textContent = "Identify hazard risk";
    els.quizPrompt.textContent = riskQuestion.prompt || "What risk should the player recognize before taking action?";
    setQuizFeedback("");
    createOptionButtons(riskQuestion.options || [], async (option) => {
      const isCorrect = option?.id === bundle?.correct_identify?.risk_option_id;
      const outcome = evaluateTrainingChoice({ phase: "identify-risk", isCorrect, option });
      recordScore(entry, outcome, riskQuestion.prompt || "Identify risk");
      if (!isCorrect) {
        recordRuleCheck(entry, {
          passed: false,
          prompt: riskQuestion.prompt || "Identify risk",
          branch: "unsafe",
          coachHintShown: true,
          explainerShown: true,
        });
        const tutor = await requestTutorGuidance(entry, "identify-risk", option, outcome);
        els.phaseLabel.textContent = "Rule check Ri: unsafe branch";
        setQuizFeedback(`${tutor.feedback} Correct answer: ${tutor.correct_answer}`, "bad");
        refreshModalDetails(entry);
        saveTrainingStorage();
        rerenderRoomList?.();
        return;
      }
      entry.lastTutorResult = null;
      recordRuleCheck(entry, {
        passed: true,
        prompt: riskQuestion.prompt || "Identify risk",
        branch: "safe",
      });
      entry.training.identifyRiskComplete = true;
      entry.training.identified = true;
      entry.training.state = "identified";
      entry.training.solving = false;
      entry.training.controlStarted = false;
      syncEntryStateMarker(entry);
      saveTrainingStorage();
      emitTrainingEvent("hazard_identified", {
        hazardId: entry.id,
        zoneId: entry.zoneId,
        listLabel: entry.listLabel,
        category: entry.oshaRecord?.category || "",
      });
      rerenderRoomList?.();
      renderIdentifyQuestion(entry);
    });
    return;
  }

  entry.training.identified = true;
  entry.training.state = "identified";
  entry.training.solving = false;
  entry.training.controlStarted = false;
  syncEntryStateMarker(entry);
  saveTrainingStorage();
  els.phaseLabel.textContent = "Hazard identified";
  els.quizPrompt.textContent = "Correct. Review the hazard details below, then start solving when you are ready.";
  setQuizFeedback("Ground truth matched for category and risk.", "good");
  if (els.quizOptions) els.quizOptions.innerHTML = "";
  if (els.startBtn) {
    els.startBtn.textContent = "Start solving";
    els.startBtn.hidden = false;
    els.startBtn.disabled = false;
  }
  speakHazardConversation(entry, "identify");
}

function renderControlQuestion(entry) {
  const els = getEls();
  if (!els.quizPrompt || !entry) return;
  const bundle = ensureEntryGroundTruth(entry);
  refreshModalDetails(entry);
  if (!entry.training.identified) {
    els.phaseLabel.textContent = "Control Hazard mode locked";
    els.quizPrompt.textContent = "You must identify this hazard before solving it.";
    els.quizOptions.innerHTML = "";
    setQuizFeedback("Switch to Identify Hazard mode and click the hazard first.", "bad");
    hideActionButtons();
    return;
  }

  const sequence = entry.oshaRecord.correctSteps || entry.oshaRecord.correctControlSteps || [];
  const selected = Array.isArray(entry.training.selectedSteps) ? entry.training.selectedSteps : [];
  const nextIndex = selected.length;

  if (!entry.training.firstControlCorrect) {
    entry.training.solving = true;
    entry.training.controlStarted = true;
    entry.training.state = "solving";
    syncEntryStateMarker(entry);
    syncEntryActionVisuals(entry);
    saveTrainingStorage();
    els.phaseLabel.textContent = "Choose the safest first control action";
    els.quizPrompt.textContent = entry.oshaRecord?.controlQuestion?.firstActionPrompt || "What is the safest first control action?";
    setQuizFeedback("");
    hideActionButtons();
    createOptionButtons(entry.oshaRecord?.controlQuestion?.firstActionOptions || [], async (option) => {
      const isCorrect = option?.id === bundle?.correct_control?.first_action_id;
      const outcome = evaluateTrainingChoice({ phase: "control-first", isCorrect, option });
      recordScore(entry, outcome, els.quizPrompt.textContent || "First control action");
      if (!isCorrect) {
        previewHazardStepAction(entry, option.label, { wrong: true });
        window.setTimeout(() => clearHazardStepPreview(entry), 1400);
        entry.training.awaitingRetry = true;
        recordRuleCheck(entry, {
          passed: false,
          prompt: els.quizPrompt.textContent || "First control action",
          branch: "unsafe",
          coachHintShown: true,
          explainerShown: true,
        });
        const tutor = await requestTutorGuidance(entry, "control-first", option, outcome);
        els.phaseLabel.textContent = "Rule check Ri: unsafe branch";
        setQuizFeedback(`${tutor.feedback} Correct answer: ${tutor.correct_answer}`, "bad");
        refreshModalDetails(entry);
        if (els.retryBtn) {
          els.retryBtn.hidden = false;
          els.retryBtn.disabled = false;
        }
        saveTrainingStorage();
        rerenderRoomList?.();
        emitTrainingEvent("hazard_control_wrong_step", {
          hazardId: entry.id,
          zoneId: entry.zoneId,
          listLabel: entry.listLabel,
          chosenStep: option?.label || "",
          expectedStep: tutor.correct_answer,
        });
        return;
      }
      entry.lastTutorResult = null;
      recordRuleCheck(entry, {
        passed: true,
        prompt: els.quizPrompt.textContent || "First control action",
        branch: "safe",
      });
      entry.training.firstControlCorrect = true;
      entry.training.awaitingRetry = false;
      entry.training.selectedSteps = [sequence[0]];
      entry.training.sequenceIndex = 1;
      setQuizFeedback("Correct first action. Continue the remaining sequence in order.", "good");
      syncEntryActionVisuals(entry);
      speakHazardConversation(entry, "correct-step", {
        chosenStep: option?.label || sequence[0],
        nextIndex: entry.training.sequenceIndex,
      });
      saveTrainingStorage();
      rerenderRoomList?.();
      emitTrainingEvent("hazard_control_step_correct", {
        hazardId: entry.id,
        zoneId: entry.zoneId,
        listLabel: entry.listLabel,
        chosenStep: option?.label || "",
        completedSteps: 1,
        totalSteps: sequence.length,
      });
      renderControlQuestion(entry);
    }, { entry, previewSteps: true });
    return;
  }

  if (nextIndex >= sequence.length) {
    entry.training.fullSequenceCorrect = true;
    entry.training.state = "ready_to_clear";
    entry.training.solving = false;
    if (!entry.training.pointsAwarded) {
      recordScore(entry, evaluateTrainingChoice({ phase: "control-sequence", isCorrect: true }), "Full control sequence");
      entry.training.pointsAwarded = true;
    }
    refreshModalDetails(entry);
    syncEntryStateMarker(entry);
    syncEntryActionVisuals(entry);
    saveTrainingStorage();
    rerenderRoomList?.();
    els.phaseLabel.textContent = "Ready to clear hazard";
    els.quizPrompt.textContent = "All steps were completed in the correct order. Apply the fix to the scene and clear this hazard.";
    if (els.quizOptions) els.quizOptions.innerHTML = "";
    setQuizFeedback("Ground truth sequence complete. Click Apply fix and clear hazard.", "good");
    hideActionButtons();
    if (els.clearBtn) {
      els.clearBtn.hidden = false;
      els.clearBtn.disabled = false;
      els.clearBtn.textContent = "Apply fix and clear hazard";
    }
    return;
  }

  entry.training.solving = true;
  entry.training.controlStarted = true;
  entry.training.state = "solving";
  syncEntryStateMarker(entry);
  syncEntryActionVisuals(entry);
  saveTrainingStorage();
  els.phaseLabel.textContent = `Solving hazard - step ${nextIndex + 1} of ${sequence.length}`;
  els.quizPrompt.textContent = "Choose the next correct step in order.";
  if (!entry.training.awaitingRetry) setQuizFeedback("");
  hideActionButtons();
  const availableOptions = (entry.oshaRecord?.controlQuestion?.fullSequenceOptions || [])
    .filter((option) => !selected.includes(option.label));
  createOptionButtons(availableOptions, async (option) => {
    if (entry.training.awaitingRetry) return;
    const chosenStep = option.label;
    const expectedStep = sequence[nextIndex];
    if (chosenStep !== expectedStep) {
      previewHazardStepAction(entry, chosenStep, { wrong: true });
      window.setTimeout(() => clearHazardStepPreview(entry), 1400);
      entry.training.awaitingRetry = true;
      const outcome = evaluateTrainingChoice({ phase: "control-sequence", isCorrect: false, option });
      recordScore(entry, outcome, els.quizPrompt.textContent || "Control sequence");
      recordRuleCheck(entry, {
        passed: false,
        prompt: els.quizPrompt.textContent || "Control sequence",
        branch: "unsafe",
        coachHintShown: true,
        explainerShown: true,
      });
      const whyWrong =
        entry.oshaRecord.wrongFeedback?.[chosenStep]
        || entry.oshaRecord.wrongActionFeedback
        || `Wrong order. "${expectedStep}" must happen before "${chosenStep}".`;
      const tutor = await requestTutorGuidance(entry, "control-sequence", option, outcome);
      els.phaseLabel.textContent = "Rule check Ri: unsafe branch";
      setQuizFeedback(`${whyWrong} ${tutor.hierarchy_note}`, "bad");
      refreshModalDetails(entry);
      speakHazardConversation(entry, "wrong-step", {
        chosenStep,
        expectedStep,
        nextIndex,
        reason: whyWrong,
      });
      if (els.retryBtn) {
        els.retryBtn.hidden = false;
        els.retryBtn.disabled = false;
      }
      saveTrainingStorage();
      emitTrainingEvent("hazard_control_wrong_step", {
        hazardId: entry.id,
        zoneId: entry.zoneId,
        listLabel: entry.listLabel,
        chosenStep,
        expectedStep,
      });
      return;
    }
    entry.lastTutorResult = null;
    recordRuleCheck(entry, {
      passed: true,
      prompt: els.quizPrompt.textContent || "Control sequence",
      branch: "safe",
    });
    entry.training.selectedSteps.push(chosenStep);
    entry.training.sequenceIndex = entry.training.selectedSteps.length;
    entry.training.awaitingRetry = false;
    setQuizFeedback(`Correct step: ${chosenStep}`, "good");
    speakHazardConversation(entry, "correct-step", {
      chosenStep,
      nextIndex: entry.training.sequenceIndex,
    });
    refreshModalDetails(entry);
    syncEntryActionVisuals(entry);
    saveTrainingStorage();
    emitTrainingEvent("hazard_control_step_correct", {
      hazardId: entry.id,
      zoneId: entry.zoneId,
      listLabel: entry.listLabel,
      chosenStep,
      completedSteps: entry.training.sequenceIndex,
      totalSteps: sequence.length,
    });
    renderControlQuestion(entry);
  }, { entry, previewSteps: true });
}

function openFlowForEntry(entry) {
  if (!ensureEntryDetected(entry, { manual: true })) {
    setStatusRef("Could not open this hazard from the list.");
    return;
  }
  const els = getEls();
  activeFlowEntry = entry;
  modalOpen = true;
  triggerHazardBlink(entry, 3600);
  if (!els.overlay) return;
  els.overlay.hidden = false;
  els.overlay.setAttribute("aria-hidden", "false");
  els.overlay.classList.add("hazard-briefing-overlay--side-dock");
  focusHazardRef?.(entry);
  refreshModalDetails(entry);
  hideActionButtons();
  emitTrainingEvent("hazard_opened", {
    hazardId: entry.id,
    zoneId: entry.zoneId,
    listLabel: entry.listLabel,
    mode: hazardTrainingMode,
  });

  if (entry.workerProfile) {
    renderLegacyQuiz(entry);
    return;
  }
  if (hazardTrainingMode === "control") renderControlQuestion(entry);
  else renderIdentifyQuestion(entry);
}

function createHazardListItem(entry) {
  const li = document.createElement("li");
  const isNear = nearHighlightEntryIds.has(entry.id);
  const isDetected = !!entry.training?.identified;
  const isManualOnly = !isFinalized(entry) && !isDetected && !isNear;
  li.className = "room-hazard-list__item";
  if (entry.cleared) li.classList.add("room-hazard-list__item--cleared");
  if (isManualOnly) li.classList.add("room-hazard-list__item--manual");
  if (isNear) li.classList.add("room-hazard-list__item--near");
  else if (isDetected && !isFinalized(entry)) li.classList.add("room-hazard-list__item--detected");
  li.dataset.hazardId = entry.id;

  let status = "open";
  let badgeLabel = "Open";
  if (entry.cleared) {
    status = "cleared";
    badgeLabel = "Cleared";
  } else if (entry.training?.ignored) {
    status = "ignored";
    badgeLabel = "Ignored";
  } else if (isNear && !isDetected) {
    status = "open";
    badgeLabel = "Nearby";
  } else if (isManualOnly) {
    status = "locked";
    badgeLabel = "Manual";
  } else if (entry.training?.solving) {
    badgeLabel = "Solving";
  } else if (isDetected) {
    badgeLabel = "Ready";
  }

  const displayName = entry.oshaRecord?.title || entry.briefing.title || entry.listLabel;
  li.innerHTML = `
    <div class="room-hazard-list__row">
      <span class="room-hazard-list__name">${escapeHtml(displayName)}</span>
      <span class="room-hazard-list__badge room-hazard-list__badge--${status}">
        ${escapeHtml(badgeLabel)}
      </span>
    </div>
    <div class="room-hazard-list__sub">${escapeHtml(entry.listLabel)}</div>
    <div class="room-hazard-list__progress">${escapeHtml(getEntryProgressText(entry))}</div>
  `;
  if (!isFinalized(entry)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "room-hazard-list__solve";
    if (entry.workerProfile) {
      btn.textContent = "Open training";
    } else if (entry.training?.solving || entry.training?.controlStarted) {
      btn.textContent = "Continue solving";
    } else if (hazardTrainingMode === "control" && isDetected) {
      btn.textContent = "Start solving";
    } else if (isDetected) {
      btn.textContent = "Continue hazard";
    } else {
      btn.textContent = "Open hazard";
    }
    btn.disabled = !!entry.training?.resolved;
    btn.addEventListener("click", () => {
      openFlowForEntry(entry);
    });
    li.appendChild(btn);
  }
  li.addEventListener("click", (ev) => {
    if (ev.target.closest("button")) return;
    if (isFinalized(entry)) return;
    openFlowForEntry(entry);
  });
  return li;
}

function fillHazardListUl(ul, sorted, emptyMessage) {
  if (!ul) return;
  ul.innerHTML = "";
  if (sorted.length === 0) {
    const empty = document.createElement("li");
    empty.className = "room-hazard-list__empty";
    empty.textContent = emptyMessage;
    ul.appendChild(empty);
    return;
  }
  for (const entry of sorted) {
    ul.appendChild(createHazardListItem(entry));
  }
}

function notifyScoreDisplaySync() {
  if (typeof scoreDisplaySyncRef === "function") scoreDisplaySyncRef();
}

function setRoomHazardSummary(els, zone, items) {
  const controlled = items.filter((entry) => entry.training?.controlled).length;
  const identified = items.filter((entry) => entry.training?.identified).length;
  const ignored = items.filter((entry) => entry.training?.ignored).length;
  const score = items.reduce((sum, entry) => sum + Number(entry.training?.score || 0), 0);
  const title = zone.name || zone.id;
  const countText = items.length === 0 ? "—" : `${identified} identified / ${controlled} resolved / ${items.length} total`;
  const autoText =
    items.length === 0
      ? "Auto-detected: 0 — select this room, Hazard mode ON, then Generate Hazards."
      : `Auto-detected: ${items.length} hazard${items.length === 1 ? "" : "s"} | ignored: ${ignored} | room score: ${score}`;

  if (els.roomTitle) els.roomTitle.textContent = title;
  if (els.roomScore) els.roomScore.textContent = `Score: ${score}`;
  if (els.roomCount) els.roomCount.textContent = countText;
  if (els.roomAuto) els.roomAuto.textContent = autoText;
  if (els.hudTitle) els.hudTitle.textContent = `Hazards — ${title}`;
  if (els.hudCount) els.hudCount.textContent = countText;
  if (els.hudAuto) els.hudAuto.textContent = autoText;
  if (els.trainingSummary) {
    const gameTotal = getTotalTrainingScore();
    els.trainingSummary.textContent =
      `Room score: ${score} · Game total: ${gameTotal} · Identified ${identified} / Resolved ${controlled} / Total ${items.length}`;
  }
  notifyScoreDisplaySync();
}

function syncHazardPanelToggleBtn() {
  const btn = document.getElementById("hazardPanelToggleBtn");
  if (!btn) return;
  const inRoom = !!(lastZoneRef?.id);
  btn.disabled = !inRoom;
  if (!inRoom || roomHazardPanelDismissed) {
    btn.textContent = "Hazard list";
    btn.classList.remove("active");
    btn.setAttribute("aria-pressed", "false");
  } else {
    btn.textContent = "Hide list";
    btn.classList.add("active");
    btn.setAttribute("aria-pressed", "true");
  }
}

function renderRoomHazardList(zone) {
  const els = getEls();
  if (!els.roomPanel || !els.roomList || !els.roomTitle || !els.roomCount) return;

  if (!zone?.id) {
    roomHazardPanelDismissed = false;
    els.roomPanel.hidden = true;
    if (els.hudBlock) els.hudBlock.hidden = true;
    syncHazardPanelToggleBtn();
    return;
  }

  const items = getRoomEntries(zone.id);
  els.roomPanel.hidden = roomHazardPanelDismissed;
  if (els.hudBlock) els.hudBlock.hidden = false;
  setRoomHazardSummary(els, zone, items);

  const sorted = getVisibleListEntries(zone.id);
  const emptyMsg = items.length === 0
    ? "No hazards registered for this room yet."
    : "All hazards are listed. Open any hazard manually, or walk closer to auto-highlight.";
  fillHazardListUl(els.roomList, sorted, emptyMsg);
  fillHazardListUl(els.hudList, sorted, emptyMsg);
  syncHazardPanelToggleBtn();
}

export function resetHazardTagsVisible() {
  hazardTagsVisible = false;
  activeHazardTagEntryId = "";
  setActiveHazardTagEntry(null);
}

export function setHazardTagsVisible(visible) {
  hazardTagsVisible = visible;
  if (!visible) {
    activeHazardTagEntryId = "";
    forcedBlinkUntil.clear();
    nearHighlightEntryIds.clear();
  }
  setActiveHazardTagEntry(visible ? activeFlowEntry : null);
}

export function setBedroomHazardSolveCallback(fn) {
  bedroomHazardSolveCallback = typeof fn === "function" ? fn : null;
}

export function setHazardTrainingMode(mode) {
  hazardTrainingMode = mode === "control" ? "control" : "identify";
  syncTrainingModeButtons(hazardTrainingMode);
  rerenderRoomList?.();
}

export function getHazardTrainingMode() {
  return hazardTrainingMode;
}

export function getRoomTrainingScore(zoneId) {
  if (!zoneId) return 0;
  return getRoomEntries(zoneId).reduce((sum, entry) => sum + Number(entry.training?.score || 0), 0);
}

export function getTotalTrainingScore() {
  return registry.reduce((sum, entry) => sum + Number(entry.training?.score || 0), 0);
}

export function getTrainingScoresByZone() {
  const scores = new Map();
  for (const entry of registry) {
    const zoneId = entry.zoneId || "_none";
    scores.set(zoneId, (scores.get(zoneId) || 0) + Number(entry.training?.score || 0));
  }
  return scores;
}

export function setTrainingScoreDisplaySync(fn) {
  scoreDisplaySyncRef = typeof fn === "function" ? fn : null;
}

export function getRoomHazardSummary(zoneId) {
  if (!zoneId) {
    return {
      total: 0,
      cleared: 0,
      open: 0,
      ignored: 0,
      identifiedCount: 0,
      clearedCount: 0,
      totalCount: 0,
      openCount: 0,
      ignoredCount: 0,
      score: 0,
    };
  }
  const items = getRoomEntries(zoneId);
  const identified = items.filter((entry) => entry.training?.identified).length;
  const controlled = items.filter((entry) => entry.training?.controlled).length;
  const ignored = items.filter((entry) => entry.training?.ignored).length;
  const open = items.filter((entry) => !isFinalized(entry)).length;
  return {
    total: items.length,
    cleared: controlled,
    open,
    ignored,
    identifiedCount: identified,
    clearedCount: controlled,
    totalCount: items.length,
    openCount: open,
    ignoredCount: ignored,
    score: getRoomTrainingScore(zoneId),
  };
}

export function finalizeRoomTrainingForZone(zoneId) {
  if (!zoneId) return null;
  const items = getRoomEntries(zoneId);
  let changed = false;
  for (const entry of items) {
    changed = markEntryIgnored(entry) || changed;
  }
  if (changed && activeFlowEntry?.zoneId === zoneId) closeModalUi();
  return maybeShowCompletedRoomReport(zoneId);
}

export function initHazardBriefingModal(scene, opts = {}) {
  sceneRef = scene;
  setStatusRef = typeof opts.setStatus === "function" ? opts.setStatus : () => {};
  sceneActionRef = typeof opts.onSceneAction === "function" ? opts.onSceneAction : null;
  focusHazardRef = typeof opts.onFocusHazard === "function" ? opts.onFocusHazard : null;
  clearSceneActionRef = typeof opts.onClearSceneAction === "function" ? opts.onClearSceneAction : null;
  trainingEventRef = typeof opts.onTrainingEvent === "function" ? opts.onTrainingEvent : null;
  trainingProgressRef = typeof opts.onTrainingProgress === "function" ? opts.onTrainingProgress : null;
  loadGroundTruthHazardRules().then((rules) => {
    groundTruthRulesRef = rules;
    for (const entry of registry) {
      entry.groundTruthBundle = buildGroundTruthBundle(entry, groundTruthRulesRef);
    }
  }).catch(() => {
    groundTruthRulesRef = null;
  });
  hazardVoiceEnabled = loadVoicePreference();
  const els = getEls();
  if (!els.overlay) {
    console.warn("hazardBriefingModal: overlay DOM missing");
    return;
  }
  rerenderRoomList = () => renderRoomHazardList(lastZoneRef);
  syncVoiceButton();
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => syncVoiceButton();
  }

  document.getElementById("hazardPanelToggleBtn")?.addEventListener("click", () => {
    if (!lastZoneRef?.id) return;
    roomHazardPanelDismissed = !roomHazardPanelDismissed;
    renderRoomHazardList(lastZoneRef);
    setStatusRef(
      roomHazardPanelDismissed
        ? "Right hazard panel hidden — HUD hazard list still updates."
        : "Right hazard panel visible.",
    );
  });

  els.closeBtn?.addEventListener("click", () => {
    closeModalUi();
    setStatusRef("Hazard training closed.");
  });

  els.soundBtn?.addEventListener("click", () => {
    hazardVoiceEnabled = !hazardVoiceEnabled;
    saveVoicePreference();
    if (!hazardVoiceEnabled) stopHazardSpeech();
    syncVoiceButton();
    setStatusRef(hazardVoiceEnabled ? "Hazard voice conversation enabled." : "Hazard voice conversation muted.");
  });

  els.helpBtn?.addEventListener("click", () => {
    toggleHelpPanel(activeFlowEntry);
  });

  els.nextBtn?.addEventListener("click", () => {
    if (!activeFlowEntry || activeFlowEntry.workerProfile) return;
    hazardTrainingMode = "control";
    syncTrainingModeButtons("control");
    hideActionButtons();
    renderControlQuestion(activeFlowEntry);
    emitTrainingEvent("hazard_mode_changed", {
      mode: "control",
      source: "modal_next",
      hazardId: activeFlowEntry.id,
      zoneId: activeFlowEntry.zoneId,
    });
    setStatusRef("Control Hazard mode: complete the control steps to clear this hazard.");
  });

  els.startBtn?.addEventListener("click", () => {
    if (!activeFlowEntry || activeFlowEntry.workerProfile) return;
    hazardTrainingMode = "control";
    syncTrainingModeButtons("control");
    hideActionButtons();
    speakHazardConversation(activeFlowEntry, "start-solving");
    renderControlQuestion(activeFlowEntry);
    emitTrainingEvent("hazard_mode_changed", {
      mode: "control",
      source: "modal_start_solving",
      hazardId: activeFlowEntry.id,
      zoneId: activeFlowEntry.zoneId,
    });
    setStatusRef("Start solving: choose the next safe control step in order.");
  });

  els.retryBtn?.addEventListener("click", () => {
    if (!activeFlowEntry || activeFlowEntry.workerProfile) return;
    activeFlowEntry.training.awaitingRetry = false;
    setQuizFeedback("");
    hideActionButtons();
    renderControlQuestion(activeFlowEntry);
    emitTrainingEvent("hazard_control_retry", {
      hazardId: activeFlowEntry.id,
      zoneId: activeFlowEntry.zoneId,
      listLabel: activeFlowEntry.listLabel,
    });
    setStatusRef("Retry the control sequence.");
  });

  els.clearBtn?.addEventListener("click", () => {
    const entry = activeFlowEntry;
    if (!entry) {
      closeModalUi();
      return;
    }
    if (entry.workerProfile) {
      finalizeEntryAsCleared(entry);
      closeModalUi();
      setStatusRef(`${entry.listLabel} cleared.`);
      return;
    }
    if (!entry.training?.fullSequenceCorrect) {
      setStatusRef("Complete the full control sequence first.");
      return;
    }
    finalizeEntryAsCleared(entry);
    closeModalUi();
    setStatusRef(`${entry.listLabel} controlled and cleared.`);
  });

  els.reportCloseBtn?.addEventListener("click", () => {
    closeReportUi();
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.code === "Escape" && modalOpen) {
      ev.preventDefault();
      closeModalUi();
      setStatusRef("Hazard training dismissed (Esc).");
      return;
    }
    if (ev.code === "Escape") closeReportUi();
  });
}

export function syncRoomHazardListUi(zone) {
  lastZoneRef = zone && zone.id ? { id: zone.id, name: zone.name || zone.id } : null;
  renderRoomHazardList(lastZoneRef);
}

export function reopenRoomHazardPanel() {
  roomHazardPanelDismissed = false;
}

export function registerInteractiveHazard(object3d, partial = {}) {
  if (!object3d) return;
  const zoneId = partial.zoneId || "_none";
  const titleForHeadline = partial.title ?? DEFAULT_BRIEFING.title;
  const dedupe = partial.manifestId
    ? `${zoneId}::manifest::${partial.manifestId}`
    : headlineDedupeKey(
      zoneId,
      titleForHeadline,
      partial.subtype || object3d.userData?.hazardLogic?.subtype || "",
      partial.category || object3d.userData?.hazardLogic?.category || "",
    );
  let seen = hazardTagHeadlinesSeenByZone.get(zoneId);
  if (!seen) {
    seen = new Set();
    hazardTagHeadlinesSeenByZone.set(zoneId, seen);
  }
  if (seen.has(dedupe)) return;
  seen.add(dedupe);

  const sortIndex = registry.filter((entry) => entry.zoneId === zoneId).length;
  const hazardNumber = sortIndex + 1;
  const listLabel = partial.listLabel || `Hazard ${hazardNumber}`;
  const id = `hazard-brief-${++idCounter}`;
  const briefing = {
    title: partial.title ?? DEFAULT_BRIEFING.title,
    steps: Array.isArray(partial.steps) && partial.steps.length > 0 ? partial.steps.slice() : DEFAULT_BRIEFING.steps.slice(),
  };
  const customOshaRecord = partial.oshaRecord
    ? {
        ...partial.oshaRecord,
        identifyQuestion: partial.oshaRecord.identifyQuestion
          ? {
              ...partial.oshaRecord.identifyQuestion,
              options: Array.isArray(partial.oshaRecord.identifyQuestion.options)
                ? partial.oshaRecord.identifyQuestion.options.map((option) => ({ ...option }))
                : [],
            }
          : null,
        riskQuestion: partial.oshaRecord.riskQuestion
          ? {
              ...partial.oshaRecord.riskQuestion,
              options: Array.isArray(partial.oshaRecord.riskQuestion.options)
                ? partial.oshaRecord.riskQuestion.options.map((option) => ({ ...option }))
                : [],
            }
          : null,
        controlQuestion: partial.oshaRecord.controlQuestion
          ? {
              ...partial.oshaRecord.controlQuestion,
              firstActionOptions: Array.isArray(partial.oshaRecord.controlQuestion.firstActionOptions)
                ? partial.oshaRecord.controlQuestion.firstActionOptions.map((option) => ({ ...option }))
                : [],
              fullSequenceOptions: Array.isArray(partial.oshaRecord.controlQuestion.fullSequenceOptions)
                ? partial.oshaRecord.controlQuestion.fullSequenceOptions.map((option) => ({ ...option }))
                : [],
            }
          : null,
        correctSteps: Array.isArray(partial.oshaRecord.correctSteps) ? partial.oshaRecord.correctSteps.slice() : [],
        correctControlSteps: Array.isArray(partial.oshaRecord.correctControlSteps)
          ? partial.oshaRecord.correctControlSteps.slice()
          : [],
      }
    : null;
  const oshaRecord = partial.workerProfile
    ? null
    : customOshaRecord || resolveOshaHazardRecord({
        subtype: partial.subtype || object3d.userData?.hazardLogic?.subtype,
        category: partial.category || object3d.userData?.hazardLogic?.category,
        title: partial.title || listLabel || object3d.userData?.hazardLogic?.label || object3d.name,
        object3d,
      });

  object3d.userData = object3d.userData || {};
  object3d.userData.hazardBriefingId = id;
  const wp = partial.listMarkerWorldPos;
  if (wp && Number.isFinite(wp.x) && Number.isFinite(wp.y) && Number.isFinite(wp.z)) {
    object3d.userData.hazardListMarkerWorldPos = new THREE.Vector3(wp.x, wp.y, wp.z);
  }

  const entry = {
    id,
    object: object3d,
    zoneId,
    zoneName: partial.zoneName || zoneId,
    subtype: partial.subtype || object3d.userData?.hazardLogic?.subtype || "",
    manifestId: partial.manifestId || partial.subtype || "",
    category: partial.category || object3d.userData?.hazardLogic?.category || "",
    listLabel,
    sortIndex,
    briefing,
    quizRounds: Array.isArray(partial.quizRounds) ? partial.quizRounds.map((round) => ({
      prompt: round.prompt,
      options: Array.isArray(round.options) ? round.options.map((option) => ({ ...option })) : [],
    })) : [],
    workerProfile: partial.workerProfile || null,
    oshaRecord,
    cleared: false,
    clearedMarker: null,
    listIndexMarker: null,
    stateMarker: null,
    highlightRing: null,
    emissiveSnapshot: null,
    actionVisuals: null,
    resolvedVisualGroup: null,
    originalVisualState: null,
    legacyRoundIndex: 0,
    training: buildInitialTrainingState(),
    groundTruthBundle: null,
    lastTutorResult: null,
  };
  entry.groundTruthBundle = buildGroundTruthBundle(entry, groundTruthRulesRef);
  entry.storageKey = trainingStorageKeyForEntry(entry);
  applyStoredTrainingState(entry);
  registry.push(entry);
  attachListIndexMarker(entry);
  syncEntryStateMarker(entry);
  syncEntryActionVisuals(entry);
  saveTrainingStorage();
  rerenderRoomList?.();
}

export function openRegisteredHazardByHazardId(hazardId, opts = {}) {
  if (!hazardId) return false;
  const entry = registry.find((candidate) => candidate.object?.userData?.hazardId === hazardId && !isFinalized(candidate));
  if (!entry) return false;
  openFlowForEntry(entry);
  return true;
}

export function openRegisteredHazardForObject(object3d, opts = {}) {
  if (!object3d) return false;
  const briefingId = object3d.userData?.hazardBriefingId;
  const entry = briefingId
    ? registry.find((candidate) => candidate.id === briefingId && !isFinalized(candidate))
    : registry.find((candidate) => candidate.object === object3d && !isFinalized(candidate));
  if (!entry) return false;
  openFlowForEntry(entry);
  return true;
}

export function startFreshTrainingSession() {
  clearTrainingStorage();
  resetHazardTrainingProgress(null);
  notifyScoreDisplaySync();
}

export function resetHazardTrainingProgress(zoneId = null) {
  const targets = zoneId ? getRoomEntries(zoneId) : registry.slice();
  for (const entry of targets) {
    resetEntryTrainingState(entry);
  }
  if (zoneId) roomReportsShown.delete(zoneId);
  else roomReportsShown.clear();
  if (activeFlowEntry && (!zoneId || activeFlowEntry.zoneId === zoneId)) closeModalUi();
  closeReportUi();
  if (registry.length === 0) clearTrainingStorage();
  else saveTrainingStorage();
  rerenderRoomList?.();
  notifyScoreDisplaySync();
}

export function clearHazardBriefingRegistry() {
  roomHazardPanelDismissed = false;
  roomReportsShown.clear();
  for (const entry of registry) {
    clearHazardStepModelVisuals(entry);
    clearResolvedVisualState(entry);
    removeListIndexMarker(entry);
    if (entry.stateMarker?.parent) entry.stateMarker.parent.remove(entry.stateMarker);
    disposeGroup(entry.stateMarker);
    entry.stateMarker = null;
    if (entry.actionVisuals?.parent) entry.actionVisuals.parent.remove(entry.actionVisuals);
    disposeGroup(entry.actionVisuals);
    entry.actionVisuals = null;
    if (entry.clearedMarker?.parent) entry.clearedMarker.parent.remove(entry.clearedMarker);
    disposeGroup(entry.clearedMarker);
    entry.clearedMarker = null;
    if (entry.highlightRing?.parent) entry.highlightRing.parent.remove(entry.highlightRing);
    disposeGroup(entry.highlightRing);
    entry.highlightRing = null;
    entry.emissiveSnapshot = null;
  }
  registry.length = 0;
  hazardTagHeadlinesSeenByZone.clear();
  closeModalUi();
  closeReportUi();
  rerenderRoomList?.();
}

export function isHazardBriefingModalBlocking() {
  return modalOpen;
}
