const DEFAULT_POINTS_PER_HAZARD = 10;

export class ScoreManager {
  constructor({ totalHazards = 4, pointsPerHazard = DEFAULT_POINTS_PER_HAZARD } = {}) {
    this.totalHazards = totalHazards;
    this.pointsPerHazard = pointsPerHazard;
    this.maxScore = totalHazards * pointsPerHazard;
    this.reset();
  }

  reset() {
    this.hazardsFound = 0;
    this.hazardsResolved = 0;
    this.correctAnswers = 0;
    this.wrongAnswers = 0;
    this.score = 0;
    this.hintUses = 0;
    this.discoveredHazards = new Set();
    this.resolvedHazards = new Set();
    this.firstAttemptResults = new Map();
  }

  recordDiscovery(id) {
    if (!id || this.discoveredHazards.has(id)) return false;
    this.discoveredHazards.add(id);
    this.hazardsFound += 1;
    return true;
  }

  recordHintUse() {
    this.hintUses += 1;
  }

  recordAnswer(id, isCorrect) {
    if (!id || this.resolvedHazards.has(id)) {
      return {
        accepted: false,
        snapshot: this.buildSnapshot(),
      };
    }

    this.resolvedHazards.add(id);
    this.hazardsResolved += 1;

    const normalized = !!isCorrect;
    this.firstAttemptResults.set(id, normalized);

    if (normalized) {
      this.correctAnswers += 1;
      this.score += this.pointsPerHazard;
    } else {
      this.wrongAnswers += 1;
    }

    return {
      accepted: true,
      isCorrect: normalized,
      snapshot: this.buildSnapshot(),
    };
  }

  buildSnapshot() {
    return {
      totalHazards: this.totalHazards,
      hazardsFound: this.hazardsFound,
      hazardsResolved: this.hazardsResolved,
      correctAnswers: this.correctAnswers,
      wrongAnswers: this.wrongAnswers,
      score: this.score,
      maxScore: this.maxScore,
      hintUses: this.hintUses,
      firstAttemptResults: Object.fromEntries(this.firstAttemptResults.entries()),
    };
  }

  buildFinalSummary() {
    return this.buildSnapshot();
  }
}
