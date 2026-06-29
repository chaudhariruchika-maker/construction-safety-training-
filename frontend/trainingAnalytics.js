import { logTrainingEvent as postTrainingEvent } from "./api.js";

const TRAINING_ANALYTICS_STORAGE_KEY = "gmodel-training-analytics-v1";

let sessionId = "";
let routeContext = {
  trade: "electrical",
  knowledgeLevel: "novice",
  gameMode: "start",
  zoneId: "",
  zoneName: "",
};
let analyticsEnabled = true;

function createSessionId() {
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function safeClone(value) {
  try {
    return JSON.parse(JSON.stringify(value ?? {}));
  } catch {
    return {};
  }
}

function loadStoredEvents() {
  if (typeof window === "undefined" || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(TRAINING_ANALYTICS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStoredEvents(events) {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(TRAINING_ANALYTICS_STORAGE_KEY, JSON.stringify(events.slice(-200)));
  } catch {
    /* ignore */
  }
}

export function initTrainingAnalytics(initialContext = {}) {
  sessionId = createSessionId();
  routeContext = { ...routeContext, ...safeClone(initialContext) };
}

export function updateTrainingAnalyticsContext(nextContext = {}) {
  routeContext = { ...routeContext, ...safeClone(nextContext) };
}

export function getTrainingAnalyticsSnapshot() {
  return loadStoredEvents();
}

export function setTrainingAnalyticsEnabled(enabled) {
  analyticsEnabled = !!enabled;
}

export async function trackTrainingEvent(eventType, payload = {}) {
  if (!analyticsEnabled || !eventType) return null;
  if (!sessionId) initTrainingAnalytics();
  const event = {
    session_id: sessionId,
    event_type: String(eventType),
    event_time: new Date().toISOString(),
    route_context: safeClone(routeContext),
    payload: safeClone(payload),
  };
  const current = loadStoredEvents();
  current.push(event);
  saveStoredEvents(current);
  try {
    await postTrainingEvent(event);
  } catch {
    /* Keep local copy even if backend logging is unavailable. */
  }
  return event;
}
