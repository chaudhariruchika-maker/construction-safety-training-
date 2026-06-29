/**
 * Toilet room fixtures — content under CorrectedToiletRoomGroup.
 * Uses raycasts against collidableMeshes + saved zone bounds (no structural edits).
 * Layout: IFC window bboxes (when present) + ray “depth” openness along walls (proxy for openings);
 * not an external VLM/depth model. Reference: TOILET.png. Props: Toilet.glb + bathroom_basinsinkwash_basin.glb.
 */
import * as THREE from "three";

import { fetchToiletSceneHints } from "./api.js";

export const TOILET_GROUP_NAME = "CorrectedToiletRoomGroup";
/** Legacy name from older builds — always cleared alongside the corrected group */
export const LEGACY_TOILET_GROUP_NAME = "ToiletRoomRebuildGroup";

const WC_GLB_URL = "/props/Toilet.glb";
const BASIN_GLB_URL = "/props/bathroom_basinsinkwash_basin.glb";

const REFERENCE_IMAGE_PATH = "E:\\G-Model\\TOILET.png";

const ONE_FT_M = 0.3048;
const TWO_FT_M = 2 * ONE_FT_M;
const THREE_FT_M = 3 * ONE_FT_M;
const FOUR_FT_M = 4 * ONE_FT_M;

/** Extra scale after auto-fit (user request: larger fixtures). */
const PROP_SCALE_MULTIPLIER = 1.4;

/**
 * Extra world-Yaw on WC after “face room center”.
 * 0 = bowl toward room / tank on wall (matches TOILET reference); π/2 was flipping bowl into the wall.
 */
const WC_YAW_OFFSET_RAD = 0;

/** WC side shift along wall tangent from center (meters). 0 keeps exact center. */
const WC_SIDE_SHIFT_M = FOUR_FT_M;
/** Side direction on wall tangent: "left", "right", or "auto". */
const WC_SIDE_SHIFT_DIR = "left";

/** Rotate the water-leak stream + junction box around Y. π/2 = 90° (water flows along wall). */
const LEAK_YAW_OFFSET_RAD = Math.PI / 2;
/** Pull WC backward toward wall after snap (meters). */
const WC_BACKWARD_SHIFT_M = 0;
/** Signed shift along wall inward in XZ (perpendicular to tangent). + = into room, − = toward wall. */
const WC_INWARD_SHIFT_M = TWO_FT_M;
/** Leak pipe, junction box, streams, puddle, hazard AABB: extra along wall inward (+ = into room). */
const LEAK_INWARD_SHIFT_M = 2.6 * ONE_FT_M;

/** @type {THREE.Box3 | null} */
let toiletLeakZoneBox = null;
let lastLeakInside = false;

/** Debug: boundary box, wall normals, fixture bbox helpers */
let toiletHazardDebug = false;

export function getToiletLeakZoneBox() {
  return toiletLeakZoneBox;
}

export function toggleToiletHazardDebug() {
  toiletHazardDebug = !toiletHazardDebug;
  return toiletHazardDebug;
}

/** Alias for UI / window.toggleToiletDebug */
export function toggleToiletDebug() {
  return toggleToiletHazardDebug();
}

export function syncToiletRebuildDebugVisibility(scene, debugModeOn) {
  const vis = toiletHazardDebug || !!debugModeOn;
  for (const name of [TOILET_GROUP_NAME, LEGACY_TOILET_GROUP_NAME]) {
    const g = scene.getObjectByName(name);
    if (!g) continue;
    g.traverse((o) => {
      if (
        o.name === "ToiletBoundary_Debug"
        || o.name === "Toilet_Debug_WC_Box"
        || o.name === "Toilet_Debug_Basin_Box"
        || o.name === "Toilet_Debug_WallNormals"
        || o.name === "Toilet_Water_Leak_Hazard_Zone"
      ) {
        o.visible = vis;
      }
    });
  }
}

export function setToiletHazardDebug(on) {
  toiletHazardDebug = !!on;
  return toiletHazardDebug;
}

export function updateToiletLeakProximity(playerObject, setStatusFn) {
  if (!toiletLeakZoneBox || !playerObject || typeof setStatusFn !== "function") return;
  const p = playerObject.position;
  const inside =
    p.x >= toiletLeakZoneBox.min.x && p.x <= toiletLeakZoneBox.max.x
    && p.y >= toiletLeakZoneBox.min.y - 0.5 && p.y <= toiletLeakZoneBox.max.y + 1.5
    && p.z >= toiletLeakZoneBox.min.z && p.z <= toiletLeakZoneBox.max.z;
  if (inside && !lastLeakInside) {
    setStatusFn(
      "Hazard detected: water leakage and wet floor. Risk of slipping and electrical contact.",
    );
  }
  lastLeakInside = inside;
}

const MARKER_HELP = {
  leaking_pipe: {
    title: "Leaking pipe",
    summary: "Pressurised water escaping from failed joint or fitting.",
    actions: "Isolate water supply at stopcock. Barricade area. Repair or replace section. Verify electrical isolation nearby.",
  },
  wet_floor: {
    title: "Wet floor",
    summary: "Standing water and slippery film increase slip risk.",
    actions: "Barricade, divert traffic, absorb/drain water, dry surface before reopening.",
  },
  scattered_debris: {
    title: "Scattered debris",
    summary: "Trip hazards and obstruction for safe egress.",
    actions: "Remove debris, segregate waste, restore housekeeping before work continues.",
  },
  improper_housekeeping: {
    title: "Improper housekeeping",
    summary: "Tools and materials left in walkways.",
    actions: "Clear walkways, designated storage, daily tidy-up.",
  },
  wall_dampness: {
    title: "Wall dampness",
    summary: "Moisture ingress / staining — possible mould or finish damage.",
    actions: "Identify source, repair leak, ventilate/dry, inspect fixing suitability.",
  },
};

function disposeObject3D(root) {
  root.traverse((ch) => {
    ch.geometry?.dispose?.();
    const m = ch.material;
    if (Array.isArray(m)) m.forEach((x) => x.dispose?.());
    else m?.dispose?.();
  });
}

function removeGroupByName(scene, name) {
  const g = scene.getObjectByName(name);
  if (!g) return null;
  scene.remove(g);
  disposeObject3D(g);
  return g;
}

export function clearToiletRoomRebuild(scene, hazardsArray) {
  toiletLeakZoneBox = null;
  lastLeakInside = false;
  for (const name of [TOILET_GROUP_NAME, LEGACY_TOILET_GROUP_NAME]) {
    const g = removeGroupByName(scene, name);
    if (g) {
      // restore any IFC meshes we hid for the tile wall overlay
      const hidden = g.userData?.hiddenIfcMeshes;
      if (Array.isArray(hidden)) hidden.forEach(m => { m.visible = true; });
      if (Array.isArray(hazardsArray)) {
        const i = hazardsArray.indexOf(g);
        if (i >= 0) hazardsArray.splice(i, 1);
      }
    }
  }
}

/**
 * Removes toilet fixture groups and stray hazard meshes whose bounds center lies inside the toilet AABB.
 * Does not touch the building / IFC mesh.
 */
export function clearWrongToiletObjects(scene, hazardsArray, bounds, THREE) {
  clearToiletRoomRebuild(scene, hazardsArray);
  if (!bounds || !Array.isArray(hazardsArray) || !THREE) return;

  const pad = 0.02;

  function centerInsideToilet(obj) {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const c = box.getCenter(new THREE.Vector3());
    return (
      c.x >= bounds.min.x - pad && c.x <= bounds.max.x + pad
      && c.y >= bounds.min.y - 0.5 && c.y <= bounds.max.y + 0.5
      && c.z >= bounds.min.z - pad && c.z <= bounds.max.z + pad
    );
  }

  for (let i = hazardsArray.length - 1; i >= 0; i--) {
    const h = hazardsArray[i];
    if (!h || !h.isObject3D) continue;
    if (h.name === TOILET_GROUP_NAME || h.name === LEGACY_TOILET_GROUP_NAME) continue;
    if (!centerInsideToilet(h)) continue;
    if (h.parent) h.parent.remove(h);
    h.traverse((child) => {
      child.geometry?.dispose?.();
      const m = child.material;
      if (Array.isArray(m)) m.forEach((x) => x.dispose?.());
      else m?.dispose?.();
    });
    hazardsArray.splice(i, 1);
  }

}

/** Door leaves / frames intersecting the toilet zone (IFC names vary; global loader can miss some). */
function toiletDoorLikeMesh(mesh) {
  let o = mesh;
  let s = "";
  for (let i = 0; i < 10 && o; i++, o = o.parent) {
    s += ` ${String(o.name || "")}`;
    const ifcT = o.userData?.ifcType || o.userData?.objectType || o.userData?.type;
    if (ifcT) s += ` ${String(ifcT)}`;
  }
  const t = s.toLowerCase();
  if (t.includes("ifcdoor")) return true;
  if (t.includes("doorframe") || t.includes("door_frame") || t.includes("door casing")) return true;
  if (t.includes("doorleaf") || t.includes("door_leaf")) return true;
  if (/\bifc\w*door\w*\b/.test(t)) return true;
  if (/\bdoor\b/.test(t) && !t.includes("outdoor")) return true;
  return false;
}

function rayDownHit(x, z, floorYGuess, collidableMeshes, raycaster, rayDown, THREE) {
  raycaster.set(new THREE.Vector3(x, floorYGuess + 55, z), rayDown);
  raycaster.far = 120;
  const hits = raycaster.intersectObjects(collidableMeshes, true);
  for (const h of hits) {
    if (!h.face) return h.point.y;
    const nm = new THREE.Matrix3().getNormalMatrix(h.object.matrixWorld);
    const wn = h.face.normal.clone().applyMatrix3(nm).normalize();
    if (wn.y > 0.42) return h.point.y;
  }
  return null;
}

export function getRoomFloorY(bounds, collidableMeshes, raycaster, rayDown, THREE, floorGuess) {
  const cx = (bounds.min.x + bounds.max.x) / 2;
  const cz = (bounds.min.z + bounds.max.z) / 2;
  const sx = bounds.max.x - bounds.min.x;
  const sz = bounds.max.z - bounds.min.z;
  const ix = Math.min(sx * 0.22, 0.38);
  const iz = Math.min(sz * 0.22, 0.38);
  const pts = [
    [cx, cz],
    [bounds.min.x + ix, bounds.min.z + iz],
    [bounds.max.x - ix, bounds.min.z + iz],
    [bounds.min.x + ix, bounds.max.z - iz],
    [bounds.max.x - ix, bounds.max.z - iz],
  ];
  const ys = [];
  const base = typeof floorGuess === "number" ? floorGuess : bounds.min.y;
  for (const [x, z] of pts) {
    const y = rayDownHit(x, z, base, collidableMeshes, raycaster, rayDown, THREE);
    if (y !== null && y >= bounds.min.y - 1.2 && y <= bounds.max.y - 0.15) ys.push(y);
  }
  if (ys.length === 0) return base;
  const tall = bounds.max.y - bounds.min.y > 1.55;
  const hi = ys.filter((y) => y > bounds.min.y + 0.28);
  const pool = tall && hi.length ? hi : ys;
  return Math.max(...pool);
}

export function getRoomWallHits(bounds, floorY, collidableMeshes, raycaster, THREE) {
  const cx = (bounds.min.x + bounds.max.x) / 2;
  const cz = (bounds.min.z + bounds.max.z) / 2;
  const y = floorY + 1.05;
  const origin = new THREE.Vector3(cx, y, cz);
  const dirs = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 0, -1),
  ];
  const nm = new THREE.Matrix3();
  const walls = [];
  for (const dir of dirs) {
    raycaster.set(origin, dir);
    raycaster.far = 22;
    const hits = raycaster.intersectObjects(collidableMeshes, true);
    for (const h of hits) {
      if (!h.face) continue;
      nm.getNormalMatrix(h.object.matrixWorld);
      const worldN = h.face.normal.clone().applyMatrix3(nm).normalize();
      if (Math.abs(worldN.y) > 0.42) continue;
      const p = h.point;
      if (p.x < bounds.min.x - 0.45 || p.x > bounds.max.x + 0.45) continue;
      if (p.z < bounds.min.z - 0.45 || p.z > bounds.max.z + 0.45) continue;
      const toC = new THREE.Vector3(cx - p.x, 0, cz - p.z);
      if (toC.lengthSq() < 1e-8) continue;
      toC.normalize();
      let inward = worldN.clone();
      if (inward.dot(toC) < 0) inward.negate();
      walls.push({
        point: p.clone(),
        inward,
        distance: origin.distanceTo(p),
        dir: dir.clone(),
      });
      break;
    }
  }
  walls.sort((a, b) => b.distance - a.distance);
  return walls;
}

