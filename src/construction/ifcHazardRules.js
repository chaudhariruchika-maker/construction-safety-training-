export function deriveIfcSemanticHazards(semanticRoom) {
  if (!semanticRoom) return [];
  const hazards = [];

  const pushHazard = (element, config) => {
    if (!element?.mesh || !element?.center) return;
    hazards.push({
      category: config.category,
      subtype: config.subtype,
      label: config.label,
      object: element.mesh,
      objects: [element.mesh],
      count: 1,
      center: element.center.clone(),
      severity: config.severity || "medium",
      immediate_danger: !!config.immediate_danger,
      repair_needed: config.repair_needed !== false,
      semanticSource: "ifc",
    });
  };

  for (const element of semanticRoom.byRole.electrical) {
    if ((element.wallMounted || element.lowMounted) && element.inCirculationPath) {
      pushHazard(element, {
        category: "electrical",
        subtype: "open_distribution_panel",
        label: "IFC hazard - open electrical panel in work route",
        severity: "high",
        immediate_danger: true,
      });
      continue;
    }
    if (element.onFloor || element.elongated) {
      pushHazard(element, {
        category: "electrical",
        subtype: "improper_wiring",
        label: "IFC hazard - exposed wiring or cable route on floor",
        severity: "high",
        immediate_danger: true,
      });
    }
  }

  for (const element of semanticRoom.byRole.accessEquipment) {
    const text = String(element.text || "").toLowerCase();
    const drillingOnLadder = /drill/.test(text) && element.ladder;
    if (drillingOnLadder) {
      pushHazard(element, {
        category: "ladders",
        subtype: "one_hand_drilling_on_ladder",
        label: "IFC hazard - worker drilling from unstable ladder access",
        severity: "high",
        immediate_danger: true,
      });
      continue;
    }
    const subtype = element.ladder ? "ladder" : "scaffold";
    const label = element.ladder
      ? "IFC hazard - ladder access in active work area"
      : "IFC hazard - scaffold/work-at-height risk";
    pushHazard(element, {
      category: "fall",
      subtype,
      label,
      severity: "high",
      immediate_danger: true,
    });
  }

  for (const element of semanticRoom.byRole.openings) {
    if (!element.onFloor && !element.lowMounted) continue;
    pushHazard(element, {
      category: "fall",
      subtype: "floor_opening",
      label: "IFC hazard - floor opening or void exposure",
      severity: "critical",
      immediate_danger: true,
    });
  }

  for (const element of semanticRoom.byRole.structural) {
    const text = String(element.text || "").toLowerCase();
    const slabGap = /slab|deck|floor/.test(text) && /gap|crack|opening|void|missing|break|hollow/.test(text);
    if (slabGap) {
      pushHazard(element, {
        category: "structural",
        subtype: "slab_gap",
        label: "IFC hazard - slab gap or incomplete floor deck",
        severity: "high",
        immediate_danger: true,
      });
      continue;
    }
    if (element.overhead) {
      pushHazard(element, {
        category: "structural",
        subtype: "slab_crack",
        label: "IFC hazard - overhead slab or ceiling damage risk",
        severity: "medium",
      });
    } else if (element.wallMounted || /wall|plaster|damp|crack|lintel/.test(text)) {
      pushHazard(element, {
        category: "structural",
        subtype: /lintel/.test(text) ? "lintel_defect" : "wall_damage",
        label: /lintel/.test(text)
          ? "IFC hazard - lintel or opening defect risk"
          : "IFC hazard - wall damage or instability risk",
        severity: "medium",
      });
    }
  }

  for (const element of [...semanticRoom.byRole.materials, ...semanticRoom.byRole.tools]) {
    if (!element.onFloor || !element.inCirculationPath) continue;
    const subtype = element.tools ? "scattered_tools" : "material_clutter";
    const label = element.tools
      ? "IFC hazard - loose tools in circulation path"
      : "IFC hazard - stored material obstructing access";
    pushHazard(element, {
      category: "housekeeping",
      subtype,
      label,
      severity: "medium",
      immediate_danger: !!element.tools,
    });
  }

  for (const element of semanticRoom.byRole.moisture) {
    if (!element.onFloor && !element.lowMounted) continue;
    pushHazard(element, {
      category: "housekeeping",
      subtype: "floor_moisture",
      label: "IFC hazard - moisture or leak-related slip risk",
      severity: "medium",
      immediate_danger: true,
    });
  }

  for (const element of semanticRoom.byRole.general || []) {
    const text = String(element.text || "").toLowerCase();
    if (!/tripod|total station|survey|scanner/.test(text)) continue;
    if (!element.inCirculationPath && !element.onFloor) continue;
    pushHazard(element, {
      category: "struck-by",
      subtype: "survey_tripod_vehicle_zone",
      label: "IFC hazard - survey tripod in vehicle movement zone",
      severity: "high",
      immediate_danger: true,
    });
  }

  return hazards;
}
