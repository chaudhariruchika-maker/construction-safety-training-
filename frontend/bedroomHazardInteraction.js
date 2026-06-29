/**
 * Bedroom hazard interaction: step-ordering popup, video overlay, scoring, clear logic.
 * Call initBedroomHazardInteraction(scene) once after bedroom hazards are placed.
 * Call openHazardPopup(hazardId) when a hazard marker is clicked.
 */

const routeParams = new URLSearchParams(window.location.search);
const DISABLE_BEDROOM_VIDEO = !!window.__GMODEL_ROUTE_FLAGS?.disableBedroomVideo || routeParams.get("liteDeveloped") === "1";

const hazardTrainingData = {
  loose_wire_floor: {
    title: "Loose electric wire on floor",
    risk: "Trip hazard and electric shock",
    description:
      "Loose wires on the floor can cause workers to trip and may create electrical shock or fire risk.",
    video: "/videos/loose_wire_solution.mp4",
    correctSequence: [0, 1, 2, 3, 4],
    steps: [
      "Switch off power supply from the main board.",
      "Barricade the unsafe area.",
      "Inspect the wire condition.",
      "Secure the wire along the wall or use a cable cover.",
      "Test the area and remove barricade only after it is safe.",
    ],
    hint: "For electrical hazards, always switch off the power before touching the wire.",
  },

  chemical_spill_floor: {
    title: "Spilled paint or chemical",
    risk: "Slip hazard and chemical exposure",
    description:
      "Spilled paint or chemical can cause slipping, skin irritation, breathing issues, or unsafe contamination.",
    video: "/videos/chemical_spill_solution.mp4",
    correctSequence: [0, 1, 2, 3, 4],
    steps: [
      "Barricade the spill area.",
      "Wear gloves, mask, and safety shoes.",
      "Identify the spilled material.",
      "Clean the spill using proper absorbent material.",
      "Dispose of waste safely and keep the floor dry.",
    ],
    hint: "First control the spill area, then wear PPE before cleaning.",
  },

  broken_ceiling: {
    title: "Broken ceiling plaster",
    risk: "Falling material injury",
    description:
      "Loose or broken ceiling plaster may fall on workers and cause injury.",
    video: "/videos/broken_ceiling_solution.mp4",
    correctSequence: [0, 1, 2, 3, 4],
    steps: [
      "Stop entry below the damaged ceiling area.",
      "Place barricade and warning sign.",
      "Inspect ceiling condition.",
      "Remove loose plaster safely.",
      "Repair ceiling and confirm area is safe before reopening.",
    ],
    hint: "First stop people from standing below the damaged ceiling.",
  },

  exposed_electrical_board: {
    title: "Exposed electrical board",
    risk: "Electric shock and fire hazard",
    description:
      "An exposed electrical board can shock workers, start a fire, or damage equipment.",
    video: "/videos/electrical_board_solution.mp4",
    correctSequence: [0, 1, 2, 3, 4],
    steps: [
      "Turn off electrical supply.",
      "Keep workers away from the board.",
      "Call a qualified electrician.",
      "Cover or repair exposed wires properly.",
      "Test the board before allowing use.",
    ],
    hint: "Do not repair an exposed board before switching off electrical supply.",
  },

  broken_window_glass: {
    title: "Broken window glass",
    risk: "Cut injury",
    description:
      "Broken glass can cause cuts and injuries near walking or working areas.",
    video: "/videos/broken_glass_solution.mp4",
    correctSequence: [0, 1, 2, 3, 4],
    steps: [
      "Barricade the window area.",
      "Wear cut-resistant gloves and safety glasses.",
      "Remove broken glass pieces safely.",
      "Replace or temporarily cover the window.",
      "Dispose of glass in a safe container.",
    ],
    hint: "Wear PPE before handling broken glass.",
  },

  unsafe_lintel: {
    title: "Unsafe or bent lintel",
    risk: "Falling debris and structural failure",
    description:
      "A bent or cracked lintel above a door or window may fail and cause falling debris.",
    video: "/videos/unsafe_lintel_solution.mp4",
    correctSequence: [0, 1, 2, 3, 4],
    steps: [
      "Stop work near the opening.",
      "Barricade the area below the lintel.",
      "Inspect the lintel for cracks, bending, and support failure.",
      "Provide temporary support if required.",
      "Repair or replace the lintel under supervision.",
    ],
    hint: "For structural hazards, stop work and barricade before repair.",
  },
};

const clearedHazards = new Set();
let score = 0;
let currentHazardId = null;
let playerSelectedSequence = [];
/** Shuffled display order for current popup: displayedIndices[i] = original step index shown in row i. */
let displayedStepIndices = [];
/** True once the player has clicked Submit at least once (unlocks the video button). */
let hasSubmittedAttempt = false;
let sceneRef = null;

// ─── CSS injection ────────────────────────────────────────────────────────────

function injectCSS() {
  if (document.getElementById("bedroomHazardInteractionStyle")) return;
  const style = document.createElement("style");
  style.id = "bedroomHazardInteractionStyle";
  style.textContent = `
    /* ── Score display ── */
    #bedroomScoreDisplay {
      position: fixed;
      top: 14px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 9999;
      background: rgba(10,14,22,0.92);
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 8px;
      padding: 6px 20px;
      font-family: system-ui, sans-serif;
      font-size: 15px;
      font-weight: 600;
      color: #f0c040;
      pointer-events: none;
      letter-spacing: 0.04em;
    }

    /* ── Hazard popup overlay ── */
    #bedroomHazardPopup {
      position: fixed;
      inset: 0;
      z-index: 8000;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(0,0,0,0.72);
      font-family: system-ui, sans-serif;
    }
    #bedroomHazardPopup[hidden] { display: none; }

    #bhpInner {
      position: relative;
      width: min(680px, calc(100vw - 32px));
      max-height: calc(100vh - 40px);
      overflow-y: auto;
      background: #111820;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 14px;
      padding: 28px 28px 24px;
      color: #e2e8f4;
      box-shadow: 0 24px 80px rgba(0,0,0,0.7);
    }

    #bhpClose {
      position: absolute;
      top: 14px;
      right: 16px;
      background: none;
      border: none;
      color: #8898b4;
      font-size: 22px;
      cursor: pointer;
      line-height: 1;
      padding: 4px 8px;
    }
    #bhpClose:hover { color: #fff; }

    #bhpTitle {
      margin: 0 0 6px;
      font-size: 20px;
      font-weight: 700;
      color: #fbbf24;
    }

    #bhpRiskLine {
      font-size: 13px;
      color: #f87171;
      margin: 0 0 8px;
      font-weight: 600;
    }

    #bhpDesc {
      font-size: 13px;
      color: #9aacca;
      margin: 0 0 18px;
      line-height: 1.55;
    }

    #bhpStepsHeading {
      font-size: 13px;
      color: #94a3b8;
      margin: 0 0 10px;
      font-weight: 500;
    }

    #bhpStepButtons {
      display: flex;
      flex-direction: column;
      gap: 7px;
      margin-bottom: 14px;
    }

    .bhpStepBtn {
      text-align: left;
      background: #1b2436;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 8px;
      padding: 10px 14px;
      color: #d6e4f7;
      font-size: 13px;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s;
      line-height: 1.45;
    }
    .bhpStepBtn:hover:not(:disabled) {
      background: #243048;
      border-color: rgba(251,191,36,0.4);
    }
    .bhpStepBtn:disabled {
      background: #0f1822;
      color: #3a4a5c;
      cursor: default;
      border-color: rgba(255,255,255,0.05);
    }
    .bhpStepBtn.selected {
      background: #1e3a5f;
      border-color: #3b82f6;
      color: #bcd8ff;
    }

    #bhpSequenceRow {
      font-size: 12px;
      color: #64748b;
      margin-bottom: 14px;
    }
    #bhpSequenceRow span {
      color: #93c5fd;
      font-weight: 600;
    }

    #bhpFeedback {
      min-height: 22px;
      font-size: 13px;
      margin-bottom: 14px;
      border-radius: 6px;
      padding: 0;
      font-weight: 500;
    }
    #bhpFeedback.success {
      color: #4ade80;
      background: rgba(74,222,128,0.08);
      padding: 8px 12px;
    }
    #bhpFeedback.error {
      color: #f87171;
      background: rgba(248,113,113,0.08);
      padding: 8px 12px;
    }

    #bhpCorrectSeqRow {
      background: rgba(74,222,128,0.07);
      border: 1px solid rgba(74,222,128,0.22);
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 14px;
      font-size: 12px;
      color: #86efac;
      line-height: 1.7;
    }
    #bhpCorrectSeqRow[hidden] { display: none; }
    #bhpCorrectSeqRow strong {
      display: block;
      margin-bottom: 4px;
      color: #4ade80;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.03em;
    }

    #bhpActions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }

    .bhpBtn {
      padding: 9px 18px;
      border-radius: 7px;
      border: 1px solid rgba(255,255,255,0.14);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s;
    }
    #bhpSubmit {
      background: #1d4ed8;
      color: #fff;
      border-color: #2563eb;
    }
    #bhpSubmit:hover { background: #2563eb; }
    #bhpReset {
      background: #374151;
      color: #d1d5db;
    }
    #bhpReset:hover { background: #4b5563; }
    #bhpVideo {
      background: #7c3aed;
      color: #ede9fe;
      border-color: #8b5cf6;
    }
    #bhpVideo:hover:not(:disabled) { background: #8b5cf6; }
    #bhpVideo:disabled {
      background: #2d2040;
      color: #5b4d72;
      border-color: rgba(139,92,246,0.2);
      cursor: not-allowed;
    }

    /* ── Video overlay ── */
    #bedroomVideoOverlay {
      position: fixed;
      inset: 0;
      z-index: 9000;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(0,0,0,0.88);
      font-family: system-ui, sans-serif;
    }
    #bedroomVideoOverlay[hidden] { display: none; }

    #bvoInner {
      width: min(720px, calc(100vw - 32px));
      background: #0f1520;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 14px;
      padding: 24px 24px 20px;
      color: #e2e8f4;
    }

    #bvoTitle {
      margin: 0 0 14px;
      font-size: 16px;
      font-weight: 600;
      color: #fbbf24;
    }

    #bvoVideo {
      width: 100%;
      border-radius: 8px;
      background: #000;
      max-height: 360px;
    }

    #bvoCanvas {
      width: 100%;
      border-radius: 8px;
      background: #0d1929;
      display: block;
    }
    #bvoCanvas[hidden] { display: none; }

    #bvoFallback {
      background: #1b2436;
      border: 1px dashed rgba(255,255,255,0.15);
      border-radius: 8px;
      padding: 24px;
      text-align: center;
      color: #94a3b8;
      font-size: 13px;
      line-height: 1.6;
    }
    #bvoFallback[hidden] { display: none; }

    #bvoClose {
      display: block;
      margin: 16px auto 0;
      padding: 9px 28px;
      background: #374151;
      color: #d1d5db;
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 7px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    #bvoClose:hover { background: #4b5563; }

    /* ── Hazard status labels ── */
    #bedroomHazardLabels {
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 7000;
      display: flex;
      flex-direction: column;
      gap: 5px;
      pointer-events: none;
    }
    .bhazardLabel {
      font-family: system-ui, sans-serif;
      font-size: 11px;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 5px;
      background: rgba(17,24,36,0.88);
      border: 1px solid rgba(255,255,255,0.08);
      color: #ef4444;
      letter-spacing: 0.03em;
    }
    .bhazardLabel.resolved {
      color: #4ade80;
      border-color: rgba(74,222,128,0.25);
    }
  `;
  document.head.appendChild(style);
}

