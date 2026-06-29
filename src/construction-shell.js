import { createViewerCore } from "./constructionShell/viewerCore.js";

const host = document.getElementById("canvas-host");
const statusEl = document.getElementById("status");
const modelUrlInput = document.getElementById("modelUrl");
const loadModelBtn = document.getElementById("loadModelBtn");
const loadHazardsBtn = document.getElementById("loadHazardsBtn");
const resetViewBtn = document.getElementById("resetViewBtn");
const showBoundaryEl = document.getElementById("showBoundary");
const roomFracEl = document.getElementById("roomFrac");
const roomFracLabelEl = document.getElementById("roomFracLabel");

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

function readModelUrlParam() {
  const raw = new URLSearchParams(window.location.search).get("MODEL_URL");
  if (!raw?.trim()) return "./model-light.glb";
  try {
    return decodeURIComponent(raw.trim());
  } catch {
    return raw.trim();
  }
}

function syncRoomFracLabel() {
  if (!roomFracEl || !roomFracLabelEl) return;
  roomFracLabelEl.textContent = Number(roomFracEl.value).toFixed(3);
}

const viewer = createViewerCore({ host, setStatus });
let currentModelUrl = readModelUrlParam();
let lastLoadedUrl = "";

async function loadCurrentModel() {
  currentModelUrl = modelUrlInput?.value?.trim() || "./model-light.glb";
  lastLoadedUrl = currentModelUrl;
  try {
    await viewer.loadModel(currentModelUrl);
  } catch (error) {
    console.error(error);
    setStatus(`Model load failed: ${error?.message ?? String(error)}`);
  }
}

async function loadHazardsLazy() {
  try {
    const { loadHazardsForViewer } = await import("./constructionShell/lazyHazards.js");
    await loadHazardsForViewer(viewer, {
      roomFrac: Number(roomFracEl?.value || 0.11),
      showBoundary: !!showBoundaryEl?.checked,
    });
  } catch (error) {
    console.error(error);
    setStatus(`Lazy hazard load failed: ${error?.message ?? String(error)}`);
  }
}

loadModelBtn?.addEventListener("click", () => {
  void loadCurrentModel();
});

loadHazardsBtn?.addEventListener("click", () => {
  void loadHazardsLazy();
});

resetViewBtn?.addEventListener("click", () => {
  if (!lastLoadedUrl) return;
  void viewer.loadModel(lastLoadedUrl).catch((error) => {
    console.error(error);
    setStatus(`Reset view failed: ${error?.message ?? String(error)}`);
  });
});

roomFracEl?.addEventListener("input", syncRoomFracLabel);

modelUrlInput.value = currentModelUrl;
syncRoomFracLabel();
void loadCurrentModel();

function tick() {
  requestAnimationFrame(tick);
  viewer.renderFrame();
}

tick();
