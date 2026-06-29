const ROLE_PLAY_CONFIG_URL = "/config/role-play-scenarios.json";
const CHAT_HISTORY_STORAGE_KEY = "gmodel-isafe-chat-history-v1";
const MAX_CHAT_TURNS = 12;

let rolePlayManifest = null;
let rolePlayManifestPromise = null;
let activeRolePlayId = "site_safety_route";
/** @type {{ role: string, content: string }[]} */
let chatHistory = [];

function trimChatHistory(history = []) {
  return history
    .filter((entry) => entry && typeof entry.content === "string" && entry.content.trim())
    .slice(-MAX_CHAT_TURNS)
    .map((entry) => ({
      role: entry.role === "assistant" ? "assistant" : "user",
      content: entry.content.trim(),
    }));
}

function loadPersistedChatHistory() {
  try {
    const raw = window.localStorage.getItem(CHAT_HISTORY_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) chatHistory = trimChatHistory(parsed);
  } catch {
    chatHistory = [];
  }
}

function persistChatHistory() {
  try {
    window.localStorage.setItem(CHAT_HISTORY_STORAGE_KEY, JSON.stringify(chatHistory));
  } catch {
    /* ignore */
  }
}

loadPersistedChatHistory();

export async function ensureRolePlayManifest() {
  if (rolePlayManifest) return rolePlayManifest;
  if (!rolePlayManifestPromise) {
    rolePlayManifestPromise = fetch(ROLE_PLAY_CONFIG_URL, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error(`Role-play config load failed: ${response.status}`);
        return response.json();
      })
      .then((raw) => {
        rolePlayManifest = raw && typeof raw === "object" ? raw : {};
        activeRolePlayId = rolePlayManifest.defaultScenarioId || activeRolePlayId;
        return rolePlayManifest;
      })
      .catch((error) => {
        console.warn("[G-Model] Role-play config failed:", error);
        rolePlayManifest = { scenarios: [] };
        return rolePlayManifest;
      });
  }
  return rolePlayManifestPromise;
}

export function getChatHistory() {
  return chatHistory.slice();
}

export function appendChatTurn(userText, assistantText) {
  const user = String(userText || "").trim();
  const assistant = String(assistantText || "").trim();
  if (user) chatHistory.push({ role: "user", content: user });
  if (assistant) chatHistory.push({ role: "assistant", content: assistant });
  chatHistory = trimChatHistory(chatHistory);
  persistChatHistory();
}

export function clearChatHistory() {
  chatHistory = [];
  persistChatHistory();
}

export function setActiveRolePlayId(scenarioId) {
  if (typeof scenarioId === "string" && scenarioId.trim()) {
    activeRolePlayId = scenarioId.trim();
  }
}

export function getActiveRolePlay() {
  const scenarios = Array.isArray(rolePlayManifest?.scenarios) ? rolePlayManifest.scenarios : [];
  const match = scenarios.find((entry) => entry?.id === activeRolePlayId);
  if (match) return match;
  return scenarios[0] || {
    id: "site_safety_route",
    title: "Site safety training",
    instructorName: "iSafeST",
    playerRole: "Construction worker trainee",
    objectives: ["Identify hazards", "Practice controls"],
    openingLine: "Welcome to site safety training.",
    promptHints: [],
  };
}

export function buildPlayerInfo(routeContext = {}) {
  const summary = routeContext.hazardSummary || {};
  return {
    role: getActiveRolePlay().playerRole || "Construction worker trainee",
    gameMode: routeContext.gameMode || "start",
    hazardMode: routeContext.hazardMode || "identify",
    identifiedCount: Number(summary.identifiedCount || 0),
    resolvedCount: Number(summary.clearedCount || summary.cleared || 0),
    totalHazards: Number(summary.totalCount || summary.total || 0),
  };
}

export function buildWorldInfo(routeContext = {}) {
  const defaults = rolePlayManifest?.worldDefaults || {};
  const rolePlay = getActiveRolePlay();
  return {
    siteLabel: defaults.siteLabel || "Construction training site",
    trainingFocus: defaults.trainingFocus || "Hazard identification and control",
    disclaimer: defaults.disclaimer || "",
    zoneId: routeContext.zoneId || "",
    zoneName: routeContext.zoneName || rolePlay.workZone || "current area",
    scenarioId: rolePlay.id || activeRolePlayId,
    scenarioTitle: rolePlay.title || "Site safety training",
    objectives: Array.isArray(rolePlay.objectives) ? rolePlay.objectives.slice() : [],
  };
}

export function buildVoiceAgentPayload(command, routeContext = {}) {
  return {
    command,
    route_context: routeContext,
    chat_history: getChatHistory(),
    player_info: buildPlayerInfo(routeContext),
    world_info: buildWorldInfo(routeContext),
    role_play: getActiveRolePlay(),
  };
}
