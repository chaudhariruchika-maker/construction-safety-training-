import * as THREE from "three";

const HAZARD_RULES = [
  {
    subtype: "lintel_defect",
    category: "structural",
    label: "Structural defect - lintel over window",
    countMode: "single",
    clusterRadius: 0,
    pattern: /lintel/,
  },
  {
    subtype: "slab_crack",
    category: "structural",
    label: "Structural defect - slab / ceiling cracks",
    countMode: "cluster",
    clusterRadius: 1.85,
    pattern: /slab_crack|ceiling_crack|ceiling_stain|spalled_slab|void_patch|broken_lip/,
  },
  {
    subtype: "ceiling_damage",
    category: "structural",
    label: "Structural hazard — sagging beam / ceiling failure risk",
    countMode: "single",
    clusterRadius: 0,
    pattern: /ceiling_damage|sagging_beam|beam_sag|beam_failure/,
  },
  {
    subtype: "false_ceiling_damage",
    category: "structural",
    label: "Damage - false ceiling / fallen tiles",
    countMode: "single",
    clusterRadius: 0,
    pattern: /false_ceiling|ceiling_tile_fallen/,
  },
  {
    subtype: "wall_damage",
    category: "structural",
    label: "Structural defect - wall damage / cracking",
    countMode: "cluster",
    clusterRadius: 1.4,
    pattern: /wall_damage|exposed_brick|wall_crack|damp|plaster_damage/,
  },
  {
    subtype: "open_distribution_panel",
    category: "electrical",
    label: "Electrical hazard - open distribution panel",
    countMode: "single",
    clusterRadius: 0,
    pattern: /open_distribution_panel|distribution_panel|dp_housing|dp_door|panel_open|electrical_box|breaker_panel|switchboard|distribution board|db panel|electrical panel|ifcdistributionelement/,
  },
  {
    subtype: "improper_wiring",
    category: "electrical",
    label: "Electrical hazard - loose / improper wiring",
    countMode: "cluster",
    clusterRadius: 1.7,
    pattern: /improper_wiring|wire_drop|wire_chaos|floor_wire|wire_bundle|conduit_bundle|wire_loop|loose_wire|cable tray|cable_bundle|exposed cable|electrical conduit|wiring/,
  },
  {
    subtype: "cement_rubble_floor",
    category: "housekeeping",
    label: "Housekeeping hazard — random rubble / cement blocks",
    countMode: "cluster",
    clusterRadius: 1.55,
    pattern: /cement_rubble|door_cement|construction_rubble|brick_frag|bedroom_bag|procedural_rubble|rubble_scan|bag_clutter/,
  },
  {
    subtype: "carpentry_floor",
    category: "housekeeping",
    label: "Housekeeping hazard — wooden carpentry / screws",
    countMode: "cluster",
    clusterRadius: 1.35,
    pattern: /carpentry_floor|carpenters_workbench|wood_chip|bedroom.*saw|hammer_head|hammer_handle|scatter.*nail|loose_tool|fastener/,
  },
  {
    subtype: "rubble_cluster",
    category: "housekeeping",
    label: "Housekeeping hazard - rubble / broken material",
    countMode: "cluster",
    clusterRadius: 1.35,
    pattern: /rubble|debris|chunk|chip|broken_material/,
  },
  {
    subtype: "scattered_tools",
    category: "housekeeping",
    label: "Housekeeping hazard - scattered tools / fasteners",
    countMode: "cluster",
    clusterRadius: 1.15,
    pattern: /scattered_tools|hammer|wrench|screwdriver|drill|screw|fastener|loose_tool/,
  },
  {
    subtype: "spill",
    category: "housekeeping",
    label: "Slip hazard - spill / wet surface",
    countMode: "cluster",
    clusterRadius: 1.05,
    pattern: /oil_spill|paint_spill|spill|sheen/,
  },
  {
    subtype: "floor_moisture",
    category: "housekeeping",
    label: "Slip hazard - wet floor / moisture",
    countMode: "cluster",
    clusterRadius: 1.05,
    pattern: /floor_moisture|wet_floor|basin_puddle/,
  },
  {
    subtype: "floor_opening",
    category: "fall",
    label: "Fall hazard - floor opening",
    countMode: "single",
    clusterRadius: 0,
    pattern: /floor_opening|hole_rim|hole_chip|pit|shaft_opening|void opening|opening void|elevator opening|lift opening|floor void|service opening/,
  },
  {
    subtype: "ladder",
    category: "fall",
    label: "Fall hazard - ladder setup",
    countMode: "single",
    clusterRadius: 0,
    pattern: /ladder/,
  },
  {
    subtype: "scaffold",
    category: "fall",
    label: "Work-at-height hazard - scaffold",
    countMode: "single",
    clusterRadius: 0,
    pattern: /scaffold_frame|scaffold$/,
  },
  {
    subtype: "unsafe_scaffold_plank",
    category: "fall",
    label: "Work-at-height hazard - unsafe scaffold plank",
    countMode: "single",
    clusterRadius: 0,
    pattern: /scaffold_plank/,
  },
  {
    subtype: "rope_trip",
    category: "housekeeping",
    label: "Trip hazard - rope / cable on floor",
    countMode: "single",
    clusterRadius: 0,
    pattern: /rope_coil|rope_inner/,
  },
  {
    subtype: "material_clutter",
    category: "housekeeping",
    label: "Housekeeping hazard - scattered material storage",
    countMode: "cluster",
    clusterRadius: 1.15,
    pattern: /bucket_clutter|material_bag|traffic_cone_cluster|stacked bag|stored material|material stack|loose bucket|paint can/,
  },
];