// ─── DOM creation ─────────────────────────────────────────────────────────────

function createScoreDisplay() {
  if (document.getElementById("bedroomScoreDisplay")) return;
  const el = document.createElement("div");
  el.id = "bedroomScoreDisplay";
  el.textContent = "Score: 0";
  document.body.appendChild(el);
}

function createHazardLabels() {
  if (document.getElementById("bedroomHazardLabels")) return;
  const container = document.createElement("div");
  container.id = "bedroomHazardLabels";
  for (const id of Object.keys(hazardTrainingData)) {
    const lbl = document.createElement("div");
    lbl.className = "bhazardLabel";
    lbl.id = `${id}_label`;
    lbl.textContent = hazardTrainingData[id].title;
    container.appendChild(lbl);
  }
  document.body.appendChild(container);
}

function createPopupUI() {
  if (document.getElementById("bedroomHazardPopup")) return;
  const popup = document.createElement("div");
  popup.id = "bedroomHazardPopup";
  popup.setAttribute("hidden", "");
  popup.innerHTML = `
    <div id="bhpInner">
      <button id="bhpClose" title="Close">&times;</button>
      <h2 id="bhpTitle"></h2>
      <p id="bhpRiskLine"></p>
      <p id="bhpDesc"></p>
      <p id="bhpStepsHeading">Click the correction steps in the correct order:</p>
      <div id="bhpStepButtons"></div>
      <div id="bhpSequenceRow">Your sequence: <span id="bhpSequenceText">—</span></div>
      <p id="bhpFeedback"></p>
      <div id="bhpCorrectSeqRow" hidden></div>
      <div id="bhpActions">
        <button id="bhpSubmit" class="bhpBtn">Submit</button>
        <button id="bhpReset"  class="bhpBtn">Reset</button>
        <button id="bhpVideo"  class="bhpBtn">Watch Solution Video</button>
      </div>
    </div>
  `;
  document.body.appendChild(popup);

  document.getElementById("bhpClose").addEventListener("click", closePopup);
  document.getElementById("bhpSubmit").addEventListener("click", onSubmit);
  document.getElementById("bhpReset").addEventListener("click", onReset);
  document.getElementById("bhpVideo").addEventListener("click", onWatchVideo);

  popup.addEventListener("click", (e) => {
    if (e.target === popup) closePopup();
  });
}

function createVideoOverlay() {
  if (document.getElementById("bedroomVideoOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "bedroomVideoOverlay";
  overlay.setAttribute("hidden", "");
  overlay.innerHTML = `
    <div id="bvoInner">
      <h3 id="bvoTitle"></h3>
      <video id="bvoVideo" controls playsinline></video>
      <canvas id="bvoCanvas" hidden></canvas>
      <p id="bvoFallback" hidden></p>
      <button id="bvoClose">Close Video</button>
    </div>
  `;
  document.body.appendChild(overlay);
  document.getElementById("bvoClose").addEventListener("click", closeVideo);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeVideo();
  });
}

// ─── Score & clearing ─────────────────────────────────────────────────────────

function addScore(points) {
  score += points;
  const el = document.getElementById("bedroomScoreDisplay");
  if (el) el.textContent = "Score: " + score;
}

function clearHazardInScene(hazardId) {
  if (!sceneRef) return;
  sceneRef.traverse((object) => {
    if (object.userData && object.userData.hazardId === hazardId) {
      object.userData.resolved = true;
      // Turn the named visual children green; leave trigger/anchor untouched.
      const visualNames = new Set(["hazardMarkerSphere", "hazardMarkerPole", "hazardMarkerRing"]);
      object.traverse((child) => {
        if (visualNames.has(child.name) && child.material && child.material.color) {
          child.material.color.set(0x00e040);
        }
      });
    }
  });

  const label = document.getElementById(hazardId + "_label");
  if (label) {
    label.textContent = "Resolved";
    label.classList.add("resolved");
  }

  console.log("Hazard resolved:", hazardId);
}

// ─── Popup open / close ───────────────────────────────────────────────────────

export function openHazardPopup(hazardId) {
  const hazard = hazardTrainingData[hazardId];
  if (!hazard) {
    console.warn("[bedroomHazardInteraction] Unknown hazardId:", hazardId);
    return;
  }

  console.log("Clicked hazard:", hazardId);

  currentHazardId = hazardId;
  playerSelectedSequence = [];
  hasSubmittedAttempt = false;

  const popup = document.getElementById("bedroomHazardPopup");
  if (!popup) return;

  document.getElementById("bhpTitle").textContent = hazard.title;
  document.getElementById("bhpRiskLine").textContent = "Risk: " + hazard.risk;
  document.getElementById("bhpDesc").textContent = hazard.description;
  document.getElementById("bhpFeedback").textContent = "";
  document.getElementById("bhpFeedback").className = "";
  hideCorrectSequence();

  // Lock the video button — only unlocks after the player submits at least once.
  const videoBtn = document.getElementById("bhpVideo");
  if (videoBtn) {
    videoBtn.disabled = true;
    videoBtn.title = "Submit your answer first to unlock the solution video.";
  }

  renderStepButtons(hazard);
  updateSequenceDisplay();

  if (clearedHazards.has(hazardId)) {
    hasSubmittedAttempt = true;
    if (videoBtn) { videoBtn.disabled = false; videoBtn.title = ""; }
    showFeedback("This hazard has already been resolved.", "success");
  }

  popup.removeAttribute("hidden");
}

function closePopup() {
  const popup = document.getElementById("bedroomHazardPopup");
  if (popup) popup.setAttribute("hidden", "");
  currentHazardId = null;
  playerSelectedSequence = [];
}

// ─── Step selection ───────────────────────────────────────────────────────────

