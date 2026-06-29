// Translucent ghost-marker layer that visualises proposals in the existing Three.js scene.
// Confirmed hazards are added back to the scene through the regular pipeline in app.js.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { absoluteAssetUrl } from "./api.js";

const GHOST_OPACITY = 0.55;
const GHOST_PLACEHOLDER_SIZE = new THREE.Vector3(0.6, 0.6, 0.6);
const GHOST_LINE_OPACITY = 0.95;
const GLB_LOADER = new GLTFLoader();
const GLB_CACHE = new Map();

function colorFromHex(hex, fallback = 0xec4899) {
  if (!hex) return fallback;
  if (typeof hex === "number") return hex;
  if (typeof hex !== "string") return fallback;
  const cleaned = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return fallback;
  return parseInt(cleaned, 16);
}

async function loadGlbCached(webPath) {
  const url = absoluteAssetUrl(webPath);
  if (!url) return null;
  if (GLB_CACHE.has(url)) {
    return GLB_CACHE.get(url).then((source) => source.clone(true));
  }
  const promise = new Promise((resolve, reject) => {
    GLB_LOADER.load(
      url,
      (gltf) => {
        const root = gltf.scene || gltf.scenes?.[0];
        if (!root) {
          reject(new Error(`GLB has no scene: ${url}`));
          return;
        }
        resolve(root);
      },
      undefined,
      (error) => reject(error)
    );
  });
  GLB_CACHE.set(url, promise);
  try {
    const source = await promise;
    return source.clone(true);
  } catch (error) {
    GLB_CACHE.delete(url);
    throw error;
  }
}

function makePlaceholderMesh(colorHex) {
  const color = colorFromHex(colorHex);
  const geom = new THREE.BoxGeometry(
    GHOST_PLACEHOLDER_SIZE.x,
    GHOST_PLACEHOLDER_SIZE.y,
    GHOST_PLACEHOLDER_SIZE.z
  );
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: GHOST_OPACITY,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(geom, mat);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geom),
    new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: GHOST_LINE_OPACITY
    })
  );
  mesh.add(edges);
  return mesh;
}

function applyGhostMaterials(root, colorHex) {
  const color = colorFromHex(colorHex);
  root.traverse((child) => {
    if (!child.isMesh) return;
    const ghostMat = new THREE.MeshStandardMaterial({
      color,
      transparent: true,
      opacity: GHOST_OPACITY,
      roughness: 0.9,
      metalness: 0,
      depthWrite: false
    });
    child.material = ghostMat;
  });
}

export class GhostMarkerLayer {
  constructor({ scene, parentGroup, hazardTypes }) {
    this.scene = scene;
    this.group = parentGroup || new THREE.Group();
    this.group.name = "ghost-marker-layer";
    if (!parentGroup) scene.add(this.group);
    this.hazardTypes = new Map((hazardTypes || []).map((entry) => [entry.id, entry]));
    this.markers = new Map(); // proposalId -> { mesh, proposal }
  }

  setHazardTypes(types) {
    this.hazardTypes = new Map((types || []).map((entry) => [entry.id, entry]));
  }

  hazardColor(proposal) {
    const entry = this.hazardTypes.get(proposal.hazard_type);
    return entry?.color || "#ec4899";
  }

  clear() {
    for (const [, record] of this.markers) {
      this._dispose(record.mesh);
    }
    this.markers.clear();
  }

  _dispose(mesh) {
    if (!mesh) return;
    mesh.parent?.remove(mesh);
    mesh.traverse((child) => {
      child.geometry?.dispose?.();
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose?.());
      else child.material?.dispose?.();
    });
  }

  remove(proposalId) {
    const record = this.markers.get(proposalId);
    if (!record) return;
    this._dispose(record.mesh);
    this.markers.delete(proposalId);
  }

  async upsert(proposal) {
    this.remove(proposal.id);
    const colorHex = this.hazardColor(proposal);

    let mesh = null;
    if (proposal.asset_path) {
      try {
        mesh = await loadGlbCached(proposal.asset_path);
        if (mesh) applyGhostMaterials(mesh, colorHex);
      } catch (error) {
        console.warn("Ghost asset load failed, using placeholder:", error);
        mesh = null;
      }
    }
    if (!mesh) {
      mesh = makePlaceholderMesh(colorHex);
    }

    const yOffset = proposal.surface === "ceiling" ? 0 : GHOST_PLACEHOLDER_SIZE.y * 0.5;
    mesh.position.set(
      proposal.position.x,
      proposal.position.y + (proposal.asset_path ? 0 : yOffset),
      proposal.position.z
    );
    if (proposal.rotation) mesh.rotation.y = proposal.rotation.y || 0;
    mesh.userData = { proposalId: proposal.id, proposal };
    this.group.add(mesh);
    this.markers.set(proposal.id, { mesh, proposal });
    return mesh;
  }

  pickFromRaycast(raycaster) {
    const meshes = [];
    for (const [, record] of this.markers) meshes.push(record.mesh);
    if (meshes.length === 0) return null;
    const hits = raycaster.intersectObjects(meshes, true);
    if (hits.length === 0) return null;
    const top = hits[0];
    let walker = top.object;
    while (walker && walker.userData && !walker.userData.proposalId) walker = walker.parent;
    if (!walker || !walker.userData?.proposalId) return null;
    return { proposalId: walker.userData.proposalId, proposal: walker.userData.proposal, point: top.point.clone() };
  }

  list() {
    return Array.from(this.markers.values()).map((record) => record.proposal);
  }

  setVisible(visible) {
    this.group.visible = !!visible;
  }
}
