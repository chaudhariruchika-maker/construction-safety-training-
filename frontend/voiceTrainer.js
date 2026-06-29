import { fetchVoiceAgent, fetchWhisperTranscript } from "./api.js";
import {
  buildDefinitionAnswer,
  buildUniversalConstructionAnswer,
  isRefusalAnswer,
} from "./constructionKnowledge.js";
import {
  appendChatTurn,
  buildVoiceAgentPayload,
  clearChatHistory,
  ensureRolePlayManifest,
  getActiveRolePlay,
} from "./iSafeContext.js";
import { buildRemainingHazardsMessage } from "./hazardCoachLoop.js";
import { recommendAndOpenTrainingVideo } from "./trainingVideoRecommend.js";

const RECOGNITION_CTOR =
  typeof window !== "undefined"
    ? (window.SpeechRecognition || window.webkitSpeechRecognition || null)
    : null;

const ORDINAL_WORDS = ["first", "second", "third", "fourth", "fifth", "sixth"];

let getContextRef = () => ({
  gameMode: "advanced",
  zoneName: "",
  hazardMode: "identify",
  hazardSummary: null,
});
let setStatusRef = () => {};
let onAnalyticsEventRef = null;
let onInstructorVisibleRef = null;
let onInstructorSpeakingRef = null;
let recognition = null;
let listening = false;
let keepListening = false;
let processingCommand = false;
let commandQueue = [];
let drainingCommandQueue = false;
let transcriptBuffer = "";
let voiceMode = "actions";
let whisperRecorder = null;
let whisperChunks = [];
let whisperStream = null;
let preferWhisperStt = false;
let assistantEnabled = false;

function getEls() {
  return {
    toggleBtn: document.getElementById("voiceTrainerToggleBtn"),
    panel: document.getElementById("voiceTrainerPanel"),
    status: document.getElementById("voiceTrainerStatus"),
    transcript: document.getElementById("voiceTrainerTranscript"),
    response: document.getElementById("voiceTrainerResponse"),
    actionModeBtn: document.getElementById("voiceTrainerActionModeBtn"),
    aiModeBtn: document.getElementById("voiceTrainerAiModeBtn"),
    textInput: document.getElementById("voiceTrainerTextInput"),
    sendBtn: document.getElementById("voiceTrainerSendBtn"),
    micBtn: document.getElementById("voiceTrainerMicBtn"),
    tipBtn: document.getElementById("voiceTrainerTipBtn"),
    instructorMeta: document.getElementById("voiceTrainerInstructorMeta"),
    hudBtn: document.getElementById("voiceAssistantHudBtn"),
    hudBar: document.getElementById("voiceAssistantHudBar"),
    hudStatus: document.getElementById("voiceAssistantHudStatus"),
    hudAnswer: document.getElementById("voiceAssistantHudAnswer"),
  };
}

function setPanelStatus(text) {
  const els = getEls();
  if (els.status) els.status.textContent = text;
}

function setTranscript(text) {
  const els = getEls();
  if (els.transcript) els.transcript.textContent = text || "Say: what next, remaining hazards, switch mode, or repeat.";
}

function setResponse(text) {
  const els = getEls();
  const value = text || "Voice coach is ready.";
  if (els.response) els.response.textContent = value;
  if (assistantEnabled && els.hudAnswer && value && value !== "Working...") {
    els.hudAnswer.textContent = value;
  }
}

function updateAssistantHud() {
  const els = getEls();
  const on = assistantEnabled;
  if (els.hudBtn) {
    els.hudBtn.textContent = on ? "AI Assistant: On" : "AI Assistant: Off";
    els.hudBtn.classList.toggle("is-assistant-on", on);
    els.hudBtn.setAttribute("aria-pressed", on ? "true" : "false");
  }
  if (els.hudBar) els.hudBar.hidden = !on;
  if (els.hudStatus) {
    if (!on) {
      els.hudStatus.textContent = "AI Assistant off";
    } else if (listening) {
      els.hudStatus.textContent = "Listening — ask any construction question";
    } else if (processingCommand) {
      const waiting = commandQueue.length;
      els.hudStatus.textContent = waiting > 0
        ? `Answering… (${waiting} more waiting)`
        : "Thinking...";
    } else {
      els.hudStatus.textContent = "Ready — speak or type a question";
    }
  }
}