const DEFAULT_RULE = {
  subtype: "room_hazard",
  category: "general",
  label: "Room hazard",
  countMode: "single",
  clusterRadius: 0,
};

function getObjectCenter(object) {
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) return null;
  return box.getCenter(new THREE.Vector3());
}

function getRuleFromObject(object) {
  const meta = object?.userData?.hazardLogic;
  if (meta?.ignoreInRoomCount) return null;
  if (meta?.subtype || meta?.label) {
    return {
      subtype: meta.subtype || DEFAULT_RULE.subtype,
      category: meta.category || DEFAULT_RULE.category,
      label: meta.label || DEFAULT_RULE.label,
      countMode: meta.countMode || DEFAULT_RULE.countMode,
      clusterRadius: Number.isFinite(meta.clusterRadius) ? meta.clusterRadius : DEFAULT_RULE.clusterRadius,
    };
  }

  const raw = [
    object?.name || "",
    object?.type || "",
    object?.parent?.name || "",
    object?.userData?.ifcType || "",
    object?.userData?.objectType || "",
    object?.userData?.tag || "",
  ].join(" ").toLowerCase();
  const matched = HAZARD_RULES.find((entry) => entry.pattern.test(raw));
  return matched || DEFAULT_RULE;
}

function pickRepresentative(objects) {
  if (!objects.length) return null;
  let best = objects[0];
  let bestScore = -Infinity;
  for (const object of objects) {
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) continue;
    const size = box.getSize(new THREE.Vector3());
    const score = size.x * size.y * size.z;
    if (score > bestScore) {
      best = object;
      bestScore = score;
    }
  }
  return best;
}

function makeClusterLabel(rule, count) {
  if (count <= 1) return rule.label;
  if (rule.countMode !== "cluster") return rule.label;
  return `${rule.label} (${count} items)`;
}

export function clusterObjectsForRoomHazardRegistration(objects = []) {
  const buckets = new Map();

  for (const object of objects) {
    if (!object?.isObject3D) continue;
    const center = getObjectCenter(object);
    if (!center) continue;
    const rule = getRuleFromObject(object);
    if (!rule) continue;

    const bucketKey = `${rule.category}:${rule.subtype}`;
    if (!buckets.has(bucketKey)) buckets.set(bucketKey, []);
    const clusters = buckets.get(bucketKey);

    if (rule.countMode !== "cluster" || rule.clusterRadius <= 0) {
      clusters.push({ rule, objects: [object], center });
      continue;
    }

    let attached = false;
    for (const cluster of clusters) {
      if (cluster.center.distanceTo(center) > rule.clusterRadius) continue;
      cluster.objects.push(object);
      const n = cluster.objects.length;
      cluster.center.multiplyScalar((n - 1) / n).addScaledVector(center, 1 / n);
      attached = true;
      break;
    }
    if (!attached) clusters.push({ rule, objects: [object], center });
  }

  const out = [];
  for (const clusters of buckets.values()) {
    for (const cluster of clusters) {
      const representative = pickRepresentative(cluster.objects);
      if (!representative) continue;
      out.push({
        category: cluster.rule.category,
        subtype: cluster.rule.subtype,
        label: makeClusterLabel(cluster.rule, cluster.objects.length),
        object: representative,
        objects: cluster.objects.slice(),
        count: cluster.objects.length,
        center: cluster.center.clone(),
      });
    }
  }

  out.sort((a, b) => a.center.y - b.center.y || a.center.x - b.center.x || a.center.z - b.center.z);
  return out;
}
