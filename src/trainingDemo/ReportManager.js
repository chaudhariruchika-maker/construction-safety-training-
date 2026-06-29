const SUGGESTIONS_BY_HAZARD = Object.freeze({
  "unsafe-cutting-operation": "Review task-specific PPE before tool use.",
  "trip-hazard-shovel": "Improve housekeeping and walkway discipline.",
  "unsafe-ladder-work": "Use proper elevated work platforms instead of unstable ladders.",
  "delivery-zone-risk": "Separate workers and moving vehicles with controlled delivery zones.",
});

export class ReportManager {
  buildReport(scoreSnapshot, hazards = []) {
    const firstAttemptResults = scoreSnapshot?.firstAttemptResults || {};
    const missedHazard = hazards.find((hazard) => firstAttemptResults[hazard.id] === false);
    const improvementSuggestion = missedHazard
      ? (missedHazard.suggestion || SUGGESTIONS_BY_HAZARD[missedHazard.id] || "Revisit hazard controls and corrective actions.")
      : "Strong hazard recognition and corrective-action selection.";

    return {
      totalHazardsFound: Number(scoreSnapshot?.hazardsFound || 0),
      correctAnswers: Number(scoreSnapshot?.correctAnswers || 0),
      wrongAnswers: Number(scoreSnapshot?.wrongAnswers || 0),
      finalScore: Number(scoreSnapshot?.score || 0),
      maxScore: Number(scoreSnapshot?.maxScore || 0),
      improvementSuggestion,
    };
  }
}
