const PPE_GATE_CHECKS = [
  {
    id: "hard_hat",
    label: "Hard hat",
    question: "Are you wearing a hard hat before entering the active work area?",
  },
  {
    id: "high_visibility_vest",
    label: "High-visibility vest",
    question: "Are you wearing a high-visibility vest?",
  },
  {
    id: "safety_boots",
    label: "Safety boots",
    question: "Are you wearing steel-toe safety boots?",
  },
  {
    id: "hand_eye_protection",
    label: "Hand and eye protection",
    question: "Do you have gloves and eye protection ready for the task?",
  },
];

const PPE_GATE_CLEARED_STORAGE_KEY = "gmodel-ppe-gate-cleared-v1";

let gateClearedInSession = false;
try {
  gateClearedInSession = window.sessionStorage.getItem(PPE_GATE_CLEARED_STORAGE_KEY) === "1";
} catch {
  // ignore storage failures
}

let gateOpen = false;
let currentIndex = 0;
let onClearedRef = null;
let onSpeakRef = null;
let setStatusRef = () => {};

function readGateClearedFlag() {
  if (gateClearedInSession) return true;
  try {
    return window.sessionStorage.getItem(PPE_GATE_CLEARED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeGateClearedFlag() {
  gateClearedInSession = true;
  try {
    window.sessionStorage.setItem(PPE_GATE_CLEARED_STORAGE_KEY, "1");
  } catch {
    // ignore storage failures
  }
}

export function hasVoicePpeGateCleared() {
  return readGateClearedFlag();
}

export function resetVoicePpeGateCleared() {
  gateClearedInSession = false;
  try {
    window.sessionStorage.removeItem(PPE_GATE_CLEARED_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }
}

function getEls() {
  return {
    overlay: document.getElementById("voicePpeGateOverlay"),
    title: document.getElementById("voicePpeGateTitle"),
    question: document.getElementById("voicePpeGateQuestion"),
    progress: document.getElementById("voicePpeGateProgress"),
    yesBtn: document.getElementById("voicePpeGateYesBtn"),
    noBtn: document.getElementById("voicePpeGateNoBtn"),
    skipBtn: document.getElementById("voicePpeGateSkipBtn"),
  };
}

function setUiBlocking(active) {
  document.body.classList.toggle("gmodel-ui-blocking", !!active);
}

function renderStep() {
  const els = getEls();
  if (!els.overlay) return;
  const check = PPE_GATE_CHECKS[currentIndex];
  if (!check) return;
  if (els.title) els.title.textContent = "iSafeST PPE gate";
  if (els.question) els.question.textContent = check.question;
  if (els.progress) {
    els.progress.textContent = `Check ${currentIndex + 1} of ${PPE_GATE_CHECKS.length}: ${check.label}`;
  }
  if (typeof onSpeakRef === "function") {
    onSpeakRef(check.question);
  }
  setStatusRef(`iSafeST PPE gate: ${check.label}`);
}

function closeGate() {
  gateOpen = false;
  setUiBlocking(false);
  const els = getEls();
  if (els.overlay) {
    els.overlay.hidden = true;
    els.overlay.setAttribute("aria-hidden", "true");
  }
}

function finishGateCleared() {
  writeGateClearedFlag();
  closeGate();
  const callback = onClearedRef;
  onClearedRef = null;
  setStatusRef("PPE gate cleared. Entering advanced hazard training.");
  if (typeof callback === "function") callback();
}

function advanceGate() {
  currentIndex += 1;
  if (currentIndex >= PPE_GATE_CHECKS.length) {
    finishGateCleared();
    return;
  }
  renderStep();
}

function handleNoAnswer() {
  const els = getEls();
  const check = PPE_GATE_CHECKS[currentIndex];
  const msg = check
    ? `Stop. Add ${check.label.toLowerCase()} before entering the site.`
    : "Stop. Complete your PPE kit before entering the site.";
  if (els.question) els.question.textContent = msg;
  if (typeof onSpeakRef === "function") onSpeakRef(msg);
  setStatusRef(msg);
}

function skipGate() {
  finishGateCleared();
}

function bindGateEvents() {
  const els = getEls();
  if (!els.overlay || els.overlay.dataset.bound === "1") return;
  els.overlay.dataset.bound = "1";

  els.yesBtn?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    advanceGate();
  });
  els.noBtn?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    handleNoAnswer();
  });
  els.skipBtn?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    skipGate();
  });

  els.overlay.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.id === "voicePpeGateYesBtn" || target.closest("#voicePpeGateYesBtn")) {
      event.preventDefault();
      event.stopPropagation();
      advanceGate();
      return;
    }
    if (target.id === "voicePpeGateNoBtn" || target.closest("#voicePpeGateNoBtn")) {
      event.preventDefault();
      event.stopPropagation();
      handleNoAnswer();
      return;
    }
    if (target.id === "voicePpeGateSkipBtn" || target.closest("#voicePpeGateSkipBtn")) {
      event.preventDefault();
      event.stopPropagation();
      skipGate();
    }
  });
}

export function isVoicePpeGateOpen() {
  return gateOpen;
}

export function openVoicePpeGate({ onCleared, onSpeak, setStatus, force = false } = {}) {
  if (!force && readGateClearedFlag()) {
    if (typeof onCleared === "function") onCleared();
    return;
  }
  bindGateEvents();
  onClearedRef = typeof onCleared === "function" ? onCleared : null;
  onSpeakRef = typeof onSpeak === "function" ? onSpeak : null;
  setStatusRef = typeof setStatus === "function" ? setStatus : setStatusRef;
  currentIndex = 0;
  gateOpen = true;
  setUiBlocking(true);
  const els = getEls();
  if (!els.overlay) {
    setUiBlocking(false);
    if (typeof onClearedRef === "function") onClearedRef();
    return;
  }
  els.overlay.hidden = false;
  els.overlay.setAttribute("aria-hidden", "false");
  renderStep();
}