function updateMicButton() {
  const els = getEls();
  if (!els.micBtn) return;
  els.micBtn.classList.toggle("is-listening", listening);
  els.micBtn.textContent = listening
    ? "Stop listening"
    : voiceMode === "ai"
      ? "Start AI conversation"
      : "Start voice trainer";
  if (els.sendBtn) {
    const waiting = commandQueue.length;
    els.sendBtn.disabled = false;
    if (processingCommand && waiting > 0) {
      els.sendBtn.textContent = `Send (${waiting} queued)`;
    } else if (processingCommand) {
      els.sendBtn.textContent = "Sending...";
    } else {
      els.sendBtn.textContent = "Send";
    }
  }
  if (els.textInput) els.textInput.disabled = false;
  updateAssistantHud();
}

function updateModeButtons() {
  const els = getEls();
  els.actionModeBtn?.classList.toggle("active", voiceMode === "actions");
  els.aiModeBtn?.classList.toggle("active", voiceMode === "ai");
}

function refreshInstructorMeta() {
  const els = getEls();
  if (!els.instructorMeta) return;
  const rolePlay = getActiveRolePlay();
  els.instructorMeta.textContent = `Instructor: ${rolePlay.instructorName || "iSafeST"} · ${rolePlay.title || "Site safety training"}`;
}

function setVoiceMode(mode) {
  voiceMode = mode === "ai" ? "ai" : "actions";
  updateModeButtons();
  updateMicButton();
  refreshInstructorMeta();
  if (voiceMode === "ai") {
    setResponse(
      "Construction AI is ready. Ask any building or construction question — walls, concrete, safety, tools, MEP, finishes, or site methods.",
    );
    setTranscript("Say or type any construction question. Examples: what is a beam, tile fixing steps, or excavation safety.");
  } else {
    setResponse("Screen helper mode is ready. Ask for actions like detect hazards, open first hazard, option 1, or clear hazard.");
    setTranscript("Say or type: what next, remaining hazards, switch mode, detect hazards, open first hazard, or option 1.");
  }
}

function setPanelOpen(open) {
  const els = getEls();
  if (els.panel) els.panel.hidden = !open;
  if (els.toggleBtn) {
    els.toggleBtn.classList.toggle("active", !!open);
    els.toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }
  if (typeof onInstructorVisibleRef === "function") {
    onInstructorVisibleRef(!!open);
  }
}

