import * as THREE from "three";

/** @type {THREE.Scene | null} */
let sceneRef = null;
/** @type {THREE.Raycaster | null} */
let raycaster = null;
/** @type {THREE.Camera | null} */
let cameraRef = null;
/** @type {HTMLElement | null} */
let canvasRef = null;

let getZoneIdRef = () => "";
let setStatusRef = () => {};
let onCompleteRef = null;

const state = {
  root: null,
  carrying: null,
  tasks: new Map(),
};

function createPlankMesh() {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.08, 0.32),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.82, metalness: 0.05 }),
  );
  mesh.position.y = 0.04;
  mesh.name = "physical-mitigation-plank";
  return mesh;
}

function createConeMesh() {
  const mesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.42, 16),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55, metalness: 0.08 }),
  );
  mesh.position.y = 0.21;
  mesh.name = "physical-mitigation-cone";
  return mesh;
}

function createTargetRing(color = 0x22c55e) {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.05, 10, 24),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.05;
  return ring;
}

export function initPhysicalMitigation({
  scene,
  camera,
  canvas,
  getZoneId,
  setStatus,
  onComplete,
} = {}) {
  sceneRef = scene || null;
  cameraRef = camera || null;
  canvasRef = canvas || null;
  raycaster = new THREE.Raycaster();
  getZoneIdRef = typeof getZoneId === "function" ? getZoneId : getZoneIdRef;
  setStatusRef = typeof setStatus === "function" ? setStatus : setStatusRef;
  onCompleteRef = typeof onComplete === "function" ? onComplete : null;
  if (!state.root && sceneRef) {
    state.root = new THREE.Group();
    state.root.name = "physical-mitigation-root";
    sceneRef.add(state.root);
  }
}

export function setupPhysicalMitigationTasks(anchors = []) {
  if (!state.root) return;
  disposePhysicalMitigationTasks();
  for (const anchor of anchors) {
    if (!anchor?.manifestId || !anchor?.position) continue;
    const taskGroup = new THREE.Group();
    taskGroup.position.copy(anchor.position);
    taskGroup.userData.manifestId = anchor.manifestId;
    taskGroup.userData.label = anchor.label || anchor.manifestId;

    if (anchor.manifestId === "exterior-scaffold-platform") {
      const pile = createPlankMesh();
      pile.position.set(-1.1, 0, 0.4);
      pile.userData.pickupType = "plank";
      pile.userData.pickupLabel = "Scaffold plank";
      taskGroup.add(pile);

      const target = createTargetRing(0x22c55e);
      target.position.set(0.35, 0, -0.15);
      target.userData.placeType = "plank";
      taskGroup.add(target);
    } else if (anchor.manifestId === "exterior-spill-route") {
      const cone = createConeMesh();
      cone.position.set(-0.9, 0, 0.55);
      cone.userData.pickupType = "cone";
      cone.userData.pickupLabel = "Safety cone";
      taskGroup.add(cone);

      const spill = new THREE.Mesh(
        new THREE.CircleGeometry(0.55, 20),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, roughness: 0.9 }),
      );
      spill.rotation.x = -Math.PI / 2;
      spill.position.set(0.2, 0.02, 0);
      taskGroup.add(spill);

      const target = createTargetRing(0xf59e0b);
      target.position.set(0.2, 0, 0);
      target.userData.placeType = "cone";
      taskGroup.add(target);
    } else {
      continue;
    }

    state.root.add(taskGroup);
    state.tasks.set(anchor.manifestId, {
      group: taskGroup,
      completed: false,
      label: anchor.label || anchor.manifestId,
    });
  }
}

function getMouseNdc(event) {
  const rect = canvasRef.getBoundingClientRect();
  return new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
}

function completeTask(manifestId, label) {
  const task = state.tasks.get(manifestId);
  if (!task || task.completed) return;
  task.completed = true;
  task.group.visible = false;
  const msg = `${label} physically mitigated on site.`;
  setStatusRef(msg);
  if (typeof onCompleteRef === "function") {
    onCompleteRef(manifestId, getZoneIdRef());
  }
}

export function tryHandlePhysicalMitigationClick(event) {
  if (!state.root || !raycaster || !cameraRef || !canvasRef || state.tasks.size === 0) return false;
  const activeTasks = [...state.tasks.values()].some((task) => !task.completed);
  if (!activeTasks) return false;

  raycaster.setFromCamera(getMouseNdc(event), cameraRef);
  const pickables = [];
  state.root.traverse((node) => {
    if (node.userData?.pickupType || node.userData?.placeType) pickables.push(node);
  });
  const hits = raycaster.intersectObjects(pickables, false);
  if (hits.length === 0) return false;
  const hit = hits[0].object;
  const taskGroup = hit.parent;
  const manifestId = taskGroup?.userData?.manifestId;
  const task = manifestId ? state.tasks.get(manifestId) : null;
  if (!task || task.completed) return false;

  if (!state.carrying && hit.userData?.pickupType) {
    state.carrying = {
      type: hit.userData.pickupType,
      manifestId,
      label: hit.userData.pickupLabel || hit.userData.pickupType,
    };
    hit.visible = false;
    setStatusRef(`Carrying ${state.carrying.label}. Click the highlighted ring to place it.`);
    return true;
  }

  if (state.carrying && hit.userData?.placeType === state.carrying.type && state.carrying.manifestId === manifestId) {
    state.carrying = null;
    completeTask(manifestId, task.label);
    return true;
  }

  setStatusRef("That is not the correct placement point for the item you are carrying.");
  return true;
}

export function disposePhysicalMitigationTasks() {
  if (!state.root) return;
  while (state.root.children.length > 0) {
    const child = state.root.children[0];
    state.root.remove(child);
    child.traverse((node) => {
      node.geometry?.dispose?.();
      const mat = node.material;
      if (Array.isArray(mat)) mat.forEach((entry) => entry?.dispose?.());
      else mat?.dispose?.();
    });
  }
  state.tasks.clear();
  state.carrying = null;
}

export function getPhysicalMitigationHint(manifestId) {
  if (manifestId === "exterior-scaffold-platform") {
    return "Pick up the plank pile, then place it on the green ring to close the scaffold platform gap.";
  }
  if (manifestId === "exterior-spill-route") {
    return "Pick up the safety cone, then place it on the spill route ring to barricade the wet area.";
  }
  return "";
}