function clampToBoundsXZ(bounds, x, z, m) {
  return {
    x: THREE.MathUtils.clamp(x, bounds.min.x + m, bounds.max.x - m),
    z: THREE.MathUtils.clamp(z, bounds.min.z + m, bounds.max.z - m),
  };
}

/** Push root in XZ so world AABB stays inside zone (after rotation / wall snap). */
function clampFixtureAabbInsideBoundsXZ(root, bounds, margin, THREE) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  let dx = 0;
  let dz = 0;
  const minX = bounds.min.x + margin;
  const maxX = bounds.max.x - margin;
  const minZ = bounds.min.z + margin;
  const maxZ = bounds.max.z - margin;
  if (box.min.x < minX) dx += minX - box.min.x;
  if (box.max.x > maxX) dx -= box.max.x - maxX;
  if (box.min.z < minZ) dz += minZ - box.min.z;
  if (box.max.z > maxZ) dz -= box.max.z - maxZ;
  if (dx !== 0 || dz !== 0) {
    root.position.x += dx;
    root.position.z += dz;
    root.updateMatrixWorld(true);
  }
}

/**
 * Along wall tangent, which sign (+t / -t) lies toward the “solid” end (shorter ray to geometry)
 * vs the door/open side (longer or no hit)?
 */
function basinSlideSignTowardSolidWall(
  bp,
  wall,
  mountY,
  collidableMeshes,
  raycaster,
  THREE,
) {
  const inwardH = horizontalInward(wall, THREE);
  const t = wallTangentAlongFace(wall, THREE);
  const origin = new THREE.Vector3(bp.x, mountY, bp.z).add(inwardH.clone().multiplyScalar(0.22));
  const far = 4.5;
  function hitDist(sign) {
    const dir = t.clone().multiplyScalar(sign);
    if (dir.lengthSq() < 1e-8) return far + 1;
    dir.normalize();
    raycaster.set(origin, dir);
    raycaster.far = far;
    const hits = raycaster.intersectObjects(collidableMeshes, true);
    const h0 = hits[0];
    return h0 ? h0.distance : far + 1;
  }
  const dPlus = hitDist(1);
  const dMinus = hitDist(-1);
  if (dPlus < dMinus - 0.04) return 1;
  if (dMinus < dPlus - 0.04) return -1;
  return dPlus <= dMinus ? 1 : -1;
}

/** IFC / metadata windows whose bbox center lies in the toilet footprint (no external VLM). */
function collectWindowCentersFromIfc(bounds, allIfcObjects, THREE, pad = 0.12) {
  const out = [];
  if (!Array.isArray(allIfcObjects)) return out;
  const min = bounds.min.clone().add(new THREE.Vector3(-pad, -0.35, -pad));
  const max = bounds.max.clone().add(new THREE.Vector3(pad, 0.35, pad));
  const testBox = new THREE.Box3(min, max);
  for (const obj of allIfcObjects) {
    const t = `${obj.ifcType || ""} ${obj.objectType || ""} ${obj.name || ""}`.toUpperCase();
    if (!t.includes("WINDOW") && !t.includes("GLAZ")) continue;
    const bbox = obj.bbox;
    if (!bbox) continue;
    const c = bbox.getCenter(new THREE.Vector3());
    if (!testBox.containsPoint(c)) continue;
    out.push(c.clone());
  }
  return out;
}

function horizontalInward(wall, THREE) {
  const v = wall.inward.clone();
  v.y = 0;
  if (v.lengthSq() < 1e-8) return new THREE.Vector3(0, 0, 1);
  return v.normalize();
}

function wallTangentAlongFace(wall, THREE) {
  const inwardH = horizontalInward(wall, THREE);
  const tan = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), inwardH);
  if (tan.lengthSq() < 1e-8) return new THREE.Vector3(1, 0, 0);
  return tan.normalize();
}

/** Signed distance along inward from wall hit to point (XZ), |value| = depth from plane. */
function wallPlaneSignedDepth(wall, pt, THREE) {
  const inwardH = horizontalInward(wall, THREE);
  return inwardH.x * (pt.x - wall.point.x) + inwardH.z * (pt.z - wall.point.z);
}

/** Assign each window center to the wall whose plane it lies closest to (XZ). */
function countWindowsPerWall(walls, windowCenters, THREE) {
  const counts = walls.map(() => 0);
  for (const wc of windowCenters) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < walls.length; i++) {
      const d = Math.abs(wallPlaneSignedDepth(walls[i], wc, THREE));
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (bestD < 0.55) counts[best] += 1;
  }
  return counts;
}

/** “Depth” proxy: rays from inside room toward wall — long first hits indicate openings (windows). */
function opennessScoreForWall(wall, bounds, floorY, collidableMeshes, raycaster, THREE, samples = 13) {
  const inwardH = horizontalInward(wall, THREE);
  const tangent = wallTangentAlongFace(wall, THREE);
  const cx = (bounds.min.x + bounds.max.x) * 0.5;
  const cz = (bounds.min.z + bounds.max.z) * 0.5;
  const corners = [
    new THREE.Vector3(bounds.min.x, 0, bounds.min.z),
    new THREE.Vector3(bounds.min.x, 0, bounds.max.z),
    new THREE.Vector3(bounds.max.x, 0, bounds.min.z),
    new THREE.Vector3(bounds.max.x, 0, bounds.max.z),
  ];
  let minT = Infinity;
  let maxT = -Infinity;
  for (const c of corners) {
    const t = tangent.x * c.x + tangent.z * c.z;
    minT = Math.min(minT, t);
    maxT = Math.max(maxT, t);
  }
  const span = Math.max(0.35, maxT - minT - 0.36);
  const base = wall.point.clone().add(inwardH.clone().multiplyScalar(0.48));
  base.y = floorY + 1.08;
  const rayDir = inwardH.clone().multiplyScalar(-1);
  let longHits = 0;
  for (let i = 0; i < samples; i++) {
    const u = samples === 1 ? 0 : (i / (samples - 1) - 0.5) * span;
    const origin = base.clone().add(tangent.clone().multiplyScalar(u));
    raycaster.set(origin, rayDir);
    raycaster.far = 6;
    const hits = raycaster.intersectObjects(collidableMeshes, true);
    const h0 = hits[0];
    if (!h0) {
      longHits += 1;
      continue;
    }
    if (h0.distance > 0.92) longHits += 1;
  }
  return longHits / samples;
}

/**
 * Pick the wall that should hold WC + leak (prefer IFC windows, else ray “depth” openness).
 * Returns layout parameters in meters along wall tangent from wall.point (XZ origin).
 */
function resolveWindowWallLayout(walls, bounds, floorY, windowCenters, collidableMeshes, raycaster, THREE) {
  if (!walls || walls.length === 0) return null;
  const counts = countWindowsPerWall(walls, windowCenters, THREE);
  let bestIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < walls.length; i++) {
    const open = opennessScoreForWall(walls[i], bounds, floorY, collidableMeshes, raycaster, THREE);
    const score = counts[i] * 2.2 + open;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  const wcWall = walls[bestIdx];
  const inwardH = horizontalInward(wcWall, THREE);
  const tangent = wallTangentAlongFace(wcWall, THREE);

  const onWallTs = [];
  for (const c of windowCenters) {
    if (Math.abs(wallPlaneSignedDepth(wcWall, c, THREE)) > 0.52) continue;
    const t = tangent.x * (c.x - wcWall.point.x) + tangent.z * (c.z - wcWall.point.z);
    onWallTs.push(t);
  }
  onWallTs.sort((a, b) => a - b);

  let boxT = 0;
  let wcT = 0;
  if (onWallTs.length >= 2) {
    const t0 = onWallTs[0];
    const t1 = onWallTs[onWallTs.length - 1];
    boxT = (t0 + t1) * 0.5;
    wcT = t0 - 0.44;
  } else if (onWallTs.length === 1) {
    const t0 = onWallTs[0];
    boxT = t0 + 0.28;
    wcT = t0 - 0.48;
  } else {
    const corners = [
      new THREE.Vector3(bounds.min.x, 0, bounds.min.z),
      new THREE.Vector3(bounds.min.x, 0, bounds.max.z),
      new THREE.Vector3(bounds.max.x, 0, bounds.min.z),
      new THREE.Vector3(bounds.max.x, 0, bounds.max.z),
    ];
    let minT = Infinity;
    let maxT = -Infinity;
    for (const c of corners) {
      const t = tangent.x * c.x + tangent.z * c.z;
      minT = Math.min(minT, t);
      maxT = Math.max(maxT, t);
    }
    const span = Math.max(0.45, maxT - minT - 0.32);
    const openAlong = [];
    for (let i = 0; i < 9; i++) {
      const u = (i / 8 - 0.5) * span;
      openAlong.push({
        u,
        s: opennessAt(wcWall, bounds, floorY, u, tangent, inwardH, collidableMeshes, raycaster, THREE),
      });
    }
    openAlong.sort((a, b) => b.s - a.s);
    boxT = openAlong[0]?.u ?? 0;
    wcT = boxT - 0.48 * span - 0.12;
  }

  return { wcWall, inwardH, tangent, boxT, wcT };
}

function opennessAt(wall, bounds, floorY, u, tangent, inwardH, collidableMeshes, raycaster, THREE) {
  const base = wall.point.clone().add(inwardH.clone().multiplyScalar(0.48));
  base.y = floorY + 1.08;
  const origin = base.clone().add(tangent.clone().multiplyScalar(u));
  const rayDir = inwardH.clone().multiplyScalar(-1);
  raycaster.set(origin, rayDir);
  raycaster.far = 6;
  const hits = raycaster.intersectObjects(collidableMeshes, true);
  const h0 = hits[0];
  if (!h0) return 1;
  return Math.min(1, h0.distance / 2.5);
}

function wallCenterOffsetAlongTangent(wall, bounds, THREE) {
  const tangent = wallTangentAlongFace(wall, THREE);
  const corners = [
    new THREE.Vector3(bounds.min.x, 0, bounds.min.z),
    new THREE.Vector3(bounds.min.x, 0, bounds.max.z),
    new THREE.Vector3(bounds.max.x, 0, bounds.min.z),
    new THREE.Vector3(bounds.max.x, 0, bounds.max.z),
  ];
  let minT = Infinity;
  let maxT = -Infinity;
  for (const c of corners) {
    const t = tangent.x * c.x + tangent.z * c.z;
    minT = Math.min(minT, t);
    maxT = Math.max(maxT, t);
  }
  const wallCenterT = (minT + maxT) * 0.5;
  const wallPointT = tangent.x * wall.point.x + tangent.z * wall.point.z;
  return wallCenterT - wallPointT;
}

function resolveWcSideShiftMeters(sideDir, shiftMeters, wall, bounds, THREE) {
  const m = Math.max(0, Number(shiftMeters) || 0);
  if (m <= 1e-6) return 0;
  if (sideDir === "left") return -m;
  if (sideDir === "right") return m;

  // auto: choose direction with more usable tangent span inside room bounds
  const tangent = wallTangentAlongFace(wall, THREE);
  const corners = [
    new THREE.Vector3(bounds.min.x, 0, bounds.min.z),
    new THREE.Vector3(bounds.min.x, 0, bounds.max.z),
    new THREE.Vector3(bounds.max.x, 0, bounds.min.z),
    new THREE.Vector3(bounds.max.x, 0, bounds.max.z),
  ];
  let minT = Infinity;
  let maxT = -Infinity;
  for (const c of corners) {
    const t = tangent.x * c.x + tangent.z * c.z;
    minT = Math.min(minT, t);
    maxT = Math.max(maxT, t);
  }
  const centerT = tangent.x * wall.point.x + tangent.z * wall.point.z + wallCenterOffsetAlongTangent(wall, bounds, THREE);
  const roomOnPositiveSide = maxT - centerT;
  const roomOnNegativeSide = centerT - minT;
  return roomOnPositiveSide >= roomOnNegativeSide ? m : -m;
}