function speak(text) {
  if (!text || typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1;
  utterance.pitch = 1;
  utterance.lang = "en-US";
  const voices = window.speechSynthesis.getVoices().filter((voice) => voice.lang?.startsWith("en"));
  const preferred = voices.find((voice) => /aria|zira|jenny|google|microsoft/i.test(voice.name)) || voices[0];
  if (preferred) utterance.voice = preferred;
  if (typeof onInstructorSpeakingRef === "function") onInstructorSpeakingRef(true);
  utterance.onend = () => {
    if (typeof onInstructorSpeakingRef === "function") onInstructorSpeakingRef(false);
  };
  utterance.onerror = () => {
    if (typeof onInstructorSpeakingRef === "function") onInstructorSpeakingRef(false);
  };
  window.speechSynthesis.speak(utterance);
}

function emitAnalytics(eventType, payload = {}) {
  if (typeof onAnalyticsEventRef === "function") {
    onAnalyticsEventRef(eventType, payload);
  }
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function clickIfEnabled(el) {
  if (!el || el.disabled || el.hidden) return false;
  el.click();
  return true;
}

function getQuizOptionButtons() {
  return Array.from(document.querySelectorAll("#hazardQuizOptions .hazard-quiz-option"));
}

function selectQuizOptionFromCommand(command) {
  const buttons = getQuizOptionButtons();
  if (buttons.length === 0) return null;
  const lower = normalizeText(command);

  const numberMatch = lower.match(/\boption\s+(\d+)\b|\bselect\s+(\d+)\b|\bchoose\s+(\d+)\b/);
  if (numberMatch) {
    const index = Number(numberMatch[1] || numberMatch[2] || numberMatch[3]) - 1;
    if (buttons[index] && clickIfEnabled(buttons[index])) {
      return `Selected option ${index + 1}: ${buttons[index].textContent}.`;
    }
  }

  const ordinalIndex = ORDINAL_WORDS.findIndex((word) => lower.includes(word));
  if (ordinalIndex >= 0 && buttons[ordinalIndex] && clickIfEnabled(buttons[ordinalIndex])) {
    return `Selected the ${ORDINAL_WORDS[ordinalIndex]} option: ${buttons[ordinalIndex].textContent}.`;
  }

  const matched = buttons.find((btn) => {
    const label = normalizeText(btn.textContent);
    return label && (lower.includes(label) || label.split(" ").every((token) => lower.includes(token)));
  });
  if (matched && clickIfEnabled(matched)) {
    return `Selected: ${matched.textContent}.`;
  }
  return null;
}

function runModalAction(command) {
  const lower = normalizeText(command);
  const clearBtn = document.getElementById("hazardBriefingClearBtn");
  const startBtn = document.getElementById("hazardBriefingStartBtn");
  const nextBtn = document.getElementById("hazardBriefingNextBtn");
  const retryBtn = document.getElementById("hazardBriefingRetryBtn");

  const optionResult = selectQuizOptionFromCommand(lower);
  if (optionResult) return optionResult;

  if ((lower.includes("start solving") || lower.includes("start solving hazard") || lower.includes("solve this")) && clickIfEnabled(startBtn)) {
    return "Started the hazard solving steps.";
  }
  if ((lower.includes("continue") || lower.includes("next step")) && clickIfEnabled(nextBtn)) {
    return "Moved to the next step.";
  }
  if (lower.includes("retry") && clickIfEnabled(retryBtn)) {
    return "Retry started.";
  }
  if ((lower.includes("clear hazard") || lower.includes("mark hazard cleared") || lower.includes("apply fix") || lower.includes("clear this")) && clickIfEnabled(clearBtn)) {
    return "Applied the fix and cleared the hazard.";
  }
  return null;
}

function runHudAction(command) {
  const lower = normalizeText(command);
  const detectBtn = document.getElementById("detectHazardsBtn");
  const listBtn = document.getElementById("hazardPanelToggleBtn");
  const identifyBtn = document.getElementById("identifyHazardModeBtn");
  const controlBtn = document.getElementById("controlHazardModeBtn");
  const resetBtn = document.getElementById("resetHazardTrainingBtn");
  const jumpBtn = document.getElementById("jumpRoomTagBtn");

  if ((lower.includes("detect hazard") || lower.includes("scan hazards") || lower.includes("find hazards")) && clickIfEnabled(detectBtn)) {
    return "Hazard detection started.";
  }
  if ((lower.includes("show hazard list") || lower.includes("open hazard list")) && listBtn && !listBtn.disabled) {
    if (/hide list/i.test(listBtn.textContent || "")) return "Hazard list is already open.";
    listBtn.click();
    return "Opened the hazard list.";
  }
  if ((lower.includes("hide hazard list") || lower.includes("close hazard list")) && listBtn && !listBtn.disabled) {
    if (/hazard list/i.test(listBtn.textContent || "") && !/hide list/i.test(listBtn.textContent || "")) return "Hazard list is already hidden.";
    listBtn.click();
    return "Closed the hazard list.";
  }
  if ((lower.includes("identify mode") || lower.includes("switch to identify")) && clickIfEnabled(identifyBtn)) {
    return "Switched to Identify Hazard mode.";
  }
  if ((lower.includes("control mode") || lower.includes("switch to control")) && clickIfEnabled(controlBtn)) {
    return "Tried to switch to Control Hazard mode.";
  }
  if ((lower.includes("reset training") || lower.includes("restart training")) && clickIfEnabled(resetBtn)) {
    return "Training reset started.";
  }
  if ((lower.includes("jump viewpoint") || lower.includes("jump room") || lower.includes("teleport")) && clickIfEnabled(jumpBtn)) {
    return "Jumped to the selected viewpoint.";
  }
  if (lower.includes("open first hazard") || lower.includes("open next hazard") || lower.includes("select first hazard")) {
    const hazardBtn = document.querySelector("#roomHazardList .room-hazard-list__solve:not(:disabled), #hudRoomHazardsList .room-hazard-list__solve:not(:disabled)");
    if (hazardBtn && clickIfEnabled(hazardBtn)) {
      return "Opened the next available hazard.";
    }
    return "No available hazard button is ready yet.";
  }
  return null;
}

function buildConstructionAnswer(command) {
  const definitionAnswer = buildDefinitionAnswer(command);
  if (definitionAnswer) return definitionAnswer;

  const lower = normalizeText(command);
  const rolePlay = getActiveRolePlay();
  const opening = rolePlay?.openingLine || "Welcome to site safety training.";

  if (anyWordIn(lower, "hello", "hi", "start", "welcome")) {
    return opening;
  }
  if (
    (lower.includes("wall") || lower.includes("masonry") || lower.includes("brickwork"))
    && (lower.includes("after") || lower.includes("post"))
    && anyWordIn(lower, "precaution", "care", "check")
  ) {
    return "After building a wall, check line, level, plumb, joint thickness, and proper curing first. Do not load the fresh wall early, protect edges and corners, keep it damp for curing, and confirm openings, lintels, and embeds are correct before the next finish.";
  }
  if (
    (lower.includes("wall") || lower.includes("masonry") || lower.includes("brickwork"))
    && anyWordIn(lower, "precaution", "care", "check", "inspection")
  ) {
    return "After brickwork, check line, level, plumb, joint thickness, bond pattern, and alignment of openings. Do not overload the fresh wall, protect it from impact, keep it damp for curing, and rake joints if plaster is next.";
  }
  if (
    (lower.includes("plaster") || lower.includes("plastering"))
    && anyWordIn(lower, "surface", "prepare", "before")
  ) {
    return "Before plastering, clean the wall, remove loose dust, rake masonry joints if required, and dampen the surface so it does not suck water from the plaster too fast. Check line and level, repair hollows, and fix mesh or corner beads where needed.";
  }
  if (lower.includes("plaster")) {
    return "For wall plaster, a common site mix is 1 part cement to 4 to 6 parts sand. Add water slowly until the mix is workable, not runny. Clean and dampen the wall, apply evenly, level with a straight edge, finish with a trowel, and cure it lightly for several days.";
  }
  if (lower.includes("concrete") && (lower.includes("ratio") || lower.includes("mix"))) {
    return "For basic nominal concrete, a common site mix is 1 cement, 2 sand, and 4 aggregate. Add only enough water for workability. Mix dry first, add water gradually, place quickly, compact well, and cure properly. Follow the structural drawing or mix design if specified.";
  }
  if (lower.includes("hot weather") && (lower.includes("concrete") || lower.includes("concreting"))) {
    return "In hot weather concreting, keep materials cool if possible, avoid rapid water loss, place and compact quickly, and start curing early. Do not add extra water at site just to improve workability. Use shade, smaller pours, and approved admixtures if the specification allows.";
  }
  if (lower.includes("brick") && (lower.includes("mortar") || lower.includes("brickwork"))) {
    return "For normal brickwork mortar, a common site mix is 1 part cement to 5 or 6 parts sand. Keep it workable, not watery. Wet bricks lightly, keep joints even, check line and level, and cure the wall after laying.";
  }
  if (lower.includes("curing")) {
    return "Curing means keeping cement work moist so it gains strength and avoids cracking. Start after the surface has set, then keep it damp with light water, wet cloth, or ponding, usually for at least 7 days unless the project specification says otherwise.";
  }
  if (lower.includes("tile") && lower.includes("joint")) {
    return "Keep tile joints uniform with spacers, check level and line often, and do not grout until the adhesive has set. Clean joints before grouting so the finish stays neat and bonded.";
  }
  if (lower.includes("pcc")) {
    return "PCC means plain cement concrete without reinforcement. A common nominal mix is 1 cement, 3 sand, and 6 aggregate, but follow the project specification first.";
  }
  if (lower.includes("waterproof")) {
    return "For waterproofing, clean the surface fully, repair cracks first, apply the recommended primer or slurry coat, then apply the waterproof layer evenly without gaps. Follow the product data sheet for exact coats and curing time.";
  }
  if (lower.includes("cement") && anyWordIn(lower, "test", "check", "quality")) {
    return "Common site checks for cement are manufacturing date, lump-free condition, proper storage, and basic field checks like smooth feel and no earthy smell. Formal quality testing can include fineness, setting time, soundness, and compressive strength through lab tests.";
  }
  if (anyWordIn(lower, "scaffold", "scaffolding")) {
    return "For scaffolding, use a competent person to inspect erection, tie scaffolds to the structure, use guardrails and toe boards, keep decks fully planked, and never overload platforms. Check base plates, bracing, and access ladders before each shift.";
  }
  if (anyWordIn(lower, "fall protection", "harness", "work at height", "working at height")) {
    return "For work at height, eliminate the fall first if possible. Use guardrails, nets, or personal fall arrest with a proper anchor, harness, and lanyard. Inspect gear before use, keep a clear landing zone below, and never work at height without training and authorization.";
  }
  if (lower.includes("excavat") || lower.includes("trench")) {
    return "For excavation and trenches, locate underground services first, slope or shore the sides, keep spoil at least one meter back, provide safe access and egress, and inspect after rain or vibration. Never enter an unsupported trench without proper protection.";
  }
  if (lower.includes("rebar") || lower.includes("reinforcement")) {
    return "For reinforcement work, follow the drawing for bar size, spacing, lap length, and cover blocks. Clean bars before concreting, tie securely, keep chairs and spacers in place, and protect exposed steel from contamination before the pour.";
  }
  if (lower.includes("welding") || lower.includes("hot work")) {
    return "For hot work, get a permit, remove combustibles within 11 meters if possible, use fire blankets and a fire watch, inspect the area after work, and wear eye protection, gloves, and fire-resistant clothing. Ventilate confined spaces and check gas cylinders and leads.";
  }
  if (anyWordIn(lower, "safety", "ppe", "precaution", "rules")) {
    return "For construction work, follow the method statement, use task-specific PPE, check line and level, keep the area clean, control access, and inspect materials before use. Control the hazard at source first, then add helmet, safety shoes, gloves, and eye protection as needed.";
  }
  if (anyWordIn(lower, "hazard", "next", "remaining", "identify", "control")) {
    return "Stay in the current work area, identify each visible hazard first, then switch to control mode and apply the safest source-control step before PPE-only actions.";
  }
  return buildUniversalConstructionAnswer(command);
}

function anyWordIn(text, ...words) {
  return words.some((word) => text.includes(word));
}

function buildCoachReply(command) {
  const context = getContextRef() || {};
  const zoneName = context.zoneName || "current area";
  const mode = context.hazardMode === "control" ? "control" : "identify";
  const summary = context.hazardSummary || {};
  const total = Number(summary.totalCount ?? summary.total ?? 0);
  const identified = Number(summary.identifiedCount ?? 0);
  const resolved = Number(summary.clearedCount ?? summary.cleared ?? 0);
  const lower = normalizeText(command);

  if (!lower) {
    return "Voice agent ready. Ask for a screen action, hazard help, or any question in English.";
  }
  if (lower.includes("repeat") || lower.includes("again")) {
    return `Current area: ${zoneName}. Training mode: ${mode}. Identified ${identified} of ${total} hazards and resolved ${resolved}.`;
  }
  if (lower.includes("what next") || lower.includes("next step") || lower.includes("what now")) {
    if (total <= 0) {
      return `Start by detecting hazards in ${zoneName}, then identify each visible issue before you move to controls.`;
    }
    if (identified < total) {
      return `All hazards in ${zoneName} are listed on the right. Open any hazard manually, or walk near one to highlight it.`;
    }
    if (resolved < total) {
      return "Open any detected hazard from the right list and complete its control steps. You do not need to solve them in order.";
    }
    return "This area is complete. Review the room report or explore another work zone.";
  }
  if (lower.includes("remaining") || lower.includes("how many")) {
    return buildRemainingHazardsMessage(summary, zoneName, mode);
  }
  if (lower.includes("video") || lower.includes("show me") || lower.includes("watch")) {
    void recommendAndOpenTrainingVideo(command);
    return "I found a training video for that topic and opened it in the player.";
  }
  if (lower.includes("trade") || lower.includes("route")) {
    return `You are in site safety training at ${zoneName}. Use identify mode first, then control mode to mitigate hazards.`;
  }
  if (lower.includes("help") || lower.includes("agent")) {
    return "Try commands like detect hazards, open first hazard, switch to identify, switch to control, option 1, clear hazard, or ask plaster ratio.";
  }
  return `I heard: ${command}. Ask for a screen action, hazard help, or any general question in English.`;
}

async function resolveConstructionAiAnswer(command) {
  try {
    const routeContext = getContextRef() || {};
    const result = await fetchVoiceAgent(buildVoiceAgentPayload(command, routeContext));
    const answer = String(result?.answer || "").trim();
    if (answer && !isRefusalAnswer(answer)) {
      return answer;
    }
  } catch {
    // Offline / backend unavailable — use local construction knowledge.
  }
  return (
    buildConstructionAnswer(command) ||
    buildUniversalConstructionAnswer(command) ||
    "Summary: I answer building and construction questions — structures, materials, methods, safety, MEP, finishes, and site practice. Ask anything about construction work."
  );
}

async function resolveCommand(command) {
  if (voiceMode === "ai") {
    const reply = await resolveConstructionAiAnswer(command);
    appendChatTurn(command, reply);
    return reply;
  }

  const modalAction = runModalAction(command);
  if (modalAction) return modalAction;

  const hudAction = runHudAction(command);
  if (hudAction) return hudAction;

  const constructionAnswer = buildConstructionAnswer(command);
  if (constructionAnswer) return constructionAnswer;

  const universalAnswer = buildUniversalConstructionAnswer(command);
  if (universalAnswer) return universalAnswer;

  if (/video|watch|show me/i.test(command)) {
    void recommendAndOpenTrainingVideo(command);
    return "Opening a training video for that topic.";
  }

  return buildCoachReply(command);
}

async function processCommandText(text) {
  const value = String(text || "").trim();
  if (!value) return;
  commandQueue.push(value);
  updateMicButton();
  updateAssistantHud();
  await drainCommandQueue();
}

async function drainCommandQueue() {
  if (drainingCommandQueue) return;
  drainingCommandQueue = true;
  processingCommand = true;
  updateMicButton();
  updateAssistantHud();
  try {
    while (commandQueue.length > 0) {
      const value = commandQueue.shift();
      updateMicButton();
      updateAssistantHud();
      setTranscript(value);
      setResponse("Working...");
      const waiting = commandQueue.length;
      setPanelStatus(
        waiting > 0
          ? `Answering your question… (${waiting} more waiting)`
          : voiceMode === "ai"
            ? "Construction AI is thinking..."
            : "Voice trainer is working...",
      );
      try {
        const reply = await resolveCommand(value);
        setResponse(reply);
        speak(reply);
        setStatusRef(assistantEnabled ? `Construction AI: ${reply}` : `Voice trainer: ${reply}`);
        emitAnalytics("voice_trainer_query", {
          transcript: value,
          reply,
          mode: voiceMode,
          assistantEnabled,
          queueRemaining: commandQueue.length,
        });
      } catch {
        const fallback = "Sorry, I could not answer that just now. You can send another question right away.";
        setResponse(fallback);
        speak(fallback);
      }
    }
  } finally {
    processingCommand = false;
    drainingCommandQueue = false;
    updateMicButton();
    updateAssistantHud();
    if (assistantEnabled && listening) {
      setPanelStatus("Listening — ask any construction question");
    } else if (assistantEnabled) {
      setPanelStatus("Construction AI assistant ready.");
    } else {
      setPanelStatus(RECOGNITION_CTOR ? "Voice trainer ready." : "Whisper STT mode (record, then stop).");
    }
  }
}

async function handleTranscript(finalText) {
  const text = String(finalText || "").trim();
  await processCommandText(text);
}

function stopListening() {
  keepListening = false;
  listening = false;
  updateMicButton();
  if (whisperRecorder) {
    void stopWhisperListening();
    return;
  }
  setPanelStatus(RECOGNITION_CTOR ? "Voice trainer ready." : "Voice trainer ready.");
  if (recognition) recognition.stop();
}

async function ensureMicrophoneReady() {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) track.stop();
    return true;
  } catch {
    setPanelStatus("Microphone permission is blocked. Allow mic access in the browser and try again.");
    setResponse("I cannot hear you until microphone permission is allowed for this site.");
    return false;
  }
}

