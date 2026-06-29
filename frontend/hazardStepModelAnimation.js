/**
 * Per-step 3D visuals applied directly on the hazard object as control steps complete.
 * Animates props (barriers, covers, patches, etc.) on the model and eases danger materials.
 */
import * as THREE from "three";
import { buildHazardVisualActionPlan } from "../src/oshaHazards.js";

/** @type {THREE.Scene | null} */
let sceneRef = null;

/** @type {Map<string, object>} */
const entryStates = new Map();

const STEP_ANIM_MS = 1100;
const PULSE_ANIM_MS = 900;

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function getEntryKey(entry) {
  return String(entry?.id || entry?.object?.uuid || "");
}

function getLocalHazardMetrics(object) {
  object.updateMatrixWorld(true);
  const worldBox = new THREE.Box3().setFromObject(object);
  if (worldBox.isEmpty()) return null;
  const center = worldBox.getCenter(new THREE.Vector3());
  const size = worldBox.getSize(new THREE.Vector3());
  object.worldToLocal(center);
  return {
    center,
    size: size.clone(),
    halfX: Math.max(size.x * 0.5, 0.12),
    halfY: Math.max(size.y * 0.5, 0.08),
    halfZ: Math.max(size.z * 0.5, 0.12),
  };
}

function captureDangerMaterials(object) {
  const saved = [];
  object.traverse((child) => {
    if (!child?.isMesh || !child.material) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    saved.push({
      mesh: child,
      materials: materials.map((material) => ({
        color: material.color?.getHex?.() ?? 0xffffff,
        emissive: material.emissive?.getHex?.() ?? 0x000000,
        emissiveIntensity: Number.isFinite(material.emissiveIntensity) ? material.emissiveIntensity : 1,
        opacity: Number.isFinite(material.opacity) ? material.opacity : 1,
        transparent: !!material.transparent,
      })),
    });
  });
  return saved;
}

function restoreDangerMaterials(saved = []) {
  for (const row of saved) {
    if (!row.mesh) continue;
    const materials = Array.isArray(row.mesh.material) ? row.mesh.material : [row.mesh.material];
    row.materials.forEach((snap, index) => {
      const material = materials[index];
      if (!material) return;
      if (material.color) material.color.setHex(snap.color);
      if (material.emissive) material.emissive.setHex(snap.emissive);
      if (Number.isFinite(material.emissiveIntensity)) material.emissiveIntensity = snap.emissiveIntensity;
      material.opacity = snap.opacity;
      material.transparent = snap.transparent;
      material.needsUpdate = true;
    });
  }
}

function applyHazardProgressMaterials(object, progress01, savedMaterials) {
  const t = Math.max(0, Math.min(1, progress01));
  for (const row of savedMaterials) {
    if (!row.mesh) continue;
    const materials = Array.isArray(row.mesh.material) ? row.mesh.material : [row.mesh.material];
    row.materials.forEach((snap, index) => {
      const material = materials[index];
      if (!material) return;
      if (material.emissive) {
        const danger = new THREE.Color(snap.emissive);
        const safe = new THREE.Color(0x052e16);
        material.emissive.copy(danger.clone().lerp(safe, t * 0.85));
        if (Number.isFinite(material.emissiveIntensity)) {
          material.emissiveIntensity = THREE.MathUtils.lerp(snap.emissiveIntensity, snap.emissiveIntensity * 0.15, t);
        }
      }
      if (material.color) {
        const base = new THREE.Color(snap.color);
        const calmer = base.clone().lerp(new THREE.Color(0xcbd5e1), t * 0.35);
        material.color.copy(calmer);
      }
      if (snap.transparent || t > 0.55) {
        material.transparent = true;
        material.opacity = THREE.MathUtils.lerp(snap.opacity, Math.min(snap.opacity, 0.82), t * 0.4);
      }
      material.needsUpdate = true;
    });
  }
}

