const SURVEY_STORAGE_KEY = "gmodel-post-session-survey-v1";
export const POST_TRAINING_GOOGLE_FORM_URL =
  "https://docs.google.com/forms/d/1EijZ8b7L_bgk-9AOOESiEKOKO1sUq5Wp9yaVwNOQTOU/viewform";

let onOpenExternalFormRef = null;

const SURVEY_FACTORS = [
  {
    id: "satisfaction",
    label: "User satisfaction and usability",
    prompt: "How satisfied were you with the training system?",
  },
  {
    id: "experience",
    label: "User experience and interaction",
    prompt: "How easy was it to interact with the site and instructor?",
  },
  {
    id: "engagement",
    label: "Training effectiveness and engagement",
    prompt: "How engaging was the hazard training flow?",
  },
  {
    id: "guidance",
    label: "System guidance and support",
    prompt: "How helpful was iSafeST guidance during the session?",
  },
  {
    id: "confidence",
    label: "Confidence and preparedness",
    prompt: "How prepared do you feel to apply these safety steps on site?",
  },
];

let onSubmitRef = null;
let shownForZone = new Set();

function getEls() {
  return {
    overlay: document.getElementById("postSessionSurveyOverlay"),
    title: document.getElementById("postSessionSurveyTitle"),
    summary: document.getElementById("postSessionSurveySummary"),
    form: document.getElementById("postSessionSurveyForm"),
    submitBtn: document.getElementById("postSessionSurveySubmitBtn"),
    skipBtn: document.getElementById("postSessionSurveySkipBtn"),
    googleFormBtn: document.getElementById("postSessionGoogleFormBtn"),
    hudGoogleFormBtn: document.getElementById("postTrainingGoogleFormBtn"),
  };
}

export function openPostTrainingGoogleForm(source = "hud") {
  window.open(POST_TRAINING_GOOGLE_FORM_URL, "_blank", "noopener,noreferrer");
  if (typeof onOpenExternalFormRef === "function") {
    onOpenExternalFormRef({ source, url: POST_TRAINING_GOOGLE_FORM_URL });
  }
}

function bindGoogleFormButtons() {
  const els = getEls();
  for (const btn of [els.googleFormBtn, els.hudGoogleFormBtn]) {
    if (!btn || btn.dataset.bound === "1") continue;
    btn.dataset.bound = "1";
    btn.addEventListener("click", (event) => {
      if (btn.tagName === "A") event.preventDefault();
      openPostTrainingGoogleForm(btn.id === "postTrainingGoogleFormBtn" ? "hud" : "post_session_overlay");
    });
  }
}

function renderForm() {
  const els = getEls();
  if (!els.form) return;
  els.form.innerHTML = "";
  for (const factor of SURVEY_FACTORS) {
    const fieldset = document.createElement("fieldset");
    fieldset.className = "post-session-survey__factor";
    const legend = document.createElement("legend");
    legend.textContent = factor.prompt;
    fieldset.appendChild(legend);
    const row = document.createElement("div");
    row.className = "post-session-survey__scale";
    for (let score = 1; score <= 5; score += 1) {
      const label = document.createElement("label");
      label.className = "post-session-survey__choice";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = `survey-${factor.id}`;
      input.value = String(score);
      input.required = true;
      label.appendChild(input);
      label.append(`${score}`);
      row.appendChild(label);
    }
    fieldset.appendChild(row);
    els.form.appendChild(fieldset);
  }
}

function bindSurveyEvents() {
  const els = getEls();
  if (!els.overlay || els.overlay.dataset.bound === "1") return;
  els.overlay.dataset.bound = "1";
  els.skipBtn?.addEventListener("click", () => closePostSessionSurvey());
  els.form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const payload = {
      submittedAt: new Date().toISOString(),
      factors: {},
    };
    for (const factor of SURVEY_FACTORS) {
      const selected = els.form.querySelector(`input[name="survey-${factor.id}"]:checked`);
      payload.factors[factor.id] = selected ? Number(selected.value) : null;
    }
    try {
      const existing = JSON.parse(window.localStorage.getItem(SURVEY_STORAGE_KEY) || "[]");
      const list = Array.isArray(existing) ? existing : [];
      list.push(payload);
      window.localStorage.setItem(SURVEY_STORAGE_KEY, JSON.stringify(list.slice(-20)));
    } catch {
      /* ignore */
    }
    if (typeof onSubmitRef === "function") onSubmitRef(payload);
    closePostSessionSurvey();
  });
}

export function initPostSessionSurvey({ onSubmit, onOpenExternalForm } = {}) {
  onSubmitRef = typeof onSubmit === "function" ? onSubmit : null;
  onOpenExternalFormRef = typeof onOpenExternalForm === "function" ? onOpenExternalForm : null;
  bindSurveyEvents();
  bindGoogleFormButtons();
  renderForm();
}

export function closePostSessionSurvey() {
  const els = getEls();
  if (els.overlay) {
    els.overlay.hidden = true;
    els.overlay.setAttribute("aria-hidden", "true");
  }
}

export function openPostSessionSurvey({ zoneName = "Site safety training", hazardSummary = null } = {}) {
  bindSurveyEvents();
  renderForm();
  const els = getEls();
  if (!els.overlay) return;
  if (els.title) els.title.textContent = "Post-session training survey";
  if (els.summary) {
    const total = Number(hazardSummary?.totalCount || 0);
    const resolved = Number(hazardSummary?.clearedCount || 0);
    els.summary.textContent = total > 0
      ? `You completed ${resolved} of ${total} hazards in ${zoneName}. Please rate the session using the five paper-style factors below.`
      : `Please rate your ${zoneName} session using the five factors below.`;
  }
  els.overlay.hidden = false;
  els.overlay.setAttribute("aria-hidden", "false");
}

export function maybeOpenPostSessionSurvey(zone, hazardSummary) {
  if (!zone?.id || shownForZone.has(zone.id)) return false;
  const total = Number(hazardSummary?.totalCount || 0);
  const resolved = Number(hazardSummary?.clearedCount || 0);
  if (total <= 0 || resolved < total) return false;
  shownForZone.add(zone.id);
  openPostSessionSurvey({ zoneName: zone.name, hazardSummary });
  return true;
}

export function resetPostSessionSurveyState() {
  shownForZone = new Set();
}
