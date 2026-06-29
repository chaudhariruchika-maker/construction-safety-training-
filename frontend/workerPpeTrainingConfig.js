const DEFAULT_CONFIG_URL = "/config/worker-ppe-training.json";

const PPE_LABELS = {
  hard_hat: "Hard hat",
  high_visibility_vest: "High-visibility vest",
  safety_boots: "Steel-toe safety boots",
  safety_glasses: "Safety glasses",
  insulated_gloves: "Insulated gloves",
  gloves: "Work gloves",
  goggles: "Safety goggles",
  knee_pads: "Knee pads",
  welding_helmet: "Welding helmet",
  heat_resistant_gloves: "Heat-resistant gloves",
  welding_apron: "Welding apron / jacket",
  respirator: "Respirator",
  radio: "Two-way radio (supervisor)",
  ear_plugs: "Ear plugs",
  mask: "Half-face mask",
  surgical_mask: "Disposable mask",
  coverall: "Coveralls",
  rain_gear: "Rain gear",
  hair_net: "Hair net / cap",
};

const WORK_ZONE_LABELS = {
  electrical_area: "Electrical work zone",
  pipe_area: "Pipe / plumbing zone",
  hot_work_area: "Hot work (welding) zone",
  general_site: "General construction site",
  all_areas: "All active work areas (walkthrough)",
};

const TOOL_LABELS = {
  voltage_tester: "Voltage tester",
  pipe_wrench: "Pipe wrench",
  welding_torch: "Welding torch",
  shovel: "Shovel",
  radio: "Radio",
};

const HELMET_COLOR_HEX = {
  blue: "#1d4ed8",
  yellow: "#ca8a04",
  brown: "#92400e",
  white: "#e2e8f0",
  orange: "#ea580c",
  green: "#15803d",
  red: "#b91c1c",
  dark_blue: "#1e3a8a",
  dark_brown: "#78350f",
};

function titleCaseWords(s) {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatPpeKey(key) {
  if (!key) return "";
  return PPE_LABELS[key] || titleCaseWords(String(key));
}

export function formatWorkZone(key) {
  if (!key) return "—";
  return WORK_ZONE_LABELS[key] || titleCaseWords(String(key));
}

export function formatWorkerTool(key) {
  if (!key) return "—";
  return TOOL_LABELS[key] || titleCaseWords(String(key));
}

export function helmetColorHex(colorKey) {
  const k = String(colorKey || "").toLowerCase();
  return HELMET_COLOR_HEX[k] || "#64748b";
}

function cloneQuizRounds(quizRounds = []) {
  return quizRounds.map((round) => ({
    prompt: typeof round?.prompt === "string" ? round.prompt : "",
    options: Array.isArray(round?.options)
      ? round.options.map((option) => ({
          text: typeof option?.text === "string" ? option.text : "",
          correct: !!option?.correct
        }))
      : []
  }));
}

function normalizeWorker(worker = {}, index = 0) {
  return {
    id: typeof worker.id === "string" ? worker.id : `worker-${index + 1}`,
    name: typeof worker.name === "string" ? worker.name : `Worker ${index + 1}`,
    listLabel: typeof worker.listLabel === "string" ? worker.listLabel : `Worker ${index + 1}`,
    title: typeof worker.title === "string" ? worker.title : "Worker PPE check",
    helmetColor: typeof worker.helmetColor === "string" ? worker.helmetColor : "",
    outfitColor: typeof worker.outfitColor === "string" ? worker.outfitColor : "",
    tool: typeof worker.tool === "string" ? worker.tool : "",
    workZone: typeof worker.workZone === "string" ? worker.workZone : "",
    basicPPE: Array.isArray(worker.basicPPE) ? worker.basicPPE.slice() : [],
    specialPPE: Array.isArray(worker.specialPPE) ? worker.specialPPE.slice() : [],
    requiredPPE: Array.isArray(worker.requiredPPE) ? worker.requiredPPE.slice() : [],
    steps: Array.isArray(worker.steps) ? worker.steps.slice() : [],
    quizRounds: cloneQuizRounds(worker.quizRounds),
    failMessage: typeof worker.failMessage === "string" ? worker.failMessage : "PPE check failed."
  };
}

export async function fetchWorkerPpeTrainingConfig(url = DEFAULT_CONFIG_URL) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Worker PPE config load failed: ${response.status} ${response.statusText}`);
  }
  const raw = await response.json();
  return {
    schema: typeof raw?.__schema === "string" ? raw.__schema : "",
    title: typeof raw?.title === "string" ? raw.title : "Worker PPE Training",
    description: typeof raw?.description === "string" ? raw.description : "",
    commonPPE: Array.isArray(raw?.commonPPE) ? raw.commonPPE.slice() : [],
    workers: Array.isArray(raw?.workers) ? raw.workers.map(normalizeWorker) : []
  };
}

export function buildWorkerPpeBriefing(worker, {
  zoneId = "_none",
  zoneName = "Construction Site",
  listLabel = null,
  listMarkerWorldPos = null
} = {}) {
  const normalized = normalizeWorker(worker);
  return {
    zoneId,
    zoneName,
    listLabel: listLabel || normalized.listLabel,
    listMarkerWorldPos,
    title: normalized.title,
    steps: normalized.steps,
    quizRounds: cloneQuizRounds(normalized.quizRounds),
    workerProfile: {
      id: normalized.id,
      name: normalized.name,
      helmetColor: normalized.helmetColor,
      outfitColor: normalized.outfitColor,
      tool: normalized.tool,
      workZone: normalized.workZone,
      basicPPE: normalized.basicPPE.slice(),
      specialPPE: normalized.specialPPE.slice(),
      requiredPPE: normalized.requiredPPE.slice(),
      failMessage: normalized.failMessage
    }
  };
}

export function buildWorkerPpeBriefingsFromConfig(config, {
  zoneId = "_none",
  zoneName = "Construction Site",
  markerFactory = null
} = {}) {
  const workers = Array.isArray(config?.workers) ? config.workers : [];
  return workers.map((worker, index) =>
    buildWorkerPpeBriefing(worker, {
      zoneId,
      zoneName,
      listLabel: worker?.listLabel || `Worker ${index + 1}`,
      listMarkerWorldPos: typeof markerFactory === "function" ? markerFactory(worker, index) : null
    })
  );
}
