/**
 * Visual quality profiles for the construction site viewer.
 * Default: fast mode with improved lighting (no shadow maps).
 * Realistic toggle: selective shadows + tone mapping + fog.
 */
import * as THREE from "three";

let rendererRef = null;
let sceneRef = null;
let dirLightRef = null;
let hemiLightRef = null;
let groundRef = null;
let gridRef = null;
let getLoadedModelRef = () => null;
let getModelBoundsRef = () => null;
let enabled = false;
let statusCallback = () => {};
let shadowsForcedOff = false;

/** Fast default — no shadow maps; bright, clean interior lighting. */
const PERF = {
  pixelRatioCap: 1.0,
  shadows: false,
  shadowMapSize: 0,
  toneMapping: THREE.ACESFilmicToneMapping,
  exposure: 1.18,
  hemiIntensity: 1.08,
  dirIntensity: 1.32,
  fog: null,
};

/** On-demand quality — only player/props cast; floors receive. Much cheaper than full-scene shadows. */
const REALISTIC = {
  pixelRatioCap: 1.35,
  shadows: true,
  shadowMapSize: 1024,
  toneMapping: THREE.ACESFilmicToneMapping,
  exposure: 1.08,
  hemiIntensity: 0.62,
  dirIntensity: 1.35,
  fillIntensity: 0.42,
  fog: { color: 0xc5d0de, near: 35, far: 160 },
};

let fillLightRef = null;
const shadowCasterRoots = new Set();

function activeProfile() {
  return enabled ? REALISTIC : PERF;
}

function shadowsActive() {
  return !shadowsForcedOff && !!activeProfile().shadows;
}

function isLikelyFloorMesh(mesh) {
  let names = (mesh.name || "").toLowerCase();
  let parent = mesh.parent;
  for (let i = 0; i < 4 && parent; i += 1, parent = parent.parent) {
    names += ` ${(parent.name || "").toLowerCase()}`;
  }
  return /floor|slab|deck|ifcslab|ground|pavement|landing|ifcfloor/.test(names);
}

export function initRealisticRendering({
  renderer,
  scene,
  dirLight,
  hemiLight,
  ground,
  grid,
  getLoadedModel,
  getModelBounds,
  initialEnabled = false,
  forceDisableShadows = false,
  onStatus,
} = {}) {
  shadowsForcedOff = !!forceDisableShadows;
  rendererRef = renderer;
  sceneRef = scene;
  dirLightRef = dirLight;
  hemiLightRef = hemiLight;
  groundRef = ground;
  gridRef = grid;
  getLoadedModelRef = typeof getLoadedModel === "function" ? getLoadedModel : () => null;
  getModelBoundsRef = typeof getModelBounds === "function" ? getModelBounds : () => null;
  statusCallback = typeof onStatus === "function" ? onStatus : () => {};

  if (!fillLightRef && sceneRef && dirLightRef) {
    fillLightRef = new THREE.DirectionalLight(0xbfd7ff, REALISTIC.fillIntensity);
    fillLightRef.position.set(-6, 8, -10);
    fillLightRef.name = "realisticFillLight";
    sceneRef.add(fillLightRef);
  }

  setRealisticRenderEnabled(initialEnabled, { silent: true });
}

export function isRealisticRenderEnabled() {
  return enabled;
}

export function toggleRealisticRender() {
  setRealisticRenderEnabled(!enabled);
  return enabled;
}

/** Mark dynamic objects (player, hazard props) as shadow casters when realistic mode is on. */
export function registerShadowCaster(root) {
  if (!root) return;
  shadowCasterRoots.add(root);
  applyShadowCasterToRoot(root, shadowsActive());
}

function applyShadowCasterToRoot(root, on) {
  if (!root) return;
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = on;
  });
}

function refreshAllShadowCasters() {
  shadowCasterRoots.forEach((root) => applyShadowCasterToRoot(root, shadowsActive()));
}

