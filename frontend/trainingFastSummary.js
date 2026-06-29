import { OSHA_CATEGORY_LABELS, OSHA_SIMULATION_DISCLAIMER } from "../src/oshaHazards.js";

const CORE_SUMMARY_POINTS = [
  {
    title: "Recognize before you control",
    text: "Every unsafe site condition must be identified first: what type of hazard it is, what injury it can cause, and where workers are exposed. Mitigation only starts after recognition — not before.",
  },
  {
    title: "Hierarchy of controls",
    text: "Remove or isolate the hazard source first — barricade, de-energize, guard, clean up, or stabilize structure. PPE supports the task but never replaces source control.",
  },
  {
    title: "Electrical hazards",
    text: "Open panels, loose wiring, and exposed energized parts can cause shock, arc flash, burns, and fire. Keep workers back, de-energize and lock out, then have a qualified person repair guarding before reopening the area.",
  },
  {
    title: "Fall protection and openings",
    text: "Unprotected floor holes and edges can cause fall-through and dropped-object injuries. Guard or cover openings, barricade the area, and inspect edges before anyone walks through again.",
  },
  {
    title: "Ladders and work at height",
    text: "Unstable ladder setup and one-handed drilling on a ladder remove balance and three-point contact. Stop use, reposition on stable footing, secure access, and only resume when the platform supports the task safely.",
  },
  {
    title: "Scaffolding safety",
    text: "Missing planks, incomplete platforms, and uninspected scaffolds create fall, collapse, and falling-object risk. Keep workers off the bay, have a competent person inspect structure and planking, and correct defects before reuse.",
  },
  {
    title: "Housekeeping and trip hazards",
    text: "Rubble in walkways, scattered tools, ropes across paths, and floor clutter cause trips, slips, and punctures. Clear the walking route, stage tools properly, and restore safe access — boots alone do not fix the hazard.",
  },
  {
    title: "Spills and chemical exposure",
    text: "Wet floors, paint, oil, and other spills create slip risk and possible skin, eye, or inhalation exposure. Isolate the area, identify the material, clean with the right absorbents and task PPE, then confirm the surface is dry and safe.",
  },
  {
    title: "Structural and struck-by hazards",
    text: "Cracked slabs, damaged walls, broken ceiling or lintel, and loose overhead material can fall on workers below. Barricade the drop zone, stop work underneath, remove or stabilize loose material, then reinspect before reopening.",
  },
  {
    title: "Caught-in and collapse hazards",
    text: "Sagging or unstable overhead structure can crush or trap workers with little warning. Clear the collapse zone immediately, stop nearby vibration work, and get competent evaluation before anyone returns below.",
  },
  {
    title: "Material storage and access",
    text: "Buckets, bags, and materials left in active work space block exits and can shift onto workers. Move items to stable designated storage, secure stacks, and keep travel paths clear.",
  },
  {
    title: "PPE and role readiness",
    text: "Hard hat, high-visibility vest, safety boots, and role-specific gear (insulated gloves, eye protection, etc.) must match the worker and work zone. PPE is required support — not a substitute for fixing the hazard itself.",
  },
  {
    title: "Safety categories you practice",
    text: `Hazards map to OSHA-informed construction topics: ${OSHA_CATEGORY_LABELS.join(", ")}. Learn to match each site condition to the right category, risk, and control sequence.`,
  },
  {
    title: "Educational simulation note",
    text: OSHA_SIMULATION_DISCLAIMER,
  },
];

let onSpeakRef = null;
let getContextRef = () => ({});

function getEls() {
  return {
    overlay: document.getElementById("trainingFastSummaryOverlay"),
    title: document.getElementById("trainingFastSummaryTitle"),
    lead: document.getElementById("trainingFastSummaryLead"),
    list: document.getElementById("trainingFastSummaryList"),
    status: document.getElementById("trainingFastSummaryStatus"),
    speakBtn: document.getElementById("trainingFastSummarySpeakBtn"),
    closeBtn: document.getElementById("trainingFastSummaryCloseBtn"),
    openBtn: document.getElementById("trainingFastSummaryBtn"),
  };
}