async function stopWhisperListening() {
  keepListening = false;
  listening = false;
  updateMicButton();
  if (!whisperRecorder) return;
  const recorder = whisperRecorder;
  whisperRecorder = null;
  await new Promise((resolve) => {
    recorder.onstop = resolve;
    try {
      recorder.stop();
    } catch {
      resolve();
    }
  });
  if (whisperStream) {
    for (const track of whisperStream.getTracks()) track.stop();
    whisperStream = null;
  }
  const blob = new Blob(whisperChunks, { type: recorder.mimeType || "audio/webm" });
  whisperChunks = [];
  if (!blob.size) {
    setPanelStatus("No audio captured. Try again.");
    return;
  }
  setPanelStatus("Transcribing with Whisper...");
  try {
    const result = await fetchWhisperTranscript(blob);
    const text = String(result?.text || "").trim();
    if (text) {
      await handleTranscript(text);
      setPanelStatus("Whisper transcript ready.");
      return;
    }
    const note = Array.isArray(result?.notes) ? result.notes[0] : "";
    setPanelStatus(note || "Whisper could not transcribe that audio.");
  } catch {
    setPanelStatus("Whisper STT failed. Type your question or use browser speech recognition.");
  }
}

async function startWhisperListening() {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    setPanelStatus("Whisper recording is not supported in this browser.");
    return;
  }
  const micReady = await ensureMicrophoneReady();
  if (!micReady) return;
  try {
    whisperStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    whisperChunks = [];
    whisperRecorder = new MediaRecorder(whisperStream);
    whisperRecorder.ondataavailable = (event) => {
      if (event.data?.size) whisperChunks.push(event.data);
    };
    whisperRecorder.start();
    keepListening = true;
    listening = true;
    updateMicButton();
    setPanelStatus("Recording for Whisper... click stop when finished.");
    setTranscript("Recording... speak, then press Stop listening.");
    emitAnalytics("voice_trainer_whisper_listen_start");
  } catch {
    setPanelStatus("Microphone recording could not start.");
  }
}