function computeLeakFrame(wall, floorY, roomH, leakT, THREE) {
  const inwardH = horizontalInward(wall, THREE);
  const tangent = wallTangentAlongFace(wall, THREE);
  const leakY = floorY + THREE.MathUtils.clamp(roomH * 0.5, 1.08, 1.4);
  const leakPt = wall.point.clone()
    .add(inwardH.clone().multiplyScalar(0.07 + LEAK_INWARD_SHIFT_M))
    .add(tangent.clone().multiplyScalar(leakT));
  leakPt.y = leakY;
  return { inwardH, tangent, leakY, leakPt };
}

function addCableSegment(parent, T, a, b, radius, hex) {
  const dir = new T.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-5) return;
  dir.normalize();
  const mid = new T.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const mat = new T.MeshStandardMaterial({
    color: hex,
    roughness: 0.5,
    metalness: 0.35,
    emissive: hex,
    emissiveIntensity: 0.22,
  });
  const cyl = new T.Mesh(new T.CylinderGeometry(radius, radius, len, 6), mat);
  cyl.position.copy(mid);
  cyl.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
  parent.add(cyl);
}

/** Thick cable stubs (Line1px is nearly invisible on many GPUs). */
function addExposedWiresToJunction(parent, T) {
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const r = 0.012;
  addCableSegment(parent, T, v(-0.07, 0.03, 0.052), v(0.05, -0.02, 0.09), r, 0xd22b2b);
  addCableSegment(parent, T, v(0.05, -0.02, 0.09), v(0.08, 0.05, 0.11), r, 0xd22b2b);
  addCableSegment(parent, T, v(0.03, -0.05, 0.048), v(-0.06, 0.04, 0.095), r, 0x2b4fd2);
  addCableSegment(parent, T, v(0.06, 0.05, 0.044), v(-0.04, -0.03, 0.1), r, 0xe8c547);
}