function createStepPropMesh(kind, colorHex, metrics, stepIndex, totalSteps) {
  const color = new THREE.Color(colorHex || "#60a5fa");
  const accent = color.clone().offsetHSL(0, 0.04, -0.12);
  const group = new THREE.Group();
  group.name = `hazard_step_prop_${kind}`;

  const spread = Math.max(totalSteps, 1);
  const lane = (stepIndex - (spread - 1) * 0.5) / Math.max(spread, 2);
  const baseX = metrics.halfX * 0.22 * lane;
  const baseZ = metrics.halfZ * 0.12 * (stepIndex % 2 === 0 ? 1 : -1);
  const baseY = metrics.halfY * 0.15 + stepIndex * metrics.halfY * 0.18;

  if (kind === "barricade") {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(metrics.halfX * 1.35, 0.05, 0.06),
      new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.12 }),
    );
    bar.position.set(baseX, baseY, baseZ);
    group.add(bar);
    for (const side of [-1, 1]) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.06, 0.18, 14),
        new THREE.MeshStandardMaterial({ color: accent, roughness: 0.72 }),
      );
      cone.position.set(baseX + side * metrics.halfX * 0.42, baseY + 0.09, baseZ);
      group.add(cone);
    }
  } else if (kind === "isolate") {
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(metrics.halfX * 0.95, metrics.halfY * 0.55, metrics.halfZ * 0.42),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.38, metalness: 0.42 }),
    );
    cover.position.set(baseX, baseY + metrics.halfY * 0.12, baseZ);
    group.add(cover);
    const lock = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.018, 10, 18),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.55 }),
    );
    lock.rotation.y = Math.PI / 2;
    lock.position.set(baseX, baseY + metrics.halfY * 0.42, baseZ + metrics.halfZ * 0.18);
    group.add(lock);
  } else if (kind === "guard" || kind === "stabilize") {
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, metrics.halfY * 0.9, 0.035),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.48, metalness: 0.35 }),
      );
      post.position.set(baseX + side * metrics.halfX * 0.42, baseY + metrics.halfY * 0.35, baseZ);
      group.add(post);
    }
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(metrics.halfX * 0.95, 0.04, 0.03),
      new THREE.MeshStandardMaterial({ color: accent, roughness: 0.5, metalness: 0.2 }),
    );
    rail.position.set(baseX, baseY + metrics.halfY * 0.72, baseZ);
    group.add(rail);
  } else if (kind === "cleanup" || kind === "spill") {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(metrics.halfX * 0.55, metrics.halfX * 0.55, 0.03, 24),
      new THREE.MeshStandardMaterial({ color: accent, roughness: 0.9, transparent: true, opacity: 0.88 }),
    );
    pad.position.set(baseX, baseY, baseZ);
    group.add(pad);
    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.065, 0.11, 16),
      new THREE.MeshStandardMaterial({ color, roughness: 0.55 }),
    );
    bucket.position.set(baseX + metrics.halfX * 0.35, baseY + 0.055, baseZ);
    group.add(bucket);
  } else if (kind === "repair") {
    const patch = new THREE.Mesh(
      new THREE.BoxGeometry(metrics.halfX * 0.72, metrics.halfY * 0.22, metrics.halfZ * 0.28),
      new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.82, metalness: 0.08 }),
    );
    patch.position.set(baseX, baseY + metrics.halfY * 0.08, baseZ);
    group.add(patch);
    const tool = new THREE.Mesh(
      new THREE.TorusGeometry(0.05, 0.012, 10, 16),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.4 }),
    );
    tool.rotation.x = Math.PI / 2;
    tool.position.set(baseX + metrics.halfX * 0.28, baseY + metrics.halfY * 0.22, baseZ);
    group.add(tool);
  } else if (kind === "notify") {
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, metrics.halfY * 0.55, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55 }),
    );
    flag.position.set(baseX - metrics.halfX * 0.2, baseY + metrics.halfY * 0.22, baseZ);
    group.add(flag);
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.1, 0.01),
      new THREE.MeshStandardMaterial({ color, roughness: 0.6 }),
    );
    banner.position.set(baseX, baseY + metrics.halfY * 0.42, baseZ);
    group.add(banner);
  } else if (kind === "inspect") {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(metrics.halfX * 0.42, 0.018, 12, 28),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.85 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(baseX, baseY, baseZ);
    group.add(ring);
  } else {
    const badge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.035, 20),
      new THREE.MeshStandardMaterial({ color, roughness: 0.58 }),
    );
    badge.position.set(baseX, baseY, baseZ);
    group.add(badge);
  }

  group.position.set(metrics.center.x, metrics.center.y, metrics.center.z);
  group.userData.stepAnim = {
    startTime: performance.now(),
    duration: STEP_ANIM_MS,
    baseY: group.position.y,
    kind,
  };
  group.scale.setScalar(0.001);
  return group;
}

