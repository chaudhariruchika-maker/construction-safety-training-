import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const host = document.getElementById("canvas-host");
const statusEl = document.getElementById("status");
const modelUrlInput = document.getElementById("modelUrl");
const loadUrlBtn = document.getElementById("loadUrlBtn");
const filePick = document.getElementById("filePick");

function setStatus(text) {
  statusEl.textContent = text;
}

function readModelUrlParam() {
  const raw = new URLSearchParams(window.location.search).get("MODEL_URL");
  if (!raw || !raw.trim()) return null;
  try {
    return decodeURIComponent(raw.trim());
  } catch {
    return raw.trim();
  }
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a1a);

const camera = new THREE.PerspectiveCamera(50, 1, 0.01, 5000);
camera.position.set(4, 2.5, 6);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
host.appendChild(renderer.domElement);

const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.85);
scene.add(hemi);
const dir = new THREE.DirectionalLight(0xffffff, 1.1);
dir.position.set(6, 12, 8);
scene.add(dir);

const grid = new THREE.GridHelper(80, 80, 0x555555, 0x333333);
scene.add(grid);

const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enableDamping = true;
orbitControls.target.set(0, 1, 0);

let root = null;
let objectUrlToRevoke = null;

function disposeHierarchy(obj) {
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose?.();
      });
    }
  });
}

function clearModel() {
  if (root) {
    scene.remove(root);
    disposeHierarchy(root);
    root = null;
  }
  if (objectUrlToRevoke) {
    URL.revokeObjectURL(objectUrlToRevoke);
    objectUrlToRevoke = null;
  }
}

function frameObject(obj) {
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) {
    orbitControls.target.set(0, 0, 0);
    camera.position.set(4, 2.5, 6);
    orbitControls.update();
    return;
  }
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const dist =
    maxDim / (2 * Math.tan((camera.fov * Math.PI) / 360)) + maxDim * 0.35;
  orbitControls.target.copy(center);
  camera.position.copy(center.clone().add(new THREE.Vector3(dist, dist * 0.45, dist)));
  camera.near = Math.max(dist / 500, 0.001);
  camera.far = Math.max(dist * 50, 100);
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

const loader = new GLTFLoader();

function loadFromUrl(url, label) {
  clearModel();
  setStatus(`Loading ${label}…`);
  loader.load(
    url,
    (gltf) => {
      root = gltf.scene;
      scene.add(root);
      frameObject(root);
      setStatus(`Loaded: ${label}`);
    },
    undefined,
    (err) => {
      console.error(err);
      setStatus(`Error: ${err?.message ?? String(err)}`);
    }
  );
}

loadUrlBtn.addEventListener("click", () => {
  const u = modelUrlInput.value.trim();
  if (!u) {
    setStatus("Enter a URL or path first.");
    return;
  }
  loadFromUrl(u, u);
});

filePick.addEventListener("change", () => {
  const file = filePick.files?.[0];
  filePick.value = "";
  if (!file) return;
  clearModel();
  objectUrlToRevoke = URL.createObjectURL(file);
  loadFromUrl(objectUrlToRevoke, file.name);
});

const paramUrl = readModelUrlParam();
const defaultRel = "./model-light.glb";
if (paramUrl) {
  modelUrlInput.value = paramUrl;
  loadFromUrl(paramUrl, paramUrl);
} else {
  modelUrlInput.placeholder = defaultRel;
  modelUrlInput.value = defaultRel;
  loadFromUrl(defaultRel, defaultRel);
}

function tick() {
  requestAnimationFrame(tick);
  orbitControls.update();
  renderer.render(scene, camera);
}
tick();
