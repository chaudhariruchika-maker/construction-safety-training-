let lastRemainingSignature = "";
let onSpeakRef = null;
let setStatusRef = () => {};

export function initHazardCoachLoop({ onSpeak, setStatus } = {}) {
  onSpeakRef = typeof onSpeak === "function" ? onSpeak : null;
  setStatusRef = typeof setStatus === "function" ? setStatus : setStatusRef;
}

export function buildRemainingHazardsMessage(summary = {}, zoneName = "this area", mode = "identify") {
  const total = Number(summary.totalCount || summary.total || 0);
  const identified = Number(summary.identifiedCount || 0);
  const resolved = Number(summary.clearedCount || summary.cleared || 0);
  if (total <= 0) {
    return `No hazards are registered in ${zoneName} yet. Use Detect Hazards or explore the exterior markers first.`;
  }
  if (mode !== "control" && identified < total) {
    const remaining = total - identified;
    return `You still need to identify ${remaining} more hazard${remaining === 1 ? "" : "s"} in ${zoneName}. Walk the route and open each yellow marker.`;
  }
  if (resolved < total) {
    const remaining = total - resolved;
    return `${identified} of ${total} hazards are identified. ${remaining} still need control steps in ${zoneName}. Switch to Control Hazard mode and finish mitigation.`;
  }
  return `All ${total} hazards in ${zoneName} are identified and resolved. You can review the training report or finish the session survey.`;
}

export function syncHazardCoachHud({
  zone,
  summary,
  mode,
  stepEl,
  guideEl,
  announce = false,
} = {}) {
  if (!summary || !zone) return;
  const total = Number(summary.totalCount || 0);
  const identified = Number(summary.identifiedCount || 0);
  const resolved = Number(summary.clearedCount || 0);
  const remainingIdentify = Math.max(0, total - identified);
  const remainingResolve = Math.max(0, total - resolved);
  const signature = `${zone.id}:${identified}:${resolved}:${total}:${mode}`;
  const coachMessage = buildRemainingHazardsMessage(summary, zone.name, mode);

  if (guideEl) {
    guideEl.textContent = coachMessage;
  }
  if (stepEl && total > 0) {
    if (remainingIdentify > 0) {
      stepEl.textContent = `iSafeST: ${remainingIdentify} hazard${remainingIdentify === 1 ? "" : "s"} still to identify · ${zone.name}`;
    } else if (remainingResolve > 0) {
      stepEl.textContent = `iSafeST: ${remainingResolve} hazard${remainingResolve === 1 ? "" : "s"} still to resolve · ${zone.name}`;
    } else {
      stepEl.textContent = `Training complete · ${zone.name}`;
    }
  }

  if (announce && signature !== lastRemainingSignature && total > 0 && (remainingIdentify > 0 || remainingResolve > 0)) {
    lastRemainingSignature = signature;
    if (typeof onSpeakRef === "function") onSpeakRef(coachMessage);
    setStatusRef(coachMessage);
  }
}

export function resetHazardCoachLoop() {
  lastRemainingSignature = "";
}