async function startListening() {
  if (!RECOGNITION_CTOR || preferWhisperStt) {
    if (listening) {
      await stopWhisperListening();
      return;
    }
    await startWhisperListening();
    return;
  }
  const micReady = await ensureMicrophoneReady();
  if (!micReady) return;
  if (!recognition) {
    recognition = new RECOGNITION_CTOR();
    recognition.lang = (typeof navigator !== "undefined" && /^en/i.test(navigator.language || "")) ? navigator.language : "en-IN";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcripts = [];
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        transcripts.push(event.results[i][0]?.transcript || "");
      }
      transcriptBuffer = transcripts.join(" ").trim();
      setTranscript(transcriptBuffer || "Listening...");
      const latest = event.results[event.results.length - 1];
      if (latest?.isFinal) {
        handleTranscript(transcriptBuffer);
        transcriptBuffer = "";
      }
    };
    recognition.onerror = (event) => {
      keepListening = false;
      listening = false;
      updateMicButton();
      setPanelStatus(`Voice trainer error: ${event.error || "unknown"}`);
      emitAnalytics("voice_trainer_error", { error: event.error || "unknown" });
    };
    recognition.onend = () => {
      if (keepListening) {
        try {
          recognition.start();
          setPanelStatus("Listening...");
          return;
        } catch {
          // Fall through to reset state.
        }
      }
      listening = false;
      updateMicButton();
      setPanelStatus("Voice trainer ready.");
    };
  }
  transcriptBuffer = "";
  keepListening = true;
  listening = true;
  updateMicButton();
  setPanelStatus("Listening...");
  setTranscript("Listening...");
  try {
    recognition.start();
  } catch {
    keepListening = false;
    listening = false;
    updateMicButton();
    setPanelStatus("Voice recognition could not start. Try the button again after allowing microphone access.");
    return;
  }
  emitAnalytics("voice_trainer_listen_start");
}

