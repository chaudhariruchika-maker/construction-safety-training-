import * as THREE from "three";

const DEFAULT_RULES_URL = "/config/hazard-rules.json";

const DEFAULT_RULE = {
  category: "general",
  label: "Room hazard",
  count_mode: "single",
  group_radius_m: 0,
  default_severity: "medium",
  repair_needed: false,
  immediate_danger: false,
};

function pointFromHint(hint = {}) {
  return new THREE.Vector3(
    Number.isFinite(hint.x) ? hint.x : 0,
    Number.isFinite(hint.y) ? hint.y : 0,
    Number.isFinite(hint.z) ? hint.z : 0,
  );
}

function clampSeverity(value, rules) {
  const rank = rules?.severity_rank || {};
  return Object.prototype.hasOwnProperty.call(rank, value) ? value : DEFAULT_RULE.default_severity;
}

function resolveRule(subtype, rules) {
  const entry = rules?.subtype_rules?.[subtype];
  return entry ? { ...DEFAULT_RULE, ...entry } : { ...DEFAULT_RULE };
}

function chooseRepresentative(items) {
  if (!items.length) return null;
  return items.reduce((best, current) => {
    const bestConfidence = Number(best.confidence) || 0;
    const currentConfidence = Number(current.confidence) || 0;
    return currentConfidence > bestConfidence ? current : best;
  }, items[0]);
}

export async function loadHazardRules(url = DEFAULT_RULES_URL) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load hazard rules: HTTP ${response.status}`);
  }
  return response.json();
}

export function normalizeVlmHazards(vlmJson = {}, rules) {
  const hazards = Array.isArray(vlmJson?.hazards) ? vlmJson.hazards : [];
  return hazards.map((hazard, index) => {
    const subtype = typeof hazard?.subtype === "string" && hazard.subtype.trim()
      ? hazard.subtype.trim()
      : "room_hazard";
    const rule = resolveRule(subtype, rules);
    const position = hazard?.world_hint ? pointFromHint(hazard.world_hint) : null;
    return {
      source_index: index,
      category: hazard?.category || rule.category,
      subtype,
      label: hazard?.label || rule.label,
      description: hazard?.description || "",
      severity: clampSeverity(hazard?.severity || rule.default_severity, rules),
      confidence: Number.isFinite(hazard?.confidence) ? hazard.confidence : 0,
      count_mode: hazard?.count_mode || rule.count_mode,
      group_radius_m: Number.isFinite(hazard?.group_radius_m) ? hazard.group_radius_m : rule.group_radius_m,
      group_key: hazard?.group_key || subtype,
      location_text: hazard?.location_text || "",
      bbox_hint: hazard?.bbox_hint || null,
      world_hint: position,
      repair_needed: typeof hazard?.repair_needed === "boolean" ? hazard.repair_needed : rule.repair_needed,
      immediate_danger: typeof hazard?.immediate_danger === "boolean" ? hazard.immediate_danger : rule.immediate_danger,
      raw: hazard,
    };
  });
}

export function filterHazardsToRoom(normalizedHazards = [], roomBounds) {
  if (!roomBounds) return normalizedHazards.slice();
  return normalizedHazards.filter((hazard) => {
    if (!hazard.world_hint) return true;
    return roomBounds.containsPoint(hazard.world_hint);
  });
}

export function groupRoomHazards(normalizedHazards = [], rules) {
  const severityRank = rules?.severity_rank || {};
  const byKey = new Map();

  for (const hazard of normalizedHazards) {
    const bucketKey = `${hazard.category}:${hazard.group_key}`;
    if (!byKey.has(bucketKey)) byKey.set(bucketKey, []);
    const clusters = byKey.get(bucketKey);

    if (hazard.count_mode !== "cluster" || !hazard.world_hint || !(hazard.group_radius_m > 0)) {
      clusters.push({ items: [hazard], center: hazard.world_hint?.clone?.() || new THREE.Vector3() });
      continue;
    }

    let attached = false;
    for (const cluster of clusters) {
      if (cluster.center.distanceTo(hazard.world_hint) > hazard.group_radius_m) continue;
      cluster.items.push(hazard);
      const n = cluster.items.length;
      cluster.center.multiplyScalar((n - 1) / n).addScaledVector(hazard.world_hint, 1 / n);
      attached = true;
      break;
    }
    if (!attached) clusters.push({ items: [hazard], center: hazard.world_hint.clone() });
  }

  const grouped = [];
  for (const clusters of byKey.values()) {
    for (const cluster of clusters) {
      const representative = chooseRepresentative(cluster.items);
      if (!representative) continue;
      grouped.push({
        id: `${representative.subtype}-${representative.source_index}`,
        category: representative.category,
        subtype: representative.subtype,
        label: representative.count_mode === "cluster" && cluster.items.length > 1
          ? `${representative.label} (${cluster.items.length} items)`
          : representative.label,
        severity: cluster.items.reduce((best, item) => {
          const bestRank = severityRank[best] || 0;
          const itemRank = severityRank[item.severity] || 0;
          return itemRank > bestRank ? item.severity : best;
        }, representative.severity),
        confidence: Math.max(...cluster.items.map((item) => Number(item.confidence) || 0)),
        count: cluster.items.length,
        count_mode: representative.count_mode,
        location_text: representative.location_text,
        repair_needed: cluster.items.some((item) => item.repair_needed),
        immediate_danger: cluster.items.some((item) => item.immediate_danger),
        world_hint: cluster.center.clone(),
        items: cluster.items.slice(),
      });
    }
  }

  return grouped;
}

export function summarizeGroupedHazards(groupedHazards = []) {
  const summary = {
    total: groupedHazards.length,
    by_category: {},
    by_severity: {},
    immediate_danger: 0,
    repair_needed: 0,
  };

  for (const hazard of groupedHazards) {
    summary.by_category[hazard.category] = (summary.by_category[hazard.category] || 0) + 1;
    summary.by_severity[hazard.severity] = (summary.by_severity[hazard.severity] || 0) + 1;
    if (hazard.immediate_danger) summary.immediate_danger += 1;
    if (hazard.repair_needed) summary.repair_needed += 1;
  }

  return summary;
}

export async function processRoomVlmHazards({
  vlmJson,
  roomBounds,
  rulesUrl = DEFAULT_RULES_URL,
  rules = null,
} = {}) {
  const resolvedRules = rules || await loadHazardRules(rulesUrl);
  const normalized = normalizeVlmHazards(vlmJson, resolvedRules);
  const roomFiltered = filterHazardsToRoom(normalized, roomBounds);
  const grouped = groupRoomHazards(roomFiltered, resolvedRules);
  const summary = summarizeGroupedHazards(grouped);
  return {
    rules: resolvedRules,
    normalized,
    roomFiltered,
    grouped,
    summary,
  };
}
