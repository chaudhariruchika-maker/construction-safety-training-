import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

function disposeHierarchy(root) {
  root?.traverse((child) => {
    child.geometry?.dispose?.();
    const mat = child.material;
    const mats = Array.isArray(mat) ? mat : (mat ? [mat] : []);
    for (const item of mats) {
      item?.map?.dispose?.();
      item?.dispose?.();
    }
  });
}

function frameObject(camera, controls, obj) {
  const box = new THREE.Box3().setFromObject(obj, true);
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const dist = maxDim / (2 * Math.tan((camera.fov * Math.PI) / 360)) + maxDim * 0.42;
  controls.target.copy(center);
  camera.position.copy(center.clone().add(new THREE.Vector3(dist * 0.92, dist * 0.5, dist)));
  camera.near = Math.max(dist / 800, 0.02);
  camera.far = Math.max(dist * 80, 500);
  camera.updateProjectionMatrix();
  controls.update();
}

export function createViewerCore({ host, setStatus }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0f1419);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 5000);
  camera.position.set(6, 4, 8);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = false;
  host.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.target.set(0, 1.2, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x32404d, 0.95));
  const dir = new THREE.DirectionalLight(0xffffff, 1.1);
  dir.position.set(8, 14, 10);
  scene.add(dir);
  scene.add(new THREE.GridHelper(100, 100, 0x38506a, 0x22303d));

  const loader = new GLTFLoader();
  let buildingRoot = null;

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  async function loadModel(url) {
    setStatus(`Loading model: ${url}`);
    if (buildingRoot) {
      scene.remove(buildingRoot);
      disposeHierarchy(buildingRoot);
      buildingRoot = null;
    }
    const gltf = await loader.loadAsync(url);
    const root = gltf.scene || gltf.scenes?.[0];
    if (!root) throw new Error("Empty GLB scene");
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = false;
      obj.receiveShadow = false;
      obj.frustumCulled = true;
    });
    buildingRoot = root;
    scene.add(root);
    frameObject(camera, controls, root);
    setStatus("Model loaded. Advanced systems are still sleeping.");
    return root;
  }

  function renderFrame() {
    controls.update();
    renderer.render(scene, camera);
  }

  function getBuildingRoot() {
    return buildingRoot;
  }

  window.addEventListener("resize", resize);
  resize();

  return {
    camera,
    controls,
    getBuildingRoot,
    loadModel,
    renderFrame,
    renderer,
    scene,
    setStatus,
  };
}