function bindEvents() {
  const els = getEls();
  els.toggleBtn?.addEventListener("click", () => {
    const opening = !!els.panel?.hidden;
    setPanelOpen(opening);
    if (opening) {
      setPanelStatus(RECOGNITION_CTOR ? "Voice trainer ready." : "Mic unavailable - speech recognition is not supported here.");
    } else if (listening && !assistantEnabled) {
      stopListening();
    }
  });
  els.hudBtn?.addEventListener("click", () => {
    toggleVoiceAssistant();
  });
  els.actionModeBtn?.addEventListener("click", () => {
    if (assistantEnabled) setVoiceAssistantEnabled(false);
    else setVoiceMode("actions");
  });
  els.aiModeBtn?.addEventListener("click", () => {
    setVoiceAssistantEnabled(true, { autoListen: false });
  });
  els.sendBtn?.addEventListener("click", () => {
    const text = els.textInput?.value || "";
    if (els.textInput) els.textInput.value = "";
    void processCommandText(text);
  });
  els.textInput?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const text = els.textInput?.value || "";
    if (els.textInput) els.textInput.value = "";
    void processCommandText(text);
  });
  els.micBtn?.addEventListener("click", () => {
    if (listening) stopListening();
    else startListening();
  });
  els.tipBtn?.addEventListener("click", () => {
    const reply = buildCoachReply("what next");
    setResponse(reply);
    speak(reply);
    emitAnalytics("voice_trainer_tip_requested", { reply });
  });
}

