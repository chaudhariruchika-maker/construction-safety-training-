import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { computeMainHallZoneFromModel } from "./construction/roomRaycast.js";
import { buildHazardPropCacheFromCatalog } from "./construction/hazardPropLoader.js";
import { placeMainHallConstructionHazards } from "./construction/mainHallHazardPlacement.js";
import { attachRoomBoundaryDebug, detachRoomBoundaryDebug } from "./construction/roomBoundaryVisual.js";

const host = document.getElementById("canvas-host");
const statusEl = document.getElementById("status");
const modelUrlInput = document.getElementById("modelUrl");
const loadUrlBtn = document.getElementById("loadUrlBtn");
const filePick = document.getElementById("filePick");
const reloadHazardsBtn = document.getElementById("reloadHazardsBtn");
const toggleHazardVisibilityBtn = document.getElementById("toggleHazardVisibilityBtn");
const recomputeZoneBtn = document.getElementById("recomputeZoneBtn");
const placeHazardsBtn = document.getElementById("placeHazardsBtn");
const roomFracEl = document.getElementById("roomFrac");
const roomFracLabelEl = document.getElementById("roomFracLabel");
const showBoundaryEl = document.getElementById("showBoundary");
const autoHazardsEl = document.getElementById("autoHazards");

function setStatus(text) {
  statusEl.textContent = text;
}

function readModelUrlParam() {
  const raw = new URLSearchParams(window.location.search).get("MODEL_URL");
  if (!raw?.trim()) return null;
  try {
    return decodeURIComponent(raw.trim());
  } catch {
    return raw.trim();
  }
}

function readRoomFracParam() {
  const raw = new URLSearchParams(window.location.search).get("ROOM_FRAC");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? THREE.MathUtils.clamp(n, 0.05, 0.35) : null;
}

function readAutoHazardsParam() {
  const v = new URLSearchParams(window.location.search).get("AUTO_HAZARDS");
  if (!v) return null;
  return v === "1" || v.toLowerCase() === "true";
}

function syncRoomFracLabel() {
  if (!roomFracLabelEl || !roomFracEl) return;
  roomFracLabelEl.textContent = Number(roomFracEl.value).toFixed(3);
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x121518);

const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 5000);
camera.position.set(5, 3.5, 7);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);

const hemi = new THREE.HemisphereLight(0xffffff, 0x394858, 0.82);
scene.add(hemi);
const dir = new THREE.DirectionalLight(0xffffff, 1.05);
dir.position.set(8, 16, 10);
dir.castShadow = true;
dir.shadow.mapSize.setScalar(2048);
scene.add(dir);

const grid = new THREE.GridHelper(100, 100, 0x446088, 0x283242);
scene.add(grid);

const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enableDamping = true;
orbitControls.target.set(0, 1.2, 0);

let buildingRoot = null;
let hazardCachePromise = null;
let hazardZone = null;
let hazardRayCtx = null;

function disposeHierarchy(obj) {
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (m?.map) m.map.dispose();
        m.dispose?.();
      });
    }
  });
}

function clearHazardDecor() {
  const hz = scene.getObjectByName("construction_site_hazard_props");
  if (hz?.parent) hz.parent.remove(hz);
  const ceil = scene.getObjectByName("construction_ceiling_damage_root");
  if (ceil?.parent) ceil.parent.remove(ceil);
}

function clearBuilding() {
  clearHazardDecor();
  detachRoomBoundaryDebug(scene);

  if (buildingRoot) {
    scene.remove(buildingRoot);
    disposeHierarchy(buildingRoot);
    buildingRoot = null;
  }
  hazardZone = null;
  hazardRayCtx = null;
}

let objectUrlToRevoke = null;

function frameObject(obj) {
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) {
    orbitControls.target.set(0, 1, 0);
    camera.position.set(5, 3.5, 7);
    orbitControls.update();
    return;
  }
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const dist = maxDim / (2 * Math.tan((camera.fov * Math.PI) / 360)) + maxDim * 0.4;
  orbitControls.target.copy(center);
  camera.position.copy(center.clone().add(new THREE.Vector3(dist * 0.85, dist * 0.45, dist)));
  camera.near = Math.max(dist / 800, 0.02);
  camera.far = Math.max(dist * 80, 500);
  camera.updateProjectionMatrix();
  orbitControls.update();
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener("resize", resize);
resize();

async function ensureHazardCache() {
  if (!hazardCachePromise) {
    hazardCachePromise = buildHazardPropCacheFromCatalog({ scale: 0.35, maxSize: 1.7 }).then((r) => r.cache);
  }
  return hazardCachePromise;
}

