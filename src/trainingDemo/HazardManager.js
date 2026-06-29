import * as THREE from "three";

const HINT_DURATION_MS = 8000;
const CENTER_POINTER = new THREE.Vector2(0, 0);

export const TRAINING_HAZARDS = Object.freeze([
  {
    id: "unsafe-cutting-operation",
    title: "Unsafe cutting operation",
    prompt: "What should you do?",
    options: [
      "Continue working because the task is short.",
      "Move closer to the cutting machine.",
      "Wear proper PPE: safety glasses, gloves, and hearing protection.",
    ],
    correctIndex: 2,
    triggerRadiusM: 3.5,
    clickableObjectName: "unsafe-cutting-operation",
    iconAnchorName: "unsafe-cutting-operation",
    suggestion: "Review task-specific PPE before tool use.",
    applyCorrection(sceneManager) {
      sceneManager.applyHazardCorrection(this.id);
    },
    reset(sceneManager) {
      sceneManager.resetHazardState(this.id);
    },
  },
  {
    id: "trip-hazard-shovel",
    title: "Trip hazard",
    prompt: "What should you do?",
    options: [
      "Leave the shovel because someone will use it again.",
      "Put away the equipment and keep the walking path clear.",
      "Ignore it because workers can step over it.",
    ],
    correctIndex: 1,
    triggerRadiusM: 3.5,
    clickableObjectName: "trip-hazard-shovel",
    iconAnchorName: "trip-hazard-shovel",
    suggestion: "Improve housekeeping and walkway discipline.",
    applyCorrection(sceneManager) {
      sceneManager.applyHazardCorrection(this.id);
    },
    reset(sceneManager) {
      sceneManager.resetHazardState(this.id);
    },
  },
  {
    id: "unsafe-ladder-work",
    title: "Unsafe ladder work",
    prompt: "What should you do?",
    options: [
      "Continue working carefully.",
      "Replace the ladder with a proper scaffold/work platform with guardrails.",
      "Ask another worker to hold the ladder only.",
    ],
    correctIndex: 1,
    triggerRadiusM: 3.5,
    clickableObjectName: "unsafe-ladder-work",
    iconAnchorName: "unsafe-ladder-work",
    suggestion: "Use proper elevated work platforms instead of unstable ladders.",
    applyCorrection(sceneManager) {
      sceneManager.applyHazardCorrection(this.id);
    },
    reset(sceneManager) {
      sceneManager.resetHazardState(this.id);
    },
  },
  {
    id: "delivery-zone-risk",
    title: "Vehicle and delivery-zone risk",
    prompt: "What should you do?",
    options: [
      "Allow the vehicle to move without control.",
      "Create a separated delivery zone with barricades, signage, and a spotter.",
      "Tell workers to run away when the vehicle moves.",
    ],
    correctIndex: 1,
    triggerRadiusM: 3.5,
    clickableObjectName: "delivery-zone-risk",
    iconAnchorName: "delivery-zone-risk",
    suggestion: "Separate workers and moving vehicles with controlled delivery zones.",
    applyCorrection(sceneManager) {
      sceneManager.applyHazardCorrection(this.id);
    },
    reset(sceneManager) {
      sceneManager.resetHazardState(this.id);
    },
  },
]);

export class HazardManager {
  constructor({ sceneManager, scoreManager, uiManager, reportManager }) {
    this.sceneManager = sceneManager;
    this.scoreManager = scoreManager;
    this.uiManager = uiManager;
    this.reportManager = reportManager;
    this.raycaster = new THREE.Raycaster();
    this.hazards = TRAINING_HAZARDS.map((hazard) => ({ ...hazard }));
    this.hazardById = new Map(this.hazards.map((hazard) => [hazard.id, hazard]));
    this.resolvedHazards = new Set();
    this.activeHazard = null;
    this.hintState = {
      hazardId: null,
      expiresAt: 0,
    };
  }

