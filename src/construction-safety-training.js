import { SceneManager } from "./trainingDemo/SceneManager.js";
import { HazardManager } from "./trainingDemo/HazardManager.js";
import { UIManager } from "./trainingDemo/UIManager.js";
import { ScoreManager } from "./trainingDemo/ScoreManager.js";
import { ReportManager } from "./trainingDemo/ReportManager.js";

const host = document.getElementById("canvas-host");
const statusLine = document.getElementById("trainingStatusLine");

function setStatus(text) {
  if (statusLine) statusLine.textContent = text;
}

const sceneManager = new SceneManager({ host, setStatus });
const uiManager = new UIManager();
const scoreManager = new ScoreManager({ totalHazards: 4, pointsPerHazard: 10 });
const reportManager = new ReportManager();
const hazardManager = new HazardManager({
  sceneManager,
  scoreManager,
  uiManager,
  reportManager,
});

uiManager.setHandlers({
  onStart: () => {
    uiManager.hideIntro();
    sceneManager.startExperience();
    uiManager.setStatus("Explore the scene, click hazards, and choose the safest corrective action.");
  },
  onHint: () => {
    hazardManager.triggerHint();
  },
  onAnswer: (index) => {
    hazardManager.submitAnswer(index);
  },
  onContinue: () => {
    hazardManager.continueAfterAnswer();
  },
  onRestart: () => {
    window.location.reload();
  },
});

uiManager.updateHud(scoreManager.buildSnapshot());
uiManager.showIntro();

async function boot() {
  await sceneManager.init();

  const canvas = sceneManager.getCanvasElement();
  canvas.addEventListener("click", () => {
    if (uiManager.isQuestionOpen() || uiManager.isFinalReportOpen()) return;
    if (!sceneManager.isPointerLocked()) {
      sceneManager.requestPointerLock();
      return;
    }
    hazardManager.handleSceneClick();
  });

  let lastTs = performance.now();
  function tick(now) {
    const dt = Math.min((now - lastTs) / 1000, 0.05);
    lastTs = now;
    hazardManager.update(dt);
    sceneManager.update(dt);
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

void boot();