export function setVoiceAssistantEnabled(on, { autoListen = true } = {}) {
  assistantEnabled = !!on;
  if (assistantEnabled) {
    setVoiceMode("ai");
    setPanelOpen(true);
    setPanelStatus(autoListen ? "Starting construction AI assistant..." : "Construction AI assistant ready.");
    if (autoListen) void startListening();
    else updateMicButton();
    setStatusRef("Construction AI assistant is on. Ask any construction-related question.");
  } else {
    stopListening();
    setVoiceMode("actions");
    const els = getEls();
    if (els.hudAnswer) els.hudAnswer.textContent = "";
    setPanelStatus("Voice trainer ready.");
    setStatusRef("Construction AI assistant is off.");
  }
  updateAssistantHud();
}

export function toggleVoiceAssistant() {
  setVoiceAssistantEnabled(!assistantEnabled);
}

export function isVoiceAssistantEnabled() {
  return assistantEnabled;
}

export function initVoiceTrainer({
  getContext,
  setStatus,
  onAnalyticsEvent,
  onInstructorVisible,
  onInstructorSpeaking,
} = {}) {
  getContextRef = typeof getContext === "function" ? getContext : getContextRef;
  setStatusRef = typeof setStatus === "function" ? setStatus : setStatusRef;
  onAnalyticsEventRef = typeof onAnalyticsEvent === "function" ? onAnalyticsEvent : null;
  onInstructorVisibleRef = typeof onInstructorVisible === "function" ? onInstructorVisible : null;
  onInstructorSpeakingRef = typeof onInstructorSpeaking === "function" ? onInstructorSpeaking : null;
  void ensureRolePlayManifest().then(() => {
    refreshInstructorMeta();
    preferWhisperStt = !RECOGNITION_CTOR;
  });
  bindEvents();
  setPanelOpen(false);
  setPanelStatus(RECOGNITION_CTOR ? "Voice trainer ready." : "Whisper STT mode (record, then stop).");
  setVoiceMode("actions");
  updateAssistantHud();
  updateMicButton();
}

export function speakTrainerText(text) {
  speak(text);
}

export function resetVoiceTrainerChat() {
  clearChatHistory();
  commandQueue = [];
}

export function refreshVoiceTrainerContext() {
  const context = getContextRef() || {};
  const summary = context.hazardSummary || {};
  const total = Number(summary.totalCount ?? summary.total ?? 0);
  const identified = Number(summary.identifiedCount ?? 0);
  const resolved = Number(summary.clearedCount ?? summary.cleared ?? 0);
  const contextLine = `${context.zoneName || "current area"} | ${identified}/${total} identified | ${resolved}/${total} resolved.`;
  setPanelStatus(`Site progress: ${contextLine}`);
  if (voiceMode !== "ai" && !assistantEnabled) {
    setResponse(contextLine);
  }
}