  update() {
    const playerPosition = this.sceneManager.getPlayerPosition();
    const now = performance.now();
    if (this.hintState.hazardId && now > this.hintState.expiresAt) {
      this.hintState.hazardId = null;
      this.hintState.expiresAt = 0;
    }

    this.hazards.forEach((hazard) => {
      const anchor = this.sceneManager.getHazardAnchorPosition(hazard.id);
      const nearHazard = anchor.distanceTo(playerPosition) <= hazard.triggerRadiusM;
      const hinted = this.hintState.hazardId === hazard.id;
      const resolved = this.resolvedHazards.has(hazard.id);
      this.sceneManager.setHazardIconState(hazard.id, !resolved && (nearHazard || hinted));
    });
  }

  handleSceneClick(pointer = CENTER_POINTER) {
    if (this.uiManager.isQuestionOpen() || this.uiManager.isFinalReportOpen()) return false;

    const camera = this.sceneManager.getCamera();
    const targets = this.sceneManager.getRaycastTargets();
    this.raycaster.setFromCamera(pointer, camera);
    const hit = this.raycaster.intersectObjects(targets, false)[0];
    if (!hit?.object?.userData?.hazardId) return false;

    const hazard = this.hazardById.get(hit.object.userData.hazardId);
    if (!hazard || this.resolvedHazards.has(hazard.id)) return false;

    this.sceneManager.exitPointerLock();
    this.activeHazard = hazard;
    this.scoreManager.recordDiscovery(hazard.id);
    this.uiManager.updateHud(this.scoreManager.buildSnapshot());
    this.uiManager.showQuestion(hazard);
    this.uiManager.setStatus(`Hazard selected: ${hazard.title}.`);
    return true;
  }

  submitAnswer(index) {
    if (!this.activeHazard) return;
    const result = this.scoreManager.recordAnswer(this.activeHazard.id, index === this.activeHazard.correctIndex);
    if (!result.accepted) return;
    this.resolvedHazards.add(this.activeHazard.id);
    this.uiManager.updateHud(result.snapshot);

    if (result.isCorrect) {
      this.activeHazard.applyCorrection(this.sceneManager);
      this.uiManager.setStatus("Hazard corrected. Resume training to keep exploring.");
    } else {
      this.uiManager.setStatus("Incorrect answer recorded. Review the correct action and continue.");
    }

    this.uiManager.showAnswerResult({
      isCorrect: result.isCorrect,
      hazard: this.activeHazard,
    });
  }

  continueAfterAnswer() {
    if (!this.activeHazard) {
      this.sceneManager.requestPointerLock();
      return;
    }

    if (this.scoreManager.firstAttemptResults.get(this.activeHazard.id) === false) {
      this.activeHazard.applyCorrection(this.sceneManager);
    }

    this.activeHazard = null;
    this.uiManager.hideQuestion();

    const snapshot = this.scoreManager.buildFinalSummary();
    if (snapshot.hazardsResolved >= this.hazards.length) {
      const report = this.reportManager.buildReport(snapshot, this.hazards);
      this.uiManager.showFinalReport(report);
      this.uiManager.setStatus("Training complete. Review your report.");
      return;
    }

    this.sceneManager.requestPointerLock();
  }

  triggerHint() {
    const playerPosition = this.sceneManager.getPlayerPosition();
    let nearest = null;
    let nearestDistance = Infinity;

    for (const hazard of this.hazards) {
      if (this.resolvedHazards.has(hazard.id)) continue;
      const anchor = this.sceneManager.getHazardAnchorPosition(hazard.id);
      const distance = anchor.distanceTo(playerPosition);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = hazard;
      }
    }

    if (!nearest) return;
    this.scoreManager.recordHintUse();
    this.hintState.hazardId = nearest.id;
    this.hintState.expiresAt = performance.now() + HINT_DURATION_MS;
    this.uiManager.setStatus(`Hint active near: ${nearest.title}.`);
  }

  getProgressSnapshot() {
    return this.scoreManager.buildSnapshot();
  }

  reset() {
    this.resolvedHazards.clear();
    this.activeHazard = null;
    this.hintState.hazardId = null;
    this.hintState.expiresAt = 0;
    this.hazards.forEach((hazard) => {
      hazard.reset(this.sceneManager);
    });
  }
}