export function buildTrainingFastSummaryPoints(context = {}) {
  const zoneName = context.zoneName || "current work area";
  const identified = Number(context.identifiedCount || 0);
  const resolved = Number(context.clearedCount || 0);
  const total = Number(context.totalCount || 0);
  const practiceMode = context.hazardMode === "control" ? "control sequencing" : "hazard identification";

  const dynamic = [];
  if (total > 0) {
    dynamic.push({
      title: "Your practice in this zone",
      text: `${zoneName}: practicing ${practiceMode} on ${total} site hazard${total === 1 ? "" : "s"} — ${identified} recognized, ${resolved} safely controlled. Apply category matching, risk awareness, and source-first controls to each one.`,
    });
  } else {
    dynamic.push({
      title: "Your practice in this zone",
      text: `${zoneName}: patrol the work area, spot unsafe conditions, name the hazard category and risk, then choose the safest control sequence — source control before PPE-only actions.`,
    });
  }

  return [...CORE_SUMMARY_POINTS, ...dynamic];
}

function buildSpokenSummary(points) {
  return points
    .map((point, index) => `${index + 1}. ${point.title}. ${point.text}`)
    .join(" ");
}

function renderSummaryList(points) {
  const els = getEls();
  if (!els.list) return;
  els.list.innerHTML = "";
  for (const point of points) {
    const li = document.createElement("li");
    li.className = "training-fast-summary__item";
    const title = document.createElement("strong");
    title.className = "training-fast-summary__item-title";
    title.textContent = point.title;
    const text = document.createElement("p");
    text.className = "training-fast-summary__item-text";
    text.textContent = point.text;
    li.appendChild(title);
    li.appendChild(text);
    els.list.appendChild(li);
  }
}

export function openTrainingFastSummary(context = {}) {
  const els = getEls();
  if (!els.overlay) return;
  const points = buildTrainingFastSummaryPoints(context);
  if (els.lead) {
    els.lead.textContent =
      "What this game teaches about construction safety — hazard types, injury risks, and the safe control order for each.";
  }
  if (els.status) els.status.textContent = `${points.length} safety topics · about 2 minute read`;
  renderSummaryList(points);
  els.overlay.hidden = false;
  els.overlay.setAttribute("aria-hidden", "false");
  els.openBtn?.classList.add("active");
}

export function closeTrainingFastSummary() {
  const els = getEls();
  if (!els.overlay) return;
  els.overlay.hidden = true;
  els.overlay.setAttribute("aria-hidden", "true");
  els.openBtn?.classList.remove("active");
}

export function initTrainingFastSummary({ getContext, onSpeak } = {}) {
  getContextRef = typeof getContext === "function" ? getContext : getContextRef;
  onSpeakRef = typeof onSpeak === "function" ? onSpeak : null;
  const els = getEls();
  if (!els.overlay || els.overlay.dataset.bound === "1") return;
  els.overlay.dataset.bound = "1";

  els.openBtn?.addEventListener("click", () => {
    openTrainingFastSummary(getContextRef() || {});
  });
  els.closeBtn?.addEventListener("click", () => closeTrainingFastSummary());
  els.speakBtn?.addEventListener("click", () => {
    const points = buildTrainingFastSummaryPoints(getContextRef() || {});
    const spoken = buildSpokenSummary(points);
    if (typeof onSpeakRef === "function") onSpeakRef(spoken);
    if (els.status) els.status.textContent = "Reading summary aloud…";
  });
  els.overlay.addEventListener("click", (event) => {
    if (event.target === els.overlay) closeTrainingFastSummary();
  });
  document.addEventListener("keydown", (event) => {
    if (event.code === "Escape" && els.overlay && !els.overlay.hidden) {
      event.preventDefault();
      closeTrainingFastSummary();
    }
  });
}