function addAnimatedWaterLeak(group, {
  wall,
  floorY,
  roomH,
  bounds,
  leakT,
  collidableMeshes,
  raycaster,
  rayDown,
  THREE: T,
}) {
  const { inwardH: _rawInwardH, tangent, leakY, leakPt } = computeLeakFrame(wall, floorY, roomH, leakT, T);
  const inwardH = LEAK_YAW_OFFSET_RAD !== 0
    ? _rawInwardH.clone().applyQuaternion(
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), LEAK_YAW_OFFSET_RAD),
      )
    : _rawInwardH;

  const copper = new T.MeshStandardMaterial({
    color: 0xb87333,
    roughness: 0.38,
    metalness: 0.62,
    emissive: 0x4a2810,
    emissiveIntensity: 0.18,
  });
  const pipeBottomY = floorY + 0.06;
  const pipeTopY = leakY - 0.07;
  const pipeH = Math.max(0.2, pipeTopY - pipeBottomY);
  const pipe = new T.Mesh(new T.CylinderGeometry(0.024, 0.028, pipeH, 14), copper);
  pipe.position.set(
    leakPt.x + inwardH.x * 0.032,
    pipeBottomY + pipeH * 0.5,
    leakPt.z + inwardH.z * 0.032,
  );
  pipe.name = "Toilet_Leak_CopperPipe";
  group.add(pipe);

  const greyMat = new T.MeshStandardMaterial({
    color: 0x5c6268,
    roughness: 0.5,
    metalness: 0.42,
    emissive: 0x2a2d33,
    emissiveIntensity: 0.15,
  });
  const jAsm = new T.Group();
  jAsm.position.copy(leakPt.clone().add(inwardH.clone().multiplyScalar(0.05)));
  jAsm.position.y = leakY;
  jAsm.quaternion.copy(quatYFaceForwardXZ(inwardH.x, inwardH.z, T));
  const jOuter = new T.Mesh(new T.BoxGeometry(0.2, 0.16, 0.1), greyMat);
  jOuter.name = "Toilet_Leak_Junction_Box";
  jAsm.add(jOuter);
  const jInner = new T.Mesh(
    new T.BoxGeometry(0.11, 0.09, 0.055),
    new T.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.9, metalness: 0.05 }),
  );
  jInner.position.z = 0.028;
  jAsm.add(jInner);
  addExposedWiresToJunction(jAsm, T);
  group.add(jAsm);

  // ── Natural parabolic water stream (ribbon geometry, no cones) ──
  const speedH = 1.5;
  const vy0 = 0.18;
  const gEff = 4.2;
  const nSegs = 28;

  const perpX = -inwardH.z;
  const perpZ = inwardH.x;

  function buildRibbon(oxPerp, halfW, speedMod, vy, gMod) {
    const pos = [], uvArr = [], idx = [];
    const dt = 1.4 / nSegs;
    for (let i = 0; i <= nSegs; i++) {
      const t = i * dt;
      const px = leakPt.x + inwardH.x * speedMod * t + perpX * oxPerp;
      const pz = leakPt.z + inwardH.z * speedMod * t + perpZ * oxPerp;
      const py = Math.max(floorY + 0.006, leakY + vy * t - 0.5 * gMod * t * t);
      const spread = 1 + t * 0.35;
      pos.push(px + perpX * halfW * spread, py, pz + perpZ * halfW * spread);
      pos.push(px - perpX * halfW * spread, py, pz - perpZ * halfW * spread);
      uvArr.push(0, i / nSegs, 1, i / nSegs);
      if (i < nSegs) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uvArr, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  const streamBaseMat = new T.MeshStandardMaterial({
    color: 0x9dd8f0, transparent: true, opacity: 0.86,
    roughness: 0.04, metalness: 0.06,
    emissive: 0x1a5a78, emissiveIntensity: 0.30,
    side: T.DoubleSide, depthWrite: false, depthTest: false,
  });

  const mainStream = new T.Mesh(buildRibbon(0, 0.10, speedH, vy0, gEff), streamBaseMat.clone());
  mainStream.name = "Toilet_Water_MainStream";
  mainStream.renderOrder = 9; mainStream.frustumCulled = false;
  group.add(mainStream);

  const matL = streamBaseMat.clone(); matL.opacity = 0.60; matL.color.setHex(0xb8e8f8);
  const leftStream = new T.Mesh(buildRibbon(0.09, 0.06, speedH * 0.92, vy0 + 0.08, gEff * 1.05), matL);
  leftStream.name = "Toilet_Water_Left"; leftStream.renderOrder = 8; leftStream.frustumCulled = false;
  group.add(leftStream);

  const matR = streamBaseMat.clone(); matR.opacity = 0.58; matR.color.setHex(0xb0e0f5);
  const rightStream = new T.Mesh(buildRibbon(-0.09, 0.06, speedH * 0.95, vy0 - 0.05, gEff * 0.98), matR);
  rightStream.name = "Toilet_Water_Right"; rightStream.renderOrder = 8; rightStream.frustumCulled = false;
  group.add(rightStream);

  const impactTime = (vy0 + Math.sqrt(vy0 * vy0 + 2 * gEff * (leakY - floorY))) / gEff;
  const rawImpX = leakPt.x + inwardH.x * speedH * impactTime;
  const rawImpZ = leakPt.z + inwardH.z * speedH * impactTime;
  const impactX = T.MathUtils.clamp(rawImpX, bounds.min.x + 0.12, bounds.max.x - 0.12);
  const impactZ = T.MathUtils.clamp(rawImpZ, bounds.min.z + 0.12, bounds.max.z - 0.12);

  let puddleY = floorY;
  raycaster.set(new T.Vector3(impactX, floorY + 55, impactZ), rayDown);
  raycaster.far = 120;
  const ph = raycaster.intersectObjects(collidableMeshes, true)[0];
  if (ph) puddleY = ph.point.y;

  const splashMat = new T.MeshStandardMaterial({
    color: 0xd0f0ff, transparent: true, opacity: 0.52,
    roughness: 0.02, metalness: 0.04,
    side: T.DoubleSide, depthWrite: false, depthTest: false,
  });
  const nFans = 10;
  const splashMeshes = [];
  for (let fi = 0; fi < nFans; fi++) {
    const ang = (fi / nFans) * Math.PI * 2;
    const fh = 0.14 + (fi % 3) * 0.06;
    const fr = 0.10 + (fi % 4) * 0.04;
    const fm = splashMat.clone(); fm.opacity = 0.35 + (fi % 3) * 0.12;
    const fan = new T.Mesh(new T.PlaneGeometry(0.05 + (fi % 2) * 0.03, fh), fm);
    fan.position.set(impactX + Math.cos(ang) * fr, puddleY + fh / 2, impactZ + Math.sin(ang) * fr);
    fan.rotation.y = ang; fan.rotation.x = -(0.25 + (fi % 3) * 0.12);
    fan.renderOrder = 7; fan.frustumCulled = false;
    fan.name = `Toilet_Water_Fan_${fi}`;
    group.add(fan); splashMeshes.push(fan);
  }

  const mist = new T.Mesh(
    new T.SphereGeometry(0.22, 10, 7),
    new T.MeshStandardMaterial({
      color: 0xe8f8ff, transparent: true, opacity: 0.18,
      roughness: 0.0, side: T.DoubleSide, depthWrite: false, depthTest: false,
    }),
  );
  mist.position.set(impactX, puddleY + 0.10, impactZ);
  mist.name = "Toilet_Water_Mist"; mist.renderOrder = 6; mist.frustumCulled = false;
  group.add(mist);

  const puddleR = T.MathUtils.clamp(
    Math.min(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) * 0.28, 0.42, 0.72,
  );
  const puddle = new T.Mesh(
    new T.CircleGeometry(puddleR, 32),
    new T.MeshStandardMaterial({
      color: 0x5bbcd8, transparent: true, opacity: 0.78,
      roughness: 0.08, metalness: 0.18,
      emissive: 0x1a5a70, emissiveIntensity: 0.22,
      side: T.DoubleSide, depthWrite: false, depthTest: false,
    }),
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.scale.set(1.0, 1, 0.72);
  puddle.position.set(impactX, puddleY + 0.003, impactZ);
  puddle.renderOrder = 5; puddle.name = "Toilet_Water_Puddle";
  group.add(puddle);

  const leakHalf = Math.min(puddleR * 1.1 + 0.06, 0.52);
  toiletLeakZoneBox = new T.Box3(
    new T.Vector3(impactX - leakHalf, floorY - 0.02, impactZ - leakHalf),
    new T.Vector3(impactX + leakHalf, floorY + 1.55, impactZ + leakHalf),
  );
  const hzVolume = new T.Mesh(
    new T.BoxGeometry(leakHalf * 2, 0.05, leakHalf * 2),
    new T.MeshBasicMaterial({ color: 0xff3366, transparent: true, opacity: 0.12, depthWrite: false }),
  );
  hzVolume.position.set(impactX, floorY + 0.028, impactZ);
  hzVolume.name = "Toilet_Water_Leak_Hazard_Zone";
  hzVolume.visible = toiletHazardDebug;
  group.add(hzVolume);

  let _wt = 0;
  mainStream.onBeforeRender = () => {
    _wt += 0.016;
    mainStream.material.opacity = 0.78 + 0.10 * Math.sin(_wt * 5.8);
    leftStream.material.opacity = 0.52 + 0.10 * Math.sin(_wt * 6.2 + 1.1);
    rightStream.material.opacity = 0.50 + 0.10 * Math.sin(_wt * 5.5 + 2.2);
    mist.material.opacity = 0.12 + 0.08 * Math.sin(_wt * 3.2);
    mist.scale.setScalar(1 + 0.12 * Math.sin(_wt * 4.0));
    puddle.material.opacity = 0.70 + 0.08 * Math.sin(_wt * 2.8);
    splashMeshes.forEach((f, i) => {
      f.material.opacity = 0.28 + 0.18 * Math.abs(Math.sin(_wt * 5.0 + i * 0.65));
      f.scale.y = 0.9 + 0.20 * Math.abs(Math.sin(_wt * 6.5 + i * 0.8));
    });
  };
}

/** Animated water droplets dripping from inside the basin bowl down to the floor. */
function addBasinBowlDrips(group, { basinRoot, floorY, THREE: T }) {
  if (!basinRoot) return;

  basinRoot.updateMatrixWorld(true);
  const bb  = new T.Box3().setFromObject(basinRoot);
  const cx  = (bb.min.x + bb.max.x) / 2;
  const cz  = (bb.min.z + bb.max.z) / 2;
  // drip origin: just below basin rim / bowl bottom
  const dripY = bb.min.y + 0.05;

  const dropMat = new T.MeshStandardMaterial({
    color:     0xb8e8ff,
    transparent: true,
    opacity:   0.88,
    roughness: 0.02,
    metalness: 0.08,
    emissive:  0x1a6080,
    emissiveIntensity: 0.22,
  });

  // Droplet spawn positions — bigger drops, staggered timing
  const DRIP_DEFS = [
    { ox:  0.000, oz:  0.000, r: 0.038, delay: 0.00, speed: 1.00 },
    { ox:  0.030, oz:  0.015, r: 0.028, delay: 0.40, speed: 0.90 },
    { ox: -0.025, oz:  0.020, r: 0.032, delay: 0.75, speed: 1.08 },
    { ox:  0.018, oz: -0.025, r: 0.024, delay: 1.10, speed: 0.96 },
    { ox: -0.032, oz: -0.012, r: 0.030, delay: 1.50, speed: 1.05 },
    { ox:  0.040, oz: -0.008, r: 0.022, delay: 1.85, speed: 1.12 },
  ];

  const gEff  = 6.5;   // stronger gravity → fast visible fall
  const dropH = dripY - floorY;

  const drops = DRIP_DEFS.map(({ ox, oz, r, delay, speed }) => {
    const mesh = new T.Mesh(new T.SphereGeometry(r, 10, 7), dropMat.clone());
    mesh.name = 'Basin_Bowl_Drop';
    mesh.renderOrder = 10;
    mesh.frustumCulled = false;
    mesh.userData = { ox, oz, r, delay, speed };
    mesh.position.set(cx + ox, dripY, cz + oz);
    group.add(mesh);
    return mesh;
  });

  // Trickle ribbon — wider so it's visible
  const nSegs = 28;
  const tricklePos = [], trickleUV = [], trickleIdx = [];
  for (let i = 0; i <= nSegs; i++) {
    const t  = i / nSegs;
    const wy = Math.max(floorY + 0.003, dripY - 0.5 * gEff * t * t * 0.35);
    const sp = 0.018 * (1 + t * 0.6);   // wider ribbon
    tricklePos.push(cx + sp, wy, cz,  cx - sp, wy, cz);
    trickleUV.push(0, t, 1, t);
    if (i < nSegs) {
      const b = i * 2;
      trickleIdx.push(b, b+1, b+2, b+1, b+3, b+2);
    }
  }
  const trickleGeo = new T.BufferGeometry();
  trickleGeo.setAttribute('position', new T.Float32BufferAttribute(tricklePos, 3));
  trickleGeo.setAttribute('uv',       new T.Float32BufferAttribute(trickleUV,  2));
  trickleGeo.setIndex(trickleIdx);
  trickleGeo.computeVertexNormals();

  const trickleMat = new T.MeshStandardMaterial({
    color: 0xb0e8ff, transparent: true, opacity: 0.82,
    roughness: 0.02, emissive: 0x1a6080, emissiveIntensity: 0.22,
    side: T.DoubleSide, depthWrite: false, depthTest: false,
  });
  const trickle = new T.Mesh(trickleGeo, trickleMat);
  trickle.name = 'Basin_Trickle';
  trickle.renderOrder = 9;
  trickle.frustumCulled = false;
  group.add(trickle);

  // Splash ring at floor impact
  const splash = new T.Mesh(
    new T.CircleGeometry(0.10, 24),
    new T.MeshStandardMaterial({
      color: 0x80d0f0, transparent: true, opacity: 0.60,
      roughness: 0.04, emissive: 0x0a4060, emissiveIntensity: 0.12,
      side: T.DoubleSide, depthWrite: false, depthTest: false,
    }),
  );
  splash.rotation.x = -Math.PI / 2;
  splash.position.set(cx, floorY + 0.002, cz);
  splash.renderOrder = 5;
  group.add(splash);

  // Splash droplets — tiny spheres that fly outward on impact and fall
  const impactDrops = [];
  for (let si = 0; si < 8; si++) {
    const ang = (si / 8) * Math.PI * 2;
    const sm = new T.Mesh(
      new T.SphereGeometry(0.010, 6, 4),
      new T.MeshStandardMaterial({
        color: 0xc8eeff, transparent: true, opacity: 0.75,
        roughness: 0.02, depthWrite: false,
      }),
    );
    sm.name = 'Basin_ImpactDrop';
    sm.renderOrder = 10;
    sm.frustumCulled = false;
    sm.userData = { ang, delay: si * 0.12 };
    group.add(sm);
    impactDrops.push(sm);
  }

  // Animate
  let _t = 0;
  trickle.onBeforeRender = () => {
    _t += 0.016;

    // Main falling drops
    drops.forEach((mesh) => {
      const { ox, oz, speed, delay } = mesh.userData;
      const formDur  = 0.22;                                   // bead-forming pause
      const fallDur  = Math.sqrt(2 * dropH / gEff) / speed;
      const cycleDur = formDur + fallDur;
      const phase    = (_t + delay) % cycleDur;

      if (phase < formDur) {
        // Forming — grow from small to full size at dripY
        const progress = phase / formDur;
        mesh.position.set(cx + ox, dripY, cz + oz);
        mesh.scale.setScalar(0.4 + 0.6 * progress);
        mesh.material.opacity = 0.55 + 0.35 * progress;
      } else {
        // Falling — update Y every frame with physics
        const tf  = (phase - formDur) * speed;
        const wy  = Math.max(floorY + 0.004, dripY - 0.5 * gEff * tf * tf);
        mesh.position.set(cx + ox, wy, cz + oz);
        // Elongate vertically as velocity increases
        const vel     = gEff * tf;
        const stretch = 1.0 + Math.min(2.2, vel * 0.18);
        mesh.scale.set(0.80 / Math.sqrt(stretch), stretch, 0.80 / Math.sqrt(stretch));
        mesh.material.opacity = 0.90;
      }
    });

    // Impact splash droplets fly outward from floor
    impactDrops.forEach((sm) => {
      const { ang, delay } = sm.userData;
      const cycleDur = 0.55;
      const phase    = (_t * 1.4 + delay) % cycleDur;
      const r  = phase * 0.30;       // travel outward
      const vy = 0.35;
      const gy = 4.0;
      const wy = Math.max(floorY + 0.001, floorY + vy * phase - 0.5 * gy * phase * phase);
      sm.position.set(
        cx + Math.cos(ang) * r,
        wy,
        cz + Math.sin(ang) * r,
      );
      sm.material.opacity = 0.75 * (1 - phase / cycleDur);
    });

    // Trickle shimmer
    trickleMat.opacity = 0.72 + 0.15 * Math.sin(_t * 6.5);

    // Splash ring ripple — expand and fade
    const ripplePhase = (_t * 1.2) % 1.0;
    const rScale = 1.0 + ripplePhase * 1.4;
    splash.scale.set(rScale, 1, rScale * 0.85);
    splash.material.opacity = 0.55 * (1 - ripplePhase);
  };
}

/** White PVC P-trap pipe with pressure spray leak at the joint — matches reference image. */
function addBasinPipeLeak(group, { basinRoot, basinWall, floorY, bounds, THREE: T }) {
  if (!basinRoot) return;

  basinRoot.updateMatrixWorld(true);
  const bb = new T.Box3().setFromObject(basinRoot);
  const basinCx = (bb.min.x + bb.max.x) / 2;
  const basinCz = (bb.min.z + bb.max.z) / 2;

  // Wall inward direction — horizontal pipe runs toward room centre
  const inwardBW = new T.Vector3(
    basinWall?.inward?.x ?? 0,
    0,
    basinWall?.inward?.z ?? 1,
  ).normalize();

  // PVC white plastic material
  const pvcMat = new T.MeshStandardMaterial({
    color: 0xefefef, roughness: 0.35, metalness: 0.0,
  });

  const R  = 0.028;   // pipe outer radius
  const Ri = 0.022;   // pipe inner radius (visual only — not used)
  const segs = 14;

  // ── Pipe geometry (P-trap shape) ──
  // 1. Vertical drop from basin drain down to trap height
  const trapY    = floorY + 0.28;           // P-trap centre height
  const jointY   = trapY + 0.06;            // leak joint: top of U-bend
  const dropH    = (bb.min.y - 0.04) - jointY;  // from basin bottom to joint
  if (dropH > 0.02) {
    const vertDrop = new T.Mesh(new T.CylinderGeometry(R, R, dropH, segs), pvcMat);
    vertDrop.position.set(basinCx, jointY + dropH / 2, basinCz);
    vertDrop.name = 'Basin_Pipe_VertDrop';
    group.add(vertDrop);
  }

  // 2. U-bend (torus half-arc) — the P-trap curve
  const bendR = 0.055;   // bend radius
  const bend  = new T.Mesh(new T.TorusGeometry(bendR, R, segs, 24, Math.PI), pvcMat);
  bend.rotation.x = Math.PI / 2;   // orient U downward
  bend.rotation.z = Math.PI;
  bend.position.set(basinCx, trapY - bendR, basinCz + 0.0);
  bend.name = 'Basin_Pipe_Bend';
  group.add(bend);

  // 3. Short horizontal arm going toward wall (after P-trap)
  const armLen = 0.18;
  const arm = new T.Mesh(new T.CylinderGeometry(R, R, armLen, segs), pvcMat);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(
    basinCx - inwardBW.x * (armLen / 2 + bendR),
    trapY - bendR * 2,
    basinCz - inwardBW.z * (armLen / 2 + bendR),
  );
  arm.name = 'Basin_Pipe_HArm';
  group.add(arm);

  // 4. Loose / misaligned slip joint collar at the leak point (top of U-bend)
  //    Offset slightly = not seated properly
  const collarOffset = 0.022;   // how far the collar is slipped off-centre
  const collar = new T.Mesh(
    new T.CylinderGeometry(R + 0.008, R + 0.008, 0.045, segs),
    new T.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.28, metalness: 0.0 }),
  );
  collar.position.set(basinCx + collarOffset, jointY, basinCz + collarOffset * 0.5);
  collar.name = 'Basin_Collar';
  group.add(collar);

  // ── Water spray streams from the joint gap ──
  // Spray shoots outward radially in XZ + slight downward angle, then gravity pulls down
  const nSegs  = 26;
  const gEff   = 7.0;
  const nJets  = 10;   // number of spray streams around the joint

  const streamMat = new T.MeshStandardMaterial({
    color: 0xc8eeff, transparent: true, opacity: 0.85,
    roughness: 0.02, metalness: 0.0,
    emissive: 0x2080a0, emissiveIntensity: 0.20,
    side: T.DoubleSide, depthWrite: false, depthTest: false,
  });

  // Build a spray ribbon: starts at joint, shoots outward at angle (vx,vz) with vy downward kick
  function buildSprayRibbon(vx, vz, vy, speed, halfW) {
    const pos = [], uvArr = [], idx = [];
    const tMax = 0.55;
    const dt   = tMax / nSegs;
    // Perpendicular to spray direction for ribbon width
    const len  = Math.sqrt(vx * vx + vz * vz) || 1;
    const px   = -vz / len;   // perpendicular X
    const pz   =  vx / len;   // perpendicular Z
    for (let i = 0; i <= nSegs; i++) {
      const t  = i * dt;
      const wx = basinCx + vx * speed * t;
      const wy = Math.max(floorY + 0.003, jointY + vy * t - 0.5 * gEff * t * t);
      const wz = basinCz + vz * speed * t;
      const spread = halfW * (1 + t * 0.4);
      pos.push(wx + px * spread, wy, wz + pz * spread);
      pos.push(wx - px * spread, wy, wz - pz * spread);
      uvArr.push(0, i / nSegs, 1, i / nSegs);
      if (i < nSegs) {
        const b = i * 2;
        idx.push(b, b+1, b+2, b+1, b+3, b+2);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv',       new T.Float32BufferAttribute(uvArr, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  const sprayMeshes = [];
  for (let ji = 0; ji < nJets; ji++) {
    const ang   = (ji / nJets) * Math.PI * 2 + 0.3;
    const speed = 0.55 + (ji % 3) * 0.12;
    const vy    = 0.05 - (ji % 4) * 0.08;   // mostly downward or flat
    const halfW = 0.012 + (ji % 2) * 0.006;
    const mat   = streamMat.clone();
    mat.opacity = 0.65 + (ji % 3) * 0.10;
    const mesh  = new T.Mesh(
      buildSprayRibbon(Math.cos(ang), Math.sin(ang), vy, speed, halfW),
      mat,
    );
    mesh.name = `Basin_Spray_${ji}`;
    mesh.renderOrder = 9;
    mesh.frustumCulled = false;
    group.add(mesh);
    sprayMeshes.push(mesh);
  }

  // Straight drip streams falling directly below joint
  function buildVertDrip(oxX, oxZ, halfW) {
    const pos = [], uvArr = [], idx = [];
    const dt = 1.0 / nSegs;
    for (let i = 0; i <= nSegs; i++) {
      const t  = i * dt;
      const wy = Math.max(floorY + 0.003, jointY - 0.5 * gEff * t * t);
      const sp = halfW * (1 + t * 0.30);
      pos.push(basinCx + oxX + sp, wy, basinCz + oxZ);
      pos.push(basinCx + oxX - sp, wy, basinCz + oxZ);
      uvArr.push(0, i / nSegs, 1, i / nSegs);
      if (i < nSegs) {
        const b = i * 2;
        idx.push(b, b+1, b+2, b+1, b+3, b+2);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv',       new T.Float32BufferAttribute(uvArr, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  const dripMeshes = [];
  const dripOffsets = [[0, 0], [0.022, 0.01], [-0.018, 0.015], [0.008, -0.02]];
  for (const [ox, oz] of dripOffsets) {
    const dm = streamMat.clone(); dm.opacity = 0.78;
    const d  = new T.Mesh(buildVertDrip(ox, oz, 0.009 + Math.abs(ox) * 0.3), dm);
    d.name = 'Basin_Drip'; d.renderOrder = 9; d.frustumCulled = false;
    group.add(d); dripMeshes.push(d);
  }

  // Splash fans at floor impact points (below joint + offset spray impacts)
  const splashMat = new T.MeshStandardMaterial({
    color: 0xdaf4ff, transparent: true, opacity: 0.50,
    roughness: 0.02, side: T.DoubleSide, depthWrite: false, depthTest: false,
  });
  const splashMeshes = [];
  const nFans = 14;
  for (let fi = 0; fi < nFans; fi++) {
    const ang = (fi / nFans) * Math.PI * 2;
    const fr  = 0.05 + (fi % 5) * 0.04;
    const fh  = 0.08 + (fi % 4) * 0.05;
    const fm  = splashMat.clone(); fm.opacity = 0.25 + (fi % 4) * 0.12;
    const fan = new T.Mesh(new T.PlaneGeometry(0.022 + (fi % 3) * 0.014, fh), fm);
    fan.position.set(
      basinCx + Math.cos(ang) * fr,
      floorY + fh / 2,
      basinCz + Math.sin(ang) * fr,
    );
    fan.rotation.y = ang;
    fan.rotation.x = -(0.18 + (fi % 4) * 0.10);
    fan.renderOrder = 7; fan.frustumCulled = false;
    fan.name = `Basin_Fan_${fi}`;
    group.add(fan); splashMeshes.push(fan);
  }

  // Floor puddle
  const puddleR = T.MathUtils.clamp(
    Math.min(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) * 0.22,
    0.32, 0.62,
  );
  const puddle = new T.Mesh(
    new T.CircleGeometry(puddleR, 32),
    new T.MeshStandardMaterial({
      color: 0x60c8e0, transparent: true, opacity: 0.72,
      roughness: 0.06, metalness: 0.12,
      emissive: 0x1a5a70, emissiveIntensity: 0.18,
      side: T.DoubleSide, depthWrite: false, depthTest: false,
    }),
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.scale.set(1.0, 1, 0.75);
  puddle.position.set(basinCx, floorY + 0.003, basinCz);
  puddle.renderOrder = 5; puddle.name = 'Basin_Puddle';
  group.add(puddle);

  // Mist cloud at joint
  const mist = new T.Mesh(
    new T.SphereGeometry(0.14, 8, 6),
    new T.MeshStandardMaterial({
      color: 0xeaf8ff, transparent: true, opacity: 0.14,
      roughness: 0.0, side: T.DoubleSide, depthWrite: false, depthTest: false,
    }),
  );
  mist.position.set(basinCx, jointY, basinCz);
  mist.renderOrder = 6; mist.name = 'Basin_Mist';
  group.add(mist);

  // Animate
  let _bt = 0;
  const allStreams = [...sprayMeshes, ...dripMeshes];
  allStreams[0].onBeforeRender = () => {
    _bt += 0.016;
    sprayMeshes.forEach((m, i) => {
      m.material.opacity = 0.60 + 0.18 * Math.abs(Math.sin(_bt * 5.8 + i * 0.62));
    });
    dripMeshes.forEach((m, i) => {
      m.material.opacity = 0.70 + 0.14 * Math.sin(_bt * 6.2 + i * 1.1);
    });
    splashMeshes.forEach((f, i) => {
      f.material.opacity = 0.22 + 0.22 * Math.abs(Math.sin(_bt * 5.5 + i * 0.75));
      f.scale.y = 0.85 + 0.28 * Math.abs(Math.sin(_bt * 7.0 + i * 0.9));
    });
    mist.material.opacity = 0.10 + 0.08 * Math.sin(_bt * 3.2);
    mist.scale.setScalar(1 + 0.18 * Math.sin(_bt * 4.0));
    puddle.material.opacity = 0.65 + 0.10 * Math.sin(_bt * 2.4);
  };
}

/** Bricks, planks, copper coil, tools — biased near leak; never moves WC/basin. */
function addToiletFloorConstructionClutter(group, {
  THREE: T,
  bounds,
  floorY,
  margin,
  collidableMeshes,
  raycaster,
  rayDown,
  leakWall,
  roomH,
  leakT,
  excludeRoots,
  hints,
}) {
  const h = {
    bricks: Math.max(5, Math.min(16, Number(hints?.bricks) || 9)),
    planks: Math.max(2, Math.min(6, Number(hints?.planks) || 3)),
    show_coil: hints?.show_coil !== false,
    tool_clusters: Math.max(1, Math.min(3, Number(hints?.tool_clusters) || 1)),
  };

  const debris = new T.Group();
  debris.name = "Toilet_Construction_Debris_Group";

  const pad = 0.3;
  const ex = [];
  for (const root of excludeRoots) {
    if (!root) continue;
    root.updateMatrixWorld(true);
    ex.push(new T.Box3().setFromObject(root));
  }
  function xzExcluded(x, z) {
    for (const b of ex) {
      if (x >= b.min.x - pad && x <= b.max.x + pad && z >= b.min.z - pad && z <= b.max.z + pad) return true;
    }
    return false;
  }

  const { leakPt, inwardH: leakIn } = computeLeakFrame(leakWall, floorY, roomH, leakT, T);
  const leakTan = wallTangentAlongFace(leakWall, T);
  const rnd = Math.random;

  function floorHitY(x, z) {
    const y = rayDownHit(x, z, floorY + 0.5, collidableMeshes, raycaster, rayDown, T);
    return y != null ? y : floorY;
  }

  function tryPos(leakBias) {
    let x;
    let z;
    if (rnd() < leakBias) {
      const r = 0.28 + rnd() * 1.05;
      const ang = rnd() * Math.PI * 2;
      x = leakPt.x + Math.cos(ang) * r;
      z = leakPt.z + Math.sin(ang) * r;
    } else {
      x = bounds.min.x + margin + rnd() * (bounds.max.x - bounds.min.x - 2 * margin);
      z = bounds.min.z + margin + rnd() * (bounds.max.z - bounds.min.z - 2 * margin);
    }
    x = T.MathUtils.clamp(x, bounds.min.x + margin, bounds.max.x - margin);
    z = T.MathUtils.clamp(z, bounds.min.z + margin, bounds.max.z - margin);
    if (xzExcluded(x, z)) return null;
    return { x, z, y: floorHitY(x, z) };
  }

  const brickMat = new T.MeshStandardMaterial({
    color: 0xa34a28,
    roughness: 0.92,
    metalness: 0.02,
    emissive: 0x3a1208,
    emissiveIntensity: 0.1,
  });
  const fragMat = brickMat.clone();
  fragMat.color.setHex(0x8f3d22);

  for (let i = 0; i < h.bricks; i++) {
    let p = null;
    for (let t = 0; t < 40 && !p; t++) p = tryPos(0.78);
    if (!p) continue;
    const w = 0.11 + rnd() * 0.08;
    const hh = 0.05 + rnd() * 0.04;
    const d = 0.08 + rnd() * 0.06;
    const mesh = new T.Mesh(new T.BoxGeometry(w, hh, d), rnd() > 0.35 ? brickMat.clone() : fragMat.clone());
    mesh.position.set(p.x, p.y + hh * 0.5, p.z);
    mesh.rotation.set(rnd() * 0.5, rnd() * Math.PI * 2, rnd() * 0.45);
    mesh.name = "Toilet_Debris_Brick";
    debris.add(mesh);
  }

  for (let i = 0; i < h.planks; i++) {
    let p = null;
    for (let t = 0; t < 45 && !p; t++) p = tryPos(0.65);
    if (!p) continue;
    const lg = 0.55 + rnd() * 0.45;
    const th = 0.022;
    const wd = 0.09 + rnd() * 0.05;
    const wood = new T.MeshStandardMaterial({
      color: 0xc4a882,
      roughness: 0.88,
      metalness: 0.02,
      emissive: 0x2a2218,
      emissiveIntensity: 0.06,
    });
    const mesh = new T.Mesh(new T.BoxGeometry(lg, th, wd), wood);
    mesh.position.set(p.x, p.y + th * 0.5, p.z);
    mesh.rotation.y = rnd() * Math.PI;
    mesh.rotation.x = (rnd() - 0.5) * 0.15;
    mesh.name = "Toilet_Debris_Plank";
    debris.add(mesh);
  }

  if (h.show_coil) {
    let p = null;
    for (let t = 0; t < 50 && !p; t++) p = tryPos(0.55);
    if (p) {
      const coilMat = new T.MeshStandardMaterial({ color: 0xc8782a, roughness: 0.72, metalness: 0.35 });
      const coil = new T.Mesh(new T.TorusGeometry(0.22, 0.038, 8, 28), coilMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(p.x, p.y + 0.04, p.z);
      coil.name = "Toilet_Debris_CopperCoil";
      debris.add(coil);
    }
  }

  const hammerMat = new T.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.55, metalness: 0.75 });
  for (let c = 0; c < h.tool_clusters; c++) {
    let p = null;
    for (let t = 0; t < 50 && !p; t++) p = tryPos(0.72);
    if (!p) continue;
    const hx = p.x;
    const hz = p.z;
    const fy = p.y;
    const hnd = new T.Mesh(
      new T.CylinderGeometry(0.016, 0.019, 0.34, 7),
      new T.MeshStandardMaterial({ color: 0x6b4420, roughness: 0.88, metalness: 0.04 }),
    );
    hnd.rotation.z = 1.1;
    hnd.position.set(hx, fy + 0.016, hz);
    hnd.name = "Toilet_Debris_HammerHandle";
    debris.add(hnd);
    const head = new T.Mesh(new T.BoxGeometry(0.07, 0.052, 0.045), hammerMat.clone());
    head.position.set(hx + 0.12, fy + 0.026, hz);
    head.name = "Toilet_Debris_HammerHead";
    debris.add(head);

    const wrench = new T.Mesh(
      new T.BoxGeometry(0.28, 0.022, 0.052),
      new T.MeshStandardMaterial({ color: 0x7a8a9a, roughness: 0.42, metalness: 0.85 }),
    );
    wrench.rotation.y = 0.55 + rnd() * 0.4;
    wrench.position.set(hx - 0.18, fy + 0.012, hz + 0.16);
    wrench.name = "Toilet_Debris_Wrench";
    debris.add(wrench);

    const scr = new T.Mesh(
      new T.CylinderGeometry(0.014, 0.014, 0.2, 6),
      new T.MeshStandardMaterial({ color: 0xd04030, roughness: 0.58, metalness: 0.15 }),
    );
    scr.rotation.z = Math.PI / 2;
    scr.position.set(hx + 0.08, fy + 0.014, hz + 0.22);
    scr.name = "Toilet_Debris_Screwdriver";
    debris.add(scr);
  }

  function fallbackBrick(ox, oz) {
    const x = T.MathUtils.clamp(leakPt.x + ox, bounds.min.x + margin, bounds.max.x - margin);
    const z = T.MathUtils.clamp(leakPt.z + oz, bounds.min.z + margin, bounds.max.z - margin);
    if (xzExcluded(x, z)) return;
    const fy = floorHitY(x, z);
    const mesh = new T.Mesh(new T.BoxGeometry(0.11, 0.05, 0.085), fragMat.clone());
    mesh.position.set(x, fy + 0.026, z);
    mesh.rotation.y = rnd() * Math.PI * 2;
    mesh.name = "Toilet_Debris_Brick_Fallback";
    debris.add(mesh);
  }
  if (debris.children.length < 5) {
    const offs = [[0.52, 0.05], [-0.48, 0.12], [0.22, 0.38], [-0.18, -0.42], [0.35, -0.28], [-0.4, -0.15]];
    for (const [tx, tz] of offs) {
      fallbackBrick(
        leakTan.x * tx + leakIn.x * 0.28,
        leakTan.z * tx + leakIn.z * 0.28 + tz * 0.25,
      );
    }
  }

  debris.visible = true;
  debris.traverse((ch) => {
    if (ch.isMesh) {
      ch.castShadow = true;
      ch.receiveShadow = true;
      ch.frustumCulled = false;
    }
  });
  group.add(debris);
}

/** Wall basin: white ceramic on bowl/body; keeps high-metal low-roughness materials (typical tap) as-is. */
function applyBasinWhiteCeramic(root, T) {
  root.traverse((ch) => {
    if (!ch.isMesh || !ch.material) return;
    const one = (mat) => {
      if (!mat || mat.isSpriteMaterial) return mat;
      const metal = mat.metalness ?? 0;
      const rough = mat.roughness ?? 1;
      if (metal > 0.48 && rough < 0.42) return mat.clone();
      const m = mat.clone();
      m.map = null;
      if (m.color) m.color.setRGB(0.97, 0.98, 0.99);
      if (m.emissive) m.emissive.setHex(0x000000);
      m.emissiveIntensity = 0;
      m.roughness = 0.32;
      m.metalness = 0.05;
      return m;
    };
    ch.material = Array.isArray(ch.material) ? ch.material.map(one) : one(ch.material);
  });
}

export function loadGlbAutoScale(loader, url, targetMaxDim) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const sz = box.getSize(new THREE.Vector3());
        const maxD = Math.max(sz.x, sz.y, sz.z, 1e-6);
        root.scale.setScalar(targetMaxDim / maxD);
        root.updateMatrixWorld(true);
        resolve(root);
      },
      undefined,
      reject,
    );
  });
}

function quatYFaceForwardXZ(forwardX, forwardZ, THREE) {
  const yaw = Math.atan2(forwardX, forwardZ);
  const q = new THREE.Quaternion();
  q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  return q;
}

/** Move root in XZ so the shallowest dot(corner-wallPoint, inwardH) ≈ margin (back near wall). */
function snapBackToWallXZ(root, wallPoint, inward, marginAlongInward, THREE) {
  const inwardH = inward.clone();
  inwardH.y = 0;
  if (inwardH.lengthSq() < 1e-8) return;
  inwardH.normalize();
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const corners = [
    new THREE.Vector3(box.min.x, box.min.y, box.min.z),
    new THREE.Vector3(box.min.x, box.min.y, box.max.z),
    new THREE.Vector3(box.min.x, box.max.y, box.min.z),
    new THREE.Vector3(box.min.x, box.max.y, box.max.z),
    new THREE.Vector3(box.max.x, box.min.y, box.min.z),
    new THREE.Vector3(box.max.x, box.min.y, box.max.z),
    new THREE.Vector3(box.max.x, box.max.y, box.min.z),
    new THREE.Vector3(box.max.x, box.max.y, box.max.z),
  ];
  let minS = Infinity;
  for (const c of corners) {
    const s = inwardH.x * (c.x - wallPoint.x) + inwardH.z * (c.z - wallPoint.z);
    if (s < minS) minS = s;
  }
  const delta = marginAlongInward - minS;
  root.position.x += inwardH.x * delta;
  root.position.z += inwardH.z * delta;
}

/** Ray from inside room onto basin wall — updates bp XZ on the wall surface. */
function refineBasinMountOnWall(bp, wall, mountY, collidableMeshes, raycaster, THREE) {
  const inwardH = horizontalInward(wall, THREE);
  if (inwardH.lengthSq() < 1e-8) return;
  const origin = bp.clone().add(inwardH.clone().multiplyScalar(1.4));
  origin.y = mountY;
  const dir = inwardH.clone().multiplyScalar(-1).normalize();
  raycaster.set(origin, dir);
  raycaster.far = 3.2;
  const hits = raycaster.intersectObjects(collidableMeshes, true);
  const hit = hits[0];
  if (!hit) return;
  bp.x = hit.point.x + inwardH.x * 0.045;
  bp.z = hit.point.z + inwardH.z * 0.045;
  bp.y = mountY;
}

function addDebugBox(group, box, name, THREE, dbgMatBase) {
  const sz = box.getSize(new THREE.Vector3());
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(sz.x, 0.02), Math.max(sz.y, 0.02), Math.max(sz.z, 0.02)),
    dbgMatBase.clone(),
  );
  mesh.name = name;
  const c = box.getCenter(new THREE.Vector3());
  mesh.position.copy(c);
  mesh.visible = toiletHazardDebug;
  group.add(mesh);
}