function recomputeRoomZone() {
  if (!buildingRoot) {
    setStatus("Load a GLB first.");
    return false;
  }
  const fracRaw = roomFracEl ? Number(roomFracEl.value) : 0.11;
  const fractionInset = Number.isFinite(fracRaw) ? THREE.MathUtils.clamp(fracRaw, 0.04, 0.38) : 0.11;

  const derived = computeMainHallZoneFromModel(buildingRoot, {
    fractionInset,
    wallInset: 0.52,
    floorCeilingGrid: 7
  });
  if (!derived?.zone) {
    setStatus("Could not derive zone from model bounds.");
    return false;
  }

  hazardZone = derived.zone;
  hazardRayCtx = derived.rayCtx;

  detachRoomBoundaryDebug(scene);
  const show = showBoundaryEl ? showBoundaryEl.checked : true;
  if (show) attachRoomBoundaryDebug(scene, hazardZone, true);

  setStatus(
    `Room zone ready (floorY≈${hazardZone.floorY.toFixed(2)}, ceiling≈${hazardZone.ceilingY.toFixed(
      2
    )}). ${show ? "Boundary visible." : "Boundary hidden."} Click Place hazards when aligned.`
  );
  return true;
}

async function placeOrReloadHazards() {
  if (!buildingRoot) {
    setStatus("Load a GLB first.");
    return;
  }
  if (!hazardZone || !hazardRayCtx) {
    if (!recomputeRoomZone()) return;
  }
  const cache = await ensureHazardCache();
  setStatus("Placing hazards (ray-snapped to slab / walls)…");
  await placeMainHallConstructionHazards(scene, renderer, hazardZone, cache, {
    rayCtx: hazardRayCtx,
    visible: true,
    ceilingDamage: true
  });
  setStatus(
    `Hazards placed in fitted zone. Floor≈${hazardZone.floorY.toFixed(2)} · ceiling≈${hazardZone.ceilingY.toFixed(2)}.`
  );
}

roomFracEl?.addEventListener("input", () => {
  syncRoomFracLabel();
});

showBoundaryEl?.addEventListener("change", () => {
  if (!hazardZone) return;
  if (showBoundaryEl.checked) attachRoomBoundaryDebug(scene, hazardZone, true);
  else detachRoomBoundaryDebug(scene);
});

recomputeZoneBtn?.addEventListener("click", () => {
  clearHazardDecor();
  recomputeRoomZone();
});

placeHazardsBtn?.addEventListener("click", () => {
  void placeOrReloadHazards();
});

const loader = new GLTFLoader();

async function loadFromUrl(url, label) {
  clearBuilding();
  setStatus(`Loading ${label}…`);
  try {
    const gltf = await loader.loadAsync(url);
    buildingRoot = gltf.scene || gltf.scenes?.[0];
    if (!buildingRoot) throw new Error("Empty GLTF scene");
    buildingRoot.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    scene.add(buildingRoot);
    frameObject(buildingRoot);

    recomputeRoomZone();
    const zoneMsg = statusEl.textContent;

    const auto =
      (autoHazardsEl && autoHazardsEl.checked) || readAutoHazardsParam() === true;
    if (auto) {
      await placeOrReloadHazards();
    } else {
      setStatus(`Loaded ${label}. ${zoneMsg}`);
    }
  } catch (err) {
    console.error(err);
    setStatus(`Error: ${err?.message ?? String(err)}`);
  }
}

loadUrlBtn.addEventListener("click", () => {
  const u = modelUrlInput.value.trim();
  if (!u) {
    setStatus("Enter MODEL_URL first.");
    return;
  }
  void loadFromUrl(u, u);
});

filePick.addEventListener("change", () => {
  const file = filePick.files?.[0];
  filePick.value = "";
  if (!file) return;
  clearBuilding();
  if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
  objectUrlToRevoke = URL.createObjectURL(file);
  void loadFromUrl(objectUrlToRevoke, file.name);
});

reloadHazardsBtn.addEventListener("click", () => {
  void placeOrReloadHazards();
});

toggleHazardVisibilityBtn.addEventListener("click", () => {
  const g = scene.getObjectByName("construction_site_hazard_props");
  const c = scene.getObjectByName("construction_ceiling_damage_root");
  if (g) g.visible = !g.visible;
  if (c) c.visible = !c.visible;
  setStatus(`Hazard group visible: ${g?.visible ?? "n/a"}, ceiling decor: ${c?.visible ?? "n/a"}`);
});

const paramUrl = readModelUrlParam();
const fracParam = readRoomFracParam();
if (fracParam !== null && roomFracEl) {
  roomFracEl.value = String(fracParam);
}
syncRoomFracLabel();

const autoParam = readAutoHazardsParam();
if (autoParam === true && autoHazardsEl) {
  autoHazardsEl.checked = true;
}

const defaultRel = "./model-light.glb";
if (paramUrl) {
  modelUrlInput.value = paramUrl;
  void loadFromUrl(paramUrl, paramUrl);
} else {
  modelUrlInput.value = defaultRel;
  void loadFromUrl(defaultRel, defaultRel);
}

function tick() {
  requestAnimationFrame(tick);
  orbitControls.update();
  renderer.render(scene, camera);
}
tick();