function createStepPulseRing(metrics) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.08, 0.11, 32),
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(metrics.center.x, metrics.center.y + metrics.halfY * 0.05, metrics.center.z);
  ring.userData.pulseAnim = {
    startTime: performance.now(),
    duration: PULSE_ANIM_MS,
    maxRadius: Math.max(metrics.halfX, metrics.halfZ) * 1.35,
  };
  ring.scale.setScalar(0.2);
  return ring;
}

function disposeObject3D(root) {
  if (!root) return;
  root.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => material.dispose?.());
    }
  });
  if (root.parent) root.parent.remove(root);
}

function ensureEntryState(entry) {
  const key = getEntryKey(entry);
  if (!key || !entry?.object) return null;
  let state = entryStates.get(key);
  if (!state) {
    state = {
      key,
      object: entry.object,
      root: null,
      stepMeshes: [],
      pulseMeshes: [],
      previewMesh: null,
      previewPulse: null,
      previewHover: false,
      savedMaterials: null,
      lastCompletedCount: 0,
      totalSteps: 0,
    };
    entryStates.set(key, state);
  }
  return state;
}

function ensureRootOnHazard(state, object) {
  if (state.root && state.root.parent === object) return state.root;
  if (state.root?.parent) state.root.parent.remove(state.root);
  const root = new THREE.Group();
  root.name = "hazard_step_on_model_root";
  object.add(root);
  state.root = root;
  return root;
}

function rebuildStepMeshes(state, entry, completedCount) {
  const object = entry.object;
  if (!object) return;
  const metrics = getLocalHazardMetrics(object);
  if (!metrics) return;

  const plan = buildHazardVisualActionPlan(entry.oshaRecord, entry.oshaRecord?.category);
  state.totalSteps = Math.max(plan.length, 1);

  if (!state.savedMaterials) {
    state.savedMaterials = captureDangerMaterials(object);
  }

  const root = ensureRootOnHazard(state, object);

  while (state.stepMeshes.length > completedCount) {
    const mesh = state.stepMeshes.pop();
    disposeObject3D(mesh);
  }

  while (state.stepMeshes.length < completedCount) {
    const stepIndex = state.stepMeshes.length;
    const item = plan[stepIndex];
    if (!item) break;
    const prop = createStepPropMesh(item.kind, item.color, metrics, stepIndex, completedCount);
    root.add(prop);
    state.stepMeshes.push(prop);
    const pulse = createStepPulseRing(metrics);
    root.add(pulse);
    state.pulseMeshes.push(pulse);
  }

  const progress = completedCount / state.totalSteps;
  applyHazardProgressMaterials(object, progress, state.savedMaterials);
}

export function initHazardStepModelAnimation(scene) {
  sceneRef = scene || null;
}

export function syncHazardStepModelVisuals(entry) {
  if (!entry?.object) return;
  if (entry.training?.resolved) {
    clearHazardStepModelVisuals(entry);
    return;
  }

  const completedCount = Array.isArray(entry.training?.selectedSteps)
    ? entry.training.selectedSteps.length
    : 0;
  if (completedCount <= 0) {
    clearHazardStepModelVisuals(entry);
    return;
  }

  const state = ensureEntryState(entry);
  if (!state) return;
  clearHazardStepPreview(entry);
  rebuildStepMeshes(state, entry, completedCount);
  state.lastCompletedCount = completedCount;
}

/** Show a live 3D preview for the step the learner is hovering or selecting. */
export function previewHazardStepAction(entry, stepLabel, { wrong = false, hover = false } = {}) {
  if (!entry?.object || entry.training?.resolved || !stepLabel) return;
  const state = ensureEntryState(entry);
  if (!state) return;

  clearHazardStepPreview(entry);
  const metrics = getLocalHazardMetrics(entry.object);
  if (!metrics) return;

  const category = entry.oshaRecord?.category || "general";
  const [item] = buildHazardVisualActionPlan([stepLabel], category);
  if (!item) return;

  const stepIndex = Array.isArray(entry.training?.selectedSteps) ? entry.training.selectedSteps.length : 0;
  const root = ensureRootOnHazard(state, entry.object);
  const color = wrong ? "#ef4444" : item.color;
  const prop = createStepPropMesh(item.kind, color, metrics, stepIndex, stepIndex + 1);
  root.add(prop);
  state.previewMesh = prop;
  state.previewHover = !!hover;

  if (!hover || wrong) {
    const pulse = createStepPulseRing(metrics);
    if (wrong && pulse.material) pulse.material.color.setHex(0xef4444);
    root.add(pulse);
    state.previewPulse = pulse;
  }

  if (!state.savedMaterials) {
    state.savedMaterials = captureDangerMaterials(entry.object);
  }
  const totalSteps = Math.max(
    buildHazardVisualActionPlan(entry.oshaRecord, category).length,
    stepIndex + 1,
  );
  const previewProgress = wrong
    ? stepIndex / totalSteps
    : (stepIndex + 0.55) / totalSteps;
  applyHazardProgressMaterials(entry.object, previewProgress, state.savedMaterials);
}

