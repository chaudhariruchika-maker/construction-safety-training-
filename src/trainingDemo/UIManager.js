export class UIManager {
  constructor() {
    this.root = {
      intro: document.getElementById("instructionBoard"),
      startBtn: document.getElementById("startTrainingBtn"),
      hintBtn: document.getElementById("hintBtn"),
      hazardsFound: document.getElementById("hudHazardsFound"),
      score: document.getElementById("hudScore"),
      questionPanel: document.getElementById("questionPanel"),
      questionPrompt: document.getElementById("questionPrompt"),
      questionOptions: document.getElementById("questionOptions"),
      questionFeedback: document.getElementById("questionFeedback"),
      questionCorrect: document.getElementById("questionCorrect"),
      questionContinue: document.getElementById("questionContinueBtn"),
      toast: document.getElementById("feedbackToast"),
      toastText: document.getElementById("feedbackToastText"),
      finalReport: document.getElementById("finalReport"),
      reportFound: document.getElementById("reportFound"),
      reportCorrect: document.getElementById("reportCorrect"),
      reportWrong: document.getElementById("reportWrong"),
      reportScore: document.getElementById("reportScore"),
      reportSuggestion: document.getElementById("reportSuggestion"),
      restartBtn: document.getElementById("restartTrainingBtn"),
      statusLine: document.getElementById("trainingStatusLine"),
      crosshair: document.getElementById("crosshair"),
    };

    this.handlers = {
      onStart: null,
      onHint: null,
      onAnswer: null,
      onContinue: null,
      onRestart: null,
    };

    this.activeHazard = null;
    this.answerLocked = false;
    this.bindEvents();
  }

  bindEvents() {
    this.root.startBtn?.addEventListener("click", () => {
      this.handlers.onStart?.();
    });
    this.root.hintBtn?.addEventListener("click", () => {
      this.handlers.onHint?.();
    });
    this.root.questionContinue?.addEventListener("click", () => {
      this.handlers.onContinue?.();
    });
    this.root.restartBtn?.addEventListener("click", () => {
      this.handlers.onRestart?.();
    });
  }

  setHandlers(handlers = {}) {
    this.handlers = {
      ...this.handlers,
      ...handlers,
    };
  }

  showIntro() {
    if (this.root.intro) this.root.intro.hidden = false;
    this.setCrosshairVisible(false);
  }

  hideIntro() {
    if (this.root.intro) this.root.intro.hidden = true;
    this.setCrosshairVisible(true);
  }

  setCrosshairVisible(visible) {
    if (!this.root.crosshair) return;
    this.root.crosshair.hidden = !visible;
  }

  setStatus(text) {
    if (this.root.statusLine) this.root.statusLine.textContent = text;
  }

  showQuestion(hazard) {
    this.activeHazard = hazard;
    this.answerLocked = false;

    if (this.root.questionPrompt) this.root.questionPrompt.textContent = hazard.prompt;
    if (this.root.questionFeedback) {
      this.root.questionFeedback.textContent = "";
      this.root.questionFeedback.dataset.state = "";
    }
    if (this.root.questionCorrect) {
      this.root.questionCorrect.hidden = true;
      this.root.questionCorrect.textContent = "";
    }
    if (this.root.questionContinue) {
      this.root.questionContinue.hidden = true;
      this.root.questionContinue.textContent = "Continue";
    }

    if (this.root.questionOptions) {
      this.root.questionOptions.innerHTML = "";
      hazard.options.forEach((option, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "question-option";
        button.textContent = `${index + 1}. ${option}`;
        button.addEventListener("click", () => {
          if (this.answerLocked) return;
          this.answerLocked = true;
          this.handlers.onAnswer?.(index);
        });
        this.root.questionOptions.appendChild(button);
      });
    }

    if (this.root.questionPanel) this.root.questionPanel.hidden = false;
    this.setCrosshairVisible(false);
  }

  showAnswerResult(result) {
    if (!this.root.questionFeedback || !this.activeHazard) return;

    const feedbackEl = this.root.questionFeedback;
    const optionButtons = Array.from(this.root.questionOptions?.querySelectorAll("button") || []);
    optionButtons.forEach((button) => {
      button.disabled = true;
    });

    this.root.questionContinue.hidden = false;
    this.root.questionContinue.textContent = "Resume Training";

    if (result.isCorrect) {
      feedbackEl.dataset.state = "success";
      feedbackEl.textContent = "Correct answer – Good job.";
      this.showToast("Correct answer – Good job.", "success");
      return;
    }

    feedbackEl.dataset.state = "error";
    feedbackEl.textContent = "Incorrect answer.";
    this.showToast("Incorrect answer.", "error");
    if (this.root.questionCorrect) {
      this.root.questionCorrect.hidden = false;
      this.root.questionCorrect.textContent = `Correct answer: ${this.activeHazard.options[this.activeHazard.correctIndex]}`;
    }
  }

  hideQuestion() {
    if (this.root.questionPanel) this.root.questionPanel.hidden = true;
    this.activeHazard = null;
    this.answerLocked = false;
    this.setCrosshairVisible(true);
  }

  showToast(text, state = "info") {
    if (!this.root.toast || !this.root.toastText) return;
    this.root.toastText.textContent = text;
    this.root.toast.dataset.state = state;
    this.root.toast.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      if (this.root.toast) this.root.toast.hidden = true;
    }, 1800);
  }

  updateHud(snapshot) {
    if (this.root.hazardsFound) this.root.hazardsFound.textContent = `${snapshot.hazardsFound}/${snapshot.totalHazards}`;
    if (this.root.score) this.root.score.textContent = `${snapshot.score}`;
  }

  showFinalReport(report) {
    if (this.root.reportFound) this.root.reportFound.textContent = String(report.totalHazardsFound);
    if (this.root.reportCorrect) this.root.reportCorrect.textContent = String(report.correctAnswers);
    if (this.root.reportWrong) this.root.reportWrong.textContent = String(report.wrongAnswers);
    if (this.root.reportScore) this.root.reportScore.textContent = `${report.finalScore}/${report.maxScore}`;
    if (this.root.reportSuggestion) this.root.reportSuggestion.textContent = report.improvementSuggestion;
    if (this.root.finalReport) this.root.finalReport.hidden = false;
    this.setCrosshairVisible(false);
  }

  isQuestionOpen() {
    return !this.root.questionPanel?.hidden;
  }

  isFinalReportOpen() {
    return !this.root.finalReport?.hidden;
  }
}