function configureShadowLight(light, bounds, mapSize) {
  if (!light || !mapSize) return;
  light.castShadow = true;
  light.shadow.mapSize.set(mapSize, mapSize);
  light.shadow.bias = -0.00025;
  light.shadow.normalBias = 0.025;
  const cam = light.shadow.camera;
  cam.near = 0.4;
  cam.far = 140;
  const center = bounds?.getCenter(new THREE.Vector3()) || new THREE.Vector3();
  const size = bounds?.getSize(new THREE.Vector3()) || new THREE.Vector3(40, 20, 40);
  const span = Math.max(size.x, size.z, 24) * 0.75 + 12;
  cam.left = -span;
  cam.right = span;
  cam.top = span;
  cam.bottom = -span;
  cam.updateProjectionMatrix();
  light.target.position.copy(center);
  if (light.target.parent !== sceneRef) sceneRef?.add(light.target);
  light.position.set(center.x + span * 0.45, center.y + size.y + 18, center.z + span * 0.35);
}

function applyBuildingShadowReceivers(model, receiveOn) {
  if (!model) return;
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = false;
    node.receiveShadow = false;
  });
  if (!receiveOn) return;
  if (groundRef) groundRef.receiveShadow = true;
  model.traverse((node) => {
    if (!node.isMesh) return;
    if (isLikelyFloorMesh(node)) node.receiveShadow = true;
  });
}

function applyProfile(profile) {
  if (!rendererRef) return;

  const useShadows = !shadowsForcedOff && !!profile.shadows;

  rendererRef.setPixelRatio(Math.min(window.devicePixelRatio, profile.pixelRatioCap));
  rendererRef.shadowMap.enabled = useShadows;
  rendererRef.shadowMap.type = THREE.PCFSoftShadowMap;
  rendererRef.toneMapping = profile.toneMapping;
  rendererRef.toneMappingExposure = profile.exposure;
  rendererRef.outputColorSpace = THREE.SRGBColorSpace;

  if (hemiLightRef) hemiLightRef.intensity = profile.hemiIntensity;
  if (dirLightRef) {
    dirLightRef.intensity = profile.dirIntensity;
    dirLightRef.castShadow = useShadows;
  }
  if (fillLightRef) {
    fillLightRef.intensity = enabled ? REALISTIC.fillIntensity : 0;
    fillLightRef.visible = enabled;
  }
  if (groundRef) {
    groundRef.receiveShadow = useShadows;
    groundRef.castShadow = false;
  }
  if (gridRef) gridRef.visible = !enabled;

  if (sceneRef) {
    if (profile.fog) {
      sceneRef.fog = new THREE.Fog(profile.fog.color, profile.fog.near, profile.fog.far);
    } else {
      sceneRef.fog = null;
    }
  }

  const model = getLoadedModelRef();
  const bounds = getModelBoundsRef?.() || null;
  applyBuildingShadowReceivers(model, useShadows);
  if (useShadows && dirLightRef && bounds && !bounds.isEmpty()) {
    configureShadowLight(dirLightRef, bounds, profile.shadowMapSize || 1024);
  }
  refreshAllShadowCasters();
}

export function setRealisticRenderEnabled(next, { silent = false } = {}) {
  enabled = !!next;
  applyProfile(enabled ? REALISTIC : PERF);
  if (!silent) {
    statusCallback(
      enabled
        ? "Realistic view ON — selective shadows and depth lighting (slower)."
        : "Fast mode ON — improved lighting without shadow maps.",
    );
  }
}

export function refreshRealisticRenderForModel(model, bounds) {
  if (!model) return;
  applyBuildingShadowReceivers(model, shadowsActive());
  if (shadowsActive() && dirLightRef && bounds && !bounds.isEmpty()) {
    configureShadowLight(dirLightRef, bounds, activeProfile().shadowMapSize || 1024);
  }
  refreshAllShadowCasters();
}

export function onRendererResize(width, height) {
  if (!rendererRef) return;
  rendererRef.setSize(width, height);
  const cap = activeProfile().pixelRatioCap;
  rendererRef.setPixelRatio(Math.min(window.devicePixelRatio, cap));
}