export function clearHazardStepPreview(entry, { hoverOnly = false } = {}) {
  const key = getEntryKey(entry);
  if (!key) return;
  const state = entryStates.get(key);
  if (!state) return;
  if (hoverOnly && !state.previewHover) return;

  if (state.previewMesh) {
    disposeObject3D(state.previewMesh);
    state.previewMesh = null;
  }
  if (state.previewPulse) {
    disposeObject3D(state.previewPulse);
    state.previewPulse = null;
  }
  state.previewHover = false;

  const completedCount = Array.isArray(entry?.training?.selectedSteps)
    ? entry.training.selectedSteps.length
    : 0;
  if (state.savedMaterials && entry?.object && completedCount > 0) {
    const totalSteps = Math.max(state.totalSteps, completedCount, 1);
    applyHazardProgressMaterials(entry.object, completedCount / totalSteps, state.savedMaterials);
  } else if (state.savedMaterials && entry?.object && completedCount === 0) {
    restoreDangerMaterials(state.savedMaterials);
  }
}

export function clearHazardStepModelVisuals(entry) {
  const key = getEntryKey(entry);
  if (!key) return;
  const state = entryStates.get(key);
  if (!state) return;

  if (state.previewMesh) disposeObject3D(state.previewMesh);
  if (state.previewPulse) disposeObject3D(state.previewPulse);
  state.previewMesh = null;
  state.previewPulse = null;
  state.previewHover = false;

  for (const mesh of state.stepMeshes) disposeObject3D(mesh);
  for (const mesh of state.pulseMeshes) disposeObject3D(mesh);
  state.stepMeshes = [];
  state.pulseMeshes = [];

  if (state.root?.parent) state.root.parent.remove(state.root);
  disposeObject3D(state.root);
  state.root = null;

  if (state.object && state.savedMaterials) {
    restoreDangerMaterials(state.savedMaterials);
  }
  state.savedMaterials = null;
  state.lastCompletedCount = 0;
  entryStates.delete(key);
}

export function updateHazardStepModelAnimations() {
  const now = performance.now();
  for (const state of entryStates.values()) {
    const previewMeshes = [];
    if (state.previewMesh) previewMeshes.push(state.previewMesh);
    if (state.previewPulse) previewMeshes.push(state.previewPulse);
    const allMeshes = [...state.stepMeshes, ...state.pulseMeshes, ...previewMeshes];
    for (const mesh of allMeshes) {
      if (mesh.userData.stepAnim) {
        const anim = mesh.userData.stepAnim;
        const t = Math.min(1, (now - anim.startTime) / anim.duration);
        const eased = easeOutBack(t);
        mesh.scale.setScalar(Math.max(0.001, eased));
        mesh.position.y = anim.baseY + Math.sin(t * Math.PI) * 0.06;
        if (anim.kind === "inspect") {
          mesh.rotation.y += 0.04;
        }
      }
      if (mesh.userData.pulseAnim) {
        const anim = mesh.userData.pulseAnim;
        const t = Math.min(1, (now - anim.startTime) / anim.duration);
        const eased = easeOutCubic(t);
        const scale = THREE.MathUtils.lerp(0.25, anim.maxRadius, eased);
        mesh.scale.set(scale, scale, scale);
        if (mesh.material) mesh.material.opacity = 0.9 * (1 - eased);
        if (t >= 1 && mesh.parent) {
          mesh.parent.remove(mesh);
          disposeObject3D(mesh);
        }
      }
    }
    state.pulseMeshes = state.pulseMeshes.filter((mesh) => mesh.parent);
    if (state.previewPulse && !state.previewPulse.parent) {
      state.previewPulse = null;
    }
  }
}