function shuffleIndices(length) {
  const arr = Array.from({ length }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function renderStepButtons(hazard, keepShuffle = false) {
  const container = document.getElementById("bhpStepButtons");
  if (!container) return;
  container.innerHTML = "";
  if (!keepShuffle || displayedStepIndices.length !== hazard.steps.length) {
    displayedStepIndices = shuffleIndices(hazard.steps.length);
  }
  displayedStepIndices.forEach((originalIndex) => {
    const text = hazard.steps[originalIndex];
    const btn = document.createElement("button");
    btn.className = "bhpStepBtn";
    btn.dataset.stepIndex = originalIndex;
    btn.textContent = text;
    btn.addEventListener("click", () => onStepClick(originalIndex, btn));
    container.appendChild(btn);
  });
}

function onStepClick(stepIndex, btn) {
  if (!currentHazardId) return;
  if (btn.disabled) return;

  playerSelectedSequence.push(stepIndex);
  btn.disabled = true;
  btn.classList.add("selected");

  updateSequenceDisplay();
}

function updateSequenceDisplay() {
  const hazard = currentHazardId ? hazardTrainingData[currentHazardId] : null;
  const el = document.getElementById("bhpSequenceText");
  if (!el) return;
  if (playerSelectedSequence.length === 0) {
    el.textContent = "—";
    return;
  }
  el.textContent = playerSelectedSequence
    .map((i) => {
      const text = hazard?.steps[i] ?? `#${i + 1}`;
      return text.length > 28 ? text.slice(0, 26) + "…" : text;
    })
    .join(" → ");
}

// ─── Answer checking ──────────────────────────────────────────────────────────

function arraysEqual(a, b) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function onSubmit() {
  if (!currentHazardId) return;
  const hazard = hazardTrainingData[currentHazardId];
  if (!hazard) return;

  console.log("Player sequence:", playerSelectedSequence);
  console.log("Correct sequence:", hazard.correctSequence);

  if (playerSelectedSequence.length === 0) {
    showFeedback("Select the correction steps first, then submit.", "error");
    return;
  }

  checkHazardAnswer(currentHazardId, [...playerSelectedSequence]);

  hasSubmittedAttempt = true;
  const videoBtn = document.getElementById("bhpVideo");
  if (videoBtn) { videoBtn.disabled = false; videoBtn.title = ""; }
}

function checkHazardAnswer(hazardId, playerSequence) {
  const hazard = hazardTrainingData[hazardId];
  if (!hazard) return;

  const isCorrect = arraysEqual(playerSequence, hazard.correctSequence);

  if (isCorrect) {
    if (!clearedHazards.has(hazardId)) {
      clearedHazards.add(hazardId);
      hazard.cleared = true;
      clearHazardInScene(hazardId);
      addScore(10);
    }
    showFeedback("Correct. Hazard controlled safely.", "success");
    hideCorrectSequence();
  } else {
    showFeedback("Incorrect sequence. " + hazard.hint, "error");
    showCorrectSequence(hazard);
  }
}

function onReset() {
  if (!currentHazardId) return;
  const hazard = hazardTrainingData[currentHazardId];
  if (!hazard) return;

  playerSelectedSequence = [];
  displayedStepIndices = [];   // force fresh shuffle on re-render
  renderStepButtons(hazard);
  updateSequenceDisplay();
  document.getElementById("bhpFeedback").textContent = "";
  document.getElementById("bhpFeedback").className = "";
  hideCorrectSequence();
}

function showFeedback(message, type) {
  const el = document.getElementById("bhpFeedback");
  if (!el) return;
  el.textContent = message;
  el.className = type;
}

function showCorrectSequence(hazard) {
  const row = document.getElementById("bhpCorrectSeqRow");
  if (!row) return;
  const stepsHTML = hazard.correctSequence
    .map((i, pos) => `<span>${pos + 1}. ${hazard.steps[i]}</span>`)
    .join("");
  row.innerHTML = `<strong>Correct order:</strong>${stepsHTML}`;
  row.removeAttribute("hidden");
}

function hideCorrectSequence() {
  const row = document.getElementById("bhpCorrectSeqRow");
  if (row) row.setAttribute("hidden", "");
}

// ─── Animated training presentation (canvas) ──────────────────────────────────

let _animRafId = null;
let _audioCtx  = null;

function _getAC() {
  try {
    if (!_audioCtx || _audioCtx.state === "closed")
      _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (_audioCtx.state === "suspended") _audioCtx.resume();
    return _audioCtx;
  } catch (_) { return null; }
}

function _narrate(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.88; u.pitch = 1.0; u.volume = 0.95;
  const voices = window.speechSynthesis.getVoices();
  const v = voices.find(v2 => v2.lang.startsWith("en") && /google|microsoft/i.test(v2.name))
         || voices.find(v2 => v2.lang.startsWith("en-") && !v2.localService)
         || voices.find(v2 => v2.lang.startsWith("en"))
         || null;
  if (v) u.voice = v;
  window.speechSynthesis.speak(u);
}

function _stopNarration() {
  if (window.speechSynthesis) window.speechSynthesis.cancel();
}

function _playTone(freq, dur, type = "sine", vol = 0.13) {
  const ac = _getAC(); if (!ac) return;
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.type = type; osc.frequency.value = freq;
  g.gain.setValueAtTime(vol, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  osc.connect(g); g.connect(ac.destination);
  osc.start(); osc.stop(ac.currentTime + dur);
}

function _playSuccessChime() {
  [523.25, 659.25, 783.99].forEach((f, i) => setTimeout(() => _playTone(f, 0.38, "sine", 0.11), i * 115));
}

function _playClick() {
  const ac = _getAC(); if (!ac) return;
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.045), ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2) * 0.9;
  const src = ac.createBufferSource(); src.buffer = buf;
  const g = ac.createGain(); g.gain.value = 0.45;
  src.connect(g); g.connect(ac.destination); src.start();
}

function _playAlarm() {
  [880, 660].forEach((f, i) => setTimeout(() => _playTone(f, 0.18, "square", 0.06), i * 190));
}

function stopAnimatedPresentation() {
  if (_animRafId) { cancelAnimationFrame(_animRafId); _animRafId = null; }
  _stopNarration();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function startAnimatedPresentation(hazard) { // eslint-disable-line no-unused-vars
  stopAnimatedPresentation();

  const canvas = document.getElementById("bvoCanvas");
  if (!canvas) return;
  canvas.removeAttribute("hidden");

  const cssW = canvas.parentElement.clientWidth - 48 || 640;
  canvas.width = cssW;
  canvas.height = Math.round(cssW * 9 / 16);
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext("2d");

  const steps = hazard.correctSequence.map((i, pos) => ({ num: pos + 1, text: hazard.steps[i] }));
  const STEP_MS = 5000;
  const TOTAL_MS = steps.length * STEP_MS;

  // ── Shared constants ────────────────────────────────────────────────────────
  const FY   = H * 0.73;   // floor Y
  const WT   = H * 0.1;    // wall top Y
  const HR   = H * 0.04;   // head radius unit

  function L(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); }
  function eo(t) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 2); }
  function eio(t) { t = Math.max(0, Math.min(1, t)); return t < 0.5 ? 2*t*t : 1-Math.pow(-2*t+2,2)/2; }

  // ── Shared bg ───────────────────────────────────────────────────────────────
  function bg() {
    ctx.fillStyle = "#070d18"; ctx.fillRect(0, 0, W, WT);
    const wg = ctx.createLinearGradient(0, WT, 0, FY);
    wg.addColorStop(0, "#172236"); wg.addColorStop(1, "#101a2c");
    ctx.fillStyle = wg; ctx.fillRect(0, WT, W, FY - WT);
    const fg2 = ctx.createLinearGradient(0, FY, 0, H);
    fg2.addColorStop(0, "#0c1726"); fg2.addColorStop(1, "#050e18");
    ctx.fillStyle = fg2; ctx.fillRect(0, FY, W, H - FY);
    ctx.strokeStyle = "rgba(255,255,255,0.035)"; ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 50) {
      ctx.beginPath(); ctx.moveTo(x, FY); ctx.lineTo(W/2, H); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.07)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, FY); ctx.lineTo(W, FY); ctx.stroke();
  }

  // ── Draw electrical panel at (cx, ty) with given width/height/state ─────────
  function panel(cx, ty, pw, ph, state, ts2) {
    const px = cx - pw/2;
    const g = ctx.createLinearGradient(px, ty, px+pw, ty);
    g.addColorStop(0,"#1b3246"); g.addColorStop(1,"#112132");
    ctx.fillStyle = g; roundRect(ctx,px,ty,pw,ph,4); ctx.fill();
    ctx.strokeStyle = state==="safe"?"#22c55e":"#294660"; ctx.lineWidth=2;
    roundRect(ctx,px,ty,pw,ph,4); ctx.stroke();
    ctx.fillStyle="#6ea4c0"; ctx.font=`bold ${Math.max(7,W/76)}px system-ui`;
    ctx.textAlign="center"; ctx.textBaseline="top";
    ctx.fillText("MAIN PANEL", cx, ty+ph*0.03);
    // switches
    for (let i=0;i<4;i++){
      const sy=ty+ph*0.2+i*ph*0.16;
      const on=(i===0)?(state==="danger"):true;
      ctx.fillStyle="#0b1d2c";
      roundRect(ctx,cx-pw*0.32,sy-ph*0.045,pw*0.64,ph*0.09,3); ctx.fill();
      ctx.fillStyle=on?"#ef4444":"#22c55e";
      ctx.beginPath(); ctx.arc(cx+(on?pw*0.1:-pw*0.1),sy,ph*0.032,0,Math.PI*2); ctx.fill();
    }
    if (state==="danger"){
      for(let i=0;i<3;i++){
        const wy=ty+ph*0.74+i*ph*0.075;
        ctx.strokeStyle=i%2===0?"#ef4444":"#fbbf24";
        ctx.lineWidth=Math.max(2,W/220); ctx.setLineDash([5,4]);
        ctx.beginPath();
        ctx.moveTo(cx-pw*0.35,wy);
        ctx.lineTo(cx+pw*0.35+Math.sin((ts2??0)/160+i)*pw*0.1,wy);
        ctx.stroke(); ctx.setLineDash([]);
        if(Math.random()<0.1){
          ctx.fillStyle="#fef08a";
          ctx.beginPath(); ctx.arc(cx+pw*0.28,wy+(Math.random()-.5)*4,Math.random()*3+1,0,Math.PI*2); ctx.fill();
        }
      }
      const bA=0.5+0.5*Math.sin((ts2??0)/270);
      ctx.fillStyle=`rgba(239,68,68,${bA})`; ctx.font=`bold ${Math.max(9,W/62)}px system-ui`;
      ctx.textAlign="center"; ctx.textBaseline="bottom";
      ctx.fillText("⚡ LIVE WIRES — DANGER",cx,ty-6);
    } else if(state==="fixed"||state==="safe"){
      ctx.fillStyle="rgba(34,197,94,0.14)";
      roundRect(ctx,cx-pw*0.38,ty+ph*0.71,pw*0.76,ph*0.19,3); ctx.fill();
      ctx.strokeStyle="#22c55e"; ctx.lineWidth=1.5;
      roundRect(ctx,cx-pw*0.38,ty+ph*0.71,pw*0.76,ph*0.19,3); ctx.stroke();
      ctx.fillStyle="#4ade80"; ctx.font=`${Math.max(7,W/80)}px system-ui`;
      ctx.textAlign="center"; ctx.textBaseline="middle";
      ctx.fillText("WIRES SECURED",cx,ty+ph*0.8);
    }
    if(state==="safe"){
      ctx.fillStyle="rgba(21,128,61,0.25)";
      ctx.beginPath(); ctx.arc(cx,ty+ph*0.47,pw*0.32,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle="#4ade80"; ctx.lineWidth=Math.max(2,pw*0.065);
      ctx.lineCap="round"; ctx.lineJoin="round";
      ctx.beginPath();
      ctx.moveTo(cx-pw*0.13,ty+ph*0.47); ctx.lineTo(cx-pw*0.01,ty+ph*0.47+pw*0.11);
      ctx.lineTo(cx+pw*0.17,ty+ph*0.47-pw*0.14); ctx.stroke();
      ctx.fillStyle="#4ade80"; ctx.font=`bold ${Math.max(10,W/60)}px system-ui`;
      ctx.textAlign="center"; ctx.textBaseline="bottom";
      ctx.fillText("✓ BOARD SAFE",cx,ty-6);
    }
  }

  // ── Draw worker (orange vest + yellow hat) at world pos (wx, FY) ─────────────
  function worker(wx, scale, dir, pose, ts2) {
    const r=HR*scale;
    ctx.save(); ctx.translate(wx, FY);
    ctx.fillStyle="rgba(0,0,0,0.18)";
    ctx.beginPath(); ctx.ellipse(0,0,r*1.1,r*0.2,0,0,Math.PI*2); ctx.fill();
    const leg=pose==="walk"?Math.sin((ts2??0)/120)*20:0;
    ctx.strokeStyle="#1e3a8a"; ctx.lineWidth=r*0.55; ctx.lineCap="round";
    ctx.save(); ctx.rotate(leg*Math.PI/180);
    ctx.beginPath(); ctx.moveTo(-r*0.28,-r*0.4); ctx.lineTo(-r*0.28,r*1.4); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.rotate(-leg*Math.PI/180);
    ctx.beginPath(); ctx.moveTo(r*0.28,-r*0.4); ctx.lineTo(r*0.28,r*1.4); ctx.stroke(); ctx.restore();
    ctx.fillStyle="#f97316";
    roundRect(ctx,-r*0.82,-r*3.0,r*1.64,r*2.3,r*0.25); ctx.fill();
    ctx.fillStyle="rgba(251,191,36,0.65)";
    ctx.fillRect(-r*0.82,-r*2.38,r*1.64,r*0.22);
    ctx.fillRect(-r*0.82,-r*1.9,r*1.64,r*0.22);
    ctx.strokeStyle="#f97316"; ctx.lineWidth=r*0.5; ctx.lineCap="round";
    let lax=-r*1.4,lay=-r*1.8,rax=r*1.4,ray=-r*1.8;
    if(pose==="reach"){rax=dir*r*2.2;ray=-r*2.75;}
    else if(pose==="phone"){rax=dir*r*0.85;ray=-r*3.75;}
    else if(pose==="bend"){lax=dir*r*1.9;lay=-r*0.55;}
    else if(pose==="point"){rax=dir*r*2.0;ray=-r*2.4;}
    else if(pose==="thumbsup"){rax=dir*r*1.1;ray=-r*3.3;}
    else if(pose==="walk"){
      lax=-r*1.4+Math.sin(-leg*Math.PI/180)*r*0.6;
      rax= r*1.4+Math.sin( leg*Math.PI/180)*r*0.6;
    }
    ctx.beginPath(); ctx.moveTo(-r*0.52,-r*2.8); ctx.lineTo(lax,lay); ctx.stroke();
    ctx.beginPath(); ctx.moveTo( r*0.52,-r*2.8); ctx.lineTo(rax,ray); ctx.stroke();
    if(pose==="phone"){
      ctx.fillStyle="#1e293b";
      roundRect(ctx,dir*r*0.65,-r*4.08,r*0.58,r*1.0,r*0.1); ctx.fill();
      ctx.fillStyle="#3b82f6";
      roundRect(ctx,dir*r*0.69,-r*3.98,r*0.48,r*0.75,r*0.08); ctx.fill();
    }
    ctx.fillStyle="#fcd9b6"; ctx.beginPath(); ctx.arc(0,-r*3.82,r,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#facc15"; ctx.beginPath(); ctx.arc(0,-r*4.55,r*1.15,Math.PI,0); ctx.closePath(); ctx.fill();
    ctx.fillStyle="#eab308"; ctx.fillRect(-r*1.22,-r*4.55,r*2.44,r*0.24);
    ctx.fillStyle="#1e293b"; ctx.beginPath(); ctx.arc(dir*r*0.32,-r*3.87,r*0.18,0,Math.PI*2); ctx.fill();
    ctx.restore();
  }

  // ── Draw electrician (blue coverall) ─────────────────────────────────────────
  function elec(wx, scale, dir, pose, ts2) {
    const r=HR*scale;
    ctx.save(); ctx.translate(wx, FY);
    ctx.fillStyle="rgba(0,0,0,0.18)";
    ctx.beginPath(); ctx.ellipse(0,0,r*1.1,r*0.2,0,0,Math.PI*2); ctx.fill();
    const leg=pose==="walk"?Math.sin((ts2??0)/120)*20:0;
    ctx.strokeStyle="#1e3a8a"; ctx.lineWidth=r*0.55; ctx.lineCap="round";
    ctx.save(); ctx.rotate(leg*Math.PI/180);
    ctx.beginPath(); ctx.moveTo(-r*0.28,-r*0.4); ctx.lineTo(-r*0.28,r*1.4); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.rotate(-leg*Math.PI/180);
    ctx.beginPath(); ctx.moveTo(r*0.28,-r*0.4); ctx.lineTo(r*0.28,r*1.4); ctx.stroke(); ctx.restore();
    ctx.fillStyle="#1e40af";
    roundRect(ctx,-r*0.82,-r*3.0,r*1.64,r*2.3,r*0.25); ctx.fill();
    ctx.fillStyle="#92400e"; ctx.fillRect(-r*0.82,-r*0.9,r*1.64,r*0.3);
    ctx.strokeStyle="#1e40af"; ctx.lineWidth=r*0.5; ctx.lineCap="round";
    let lax2=-r*1.4,lay2=-r*1.8,rax2=dir*r*1.4,ray2=-r*1.8;
    if(pose==="work"){rax2=dir*r*2.2;ray2=-r*2.85;}
    else if(pose==="test"){rax2=dir*r*1.9;ray2=-r*2.6;}
    else if(pose==="walk"){
      lax2=-r*1.4+Math.sin(-leg*Math.PI/180)*r*0.6;
      rax2= r*1.4+Math.sin( leg*Math.PI/180)*r*0.6;
    }
    ctx.beginPath(); ctx.moveTo(-r*0.52,-r*2.8); ctx.lineTo(lax2,lay2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo( r*0.52,-r*2.8); ctx.lineTo(rax2,ray2); ctx.stroke();
    ctx.fillStyle="#92400e";
    roundRect(ctx,dir>0?r*0.9:-r*1.65,-r*2.2,r*0.75,r*0.85,r*0.1); ctx.fill();
    ctx.fillStyle="#fcd9b6"; ctx.beginPath(); ctx.arc(0,-r*3.82,r,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#fbbf24"; ctx.beginPath(); ctx.arc(0,-r*4.55,r*1.15,Math.PI,0); ctx.closePath(); ctx.fill();
    ctx.fillStyle="#f59e0b"; ctx.fillRect(-r*1.22,-r*4.55,r*2.44,r*0.24);
    ctx.fillStyle="#1e293b"; ctx.beginPath(); ctx.arc(dir*r*0.32,-r*3.87,r*0.18,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#93c5fd"; ctx.font=`bold ${Math.max(8,W/76)}px system-ui`;
    ctx.textAlign="center"; ctx.textBaseline="bottom";
    ctx.fillText("ELECTRICIAN",0,-r*5.5);
    ctx.restore();
  }

  // ── Callout badge ────────────────────────────────────────────────────────────
  function callout(text, cx2, cy2, col, alpha) {
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = `bold ${Math.max(11,W/52)}px system-ui`;
    const tw = ctx.measureText(text).width;
    const pad=12, bh=30;
    ctx.fillStyle="rgba(6,14,30,0.88)";
    roundRect(ctx,cx2-tw/2-pad,cy2-bh/2,tw+pad*2,bh,7); ctx.fill();
    ctx.strokeStyle=col; ctx.lineWidth=2;
    roundRect(ctx,cx2-tw/2-pad,cy2-bh/2,tw+pad*2,bh,7); ctx.stroke();
    ctx.fillStyle=col; ctx.textAlign="center"; ctx.textBaseline="middle";
    ctx.fillText(text,cx2,cy2);
    ctx.globalAlpha=1;
  }

  // ── HUD (bottom bar + progress) ──────────────────────────────────────────────
  function hud(stepIdx, stepT) {
    const step=steps[stepIdx];
    const ph2=H*0.185, py2=H-ph2;
    ctx.fillStyle="rgba(5,11,24,0.93)"; ctx.fillRect(0,py2,W,ph2);
    ctx.strokeStyle="rgba(255,255,255,0.06)"; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(0,py2); ctx.lineTo(W,py2); ctx.stroke();
    const br=Math.min(ph2*0.3,W*0.042), bx=W*0.065, by=py2+ph2*0.42;
    ctx.fillStyle="#1d4ed8"; ctx.beginPath(); ctx.arc(bx,by,br,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#fff"; ctx.font=`bold ${br*1.1}px system-ui`;
    ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillText(step.num,bx,by);
    const fs2=Math.max(12,Math.round(W/38));
    ctx.font=`${fs2}px system-ui`; ctx.fillStyle="#e2e8f4";
    ctx.textAlign="left"; ctx.textBaseline="top";
    const tx2=bx+br*1.7, maxW2=W*0.79;
    const wds=step.text.split(" "); let ln2="",lns2=[];
    for(const w of wds){ const t2=ln2?ln2+" "+w:w; if(ctx.measureText(t2).width>maxW2&&ln2){lns2.push(ln2);ln2=w;}else ln2=t2; }
    if(ln2)lns2.push(ln2);
    const lh2=fs2*1.45, ty2=py2+(ph2-lns2.length*lh2)/2;
    lns2.forEach((l,i)=>ctx.fillText(l,tx2,ty2+i*lh2));
    const dg2=Math.min(18,W/(steps.length+3)), dsx2=W/2-((steps.length-1)*dg2)/2;
    const dotY4=H-ph2*0.15;
    steps.forEach((_,i)=>{
      ctx.beginPath(); ctx.arc(dsx2+i*dg2,dotY4,i===stepIdx?4.5:3,0,Math.PI*2);
      ctx.fillStyle=i===stepIdx?"#60a5fa":i<stepIdx?"#4ade80":"rgba(255,255,255,0.18)"; ctx.fill();
    });
    const prog2=Math.max(0,Math.min(1,(stepIdx+stepT)/steps.length));
    ctx.fillStyle="rgba(255,255,255,0.07)"; ctx.fillRect(0,H-3,W,3);
    ctx.fillStyle="#3b82f6"; ctx.fillRect(0,H-3,W*prog2,3);
    ctx.fillStyle="rgba(251,191,36,0.1)"; ctx.fillRect(0,0,W,WT*0.92);
    ctx.fillStyle="#fbbf24"; ctx.font=`600 ${Math.max(10,W/54)}px system-ui`;
    ctx.textAlign="center"; ctx.textBaseline="middle";
    ctx.fillText(hazard.title.toUpperCase()+" — HOW TO CLEAR",W/2,WT*0.45);
  }

  // ── SCENE 1: Turn off electrical supply ──────────────────────────────────────
  function scene1(t, ts2) {
    bg();
    const pcx=W*0.68,pty=H*0.18,ppw=W*0.19,pph=H*0.46;
    panel(pcx,pty,ppw,pph,t<0.52?"danger":"off",ts2);
    // worker walks from left, reaches to flip switch
    const wx=L(W*0.1,pcx-ppw*0.95,Math.min(t/0.38,1));
    const pose=t<0.38?"walk":t<0.53?"reach":"idle";
    worker(wx,1,1,pose,ts2);
    // switch flip animation
    if(t>0.42&&t<0.62){
      const sp=eo((t-0.42)/0.2);
      const sx=pcx-ppw*0.08, sy=pty+pph*0.23;
      const ang=L(-Math.PI*0.28,Math.PI*0.28,sp);
      ctx.save(); ctx.translate(sx,sy); ctx.rotate(ang);
      ctx.strokeStyle="#fbbf24"; ctx.lineWidth=3; ctx.lineCap="round";
      ctx.beginPath(); ctx.moveTo(0,-pph*0.06); ctx.lineTo(0,pph*0.06); ctx.stroke();
      ctx.restore();
    }
    callout("✓ POWER SWITCHED OFF",W*0.35,H*0.38,"#4ade80",t>0.62?eo((t-0.62)/0.14):0);
  }

  // ── SCENE 2: Keep workers away / place barrier ────────────────────────────────
  let coneAnimT = 0;
  function scene2(t, ts2) {
    bg();
    const pcx=W*0.72,pty=H*0.2,ppw=W*0.17,pph=H*0.43;
    panel(pcx,pty,ppw,pph,"off",ts2);
    coneAnimT = Math.min(coneAnimT + 0.012, 1);
    // cones appear one by one
    const baseX=pcx-ppw*0.85;
    for(let i=0;i<3;i++){
      const cp=Math.max(0,Math.min(1,(coneAnimT-i*0.25)/0.3));
      if(cp<=0)continue;
      const cx3=baseX-i*HR*2.4;
      const ch=HR*1.7*cp, cw=HR*0.6*cp;
      ctx.fillStyle="#f97316";
      ctx.beginPath(); ctx.moveTo(cx3,FY-ch); ctx.lineTo(cx3-cw,FY); ctx.lineTo(cx3+cw,FY); ctx.closePath(); ctx.fill();
      ctx.fillStyle="rgba(255,255,255,0.72)";
      ctx.beginPath();
      ctx.moveTo(cx3-cw*0.38,FY-ch*0.56); ctx.lineTo(cx3+cw*0.38,FY-ch*0.56);
      ctx.lineTo(cx3+cw*0.5,FY-ch*0.33); ctx.lineTo(cx3-cw*0.5,FY-ch*0.33);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle="#ea580c"; ctx.fillRect(cx3-cw,FY-HR*0.12,cw*2,HR*0.12);
    }
    if(coneAnimT>0.5){
      const tp=Math.min(1,(coneAnimT-0.5)/0.4);
      ctx.strokeStyle=`rgba(251,191,36,${tp})`; ctx.lineWidth=2.5; ctx.setLineDash([10,7]);
      ctx.beginPath();
      ctx.moveTo(baseX-2*HR*2.4,FY-HR*0.9);
      ctx.lineTo(L(baseX-2*HR*2.4,pcx+ppw,tp),FY-HR*0.9);
      ctx.stroke(); ctx.setLineDash([]);
    }
    // worker placing cones
    const wx2=t<0.28?L(W*0.1,baseX-HR*0.5,t/0.28):L(baseX-HR*0.5,W*0.18,Math.max(0,(t-0.68)/0.32));
    const pose2=t<0.28?"walk":t<0.68?"bend":"point";
    worker(wx2,1,1,pose2,ts2);
    callout("✓ AREA BARRICADED",W*0.4,H*0.35,"#4ade80",t>0.72?eo((t-0.72)/0.14):0);
  }

  // ── SCENE 3: Call qualified electrician ──────────────────────────────────────
  let elecX3 = 0;
  function scene3(t, ts2) {
    bg();
    const pcx=W*0.72,pty=H*0.2,ppw=W*0.17,pph=H*0.43;
    panel(pcx,pty,ppw,pph,"off",ts2);
    // cones still there
    const baseX=pcx-ppw*0.85;
    for(let i=0;i<3;i++){
      const cx3=baseX-i*HR*2.4, ch=HR*1.7, cw=HR*0.6;
      ctx.fillStyle="#f97316";
      ctx.beginPath(); ctx.moveTo(cx3,FY-ch); ctx.lineTo(cx3-cw,FY); ctx.lineTo(cx3+cw,FY); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle="rgba(251,191,36,0.8)"; ctx.lineWidth=2.5; ctx.setLineDash([10,7]);
    ctx.beginPath(); ctx.moveTo(baseX-2*HR*2.4,FY-HR*0.9); ctx.lineTo(pcx+ppw,FY-HR*0.9); ctx.stroke(); ctx.setLineDash([]);
    // worker on phone (left)
    worker(W*0.18,1,1,"phone",ts2);
    // phone signal arcs
    for(let i=0;i<3;i++){
      const wt=((ts2/850)+i*0.33)%1;
      ctx.strokeStyle=`rgba(59,130,246,${Math.max(0,1-wt)*0.9})`; ctx.lineWidth=1.5;
      const r2=HR*(0.5+i*0.55)*wt+HR*0.3;
      ctx.beginPath(); ctx.arc(W*0.18+HR*2.1,FY-HR*4.5,r2,-Math.PI*0.75,-Math.PI*0.1); ctx.stroke();
    }
    // electrician walks in from right
    elecX3 = L(W*1.1,pcx-ppw*0.95,eo(Math.max(0,(t-0.22)/0.6)));
    const eposeScn3 = elecX3 > pcx-ppw*0.97 ? "walk" : "idle";
    elec(elecX3,1,-1,eposeScn3,ts2);
    callout("✓ ELECTRICIAN CALLED & ON SITE",W*0.48,H*0.32,"#4ade80",t>0.75?eo((t-0.75)/0.14):0);
  }

  // ── SCENE 4: Technical repair — panel interior, wires, tools ─────────────────
  function scene4(t, ts2) {
    bg();

    // ── Panel cabinet (open-door view) ──────────────────────────────────────
    const PCX=W*0.62, PTY=H*0.1, PPW=W*0.52, PPH=H*0.75;
    const px=PCX-PPW/2, py=PTY;

    // Cabinet back wall
    ctx.fillStyle="#0e1e30";
    roundRect(ctx,px,py,PPW,PPH,6); ctx.fill();
    ctx.strokeStyle="#1e3d58"; ctx.lineWidth=3;
    roundRect(ctx,px,py,PPW,PPH,6); ctx.stroke();

    // Cabinet title
    ctx.fillStyle="#60a5fa"; ctx.font=`bold ${Math.max(9,W/58)}px system-ui`;
    ctx.textAlign="center"; ctx.textBaseline="top";
    ctx.fillText("DISTRIBUTION BOARD — INTERIOR",PCX,py+PPH*0.02);

    // ── Bus bar (main live rail — copper) ────────────────────────────────────
    const busY=py+PPH*0.1, busH=PPH*0.04;
    const busGrd=ctx.createLinearGradient(px,busY,px,busY+busH);
    busGrd.addColorStop(0,"#b45309"); busGrd.addColorStop(0.5,"#d97706"); busGrd.addColorStop(1,"#92400e");
    ctx.fillStyle=busGrd;
    ctx.fillRect(px+PPW*0.08,busY,PPW*0.84,busH);
    ctx.strokeStyle="#fbbf24"; ctx.lineWidth=1;
    ctx.strokeRect(px+PPW*0.08,busY,PPW*0.84,busH);
    ctx.fillStyle="#fbbf24"; ctx.font=`bold ${Math.max(7,W/82)}px system-ui`;
    ctx.textAlign="left"; ctx.textBaseline="middle";
    ctx.fillText("BUS BAR (LIVE)",px+PPW*0.09,busY+busH/2);

    // ── Neutral bar (grey) ───────────────────────────────────────────────────
    const neutY=py+PPH*0.17, neutH=PPH*0.028;
    ctx.fillStyle="#4b5563";
    ctx.fillRect(px+PPW*0.08,neutY,PPW*0.84,neutH);
    ctx.strokeStyle="#9ca3af"; ctx.lineWidth=0.8; ctx.strokeRect(px+PPW*0.08,neutY,PPW*0.84,neutH);
    ctx.fillStyle="#d1d5db"; ctx.font=`${Math.max(7,W/88)}px system-ui`;
    ctx.textAlign="left"; ctx.textBaseline="middle";
    ctx.fillText("NEUTRAL BAR",px+PPW*0.09,neutY+neutH/2);

    // ── Earth bar (green) ────────────────────────────────────────────────────
    const earthY=py+PPH*0.225, earthH=PPH*0.025;
    ctx.fillStyle="#166534";
    ctx.fillRect(px+PPW*0.08,earthY,PPW*0.84,earthH);
    ctx.strokeStyle="#4ade80"; ctx.lineWidth=0.8; ctx.strokeRect(px+PPW*0.08,earthY,PPW*0.84,earthH);
    ctx.fillStyle="#86efac"; ctx.font=`${Math.max(7,W/88)}px system-ui`;
    ctx.textAlign="left"; ctx.textBaseline="middle";
    ctx.fillText("EARTH BAR",px+PPW*0.09,earthY+earthH/2);

    // ── Circuit breakers (MCBs) ───────────────────────────────────────────────
    const mcbCount=4, mcbW=PPW*0.1, mcbH=PPH*0.18, mcbGapX=PPW*0.135;
    const mcbStartX=px+PPW*0.08;
    const mcbY=py+PPH*0.28;
    const mcbLabels=["MCB 1\nLIGHTING","MCB 2\nSKT A","MCB 3\nSKT B","MCB 4\nSPARE"];
    for(let i=0;i<mcbCount;i++){
      const mx=mcbStartX+i*mcbGapX;
      // body
      ctx.fillStyle="#1e3a52";
      roundRect(ctx,mx,mcbY,mcbW,mcbH,3); ctx.fill();
      ctx.strokeStyle="#2d5a7a"; ctx.lineWidth=1.2;
      roundRect(ctx,mx,mcbY,mcbW,mcbH,3); ctx.stroke();
      // toggle
      const togOn=true;
      ctx.fillStyle=togOn?"#22c55e":"#ef4444";
      roundRect(ctx,mx+mcbW*0.2,mcbY+mcbH*0.1,mcbW*0.6,mcbH*0.35,2); ctx.fill();
      ctx.fillStyle="#fff"; ctx.font=`bold ${Math.max(6,W/100)}px system-ui`;
      ctx.textAlign="center"; ctx.textBaseline="middle";
      ctx.fillText("ON",mx+mcbW*0.5,mcbY+mcbH*0.275);
      // rating label
      ctx.fillStyle="#93c5fd"; ctx.font=`${Math.max(6,W/110)}px system-ui`;
      ctx.textAlign="center"; ctx.textBaseline="bottom";
      mcbLabels[i].split("\n").forEach((l,li)=>ctx.fillText(l,mx+mcbW*0.5,mcbY+mcbH*(0.58+li*0.15)));
      // amperage
      ctx.fillStyle="#fbbf24"; ctx.font=`bold ${Math.max(7,W/90)}px system-ui`;
      ctx.textAlign="center"; ctx.textBaseline="bottom";
      ctx.fillText(`${[16,20,20,32][i]}A`,mx+mcbW*0.5,mcbY+mcbH*0.98);
      // connecting wire down from bus bar
      ctx.strokeStyle="#d97706"; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(mx+mcbW/2,busY+busH); ctx.lineTo(mx+mcbW/2,mcbY); ctx.stroke();
    }

    // ── Exposed/damaged wires (before repair) ────────────────────────────────
    const wireArea_Y=py+PPH*0.52;
    const wireColors=["#ef4444","#1d4ed8","#16a34a"]; // live=red, neutral=blue, earth=green
    const wireLabels=["L (Live)","N (Neutral)","E (Earth)"];

    // Phase tracker for repair animation
    // t: 0-0.25 walk in, 0.25-0.42 inspect, 0.42-0.58 strip, 0.58-0.72 re-insulate, 0.72-0.85 trunking, 0.85-1 done
    const phase = t<0.25?"walkin":t<0.42?"inspect":t<0.58?"strip":t<0.72?"insulate":t<0.85?"trunking":"done";

    for(let i=0;i<3;i++){
      const wy2=wireArea_Y+i*PPH*0.065;
      const wCol=wireColors[i];

      if(phase==="walkin"||phase==="inspect"){
        // Damaged wire: exposed copper section in middle
        const damageStart=px+PPW*0.38, damageEnd=px+PPW*0.62;
        // insulated left section
        ctx.strokeStyle=wCol; ctx.lineWidth=Math.max(3,W/130);
        ctx.beginPath(); ctx.moveTo(px+PPW*0.08,wy2); ctx.lineTo(damageStart,wy2); ctx.stroke();
        // bare copper (danger)
        ctx.strokeStyle="#d4a017"; ctx.lineWidth=Math.max(2,W/160); ctx.setLineDash([3,2]);
        const wiggle2=Math.sin(ts2/150+i)*3;
        ctx.beginPath(); ctx.moveTo(damageStart,wy2+wiggle2); ctx.lineTo(damageEnd,wy2+wiggle2); ctx.stroke();
        ctx.setLineDash([]);
        // danger spark
        if(Math.random()<0.15){
          ctx.fillStyle="#fef08a";
          ctx.beginPath(); ctx.arc(damageStart+Math.random()*(damageEnd-damageStart),wy2+(Math.random()-.5)*5,Math.random()*3+1,0,Math.PI*2); ctx.fill();
        }
        // insulated right section
        ctx.strokeStyle=wCol; ctx.lineWidth=Math.max(3,W/130); ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(damageEnd,wy2); ctx.lineTo(px+PPW*0.92,wy2); ctx.stroke();
        // ⚠ label
        if(i===0){
          ctx.fillStyle="#ef4444"; ctx.font=`bold ${Math.max(8,W/78)}px system-ui`;
          ctx.textAlign="center"; ctx.textBaseline="bottom";
          ctx.fillText("⚠ EXPOSED",px+PPW*0.5,wireArea_Y-4);
        }
      } else if(phase==="strip"){
        // Stripping in progress — wire stripper tool position
        const stripProg=Math.min(1,(t-0.42)/0.16);
        const toolX=L(px+PPW*0.62,px+PPW*0.38,stripProg);
        // full wire with damage shrinking
        ctx.strokeStyle=wCol; ctx.lineWidth=Math.max(3,W/130);
        ctx.beginPath(); ctx.moveTo(px+PPW*0.08,wy2); ctx.lineTo(toolX,wy2); ctx.stroke();
        ctx.strokeStyle="#d4a017"; ctx.lineWidth=Math.max(2,W/160); ctx.setLineDash([3,2]);
        ctx.beginPath(); ctx.moveTo(toolX,wy2); ctx.lineTo(px+PPW*0.62,wy2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle=wCol; ctx.lineWidth=Math.max(3,W/130);
        ctx.beginPath(); ctx.moveTo(px+PPW*0.62,wy2); ctx.lineTo(px+PPW*0.92,wy2); ctx.stroke();
        // wire stripper tool (on first wire only for clarity)
        if(i===0){
          ctx.fillStyle="#374151";
          roundRect(ctx,toolX-W*0.012,wy2-H*0.028,W*0.024,H*0.056,2); ctx.fill();
          ctx.strokeStyle="#6b7280"; ctx.lineWidth=1; roundRect(ctx,toolX-W*0.012,wy2-H*0.028,W*0.024,H*0.056,2); ctx.stroke();
          ctx.fillStyle="#fbbf24"; ctx.font=`${Math.max(7,W/84)}px system-ui`;
          ctx.textAlign="center"; ctx.textBaseline="bottom";
          ctx.fillText("WIRE STRIPPER",toolX,wy2-H*0.03);
        }
      } else {
        // Repaired — full coloured wire
        const repairProg=phase==="insulate"?Math.min(1,(t-0.58)/0.14):1;
        const insEnd=L(px+PPW*0.38,px+PPW*0.92,repairProg);
        ctx.strokeStyle=wCol; ctx.lineWidth=Math.max(3,W/130);
        ctx.beginPath(); ctx.moveTo(px+PPW*0.08,wy2); ctx.lineTo(insEnd,wy2); ctx.stroke();
        if(repairProg<1){
          // insulation tape being applied
          ctx.strokeStyle="#1e40af"; ctx.lineWidth=Math.max(5,W/90);
          ctx.beginPath(); ctx.moveTo(L(px+PPW*0.38,insEnd-2,repairProg),wy2); ctx.lineTo(insEnd,wy2); ctx.stroke();
        }
        // wire label
        ctx.fillStyle=wCol; ctx.font=`bold ${Math.max(7,W/84)}px system-ui`;
        ctx.textAlign="right"; ctx.textBaseline="middle";
        ctx.fillText(wireLabels[i],px+PPW*0.07,wy2);
      }
    }

    // ── Cable trunking (plastic conduit) closes over wires ────────────────────
    if(phase==="trunking"||phase==="done"){
      const tp2=phase==="done"?1:Math.min(1,(t-0.72)/0.13);
      const tx2=px+PPW*0.35, ty2=wireArea_Y-PPH*0.025;
      const tw2=PPW*0.58*tp2, th2=PPH*0.22;
      ctx.fillStyle=`rgba(55,65,81,${tp2*0.92})`;
      roundRect(ctx,tx2,ty2,tw2,th2,3); ctx.fill();
      ctx.strokeStyle=`rgba(107,114,128,${tp2})`; ctx.lineWidth=1.5;
      roundRect(ctx,tx2,ty2,tw2,th2,3); ctx.stroke();
      // trunking detail lines
      if(tp2>0.4){
        ctx.strokeStyle=`rgba(75,85,99,${tp2})`; ctx.lineWidth=1;
        for(let li=0;li<4;li++){
          const lx=tx2+tw2*((li+1)/5);
          ctx.beginPath(); ctx.moveTo(lx,ty2); ctx.lineTo(lx,ty2+th2); ctx.stroke();
        }
      }
      if(tp2>0.6){
        ctx.fillStyle=`rgba(147,197,253,${tp2})`; ctx.font=`bold ${Math.max(8,W/76)}px system-ui`;
        ctx.textAlign="center"; ctx.textBaseline="middle";
        ctx.fillText("CABLE TRUNKING SECURED",tx2+tw2/2,ty2+th2/2);
      }
      // clip screws
      if(tp2>0.7){
        [0.2,0.5,0.8].forEach(frac=>{
          const scx=tx2+tw2*frac;
          ctx.fillStyle="#9ca3af";
          ctx.beginPath(); ctx.arc(scx,ty2+th2*0.1,Math.max(2,W/200),0,Math.PI*2); ctx.fill();
          ctx.beginPath(); ctx.arc(scx,ty2+th2*0.9,Math.max(2,W/200),0,Math.PI*2); ctx.fill();
        });
      }
    }

    // ── Phase label top-right ────────────────────────────────────────────────
    const phaseLabels={walkin:"Arriving at board",inspect:"Inspecting exposed wires",strip:"Stripping damaged insulation",insulate:"Applying new insulation",trunking:"Installing cable trunking",done:"Repair complete"};
    ctx.fillStyle="rgba(10,20,40,0.82)";
    roundRect(ctx,W*0.68,py+PPH*0.03,W*0.27,H*0.06,5); ctx.fill();
    ctx.strokeStyle="#3b82f6"; ctx.lineWidth=1.2;
    roundRect(ctx,W*0.68,py+PPH*0.03,W*0.27,H*0.06,5); ctx.stroke();
    ctx.fillStyle="#93c5fd"; ctx.font=`${Math.max(9,W/68)}px system-ui`;
    ctx.textAlign="center"; ctx.textBaseline="middle";
    ctx.fillText(phaseLabels[phase]||"",W*0.815,py+PPH*0.06);

    // ── Electrician (enters, then works close to panel) ───────────────────────
    const exPos2=L(W*0.98,W*0.08,eo(Math.min(t/0.28,1)));
    const eposeScn4b=exPos2>W*0.09?"walk":"work";
    elec(exPos2,0.85,-1,eposeScn4b,ts2);

    // ── Screwdriver animation (phase: insulate+) ──────────────────────────────
    if(phase==="insulate"||phase==="trunking"||phase==="done"){
      const sdX=px+PPW*0.42, sdY=wireArea_Y-PPH*0.06;
      const angle=Math.sin(ts2/200)*0.5;
      ctx.save(); ctx.translate(sdX,sdY); ctx.rotate(angle);
      ctx.fillStyle="#6b7280"; ctx.fillRect(-W*0.004,-H*0.055,W*0.008,H*0.055);
      ctx.fillStyle="#f59e0b"; ctx.fillRect(-W*0.007,-H*0.09,W*0.014,H*0.038);
      ctx.fillStyle="#ef4444"; ctx.fillRect(-W*0.005,-H*0.07,W*0.01,H*0.016);
      ctx.restore();
    }

    // ── Supervisor worker on right ────────────────────────────────────────────
    worker(W*0.9,0.82,-1,"point",ts2);

    callout("✓ WIRES REPAIRED & SECURED",W*0.5,H*0.91,"#4ade80",t>0.88?eo((t-0.88)/0.1):0);
  }

  // ── SCENE 5: Test board before use ───────────────────────────────────────────
  function scene5(t, ts2) {
    bg();
    const pcx=W*0.66,pty=H*0.17,ppw=W*0.2,pph=H*0.48;
    const safe=t>0.58;
    panel(pcx,pty,ppw,pph,safe?"safe":"fixed",ts2);
    // electrician testing
    elec(pcx-ppw*0.88,1,-1,"test",ts2);
    // multimeter device
    if(t>0.18){
      const da=eo((t-0.18)/0.22);
      const dx=pcx-ppw*0.18,dy=pty+pph*0.34;
      ctx.globalAlpha=da;
      ctx.fillStyle="#1e293b";
      roundRect(ctx,dx-W*0.042,dy-H*0.065,W*0.084,H*0.13,4); ctx.fill();
      ctx.strokeStyle="#475569"; ctx.lineWidth=1.5;
      roundRect(ctx,dx-W*0.042,dy-H*0.065,W*0.084,H*0.13,4); ctx.stroke();
      ctx.fillStyle=t>0.52?"#22c55e":"#f59e0b";
      roundRect(ctx,dx-W*0.032,dy-H*0.055,W*0.064,H*0.055,3); ctx.fill();
      ctx.fillStyle="#fff"; ctx.font=`bold ${Math.max(8,W/74)}px system-ui`;
      ctx.textAlign="center"; ctx.textBaseline="middle";
      ctx.fillText(t>0.52?"SAFE":"TESTING",dx,dy-H*0.027);
      ctx.globalAlpha=1;
    }
    // worker returns (barrier removed)
    if(t>0.65){
      const wx5=L(W*0.08,W*0.3,eo((t-0.65)/0.28));
      worker(wx5,0.9,1,t>0.88?"thumbsup":"walk",ts2);
    }
    callout("✓ BOARD TESTED & CLEARED FOR USE",W*0.48,H*0.31,"#4ade80",t>0.76?eo((t-0.76)/0.14):0);
  }

  const scenes = [scene1, scene2, scene3, scene4, scene5];

  // Audio event tracking (per-loop, reset on each loop iteration)
  const _calloutTs = [0.62, 0.72, 0.75, 0.88, 0.76]; // t threshold when callout appears per scene
  const _switchFlipTs = 0.45;  // scene1 switch flip t
  let _prevStepIdx   = -1;
  let _chimesFired   = new Set();
  let _clickFired    = false;
  let _alarmFired    = false;
  let _loopCount     = 0;
  let startTs        = null;

  function draw(ts2) {
    if (!startTs) startTs = ts2;
    const totalElapsed = ts2 - startTs;
    const elapsed      = totalElapsed % TOTAL_MS;
    const newLoop      = Math.floor(totalElapsed / TOTAL_MS);
    const stepIdx      = Math.min(Math.floor(elapsed / STEP_MS), steps.length - 1);
    const stepT        = (elapsed - stepIdx * STEP_MS) / STEP_MS;

    // Reset per-loop audio trackers when we loop
    if (newLoop > _loopCount) {
      _loopCount     = newLoop;
      _chimesFired   = new Set();
      _clickFired    = false;
      _alarmFired    = false;
      _prevStepIdx   = -1;
    }

    // Step changed → narrate step text
    if (stepIdx !== _prevStepIdx) {
      _prevStepIdx = stepIdx;
      // Small delay so speech starts just after the scene cuts in
      setTimeout(() => _narrate(steps[stepIdx].text), 300);

      // Scene 1 start: warn about live danger
      if (stepIdx === 0 && !_alarmFired) { _alarmFired = true; }
    }

    // Scene 1 switch flip → click sound
    if (stepIdx === 0 && stepT >= _switchFlipTs && !_clickFired) {
      _clickFired = true;
      _playClick();
    }

    // Callout appears → success chime (once per step per loop)
    const calloutTrigger = _calloutTs[stepIdx] ?? 0.75;
    if (stepT >= calloutTrigger && !_chimesFired.has(stepIdx)) {
      _chimesFired.add(stepIdx);
      _playSuccessChime();
    }

    ctx.fillStyle = "#070d18"; ctx.fillRect(0, 0, W, H);
    const sceneFn = scenes[stepIdx] ?? scene1;
    sceneFn(stepT, ts2);
    hud(stepIdx, stepT);

    _animRafId = requestAnimationFrame(draw);
  }

  // Voices list can be async on first call — prime it so first narration works
  if (window.speechSynthesis) {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
  }

  _animRafId = requestAnimationFrame(draw);
}

// ─── Video overlay ────────────────────────────────────────────────────────────

function onWatchVideo() {
  if (!currentHazardId) return;
  const hazard = hazardTrainingData[currentHazardId];
  if (!hazard) return;
  if (DISABLE_BEDROOM_VIDEO) {
    startAnimatedPresentation(hazard);
    return;
  }

  const overlay = document.getElementById("bedroomVideoOverlay");
  const titleEl = document.getElementById("bvoTitle");
  const videoEl = document.getElementById("bvoVideo");
  const fallbackEl = document.getElementById("bvoFallback");

  if (!overlay) return;

  titleEl.textContent = hazard.title + " — Solution Video";

  // Reset — hide all media first
  stopAnimatedPresentation();
  videoEl.style.display = "none";
  videoEl.src = "";
  const canvasEl = document.getElementById("bvoCanvas");
  if (canvasEl) canvasEl.setAttribute("hidden", "");
  fallbackEl.setAttribute("hidden", "");
  videoEl.onerror = null;
  if (videoEl._bvoErrorHandler) videoEl.removeEventListener("error", videoEl._bvoErrorHandler);

  overlay.removeAttribute("hidden");

  // HEAD-check local mp4 first — avoids playing cached wrong files
  fetch(hazard.video, { method: "HEAD" })
    .then((res) => {
      if (res.ok) {
        const onVideoError = () => { videoEl.style.display = "none"; startAnimatedPresentation(hazard); };
        videoEl._bvoErrorHandler = onVideoError;
        videoEl.addEventListener("error", onVideoError);
        videoEl.style.display = "block";
        videoEl.src = hazard.video;
        videoEl.load();
      } else {
        startAnimatedPresentation(hazard);
      }
    })
    .catch(() => startAnimatedPresentation(hazard));
}

function closeVideo() {
  const overlay = document.getElementById("bedroomVideoOverlay");
  if (!overlay) return;
  overlay.setAttribute("hidden", "");
  stopAnimatedPresentation();
  const canvasEl = document.getElementById("bvoCanvas");
  if (canvasEl) canvasEl.setAttribute("hidden", "");
  const videoEl = document.getElementById("bvoVideo");
  if (videoEl) {
    if (videoEl._bvoErrorHandler) {
      videoEl.removeEventListener("error", videoEl._bvoErrorHandler);
      videoEl._bvoErrorHandler = null;
    }
    videoEl.pause();
    videoEl.src = "";
  }
}

// ─── Init ─────────────────────────────────────────────────────────────────────

/**
 * Call once after bedroom hazards are placed.
 * @param {import("three").Scene} scene
 */
export function initBedroomHazardInteraction(scene, { legacyUi = false } = {}) {
  sceneRef = scene;
  if (!legacyUi) return;
  injectCSS();
  createScoreDisplay();
  createHazardLabels();
  createPopupUI();
  if (!DISABLE_BEDROOM_VIDEO) createVideoOverlay();
}

export { hazardTrainingData, clearedHazards };