function addWallNormalHelpers(group, walls, floorY, THREE) {
  const g = new THREE.Group();
  g.name = "Toilet_Debug_WallNormals";
  g.visible = toiletHazardDebug;
  const mat = new THREE.LineBasicMaterial({ color: 0x22d3ee });
  for (const w of walls) {
    const inwardH = w.inward.clone();
    inwardH.y = 0;
    if (inwardH.lengthSq() < 1e-8) continue;
    inwardH.normalize();
    const a = w.point.clone();
    a.y = floorY + 0.35;
    const b = a.clone().add(inwardH.clone().multiplyScalar(0.55));
    const geom = new THREE.BufferGeometry().setFromPoints([a, b]);
    const line = new THREE.Line(geom, mat);
    g.add(line);
  }
  group.add(g);
}

export function buildToiletPlacementRecord({
  zoneId,
  bounds,
  wcRoot,
  basinRoot,
  THREE,
}) {
  const qArr = (q) => [q.x, q.y, q.z, q.w];
  const vArr = (v) => [v.x, v.y, v.z];
  const rec = (obj, assetPath) => {
    if (!obj) return null;
    obj.updateMatrixWorld(true);
    return {
      asset: assetPath,
      position: vArr(obj.position),
      quaternion: qArr(obj.quaternion),
      scale: vArr(obj.scale),
    };
  };
  return {
    __schema: "gmodel-toilet-props-placement-v1",
    roomName: "toilet",
    boundary: {
      zoneId: zoneId || "",
      min: { x: bounds.min.x, y: bounds.min.y, z: bounds.min.z },
      max: { x: bounds.max.x, y: bounds.max.y, z: bounds.max.z },
    },
    referenceImage: REFERENCE_IMAGE_PATH,
    placementNotes: `WC on window wall, basin wall-mounted (ray snap), leak IFC/openness; ×${PROP_SCALE_MULTIPLIER}; ref ${REFERENCE_IMAGE_PATH}.`,
    wc: rec(wcRoot, WC_GLB_URL),
    basin: rec(basinRoot, BASIN_GLB_URL),
    savedAt: new Date().toISOString(),
  };
}

