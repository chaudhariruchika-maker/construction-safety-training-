import { resolveOshaHazardRecord } from "../oshaHazards.js";

const RULES_URL = "/config/hazard-rules.json";
let hazardRulesCache = null;
let hazardRulesPromise = null;

function cloneJsonSafe(value) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return null;
  }
}

function normalizeOptionId(option, fallback = "") {
  return option?.id || fallback || "";
}

function firstCorrectOptionId(options = []) {
  const match = options.find((option) => option?.isCorrect);
  return normalizeOptionId(match);
}

function normalizeEntrySubtype(entry) {
  return entry?.subtype
    || entry?.object?.userData?.hazardLogic?.subtype
    || entry?.oshaRecord?.id
    || "room_hazard";
}

function normalizeEntryCategory(entry, record) {
  return entry?.category
    || entry?.object?.userData?.hazardLogic?.category
    || record?.category
    || "general";
}

export async function loadGroundTruthHazardRules(url = RULES_URL) {
  if (hazardRulesCache) return hazardRulesCache;
  if (!hazardRulesPromise) {
    hazardRulesPromise = fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Failed to load hazard rules: HTTP ${response.status}`);
        }
        return response.json();
      })
      .then((json) => {
        hazardRulesCache = json;
        return json;
      })
      .finally(() => {
        hazardRulesPromise = null;
      });
  }
  return hazardRulesPromise;
}

export function buildGroundTruthBundle(entry, hazardRules = null) {
  const record = resolveOshaHazardRecord({
    subtype: normalizeEntrySubtype(entry),
    category: normalizeEntryCategory(entry, entry?.oshaRecord),
    title: entry?.title || entry?.listLabel || entry?.briefing?.title,
    listLabel: entry?.listLabel,
    zoneName: entry?.zoneName,
    object3d: entry?.object || null,
  });
  const subtype = normalizeEntrySubtype(entry);
  const category = normalizeEntryCategory(entry, record);
  const rulesCategoryList = Array.isArray(hazardRules?.allowed_subtypes?.[category])
    ? hazardRules.allowed_subtypes[category].slice()
    : [];
  const identifyQuestion = record.identifyQuestion || {};
  const riskQuestion = record.riskQuestion || {};
  const controlQuestion = record.controlQuestion || {};
  const correctSteps = Array.isArray(record.correctSteps) ? record.correctSteps.slice() : [];
  const firstActionId = firstCorrectOptionId(controlQuestion.firstActionOptions);
  const orderedStepIds = controlQuestion.fullSequenceOptions
    ? controlQuestion.fullSequenceOptions
      .filter((option) => option?.isCorrect)
      .sort((a, b) => {
        const ai = correctSteps.indexOf(a.label);
        const bi = correctSteps.indexOf(b.label);
        return ai - bi;
      })
      .map((option) => normalizeOptionId(option))
    : [];

  return {
    hazard_id: entry?.id || "",
    zone_id: entry?.zoneId || "",
    subtype,
    category,
    scene_label: entry?.listLabel || record.title,
    osha_record: {
      id: record.id,
      title: record.title,
      category: record.category,
      severity: record.severity,
      type: record.type,
      description: record.description,
      riskDescription: record.riskDescription,
      oshaReason: record.oshaReason,
      correctSteps: cloneJsonSafe(record.correctSteps || []),
      identifyQuestion: cloneJsonSafe(identifyQuestion),
      riskQuestion: cloneJsonSafe(riskQuestion),
      controlQuestion: cloneJsonSafe(controlQuestion),
      dialogue: cloneJsonSafe(record.dialogue || {}),
      learningMessage: record.learningMessage || "",
      wrongActionFeedback: record.wrongActionFeedback || "",
    },
    correct_identify: {
      category_option_id: firstCorrectOptionId(identifyQuestion.options),
      risk_option_id: firstCorrectOptionId(riskQuestion.options),
    },
    correct_control: {
      first_action_id: firstActionId,
      ordered_step_ids: orderedStepIds,
    },
    allowed_subtypes: rulesCategoryList,
    osha_reference: record.oshaReferenceLabel || "",
    resource_link: record.resourceLink || "",
    hierarchy_of_controls_note:
      "Eliminate or isolate before PPE. PPE-only answers without source control are penalized.",
  };
}
