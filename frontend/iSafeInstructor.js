import * as THREE from "three";

/** @type {THREE.Scene | null} */
let sceneRef = null;
let loaderRef = null;
let getPlayerPositionRef = () => new THREE.Vector3();
let getPlayerYawRef = () => 0;

const instructorState = {
  root: null,
  visible: false,
  speaking: false,
  pulseTime: 0,
  targetPosition: new THREE.Vector3(),
  lookTarget: new THREE.Vector3(),
  mixer: null,
  actions: {},
  loadPromise: null,
};

const INSTRUCTOR_GLB = "/props/construction_worker_in_training.glb";
/** Keep coach/voice logic active but do not render the 3D instructor in the scene. */
const SHOW_INSTRUCTOR_FIGURE = false;

function createBadge(label, fill = "#0284c7", text = "#f8fafc") {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = fill;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 48, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = text;
    ctx.font = "bold 24px Segoe UI, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 128, 34);
  }
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.35, 0.34, 1);
  return sprite;
}

function pickActionNames(clips = []) {
  const names = clips.map((clip) => clip.name.toLowerCase());
  const talk = names.find((name) => /talk|speak|gesture|point|wave/.test(name));
  const walk = names.find((name) => /walk|run|move/.test(name));
  const idle = names.find((name) => /idle|stand|breath/.test(name));
  return {
    talk: talk || names[0] || "",
    walk: walk || names[0] || "",
    idle: idle || names[0] || "",
  };
}

function setAction(pose = "idle") {
  const { actions } = instructorState;
  const wanted = pose === "speak" ? "talk" : pose === "walk" ? "walk" : "idle";
  for (const [key, action] of Object.entries(actions)) {
    if (!action) continue;
    const active = key === wanted;
    action.setEffectiveWeight(active ? 1 : 0);
    action.setEffectiveTimeScale(active ? (pose === "speak" ? 1.1 : 1) : 1);
    if (active && !action.isRunning()) action.play();
  }
}

async function loadInstructorModel() {
  if (!loaderRef || !sceneRef) return null;
  if (instructorState.root) return instructorState.root;
  if (!instructorState.loadPromise) {
    instructorState.loadPromise = new Promise((resolve, reject) => {
      loaderRef.load(
        INSTRUCTOR_GLB,
        (gltf) => resolve(gltf),
        undefined,
        reject,
      );
    });
  }
  try {
    const gltf = await instructorState.loadPromise;
    const model = gltf.scene || gltf.scenes?.[0] || new THREE.Group();
    model.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    model.scale.setScalar(0.95);
    model.position.y = 0;
    const box = new THREE.Box3().setFromObject(model);
    if (!box.isEmpty()) model.position.y -= box.min.y;

    const root = new THREE.Group();
    root.name = "isafe_instructor";
    root.add(model);
    const badge = createBadge("iSafeST");
    badge.position.set(0, 2.05, 0);
    root.add(badge);

    if (gltf.animations?.length) {
      instructorState.mixer = new THREE.AnimationMixer(model);
      const picks = pickActionNames(gltf.animations);
      for (const clip of gltf.animations) {
        const key = Object.entries(picks).find(([, name]) => name === clip.name.toLowerCase())?.[0] || clip.name;
        instructorState.actions[key] = instructorState.mixer.clipAction(clip);
      }
      setAction("idle");
    }

    root.visible = false;
    sceneRef.add(root);
    instructorState.root = root;
    return root;
  } catch (error) {
    console.warn("[G-Model] iSafeST GLB instructor failed:", error);
    return null;
  }
}

function positionNearPlayer() {
  const root = instructorState.root;
  if (!root) return;
  const playerPos = getPlayerPositionRef();
  const yaw = getPlayerYawRef();
  const offset = new THREE.Vector3(Math.sin(yaw + 0.85) * 1.35, 0, Math.cos(yaw + 0.85) * 1.35);
  instructorState.targetPosition.copy(playerPos).add(offset);
  instructorState.targetPosition.y = Math.max(playerPos.y, instructorState.targetPosition.y);
  instructorState.lookTarget.copy(playerPos);
  instructorState.lookTarget.y += 1.35;
}

export function initISafeInstructor({
  scene,
  loader,
  getPlayerPosition,
  getPlayerYaw,
} = {}) {
  sceneRef = scene || null;
  loaderRef = loader || null;
  getPlayerPositionRef = typeof getPlayerPosition === "function" ? getPlayerPosition : getPlayerPositionRef;
  getPlayerYawRef = typeof getPlayerYaw === "function" ? getPlayerYaw : getPlayerYawRef;
  void loadInstructorModel();
}

export function setISafeInstructorVisible(visible) {
  instructorState.visible = !!visible;
  void loadInstructorModel().then((root) => {
    if (!root) return;
    if (instructorState.visible) {
      positionNearPlayer();
      root.position.copy(instructorState.targetPosition);
      root.visible = SHOW_INSTRUCTOR_FIGURE;
      setAction("idle");
    } else {
      root.visible = false;
      instructorState.speaking = false;
    }
  });
}

export function setISafeInstructorSpeaking(speaking) {
  instructorState.speaking = !!speaking;
  if (instructorState.speaking && !instructorState.visible) {
    setISafeInstructorVisible(true);
  }
  setAction(instructorState.speaking ? "speak" : "idle");
}

export function updateISafeInstructor(delta = 0.016) {
  const root = instructorState.root;
  if (!root || !instructorState.visible) return;
  instructorState.pulseTime += delta;
  positionNearPlayer();
  if (SHOW_INSTRUCTOR_FIGURE) {
    root.position.lerp(instructorState.targetPosition, Math.min(1, delta * 4.5));
    const dx = instructorState.lookTarget.x - root.position.x;
    const dz = instructorState.lookTarget.z - root.position.z;
    if ((dx * dx) + (dz * dz) > 1e-5) {
      root.rotation.y = Math.atan2(dx, dz);
    }
    root.visible = true;
  } else {
    root.visible = false;
  }
  if (instructorState.mixer) instructorState.mixer.update(delta);
  setAction(instructorState.speaking ? "speak" : "idle");
}

export function disposeISafeInstructor() {
  if (instructorState.root?.parent) {
    instructorState.root.parent.remove(instructorState.root);
  }
  instructorState.root = null;
  instructorState.mixer = null;
  instructorState.actions = {};
  instructorState.visible = false;
  instructorState.speaking = false;
  instructorState.loadPromise = null;
}