export async function buildToiletRoomRebuild(ctx) {
  const {
    THREE: T,
    scene,
    loader,
    bounds,
    collidableMeshes,
    raycaster,
    rayDown,
    debugMode,
    setStatus,
    floorGuess,
    hazardsArray,
  } = ctx;

  clearToiletRoomRebuild(scene, hazardsArray);

  const group = new T.Group();
  group.name = TOILET_GROUP_NAME;

  const floorY = getRoomFloorY(bounds, collidableMeshes, raycaster, rayDown, T, floorGuess);
  const ceilY = bounds.max.y;
  const roomH = ceilY - floorY;
  const center = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3());
  const minDim = Math.min(size.x, size.z);
  const margin = Math.max(0.08, minDim * 0.04);

  let debrisHints = { bricks: 9, planks: 3, show_coil: true, tool_clusters: 1 };
  if (ctx.enableToiletSceneHints !== false) {
    try {
      const payload = {};
      if (ctx.depthSummary && typeof ctx.depthSummary.mean === "number") {
        payload.depth_mean = ctx.depthSummary.mean;
      }
      if (ctx.depthSummary && typeof ctx.depthSummary.contrast === "number") {
        payload.depth_contrast = ctx.depthSummary.contrast;
      }
      if (typeof ctx.referenceImageDataUrl === "string" && ctx.referenceImageDataUrl.length > 40) {
        payload.image_base64 = ctx.referenceImageDataUrl;
      }
      const out = await fetchToiletSceneHints(payload);
      if (out && typeof out === "object") {
        if (typeof out.bricks === "number") debrisHints.bricks = out.bricks;
        if (typeof out.planks === "number") debrisHints.planks = out.planks;
        if (typeof out.show_coil === "boolean") debrisHints.show_coil = out.show_coil;
        if (typeof out.tool_clusters === "number") debrisHints.tool_clusters = out.tool_clusters;
      }
    } catch {
      /* API unreachable — procedural defaults */
    }
  }

  const walls = getRoomWallHits(bounds, floorY, collidableMeshes, raycaster, T);
  if (walls.length < 2) {
    setStatus?.("Toilet rebuild: wall raycasts failed — check collidable geometry.");
    scene.add(group);
    return { group, floorY, walls, placement: null };
  }

  // --- Ceramic square tile walls: one canvas per wall, every tile drawn individually ---
  (function addTileWalls() {
    const TILE_M   = 0.50;   // 500 mm tile (5× original 100 mm)
    const GROUT_M  = 0.010;  // 10 mm grout to match larger tile scale
    const PX_PER_M = 200;    // canvas density

    // skipSlots: array of {col, row} that get exposed-concrete fill instead of tile
    function makeWallCanvas(wallWm, wallHm, skipSlots = []) {
      const cw = Math.max(4, Math.round(wallWm * PX_PER_M));
      const ch = Math.max(4, Math.round(wallHm * PX_PER_M));
      const cv = document.createElement('canvas');
      cv.width  = cw;
      cv.height = ch;
      const c = cv.getContext('2d');

      const tilePx  = TILE_M  * PX_PER_M;
      const groutPx = GROUT_M * PX_PER_M;

      // grout background — light grey for white tile walls
      c.fillStyle = '#cccccc';
      c.fillRect(0, 0, cw, ch);

      let seed = 42;
      const rng = () => { seed = (seed * 1664525 + 1013904223) & 0xffffffff; return (seed >>> 0) / 0xffffffff; };

      const cols = Math.ceil(cw / tilePx) + 1;
      const rows = Math.ceil(ch / tilePx) + 1;

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const px = col * tilePx + groutPx * 0.5;
          const py = row * tilePx + groutPx * 0.5;
          const tw = tilePx - groutPx;
          const th = tilePx - groutPx;

          const x0 = Math.max(0, px),       y0 = Math.max(0, py);
          const x1 = Math.min(cw, px + tw), y1 = Math.min(ch, py + th);
          if (x1 <= x0 || y1 <= y0) { rng(); rng(); rng(); rng(); continue; }

          const isSkip = skipSlots.some(s => s.col === col && s.row === row);
          if (isSkip) {
            // exposed concrete / adhesive patch where tile fell off
            c.fillStyle = '#b0a898';
            c.fillRect(x0, y0, x1 - x0, y1 - y0);
            // rough texture noise strokes
            for (let i = 0; i < 18; i++) {
              c.strokeStyle = `rgba(${80 + Math.floor(rng()*40)},${75 + Math.floor(rng()*35)},${70 + Math.floor(rng()*30)},0.18)`;
              c.lineWidth = 0.8;
              c.beginPath();
              c.moveTo(x0 + rng()*(x1-x0), y0 + rng()*(y1-y0));
              c.lineTo(x0 + rng()*(x1-x0), y0 + rng()*(y1-y0));
              c.stroke();
            }
            // dried adhesive blobs
            c.fillStyle = 'rgba(140,128,110,0.35)';
            for (let i = 0; i < 5; i++) {
              c.beginPath();
              c.arc(x0+rng()*(x1-x0), y0+rng()*(y1-y0), 3+rng()*6, 0, Math.PI*2);
              c.fill();
            }
            continue;
          }

          // tile base colour — white with very subtle warm variation
          const v = (rng() - 0.5) * 8;
          const r = Math.round(248 + v);
          const g = Math.round(248 + v);
          const b = Math.round(248 + v);
          c.fillStyle = `rgb(${r},${g},${b})`;
          c.fillRect(x0, y0, x1 - x0, y1 - y0);

          // glaze wash — neutral white sheen
          const grd = c.createLinearGradient(x0, y0, x1, y1);
          grd.addColorStop(0,   `rgba(255,255,255,${0.18 + rng() * 0.10})`);
          grd.addColorStop(0.5, 'rgba(255,255,255,0.02)');
          grd.addColorStop(1,   `rgba(0,0,0,${0.03 + rng() * 0.02})`);
          c.fillStyle = grd;
          c.fillRect(x0, y0, x1 - x0, y1 - y0);

          // top-left highlight
          c.strokeStyle = `rgba(255,255,255,${0.30 + rng() * 0.12})`;
          c.lineWidth = 1.5;
          c.beginPath();
          c.moveTo(x0, y1); c.lineTo(x0, y0); c.lineTo(x1, y0);
          c.stroke();

          // bottom-right shadow
          c.strokeStyle = `rgba(0,0,0,${0.07 + rng() * 0.05})`;
          c.lineWidth = 1.5;
          c.beginPath();
          c.moveTo(x1, y0); c.lineTo(x1, y1); c.lineTo(x0, y1);
          c.stroke();
        }
      }
      return cv;
    }

    // pick the max-X wall for the falling-tile hazard (side wall, easy to see)
    const hazardWall = walls.reduce((best, w) => w.point.x > best.point.x ? w : best, walls[0]);
    // fallen tile slots: row 2 col 1 and row 3 col 1 (mid-height, near one edge)
    const FALL_SLOTS = [{ col: 1, row: 2 }, { col: 1, row: 3 }];

    let fallenTileWorldData = null; // will be filled during hazardWall processing

    for (const w of walls) {
      const nx = w.inward.x, nz = w.inward.z;
      const wp = w.point;
      const tang = wallTangentAlongFace(w, T);

      const corners = [
        new T.Vector3(bounds.min.x, 0, bounds.min.z),
        new T.Vector3(bounds.max.x, 0, bounds.min.z),
        new T.Vector3(bounds.min.x, 0, bounds.max.z),
        new T.Vector3(bounds.max.x, 0, bounds.max.z),
      ];
      const ts   = corners.map(c => tang.x * c.x + tang.z * c.z);
      const tMin = Math.min(...ts), tMax = Math.max(...ts);
      const wallW = tMax - tMin;
      const wallH = roomH;

      const isHazardWall = (w === hazardWall);
      const skipSlots = isHazardWall ? FALL_SLOTS : [];
      const tex = new T.CanvasTexture(makeWallCanvas(wallW, wallH, skipSlots));
      tex.needsUpdate = true;

      const mat = new T.MeshStandardMaterial({
        map:        tex,
        roughness:  0.18,
        metalness:  0.04,
        depthWrite: true,
      });

      const tangMid = (tMin + tMax) / 2;
      const tDotWp  = tang.x * wp.x + tang.z * wp.z;
      const planeX  = wp.x + tang.x * (tangMid - tDotWp) + nx * 0.010;
      const planeZ  = wp.z + tang.z * (tangMid - tDotWp) + nz * 0.010;
      const planeY  = floorY + wallH / 2;

      const plane = new T.Mesh(new T.PlaneGeometry(wallW, wallH), mat);
      plane.position.set(planeX, planeY, planeZ);
      plane.rotation.y = Math.atan2(nx, nz);
      plane.renderOrder = 1;
      plane.name = 'ToiletTileWall';
      group.add(plane);

      if (isHazardWall) {
        // compute world positions of the two fallen tile centres
        fallenTileWorldData = FALL_SLOTS.map(({ col, row }) => {
          const tileT = tMin + (col + 0.5) * TILE_M;   // tangent offset from tMin
          const tileHt = floorY + (row + 0.5) * TILE_M; // height from floor
          const wx = wp.x + tang.x * (tileT - tDotWp) + nx * 0.010;
          const wz = wp.z + tang.z * (tileT - tDotWp) + nz * 0.010;
          return { wx, wy: tileHt, wz, nx, nz };
        });
      }
    }

    // --- Vertical corners: four bisector strips (same tile canvas as walls) hide IFC pier / brick gap ---
    {
      const cCenterX = (bounds.min.x + bounds.max.x) * 0.5;
      const cCenterZ = (bounds.min.z + bounds.max.z) * 0.5;
      const cornerInset = 0.09;
      const cornerStripW = 0.28;
      const cornersXZ = [
        [bounds.max.x, bounds.max.z],
        [bounds.max.x, bounds.min.z],
        [bounds.min.x, bounds.max.z],
        [bounds.min.x, bounds.min.z],
      ];
      for (const [cx, cz] of cornersXZ) {
        let inx = cCenterX - cx;
        let inz = cCenterZ - cz;
        const il = Math.hypot(inx, inz);
        if (il < 1e-6) continue;
        inx /= il;
        inz /= il;
        const px = cx + inx * cornerInset;
        const pz = cz + inz * cornerInset;
        const texC = new T.CanvasTexture(makeWallCanvas(cornerStripW, roomH, []));
        texC.needsUpdate = true;
        const matC = new T.MeshStandardMaterial({
          map: texC,
          roughness: 0.18,
          metalness: 0.04,
          depthWrite: true,
        });
        const planeC = new T.Mesh(new T.PlaneGeometry(cornerStripW, roomH), matC);
        planeC.position.set(px, floorY + roomH * 0.5, pz);
        planeC.rotation.y = Math.atan2(inx, inz);
        planeC.renderOrder = 1;
        planeC.name = "ToiletTileCorner";
        group.add(planeC);
      }
    }

    // --- Ceramic tile floor: same canvas generator + material as walls (horizontal XZ) ---
    const floorW = bounds.max.x - bounds.min.x;
    const floorD = bounds.max.z - bounds.min.z;
    const floorTex = new T.CanvasTexture(makeWallCanvas(floorW, floorD, []));
    floorTex.needsUpdate = true;
    const floorMat = new T.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.18,
      metalness: 0.04,
      depthWrite: true,
    });
    const floorPlane = new T.Mesh(new T.PlaneGeometry(floorW, floorD), floorMat);
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.position.set(
      (bounds.min.x + bounds.max.x) * 0.5,
      floorY + 0.004,
      (bounds.min.z + bounds.max.z) * 0.5,
    );
    floorPlane.name = "ToiletTileFloor";
    floorPlane.renderOrder = 0;
    group.add(floorPlane);

    // --- Fallen tile meshes ---
    if (fallenTileWorldData) {
      const tileMat = new T.MeshStandardMaterial({
        color:     0xc5d8db,
        roughness: 0.18,
        metalness: 0.04,
      });
      const THICK = 0.012; // tile thickness 12 mm

      fallenTileWorldData.forEach(({ wx, wy, wz, nx, nz }, i) => {
        const tileGeo = new T.BoxGeometry(TILE_M - 0.01, THICK, TILE_M - 0.01);

        // Tile 0: mid-fall — still partway up the wall, tilted outward
        // Tile 1: on the floor, face-down, slightly askew
        const tile = new T.Mesh(tileGeo, tileMat.clone());
        tile.name = 'ToiletFallenTile';

        if (i === 0) {
          // halfway down the wall — tilting forward ~55°
          tile.position.set(
            wx + nx * 0.18,
            floorY + TILE_M * 1.4,
            wz + nz * 0.18,
          );
          tile.rotation.set(
            Math.PI * 0.30,                    // tilting toward floor
            Math.atan2(nx, nz),                // align with wall face
            0,
          );
        } else {
          // on the floor, face-down, slightly off-perpendicular
          tile.position.set(
            wx + nx * 0.25,
            floorY + THICK / 2,
            wz + nz * 0.25,
          );
          tile.rotation.set(
            0,
            Math.atan2(nx, nz) + 0.3,         // rotated slightly on floor
            0,
          );
        }

        // chipped edge on tile (small darker box along one edge)
        const chipGeo = new T.BoxGeometry(0.06, THICK + 0.002, 0.04);
        const chipMat = new T.MeshStandardMaterial({ color: 0x8fa4a7, roughness: 0.7 });
        const chip = new T.Mesh(chipGeo, chipMat);
        chip.position.set((TILE_M - 0.01) / 2 - 0.03, 0, -(TILE_M - 0.01) / 2 + 0.02);
        tile.add(chip);

        group.add(tile);
      });
    }

    // Hide underlying IFC wall meshes inside the toilet room so bricks don't show through
    const roomBox = new T.Box3(
      new T.Vector3(bounds.min.x - 0.05, bounds.min.y - 0.05, bounds.min.z - 0.05),
      new T.Vector3(bounds.max.x + 0.05, bounds.max.y + 0.05, bounds.max.z + 0.05),
    );
    const padC = 0.08;
    const hiddenMeshes = [];
    const szTmp = new T.Vector3();
    const ctrTmp = new T.Vector3();
    const doorZoneBox = roomBox.clone().expandByScalar(0.32);
    for (const mesh of collidableMeshes) {
      if (!mesh.isMesh) continue;
      mesh.updateWorldMatrix(true, false);
      const mb = new T.Box3().setFromObject(mesh);
      if (toiletDoorLikeMesh(mesh) && doorZoneBox.intersectsBox(mb)) {
        mesh.visible = false;
        hiddenMeshes.push(mesh);
        continue;
      }
      mb.getCenter(ctrTmp);
      const centerInFootprint = ctrTmp.x >= bounds.min.x - padC && ctrTmp.x <= bounds.max.x + padC
        && ctrTmp.z >= bounds.min.z - padC && ctrTmp.z <= bounds.max.z + padC
        && ctrTmp.y >= bounds.min.y - 0.45 && ctrTmp.y <= bounds.max.y + 0.45;
      const sz = mb.getSize(szTmp);
      const modestSpan = sz.length() < 22;
      const fullyInside = roomBox.containsBox(mb);
      const pierOrCorner = roomBox.intersectsBox(mb) && centerInFootprint && modestSpan;
      if (fullyInside || pierOrCorner) {
        mesh.visible = false;
        hiddenMeshes.push(mesh);
      }
    }
    // store so clearToiletRoomRebuild can restore them
    group.userData.hiddenIfcMeshes = hiddenMeshes;
  })();
  // --- end tile walls ---

  const windowCenters = collectWindowCentersFromIfc(bounds, ctx.allIfcObjects, T);
  const layout = resolveWindowWallLayout(walls, bounds, floorY, windowCenters, collidableMeshes, raycaster, T);
  const wcWall = layout?.wcWall ?? walls[0];
  const inwardWcH = horizontalInward(wcWall, T);
  const wcTangent = wallTangentAlongFace(wcWall, T);

  const standoffWc = T.MathUtils.clamp(minDim * 0.2 + 0.08, 0.35, 0.45);
  const wcCenteredT = wallCenterOffsetAlongTangent(wcWall, bounds, T);
  const wcFoot = wcWall.point.clone()
    .add(inwardWcH.clone().multiplyScalar(standoffWc))
    .add(wcTangent.clone().multiplyScalar(wcCenteredT));
  wcFoot.y = floorY;
  const wcSideShift = resolveWcSideShiftMeters(WC_SIDE_SHIFT_DIR, WC_SIDE_SHIFT_M, wcWall, bounds, T);
  if (wcSideShift !== 0) {
    wcFoot.add(wcTangent.clone().multiplyScalar(wcSideShift));
  }
  // Keep leak/water hazard zone on WC wall centerline so it moves with WC side shift.
  const leakWall = wcWall;
  const leakBoxT = wcCenteredT + wcSideShift;
  // Keep WC centered on the selected wall; only use a tiny safety clamp.
  const wcCenterClampMargin = Math.min(margin, 0.02);
  const wcXZ = clampToBoundsXZ(bounds, wcFoot.x, wcFoot.z, wcCenterClampMargin);
  wcFoot.x = wcXZ.x;
  wcFoot.z = wcXZ.z;
  // If player/worker is currently inside this toilet zone, place WC at that live position.
  const playerPos = ctx?.playerObject?.position;
  if (
    playerPos
    && Number.isFinite(playerPos.x)
    && Number.isFinite(playerPos.z)
  ) {
    const liveWcXZ = clampToBoundsXZ(bounds, playerPos.x, playerPos.z, wcCenterClampMargin);
    wcFoot.x = liveWcXZ.x;
    wcFoot.z = liveWcXZ.z;
  }

  const basinStandoff = T.MathUtils.clamp(minDim * 0.12, 0.12, 0.28);
  let basinWall = null;
  let bestSep = -1;
  for (const w of walls) {
    if (w === wcWall) continue;
    if (Math.abs(w.inward.dot(wcWall.inward)) > 0.92) continue;
    const bpTry = w.point.clone().add(horizontalInward(w, T).clone().multiplyScalar(basinStandoff));
    const cXZt = clampToBoundsXZ(bounds, bpTry.x, bpTry.z, margin);
    bpTry.x = cXZt.x;
    bpTry.z = cXZt.z;
    const sep = Math.hypot(bpTry.x - wcWall.point.x, bpTry.z - wcWall.point.z);
    if (sep > bestSep) {
      bestSep = sep;
      basinWall = w;
    }
  }
  if (!basinWall) {
    basinWall = walls.find((w) => w !== wcWall && Math.abs(w.inward.dot(wcWall.inward)) < 0.92)
      || walls[1] || walls[Math.min(3, walls.length - 1)];
  }

  const basinMountH = T.MathUtils.clamp(floorY + 0.84, floorY + 0.8, floorY + 0.9);
  const inwardBH = horizontalInward(basinWall, T);
  const bp = basinWall.point.clone().add(inwardBH.clone().multiplyScalar(basinStandoff));
  bp.y = basinMountH;
  const bBasin = clampToBoundsXZ(bounds, bp.x, bp.z, margin);
  bp.x = bBasin.x;
  bp.z = bBasin.z;
  refineBasinMountOnWall(bp, basinWall, basinMountH, collidableMeshes, raycaster, T);
  {
    const slideSign = basinSlideSignTowardSolidWall(
      bp,
      basinWall,
      basinMountH,
      collidableMeshes,
      raycaster,
      T,
    );
    const basinT = wallTangentAlongFace(basinWall, T);
    /* Opposite tangent from prior “toward solid wall” 1 ft — now 2 ft toward door/open side, same wall. */
    bp.add(basinT.clone().multiplyScalar(-slideSign * TWO_FT_M));
    const bShift = clampToBoundsXZ(bounds, bp.x, bp.z, margin);
    bp.x = bShift.x;
    bp.z = bShift.z;
    refineBasinMountOnWall(bp, basinWall, basinMountH, collidableMeshes, raycaster, T);
  }

  const dbgMat = new T.MeshBasicMaterial({
    color: 0xeab308,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    wireframe: true,
  });
  const dbgMatBasin = dbgMat.clone();
  dbgMatBasin.color.setHex(0xff44cc);

  let wcRoot = null;
  let basinRoot = null;

  try {
    const wcTargetH = T.MathUtils.clamp(minDim * 0.42, 0.42, 0.72);
    wcRoot = await loadGlbAutoScale(loader, WC_GLB_URL, wcTargetH);
    wcRoot.name = "WC_Toilet_Block";
    wcRoot.scale.multiplyScalar(PROP_SCALE_MULTIPLIER);
    wcRoot.updateMatrixWorld(true);
    wcRoot.position.set(wcFoot.x, floorY, wcFoot.z);
    /* Perpendicular to window wall: do not use (center − wcFoot) — that has tangent component and skews yaw ~45°. */
    const fwdIntoRoom = inwardWcH.clone();
    wcRoot.quaternion.copy(quatYFaceForwardXZ(fwdIntoRoom.x, fwdIntoRoom.z, T));
    if (WC_YAW_OFFSET_RAD !== 0) {
      wcRoot.rotateOnWorldAxis(new T.Vector3(0, 1, 0), WC_YAW_OFFSET_RAD);
    }
    wcRoot.updateMatrixWorld(true);
    const wcSnapMargin = 0.02;
    for (let i = 0; i < 4; i++) {
      snapBackToWallXZ(wcRoot, wcWall.point, wcWall.inward, wcSnapMargin, T);
      wcRoot.updateMatrixWorld(true);
      const wboxStep = new T.Box3().setFromObject(wcRoot);
      wcRoot.position.y += floorY - wboxStep.min.y;
      wcRoot.updateMatrixWorld(true);
    }
    // Keep WC centered on wall, then move it slightly backward (toward wall) per user request.
    wcRoot.position.x -= inwardWcH.x * WC_BACKWARD_SHIFT_M;
    wcRoot.position.z -= inwardWcH.z * WC_BACKWARD_SHIFT_M;
    if (WC_INWARD_SHIFT_M !== 0) {
      wcRoot.position.x += inwardWcH.x * WC_INWARD_SHIFT_M;
      wcRoot.position.z += inwardWcH.z * WC_INWARD_SHIFT_M;
    }
    wcRoot.updateMatrixWorld(true);
    {
      const wboxStep = new T.Box3().setFromObject(wcRoot);
      wcRoot.position.y += floorY - wboxStep.min.y;
      wcRoot.updateMatrixWorld(true);
    }
    wcRoot.traverse((ch) => {
      if (ch.isMesh) {
        ch.castShadow = true;
        ch.receiveShadow = true;
      }
    });
    group.add(wcRoot);
    addDebugBox(group, new T.Box3().setFromObject(wcRoot), "Toilet_Debug_WC_Box", T, dbgMat);
  } catch (e) {
    console.warn("WC load failed", e);
    setStatus?.(`Toilet WC load failed (${WC_GLB_URL}): ${e?.message || e}`);
  }

  try {
    const basinTarget = T.MathUtils.clamp(minDim * 0.34, 0.38, 0.58);
    basinRoot = await loadGlbAutoScale(loader, BASIN_GLB_URL, basinTarget);
    basinRoot.name = "Wash_Basin_Block";
    basinRoot.scale.multiplyScalar(PROP_SCALE_MULTIPLIER);
    basinRoot.updateMatrixWorld(true);
    basinRoot.position.set(bp.x, basinMountH, bp.z);
    const fwdBasin = new T.Vector3(center.x - bp.x, 0, center.z - bp.z).normalize();
    basinRoot.quaternion.copy(quatYFaceForwardXZ(fwdBasin.x, fwdBasin.z, T));
    basinRoot.updateMatrixWorld(true);
    snapBackToWallXZ(basinRoot, basinWall.point, basinWall.inward, 0.02, T);
    basinRoot.updateMatrixWorld(true);
    let bb = new T.Box3().setFromObject(basinRoot);
    basinRoot.position.y += basinMountH - bb.min.y;
    basinRoot.updateMatrixWorld(true);
    bb = new T.Box3().setFromObject(basinRoot);
    const wcBb = wcRoot ? new T.Box3().setFromObject(wcRoot) : null;
    if (wcBb && bb.intersectsBox(wcBb)) {
      basinRoot.position.add(inwardBH.clone().multiplyScalar(0.14));
      basinRoot.updateMatrixWorld(true);
      snapBackToWallXZ(basinRoot, basinWall.point, basinWall.inward, 0.02, T);
      basinRoot.updateMatrixWorld(true);
      bb = new T.Box3().setFromObject(basinRoot);
      basinRoot.position.y += basinMountH - bb.min.y;
      basinRoot.updateMatrixWorld(true);
    }
    basinRoot.traverse((ch) => {
      if (ch.isMesh) {
        ch.castShadow = true;
        ch.receiveShadow = true;
      }
    });
    applyBasinWhiteCeramic(basinRoot, T);
    group.add(basinRoot);
    addDebugBox(group, new T.Box3().setFromObject(basinRoot), "Toilet_Debug_Basin_Box", T, dbgMatBasin);

    // Animated drips falling from inside the basin bowl
    addBasinBowlDrips(group, { basinRoot, floorY, THREE: T });

    // Broken drain pipe leak under basin
    addBasinPipeLeak(group, { basinRoot, basinWall, floorY, bounds, THREE: T });
  } catch (e) {
    console.warn("Basin load failed", e);
    setStatus?.(`Basin load failed (${BASIN_GLB_URL}): ${e?.message || e}`);
  }

  addAnimatedWaterLeak(group, {
    wall: leakWall,
    floorY,
    roomH,
    bounds,
    leakT: leakBoxT,
    collidableMeshes,
    raycaster,
    rayDown,
    THREE: T,
  });

  addToiletFloorConstructionClutter(group, {
    THREE: T,
    bounds,
    floorY,
    margin,
    collidableMeshes,
    raycaster,
    rayDown,
    leakWall,
    roomH,
    leakT: leakBoxT,
    excludeRoots: [wcRoot, basinRoot],
    hints: debrisHints,
  });

  const dbgRoom = new T.Mesh(
    new T.BoxGeometry(size.x - 0.02, size.y - 0.02, size.z - 0.02),
    new T.MeshBasicMaterial({
      color: 0xeab308,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
    }),
  );
  dbgRoom.position.copy(center);
  dbgRoom.name = "ToiletBoundary_Debug";
  dbgRoom.visible = toiletHazardDebug || !!debugMode;
  group.add(dbgRoom);

  addWallNormalHelpers(group, walls, floorY, T);

  group.visible = true;
  scene.add(group);
  if (Array.isArray(hazardsArray)) hazardsArray.push(group);

  syncToiletRebuildDebugVisibility(scene, debugMode);

  group.userData.pickTargets = [];

  const placement = buildToiletPlacementRecord({
    zoneId: ctx.zoneId,
    bounds,
    wcRoot,
    basinRoot,
    THREE: T,
  });

  setStatus?.(
    `Toilet: WC + basin unchanged layout; leak pipe/box/wires + floor debris ×${PROP_SCALE_MULTIPLIER} (${windowCenters.length} IFC windows).`,
  );

  return {
    group,
    floorY,
    walls,
    leakZone: toiletLeakZoneBox,
    clickMarkers: group.userData.pickTargets,
    markerHelp: MARKER_HELP,
    placement,
  };
}

export { getRoomFloorY as getRoomFloorPlane, getRoomWallHits as getRoomWallPlanes };

export function pickToiletMarker(clientX, clientY, canvas, camera, group) {
  if (!group || !canvas || !camera) return null;
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);
  const markers = [];
  group.traverse((o) => {
    if (o.userData?.toiletMarker) markers.push(o);
  });
  if (markers.length === 0) return null;
  const hits = raycaster.intersectObjects(markers, true);
  if (hits.length === 0) return null;
  let g = hits[0].object;
  while (g && !g.userData?.markerId) g = g.parent;
  const id = g?.userData?.markerId;
  return id ? { markerId: id, help: MARKER_HELP[id] } : null;
}
