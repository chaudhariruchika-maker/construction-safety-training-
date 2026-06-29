import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";

const gltfLoader = new GLTFLoader();
const fbxLoader = new FBXLoader();
const objLoader = new OBJLoader();

const DEFAULT_SCALE = 0.4;
const DEFAULT_MAX = 1.8;

function getExt(url) {
  const w = String(url).split("?")[0];
  return w.slice(w.lastIndexOf(".")).toLowerCase();
}

function cloneLoadedRoot(asset) {
  if (!asset) return null;
  return asset.clone(true);
}

function optimizeProp(root, scale = DEFAULT_SCALE) {
  if (!root) return;
  root.traverse((obj) => {
    if (!obj?.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = false;
    obj.frustumCulled = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((mat) => {
      if (!mat || !mat.isMaterial) return;
      mat.side = THREE.FrontSide;
      mat.needsUpdate = true;
    });
  });
  root.scale.multiplyScalar(scale);
}

function fitPropMaxSize(root, maxSize = DEFAULT_MAX) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root, true);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  const largest = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(largest) || largest <= 1e-6 || largest <= maxSize) return;
  root.scale.multiplyScalar(maxSize / largest);
}

function normalizeBasePivot(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root, true);
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  root.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
  root.updateMatrixWorld(true);
}

async function loadByAbsoluteUrl(absUrl) {
  const ext = getExt(absUrl);
  if (ext === ".glb" || ext === ".gltf") {
    const gltf = await gltfLoader.loadAsync(absUrl);
    return gltf?.scene || gltf?.scenes?.[0] || null;
  }
  if (ext === ".fbx") {
    return fbxLoader.loadAsync(absUrl);
  }
  if (ext === ".obj") {
    return objLoader.loadAsync(absUrl);
  }
  return null;
}

async function loadEntryCandidates(propsBase, candidates) {
  for (const rel of candidates || []) {
    const url = `${propsBase}${rel.replace(/^\/+/, "")}`;
    try {
      const root = await loadByAbsoluteUrl(url);
      if (root) return { root, url };
    } catch {
      /* try next */
    }
  }
  return null;
}

export async function fetchPropsCatalog() {
  const res = await fetch("/config/props-catalog.json");
  if (!res.ok) throw new Error(`props-catalog: ${res.status}`);
  return res.json();
}

export async function buildHazardPropCacheFromCatalog(options = {}) {
  const catalog = await fetchPropsCatalog();
  const propsBase = options.propsBase ?? "/props/";
  const scale = Number.isFinite(options.scale) ? options.scale : DEFAULT_SCALE;
  const maxSize = Number.isFinite(options.maxSize) ? options.maxSize : DEFAULT_MAX;

  const cache = new Map();
  const loaded = [];
  const failed = [];

  const results = await Promise.all(
    (catalog.entries || []).map(async (entry) => {
      const res = await loadEntryCandidates(propsBase, entry.candidates);
      return { entry, res };
    }),
  );

  for (const { entry, res } of results) {
    if (res?.root) {
      optimizeProp(res.root, scale);
      fitPropMaxSize(res.root, maxSize);
      normalizeBasePivot(res.root);
      cache.set(entry.id, res.root);
      loaded.push({ id: entry.id, url: res.url });
    } else {
      failed.push(entry.id);
    }
  }

  console.info("[g-model hazards] prop cache", { loaded: loaded.length, failed, samples: loaded.slice(0, 6) });
  return { cache, loaded, failed, catalog };
}

export function getHazardPropInstance(cache, id) {
  const base = cache?.get(id);
  if (!base) return null;
  return cloneLoadedRoot(base);
}
