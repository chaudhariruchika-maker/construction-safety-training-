/**
 * Bedroom hazards aligned with the BEDROOM.png brief (reference: `E:\G-Model\BEDROOM.png`):
 * structural lintels over window openings, `/public/props` catalog GLBs when present,
 * simple procedural meshes otherwise (floating severity labels disabled for bedroom).
 */
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { getHazardPropInstance } from "../src/construction/hazardPropLoader.js";
import { createWallHangingCableBundleMeshes } from "./wallCableBundle.js";

const GROUP_NAME = "bedroom_reference_hazard_root";
/** Bottom of wall-mounted electrical enclosure clears the floor by this much (3 ft). */
const ELECTRICAL_BOX_CLEARANCE_ABOVE_FLOOR_M = 0.9144;
/** Served from `public/props/safety_cone.glb` (same file as `E:\G-Model\public\props\safety_cone.glb` on disk). */
const SAFETY_CONE_GLB_URL = "/props/safety_cone.glb";

function collectWindowAnchorsFromIfc(bounds, allIfcObjects, THREE, pad = 0.12) {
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
    const size = bbox.getSize(new THREE.Vector3());
    out.push({
      center: c.clone(),
      width: Math.max(size.x, size.z, 0.9),
    });
  }
  return out;
}

function defaultWindowAnchors(bounds, floorY, THREE) {
  const center = bounds.getCenter(new THREE.Vector3());
  const w = bounds.max.x - bounds.min.x;
  const d = bounds.max.z - bounds.min.z;
  // Window centre height matching typical tall construction-site glazing:
  // sill ~0.65 m, head ~2.15 m → centre 1.4 m above floor.
  const winY = floorY + 1.4;

  // The bedroom exterior corners are at max-X (right face) and min-Z (bottom face).
  // Place one window on each of the two perpendicular exterior walls so lintels
  // appear on both visible wall faces — matching the reference interior corner view.

  // Window 1 — on the min-Z wall face (Z = bounds.min.z, spanning along X).
  // Offset slightly toward centre in X so it doesn't crowd the max-X corner.
  const win1X = THREE.MathUtils.clamp(center.x - w * 0.08, bounds.min.x + 0.7, bounds.max.x - 0.7);
  const win1 = { center: new THREE.Vector3(win1X, winY, bounds.min.z), width: 1.08 };

  // Window 2 — on the max-X wall face (X = bounds.max.x, spanning along Z).
  // Offset slightly toward centre in Z so it doesn't crowd the min-Z corner.
  const win2Z = THREE.MathUtils.clamp(center.z + d * 0.08, bounds.min.z + 0.7, bounds.max.z - 0.7);
  const win2 = { center: new THREE.Vector3(bounds.max.x, winY, win2Z), width: 1.08 };

  return [win1, win2];
}

/**
 * Loads `public/props/safety_cone.glb`, scales to ~0.52 m tall, places origin at floor centre of bounds.
 * @returns {Promise<import("three").Object3D|null>}
 */
async function attachSafetyConeGlbBedroomCenter(THREE, parent, bounds, floorY) {
  const loader = new GLTFLoader();
  try {
    const gltf = await loader.loadAsync(SAFETY_CONE_GLB_URL);
    const model = gltf.scene || gltf.scenes?.[0];
    if (!model) return null;
    model.name = "bedroom_safety_cone_glb";
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 1e-6);
    const targetH = 0.52;
    model.scale.setScalar(targetH / maxDim);
    model.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(model);
    const c = bounds.getCenter(new THREE.Vector3());
    model.position.set(c.x, floorY - b2.min.y, c.z);
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    parent.add(model);
    return model;
  } catch (err) {
    console.warn(`[bedroom] Could not load ${SAFETY_CONE_GLB_URL} — copy cone to public/props/safety_cone.glb`, err);
    return null;
  }
}

/** For procedural bedroom fallback in app.js: cone on scene root + registered for clearHazards. */
export async function placeSafetyConeGlbBedroomMiddle(THREE, scene, hazardsArr, bounds, floorY) {
  const mesh = await attachSafetyConeGlbBedroomCenter(THREE, scene, bounds, floorY);
  if (mesh && hazardsArr) hazardsArr.push(mesh);
}

function clampXZ(THREE, bounds, x, z, margin) {
  return {
    x: THREE.MathUtils.clamp(x, bounds.min.x + margin, bounds.max.x - margin),
    z: THREE.MathUtils.clamp(z, bounds.min.z + margin, bounds.max.z - margin),
  };
}

function collectOpeningAnchorsFromIfc(bounds, allIfcObjects, THREE, keywords, pad = 0.16) {
  const out = [];
  if (!Array.isArray(allIfcObjects)) return out;
  const terms = Array.isArray(keywords) ? keywords.map((t) => String(t).toUpperCase()) : [String(keywords).toUpperCase()];
  const min = bounds.min.clone().add(new THREE.Vector3(-pad, -0.45, -pad));
  const max = bounds.max.clone().add(new THREE.Vector3(pad, 0.45, pad));
  const testBox = new THREE.Box3(min, max);
  for (const obj of allIfcObjects) {
    const text = `${obj.ifcType || ""} ${obj.objectType || ""} ${obj.name || ""}`.toUpperCase();
    if (!terms.some((term) => text.includes(term))) continue;
    const bbox = obj.bbox;
    if (!bbox) continue;
    const c = bbox.getCenter(new THREE.Vector3());
    if (!testBox.containsPoint(c)) continue;
    const size = bbox.getSize(new THREE.Vector3());
    out.push({
      center: c.clone(),
      width: Math.max(size.x, size.z, 0.9),
      height: Math.max(size.y, 1.1),
      size,
    });
  }
  return out;
}

function snapAnchorToNearestBedroomSurface(bounds, center, THREE, inset = 0.03) {
  const candidates = [
    { side: "minX", dist: Math.abs(center.x - bounds.min.x) },
    { side: "maxX", dist: Math.abs(bounds.max.x - center.x) },
    { side: "minZ", dist: Math.abs(center.z - bounds.min.z) },
    { side: "maxZ", dist: Math.abs(bounds.max.z - center.z) },
  ];
  candidates.sort((a, b) => a.dist - b.dist);
  const chosen = candidates[0]?.side || "minX";
  const snapped = center.clone();
  let inward = new THREE.Vector3(1, 0, 0);
  switch (chosen) {
    case "minX":
      snapped.x = bounds.min.x + inset;
      inward.set(1, 0, 0);
      break;
    case "maxX":
      snapped.x = bounds.max.x - inset;
      inward.set(-1, 0, 0);
      break;
    case "minZ":
      snapped.z = bounds.min.z + inset;
      inward.set(0, 0, 1);
      break;
    default:
      snapped.z = bounds.max.z - inset;
      inward.set(0, 0, -1);
      break;
  }
  const tangent = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), inward).normalize();
  return { center: snapped, side: chosen, inward, tangent };
}

function getWallPointForSide(bounds, side, y, along = 0, THREE, inset = 0.03, margin = 0.6) {
  const center = bounds.getCenter(new THREE.Vector3());
  const placement = snapAnchorToNearestBedroomSurface(
    bounds,
    new THREE.Vector3(
      side === "minX" ? bounds.min.x : side === "maxX" ? bounds.max.x : center.x,
      y,
      side === "minZ" ? bounds.min.z : side === "maxZ" ? bounds.max.z : center.z,
    ),
    THREE,
    inset,
  );
  const pt = placement.center.clone();
  if (side === "minX" || side === "maxX") {
    pt.z = THREE.MathUtils.clamp(center.z + along, bounds.min.z + margin, bounds.max.z - margin);
  } else {
    pt.x = THREE.MathUtils.clamp(center.x + along, bounds.min.x + margin, bounds.max.x - margin);
  }
  pt.y = y;
  placement.center.copy(pt);
  return placement;
}

function getPrimaryWindowAnchor(bounds, floorY, allIfcObjects, THREE) {
  const fromIfc = collectOpeningAnchorsFromIfc(bounds, allIfcObjects, THREE, ["WINDOW", "GLAZ"]);
  if (fromIfc.length > 0) {
    const best = fromIfc[0];
    const snapped = snapAnchorToNearestBedroomSurface(bounds, best.center, THREE);
    return {
      ...snapped,
      width: THREE.MathUtils.clamp(best.width, 0.95, 1.8),
      height: THREE.MathUtils.clamp(best.height, 1.0, 1.7),
    };
  }
  const center = bounds.getCenter(new THREE.Vector3());
  const fallback = new THREE.Vector3(bounds.max.x, floorY + 1.45, THREE.MathUtils.clamp(center.z + 0.35, bounds.min.z + 0.9, bounds.max.z - 0.9));
  const snapped = snapAnchorToNearestBedroomSurface(bounds, fallback, THREE);
  return { ...snapped, width: 1.15, height: 1.25 };
}

function getPrimaryDoorAnchor(bounds, floorY, allIfcObjects, THREE) {
  const fromIfc = collectOpeningAnchorsFromIfc(bounds, allIfcObjects, THREE, ["DOOR"]);
  if (fromIfc.length > 0) {
    const best = fromIfc[0];
    const snapped = snapAnchorToNearestBedroomSurface(bounds, best.center, THREE);
    return {
      ...snapped,
      width: THREE.MathUtils.clamp(best.width, 0.8, 1.3),
      height: THREE.MathUtils.clamp(best.height, 1.9, 2.3),
    };
  }
  const center = bounds.getCenter(new THREE.Vector3());
  const fallback = new THREE.Vector3(
    THREE.MathUtils.clamp(center.x - 0.35, bounds.min.x + 0.9, bounds.max.x - 0.9),
    floorY + 1.05,
    bounds.max.z,
  );
  const snapped = snapAnchorToNearestBedroomSurface(bounds, fallback, THREE);
  return { ...snapped, width: 0.95, height: 2.05 };
}

function computeBedroomElectricalListMarkerWorldPos(THREE, bounds, floorY, mountZ) {
  const wallX = bounds.min.x + 0.01;
  const depth = 0.092;
  const height = 0.29;
  const mountY = floorY + ELECTRICAL_BOX_CLEARANCE_ABOVE_FLOOR_M + height * 0.5;
  return new THREE.Vector3(wallX + depth + 0.18, mountY + height * 0.35, mountZ);
}

/** Vertical centre for Gemini tag above floor anchors (matches list-marker lift from ~floor bbox). */
function bedroomFloorHazardTagY(floorY) {
  return floorY + 0.42;
}

function computeBedroomLintelListMarkerWorldPos(THREE, bounds, floorY, windowMeta, roomCenter) {
  const wc = windowMeta.center.clone();
  const lintelY = THREE.MathUtils.clamp(
    Math.max(wc.y + 0.75, floorY + 2.0),
    floorY + 1.7,
    bounds.max.y - 0.1,
  );
  const raw = new THREE.Vector3(roomCenter.x - wc.x, 0, roomCenter.z - wc.z);
  if (raw.lengthSq() < 1e-6) raw.set(1, 0, 0);
  const ax = Math.abs(raw.x);
  const az = Math.abs(raw.z);
  const inward = ax >= az
    ? new THREE.Vector3(Math.sign(raw.x), 0, 0)
    : new THREE.Vector3(0, 0, Math.sign(raw.z));
  return new THREE.Vector3(wc.x, lintelY + 0.12, wc.z).addScaledVector(inward, 0.52);
}

/**
 * Floor anchor; when `root.userData.bedroomHazardsRef` is the room's `hazards` array (legacy build),
 * the anchor is pushed so registerPreset → registerInteractiveHazard draws one Gemini tag (no duplicate sprites).
 * Pass `hazardId` to mark this group as an interactive hazard marker (adds red sphere + ring, sets userData.type).
 */
function addWarningMarkerLabel(THREE, root, {
  markerPoint,
  hazard,
  risk,
  fix,
  /** Optional world-space position for the Gemini list sprite (panel centre). Overrides bbox lift when set. */
  listMarkerWorldPos,
  /** Hazard training data key (e.g. "loose_wire_floor"). When set, marker becomes interactive. */
  hazardId,
}) {
  const g = new THREE.Group();
  g.position.copy(markerPoint);
  const slug = String(hazard || "hazard")
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/gi, "")
    .slice(0, 48)
    .toLowerCase();
  g.name = `bedroom_warn_${slug || "marker"}`;

  const anchorMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.02,
    depthWrite: false,
    depthTest: false,
  });
  const anchor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.12), anchorMat);
  anchor.position.y = 0.04;
  g.add(anchor);

  if (hazardId) {
    // Invisible pick volume only — hazard feedback uses the shared blink highlight, not red beacons.
    const trigger = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 1.6, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    trigger.name = "hazardMarkerTrigger";
    trigger.position.y = 0.8;
    g.add(trigger);
  }

  g.userData = { ...(g.userData || {}), bedroomWarningMeta: { hazard, risk, fix } };
  if (listMarkerWorldPos) {
    g.userData.hazardListMarkerWorldPos = listMarkerWorldPos.clone();
  }
  if (hazardId) {
    g.userData.type = "hazardMarker";
    g.userData.hazardId = hazardId;
  }
  root.add(g);

  const hazardsRef = root.userData?.bedroomHazardsRef;
  if (Array.isArray(hazardsRef)) hazardsRef.push(g);

  return g;
}

function addHazardRecord(records, name, type, point, fix) {
  records.push({
    name,
    type,
    x: Number(point.x.toFixed(3)),
    y: Number(point.y.toFixed(3)),
    z: Number(point.z.toFixed(3)),
    fix,
  });
}

function addLooseWireFloorHazard(THREE, root, bounds, floorY, hazardReports) {
  const center = bounds.getCenter(new THREE.Vector3());
  const posXZ = clampXZ(THREE, bounds, center.x - 0.75, center.z - 0.42, 0.5);
  const pos = new THREE.Vector3(posXZ.x, floorY, posXZ.z);
  const darkCable = new THREE.MeshStandardMaterial({ color: 0x202020, roughness: 0.82, metalness: 0.08 });
  const orangeCable = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.74, metalness: 0.08 });

  const group = new THREE.Group();
  group.name = "bedroom_floor_loose_wire_hazard";
  group.userData.hazardLogic = { label: "Loose wire on floor", category: "floor", countMode: "single" };

  const coilA = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 10, 28), darkCable);
  coilA.rotation.x = Math.PI / 2;
  coilA.position.set(0, 0.022, 0);
  group.add(coilA);
  const coilB = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 10, 24), darkCable.clone());
  coilB.rotation.x = Math.PI / 2;
  coilB.rotation.z = 0.4;
  coilB.position.set(0.12, 0.019, -0.05);
  group.add(coilB);
  const strand1 = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.58, 6), orangeCable);
  strand1.rotation.z = 0.92;
  strand1.position.set(0.24, 0.012, -0.08);
  group.add(strand1);
  const strand2 = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.44, 6), orangeCable.clone());
  strand2.rotation.z = -0.76;
  strand2.position.set(-0.17, 0.012, 0.14);
  group.add(strand2);
  group.position.copy(pos);
  root.add(group);

  const markerXZ = clampXZ(THREE, bounds, pos.x + 0.38, pos.z + 0.24, 0.38);
  addWarningMarkerLabel(THREE, root, {
    markerPoint: new THREE.Vector3(markerXZ.x, floorY, markerXZ.z),
    hazard: "Loose wire on floor",
    risk: "Trip and electric shock",
    fix: "Secure wire along wall or use cable cover",
    hazardId: "loose_wire_floor",
  });
  addHazardRecord(hazardReports, "Loose wire on floor", "floor", pos, "Secure wire along wall or use cable cover");
}

function addSpillFloorHazard(THREE, root, bounds, floorY, hazardReports) {
  const center = bounds.getCenter(new THREE.Vector3());
  const posXZ = clampXZ(THREE, bounds, center.x + 0.32, center.z + 0.26, 0.55);
  const pos = new THREE.Vector3(posXZ.x, floorY, posXZ.z);

  const spill = new THREE.Mesh(
    new THREE.CircleGeometry(0.26, 30),
    new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.18,
      metalness: 0.05,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    }),
  );
  spill.rotation.x = -Math.PI / 2;
  spill.position.copy(pos).add(new THREE.Vector3(0, 0.004, 0));
  root.add(spill);

  const bucketMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.56, metalness: 0.28 });
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.22, 16), bucketMat);
  bucket.rotation.z = Math.PI * 0.46;
  bucket.rotation.y = 0.42;
  bucket.position.copy(pos).add(new THREE.Vector3(-0.18, 0.09, -0.12));
  root.add(bucket);

  const markerXZ = clampXZ(THREE, bounds, pos.x + 0.42, pos.z - 0.16, 0.4);
  addWarningMarkerLabel(THREE, root, {
    markerPoint: new THREE.Vector3(markerXZ.x, floorY, markerXZ.z),
    hazard: "Spilled paint on floor",
    risk: "Slip and skin exposure",
    fix: "Clean spill and store container safely",
    hazardId: "chemical_spill_floor",
  });
  addHazardRecord(hazardReports, "Spilled paint on floor", "floor", pos, "Clean spill and store container safely");
}

function addExposedElectricalBoardHazard(THREE, root, placement, floorY, hazardReports) {
  const boardDepth = 0.11;
  const group = new THREE.Group();
  group.name = "bedroom_wall_exposed_electrical_board";
  group.userData.hazardLogic = { label: "Exposed electrical board", category: "wall", countMode: "single" };
  group.position.copy(placement.center.clone().add(placement.inward.clone().multiplyScalar(boardDepth * 0.45)));

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(boardDepth, 0.34, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x5b6470, roughness: 0.52, metalness: 0.36 }),
  );
  group.add(body);
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.28, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x818b98, roughness: 0.44, metalness: 0.42 }),
  );
  door.position.set(boardDepth * 0.55, 0, -0.05);
  door.rotation.y = 1.02;
  group.add(door);
  for (const [dy, dz, clr] of [[0.1, -0.03, 0xef4444], [0.02, 0.02, 0xf59e0b], [-0.08, 0.06, 0x111827]]) {
    const wire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.42, 6),
      new THREE.MeshStandardMaterial({ color: clr, roughness: 0.74, metalness: 0.02 }),
    );
    wire.position.set(boardDepth * 0.46, dy, dz);
    wire.rotation.z = 1.12 - dy * 0.6;
    group.add(wire);
  }
  root.add(group);

  const markerPoint = placement.center.clone().add(placement.inward.clone().multiplyScalar(0.2));
  markerPoint.y = floorY + 1.05;
  addWarningMarkerLabel(THREE, root, {
    markerPoint,
    hazard: "Exposed electrical board with wires",
    risk: "Electric shock and arc flash",
    fix: "Isolate power and close the board with proper cover",
    hazardId: "exposed_electrical_board",
  });
  addHazardRecord(hazardReports, "Exposed electrical board with wires", "wall", placement.center, "Isolate power and close the board with proper cover");
}

function addDamagedWallHazard(THREE, root, placement, hazardReports) {
  const wallPoint = placement.center.clone().add(placement.inward.clone().multiplyScalar(0.014));
  const stain = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.72),
    new THREE.MeshStandardMaterial({
      color: 0x6b5a49,
      roughness: 0.98,
      metalness: 0,
      transparent: true,
      opacity: 0.74,
      side: THREE.DoubleSide,
    }),
  );
  stain.position.copy(wallPoint);
  stain.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), placement.inward);
  root.add(stain);

  const crackMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.96, metalness: 0 });
  for (const [tx, ty, len, rz] of [[-0.16, 0.12, 0.42, 0.26], [0.02, -0.08, 0.34, -0.44], [0.16, 0.19, 0.24, 0.8]]) {
    const crack = new THREE.Mesh(new THREE.BoxGeometry(len, 0.022, 0.008), crackMat);
    crack.position.copy(wallPoint)
      .add(placement.tangent.clone().multiplyScalar(tx))
      .add(new THREE.Vector3(0, ty, 0))
      .add(placement.inward.clone().multiplyScalar(0.004));
    crack.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), placement.inward);
    crack.rotateOnAxis(placement.inward, rz);
    root.add(crack);
  }

  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.28, 10),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.42, metalness: 0.72 }),
  );
  rod.position.copy(wallPoint)
    .add(placement.tangent.clone().multiplyScalar(0.26))
    .add(new THREE.Vector3(0, -0.06, 0))
    .add(placement.inward.clone().multiplyScalar(0.12));
  rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), placement.inward.clone().normalize());
  root.add(rod);

  const markerPoint = wallPoint.clone().add(placement.inward.clone().multiplyScalar(0.24));
  markerPoint.y += 0.04;
  addWarningMarkerLabel(THREE, root, {
    markerPoint,
    hazard: "Cracked damp wall with sharp rod",
    risk: "Cuts and wall failure from moisture damage",
    fix: "Repair crack, stop leak, and remove sharp projection",
  });
  addHazardRecord(hazardReports, "Cracked damp wall with sharp rod", "wall", placement.center, "Repair crack, stop leak, and remove sharp projection");
}

function addCeilingHazard(THREE, root, bounds, floorY, hazardReports) {
  const center = bounds.getCenter(new THREE.Vector3());
  const ceilY = bounds.max.y - 0.028;
  const hazardPoint = new THREE.Vector3(center.x + 0.22, ceilY, center.z - 0.24);

  const stain = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.58),
    new THREE.MeshStandardMaterial({
      color: 0x6b5b46,
      roughness: 0.98,
      metalness: 0,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
  );
  stain.rotation.x = Math.PI / 2;
  stain.rotation.z = -0.22;
  stain.position.copy(hazardPoint).add(new THREE.Vector3(0, -0.004, 0));
  root.add(stain);

  const brokenPatch = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.05, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x80766a, roughness: 0.94, metalness: 0.03 }),
  );
  brokenPatch.position.copy(hazardPoint).add(new THREE.Vector3(-0.08, -0.04, 0.06));
  brokenPatch.rotation.set(0.14, 0.18, 0.08);
  root.add(brokenPatch);

  for (const offset of [-0.08, 0, 0.08]) {
    const rebar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.32, 10),
      new THREE.MeshStandardMaterial({ color: 0x8f949c, roughness: 0.48, metalness: 0.68 }),
    );
    rebar.rotation.z = Math.PI / 2;
    rebar.position.copy(hazardPoint).add(new THREE.Vector3(offset, -0.07, -0.02));
    root.add(rebar);
  }

  const hangingWire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.009, 0.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x202020, roughness: 0.78, metalness: 0.04 }),
  );
  hangingWire.position.copy(hazardPoint).add(new THREE.Vector3(0.18, -0.28, 0.14));
  root.add(hangingWire);

  const markerPoint = hazardPoint.clone().add(new THREE.Vector3(0, -0.56, 0));
  addWarningMarkerLabel(THREE, root, {
    markerPoint,
    hazard: "Broken ceiling plaster and hanging wire",
    risk: "Falling material and electric shock",
    fix: "Barricade area and repair ceiling before access",
    labelLift: 0.54,
    hazardId: "broken_ceiling",
  });
  addHazardRecord(hazardReports, "Broken ceiling plaster and hanging wire", "ceiling", hazardPoint, "Barricade area and repair ceiling before access");
}

function addWindowHazard(THREE, root, windowAnchor, hazardReports) {
  const windowCenter = windowAnchor.center.clone().add(windowAnchor.inward.clone().multiplyScalar(0.02));
  const paneMat = new THREE.MeshStandardMaterial({
    color: 0x9bd2ff,
    roughness: 0.1,
    metalness: 0.18,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });
  for (const [tx, ty, sx, sy, rz] of [[-0.24, 0.12, 0.34, 0.28, 0.12], [0.2, -0.08, 0.26, 0.2, -0.28], [0.04, 0.24, 0.18, 0.16, 0.42]]) {
    const shard = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), paneMat.clone());
    shard.position.copy(windowCenter)
      .add(windowAnchor.tangent.clone().multiplyScalar(tx))
      .add(new THREE.Vector3(0, ty, 0))
      .add(windowAnchor.inward.clone().multiplyScalar(0.01));
    shard.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), windowAnchor.inward);
    shard.rotateOnAxis(windowAnchor.inward, rz);
    root.add(shard);
  }

  const crackMat = new THREE.MeshStandardMaterial({ color: 0x17212b, roughness: 0.9, metalness: 0 });
  for (const [tx, ty, len, rz] of [[0, 0, 0.58, 0.18], [-0.12, 0.16, 0.32, -0.66], [0.18, -0.14, 0.26, 0.88]]) {
    const crack = new THREE.Mesh(new THREE.BoxGeometry(len, 0.012, 0.006), crackMat);
    crack.position.copy(windowCenter)
      .add(windowAnchor.tangent.clone().multiplyScalar(tx))
      .add(new THREE.Vector3(0, ty, 0))
      .add(windowAnchor.inward.clone().multiplyScalar(0.012));
    crack.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), windowAnchor.inward);
    crack.rotateOnAxis(windowAnchor.inward, rz);
    root.add(crack);
  }

  const lintelY = windowAnchor.center.y + windowAnchor.height * 0.5 + 0.22;
  const lintelGroup = new THREE.Group();
  const lintel = new THREE.Mesh(
    buildBentBeam(THREE, Math.max(windowAnchor.width * 1.35, 1.15), 0.15, 0.16, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: 0x877d72, roughness: 0.92, metalness: 0.05 }),
  );
  lintelGroup.add(lintel);
  lintelGroup.position.copy(windowAnchor.center)
    .add(new THREE.Vector3(0, lintelY - windowAnchor.center.y, 0))
    .add(windowAnchor.inward.clone().multiplyScalar(0.08));
  lintelGroup.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), windowAnchor.tangent);
  lintelGroup.rotation.z += 0.07;
  root.add(lintelGroup);

  const markerPoint = windowAnchor.center.clone()
    .add(windowAnchor.inward.clone().multiplyScalar(0.24))
    .add(new THREE.Vector3(0, -0.54, 0));
  addWarningMarkerLabel(THREE, root, {
    markerPoint,
    hazard: "Broken window glass and bent lintel",
    risk: "Cuts and failure above the opening",
    fix: "Replace glazing and shore then repair the lintel",
    hazardId: "broken_window_glass",
  });
  addHazardRecord(hazardReports, "Broken window glass and bent lintel", "window", windowAnchor.center, "Replace glazing and shore then repair the lintel");
}

function addDoorHazard(THREE, root, doorAnchor, floorY, hazardReports) {
  const blockCenter = doorAnchor.center.clone().add(doorAnchor.inward.clone().multiplyScalar(0.42));
  blockCenter.y = floorY;
  const bagMat = new THREE.MeshStandardMaterial({ color: 0xb7b0a0, roughness: 0.97, metalness: 0.01 });
  for (const [tx, tz, ry] of [[-0.14, 0.02, 0.08], [0.08, -0.08, -0.22], [0.24, 0.06, 0.16]]) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.22), bagMat.clone());
    bag.name = "door_cement_debris_bag";
    bag.position.copy(blockCenter)
      .add(doorAnchor.tangent.clone().multiplyScalar(tx))
      .add(doorAnchor.inward.clone().multiplyScalar(tz))
      .add(new THREE.Vector3(0, 0.06, 0));
    bag.rotation.y = ry;
    root.add(bag);
  }

  const frameEdge = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.34, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x8f949c, roughness: 0.42, metalness: 0.74 }),
  );
  frameEdge.position.copy(doorAnchor.center)
    .add(doorAnchor.tangent.clone().multiplyScalar(doorAnchor.width * 0.46))
    .add(new THREE.Vector3(0, 0.18, 0))
    .add(doorAnchor.inward.clone().multiplyScalar(0.08));
  frameEdge.rotation.z = 0.46;
  root.add(frameEdge);

  const markerPoint = doorAnchor.center.clone()
    .add(doorAnchor.inward.clone().multiplyScalar(0.32))
    .add(new THREE.Vector3(0, -0.86, 0));
  markerPoint.y = floorY;
  addWarningMarkerLabel(THREE, root, {
    markerPoint,
    hazard: "Blocked door exit with sharp frame edge",
    risk: "Delayed escape and cut injury",
    fix: "Clear the exit path and repair the damaged frame",
  });
  addHazardRecord(hazardReports, "Blocked door exit with sharp frame edge", "door", doorAnchor.center, "Clear the exit path and repair the damaged frame");
}

/** Thin ribbon that follows the parabolic top surface of the bent beam (for crack overlay). */
function buildBentRibbon(THREE, span, ribbonZ, yBase, sag, nSegs) {
  const pos = [];
  const idx = [];
  for (let i = 0; i <= nSegs; i++) {
    const u = i / nSegs;
    const t = 2 * u - 1;
    const y = yBase - sag * (1 - t * t);
    const x = (u - 0.5) * span;
    pos.push(x, y, -ribbonZ / 2);
    pos.push(x, y,  ribbonZ / 2);
  }
  for (let i = 0; i < nSegs; i++) {
    const a = i * 2, b = (i + 1) * 2;
    idx.push(a, b, b + 1, a, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Build a bent beam BufferGeometry that sags downward in the middle (parabolic). */
function buildBentBeam(THREE, span, beamH, beamD, sag, nSegs) {
  const pos = [];
  const idx = [];
  // 4 vertices per cross-section: 0=TF,1=TBk,2=BF,3=BBk (top/bot, front/back)
  for (let i = 0; i <= nSegs; i++) {
    const u = i / nSegs;
    const t = 2 * u - 1;                    // -1..1
    const yOff = -sag * (1 - t * t);        // parabola: 0 at ends, -sag at centre
    const x = (u - 0.5) * span;
    const yT = beamH / 2 + yOff;
    const yB = -beamH / 2 + yOff;
    pos.push(x, yT,  beamD / 2);   // TF
    pos.push(x, yT, -beamD / 2);   // TBk
    pos.push(x, yB,  beamD / 2);   // BF
    pos.push(x, yB, -beamD / 2);   // BBk
  }
  for (let i = 0; i < nSegs; i++) {
    const a = i * 4, b = (i + 1) * 4;
    const [TF0,TBk0,BF0,BBk0] = [a,a+1,a+2,a+3];
    const [TF1,TBk1,BF1,BBk1] = [b,b+1,b+2,b+3];
    // top
    idx.push(TBk0,TBk1,TF1, TBk0,TF1,TF0);
    // bottom
    idx.push(BF0,BF1,BBk1, BF0,BBk1,BBk0);
    // front (+Z)
    idx.push(BF0,TF0,TF1, BF0,TF1,BF1);
    // back (-Z)
    idx.push(TBk0,BBk0,BBk1, TBk0,BBk1,TBk1);
  }
  // end caps
  idx.push(0,1,3, 0,3,2);                        // left  (-X)
  const R = nSegs * 4;
  idx.push(R+1,R+0,R+2, R+1,R+2,R+3);           // right (+X)
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Sagging / cracked lintel matching the UNSAFE LINTEL reference (first window only). */
function addBentLintel(THREE, root, bounds, floorY, windowAnchor, roomCenter) {
  const wc = windowAnchor.center || windowAnchor;
  const windowWidth = THREE.MathUtils.clamp(windowAnchor.width || 1.08, 0.8, 1.8);
  const raw = new THREE.Vector3(roomCenter.x - wc.x, 0, roomCenter.z - wc.z);
  if (raw.lengthSq() < 1e-6) raw.set(1, 0, 0);
  const ax = Math.abs(raw.x), az = Math.abs(raw.z);
  const inward = ax >= az
    ? new THREE.Vector3(Math.sign(raw.x), 0, 0)
    : new THREE.Vector3(0, 0, Math.sign(raw.z));
  const tangent = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), inward).normalize();
  // Always place at a proper lintel height — ignore IFC Y which can be near-floor for some openings.
  const lintelY = THREE.MathUtils.clamp(floorY + 2.45, floorY + 1.9, bounds.max.y - 0.08);

  const span  = windowWidth * 2;
  const beamH = 0.16;
  const beamD = 0.18;
  const SAG   = 0.11;   // 11 cm centre sag — clearly visible

  // ── Bent concrete beam ──
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x8b857d, roughness: 0.92, metalness: 0.08, side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(buildBentBeam(THREE, span, beamH, beamD, SAG, 20), concreteMat);

  // ── Bearing pads at each end ──
  const padMat = new THREE.MeshStandardMaterial({ color: 0x8a8a92, roughness: 0.9, metalness: 0.1 });
  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.046, beamH + 0.01, beamD + 0.01), padMat);
    pad.position.set(side * (span * 0.5 - 0.023), 0, 0);
    beam.add(pad);
  }

  // ── Crack: follows the bent top surface so it sits flush with no gap ──
  const crackMat = new THREE.MeshStandardMaterial({
    color: 0x151210, roughness: 0.98, metalness: 0.0, side: THREE.DoubleSide,
  });
  // Main longitudinal crack ribbon — curved to match beam top
  const crack = new THREE.Mesh(
    buildBentRibbon(THREE, span * 0.78, beamD * 0.18, beamH / 2 + 0.002, SAG, 20),
    crackMat,
  );
  beam.add(crack);
  // Short transverse hairlines — also follow the curve at their X position
  for (const ox of [-0.18, 0, 0.18]) {
    const t = ox * 2;   // -1..1 range for parabola
    const yOff = -SAG * (1 - t * t);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.005, beamD * 0.55), crackMat);
    hl.position.set(ox * span * 0.5, beamH / 2 + 0.002 + yOff, 0);
    beam.add(hl);
  }

  // ── Gap: dark void between lintel ends and masonry above ──
  const gapMat = new THREE.MeshStandardMaterial({
    color: 0x0a0905, roughness: 1.0, metalness: 0.0,
  });
  for (const side of [-1, 1]) {
    const gap = new THREE.Mesh(new THREE.BoxGeometry(span * 0.22, 0.028, beamD * 1.02), gapMat);
    // Gap sits above the beam end (ends haven't sagged, masonry has separated there)
    gap.position.set(side * span * 0.37, beamH / 2 + 0.014, 0);
    beam.add(gap);
  }

  const g = new THREE.Group();
  g.add(beam);
  const pos = new THREE.Vector3(wc.x, lintelY, wc.z);
  pos.addScaledVector(inward, beamD * 0.5 - 0.015);
  g.position.copy(pos);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tangent);
  root.add(g);
}

function addLintel(THREE, root, bounds, floorY, windowAnchor, roomCenter) {
  const wc = windowAnchor.center || windowAnchor;
  const windowWidth = THREE.MathUtils.clamp(windowAnchor.width || 1.08, 0.8, 1.8);
  // Compute raw inward direction then SNAP to the nearest cardinal axis so the
  // lintel is always perpendicular to one of the four walls (never diagonal).
  const raw = new THREE.Vector3(roomCenter.x - wc.x, 0, roomCenter.z - wc.z);
  if (raw.lengthSq() < 1e-6) raw.set(1, 0, 0);
  const ax = Math.abs(raw.x);
  const az = Math.abs(raw.z);
  // Pick the dominant axis and zero out the other — gives a clean ±X or ±Z normal.
  const inward = ax >= az
    ? new THREE.Vector3(Math.sign(raw.x), 0, 0)
    : new THREE.Vector3(0, 0, Math.sign(raw.z));

  // Tangent runs ALONG the wall face (perpendicular to inward, in XZ plane).
  const tangent = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), inward).normalize();

  // Lintel centre Y: window head ≈ wc.y + 0.75 m (half of a 1.5 m window above centre).
  // Minimum floor + 2.0 m so it sits near the top of a tall opening.
  const lintelY = THREE.MathUtils.clamp(
    Math.max(wc.y + 0.75, floorY + 2.0),
    floorY + 1.7,
    bounds.max.y - 0.1,
  );

  const span = windowWidth * 2; // widen lintel to 2x requested size
  const beamH = 0.16;  // lintel height
  const beamD = 0.18;  // shallower depth so it reads as a lintel, not a ceiling box

  const concrete = new THREE.MeshStandardMaterial({ color: 0x8b857d, roughness: 0.92, metalness: 0.08 });
  const concreteCap = new THREE.MeshStandardMaterial({ color: 0x9c958c, roughness: 0.9, metalness: 0.06 });

  const beam = new THREE.Mesh(new THREE.BoxGeometry(span, beamH, beamD), concrete);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(span, 0.045, beamD * 1.04), concreteCap);
  cap.position.y = beamH * 0.5 + 0.025;

  // Bearing pads on each end (concrete nib visible at wall sides of lintel).
  const padMat = new THREE.MeshStandardMaterial({ color: 0x8a8a92, roughness: 0.9, metalness: 0.1 });
  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.045, beamH + 0.01, beamD + 0.01), padMat);
    pad.position.set(side * (span * 0.5 - 0.0225), 0, 0);
    beam.add(pad);
  }

  const g = new THREE.Group();
  g.add(beam);
  g.add(cap);

  // Position: XZ from window anchor (ON the wall face), Y = lintel centre.
  // Shift HALF the depth INTO the wall so it looks embedded (not floating in room).
  const pos = new THREE.Vector3(wc.x, lintelY, wc.z);
  // Keep lintel centred on the window opening (was shifted along tangent and read as “off window”).
  pos.addScaledVector(inward, beamD * 0.5 - 0.015); // tuck into wall face
  g.position.copy(pos);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tangent);
  root.add(g);
}

function addUnderBenchCarpentryClutter(THREE, root, floorY, benchPos) {
  const chipMat = new THREE.MeshStandardMaterial({ color: 0x8a6338, roughness: 0.95, metalness: 0.02 });
  const toolMetal = new THREE.MeshStandardMaterial({ color: 0x777d86, roughness: 0.44, metalness: 0.82 });
  const toolWood = new THREE.MeshStandardMaterial({ color: 0x7b5329, roughness: 0.9, metalness: 0.03 });

  const chipOffsets = [
    [-0.48, -0.08, 0.28, 0.05, 0.12],
    [-0.32, 0.12, -0.46, 0.04, 0.18],
    [-0.12, -0.06, 0.36, 0.035, 0.11],
    [0.12, 0.08, -0.28, 0.045, 0.15],
    [0.34, -0.12, 0.22, 0.03, 0.1],
    [0.5, 0.02, -0.4, 0.04, 0.16],
    [0.22, 0.18, 0.4, 0.03, 0.1],
  ];
  for (const [ox, oz, ry, th, len] of chipOffsets) {
    const chip = new THREE.Mesh(new THREE.BoxGeometry(len, th, 0.035), chipMat.clone());
    chip.position.set(benchPos.x + ox, floorY + th * 0.5, benchPos.z + oz);
    chip.rotation.y = ry;
    chip.rotation.z = (ox + oz) * 0.08;
    root.add(chip);
  }

  const sawHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.18, 8), toolWood);
  sawHandle.rotation.z = Math.PI / 2;
  sawHandle.rotation.y = 0.48;
  sawHandle.position.set(benchPos.x + 0.14, floorY + 0.02, benchPos.z + 0.16);
  root.add(sawHandle);
  const sawBlade = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.022, 0.05), toolMetal);
  sawBlade.rotation.y = 0.48;
  sawBlade.position.set(benchPos.x + 0.26, floorY + 0.022, benchPos.z + 0.21);
  root.add(sawBlade);

  const hammerHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.28, 8), toolWood.clone());
  hammerHandle.rotation.z = Math.PI / 2;
  hammerHandle.rotation.y = -0.78;
  hammerHandle.position.set(benchPos.x - 0.2, floorY + 0.018, benchPos.z - 0.05);
  root.add(hammerHandle);
  const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.042), toolMetal.clone());
  hammerHead.position.set(benchPos.x - 0.1, floorY + 0.028, benchPos.z - 0.14);
  root.add(hammerHead);

  const square = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.16), toolMetal.clone());
  square.position.set(benchPos.x + 0.02, floorY + 0.012, benchPos.z - 0.24);
  square.rotation.y = 0.24;
  root.add(square);
}

function tryPlaceProp(cache, id, THREE, root, position, rotationY, maxSize) {
  const inst = getHazardPropInstance(cache, id);
  if (!inst) return false;
  inst.position.copy(position);
  inst.rotation.y = rotationY;
  inst.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inst, true);
  if (!box.isEmpty()) {
    const sz = box.getSize(new THREE.Vector3());
    const m = Math.max(sz.x, sz.y, sz.z, 1e-6);
    if (m > maxSize) inst.scale.multiplyScalar(maxSize / m);
    inst.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(inst, true);
    inst.position.y += position.y - b2.min.y;
  }
  root.add(inst);
  return true;
}

/**
 * Wall-mounted exposed metal enclosure with PVC surface conduit running along the wall face.
 * The box open face (door) points INTO the room (+X direction for min-X wall).
 * Conduit is mounted on the WALL SURFACE (back/wall side of box) — correct for exposed installations.
 * Group origin: geometric centre of enclosure; +X = into room, +Y = up, +Z = along wall.
 */
function addWallMountedExposedElectricalWithConduit(THREE, root, bounds, floorY, centerZ) {
  const wallX = bounds.min.x + 0.01;
  const mountZ = THREE.MathUtils.clamp(centerZ, bounds.min.z + 0.45, bounds.max.z - 0.45);

  const depth = 0.092;
  const height = 0.29;
  const width = 0.24;
  const mountY = floorY + ELECTRICAL_BOX_CLEARANCE_ABOVE_FLOOR_M + height * 0.5;

  const group = new THREE.Group();
  group.name = "bedroom_exposed_elec_wall_box";
  // Box sits flush on wall: back face at wallX, front face (door) faces +X into room
  group.position.set(wallX + depth * 0.5, mountY, mountZ);

  const steel = new THREE.MeshStandardMaterial({ color: 0x5a5e68, roughness: 0.55, metalness: 0.42 });
  const steelDark = new THREE.MeshStandardMaterial({ color: 0x3d4048, roughness: 0.62, metalness: 0.35 });
  const steelFront = new THREE.MeshStandardMaterial({ color: 0x6e7480, roughness: 0.45, metalness: 0.5 });
  const pvc = new THREE.MeshStandardMaterial({ color: 0x8b9099, roughness: 0.78, metalness: 0.08 });
  const pvcJoint = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.72, metalness: 0.12 });
  const copper = new THREE.MeshStandardMaterial({ color: 0xc67f43, roughness: 0.42, metalness: 0.65 });
  const wireRed = new THREE.MeshStandardMaterial({ color: 0xcc2222, roughness: 0.55, metalness: 0.05 });
  const wireBlack = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.6, metalness: 0.05 });

  // Back mounting plate on wall surface
  const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.014, height + 0.04, width + 0.03), steelDark);
  backPlate.position.set(-depth * 0.5 - 0.004, 0, 0);
  group.add(backPlate);

  // Enclosure body — centered, protrudes from wall into room
  const enclosure = new THREE.Mesh(new THREE.BoxGeometry(depth, height, width), steel);
  group.add(enclosure);

  // Front panel (lighter so it reads as the ROOM-FACING face)
  const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(0.006, height - 0.01, width - 0.01), steelFront);
  frontPanel.position.set(depth * 0.5 + 0.002, 0, 0);
  group.add(frontPanel);

  // Door swings OUTWARD into room (rotation in –Z direction from door pivot)
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.014, height - 0.045, width * 0.48), steelDark);
  door.position.set(depth * 0.5 + 0.007, 0.01, -width * 0.26);
  door.rotation.y = 1.05; // open ~60°, swinging toward room/+Z side — clearly visible from room
  group.add(door);

  // Conduit exits from WALL SIDE (back face, –X local = wall surface), not room face.
  // This is correct for surface-mounted / exposed conduit running along the wall.
  const wallPx = -depth * 0.5 + 0.005;
  const halfH = height * 0.5;

  // --- Top-right conduit exit: vertical riser going UP then bending +Z along wall ---
  const zPipeR = width * 0.32;
  let yTop = halfH;

  const nippleTopR = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.065, 12), pvc);
  yTop += 0.0325;
  nippleTopR.position.set(wallPx, yTop, zPipeR);
  group.add(nippleTopR);
  yTop += 0.0325;

  const coupTopR = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 12), pvcJoint);
  yTop += 0.02;
  coupTopR.position.set(wallPx, yTop, zPipeR);
  group.add(coupTopR);
  yTop += 0.02;

  const vRiseLen = 0.38;
  const vertR = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, vRiseLen, 12), pvc);
  vertR.position.set(wallPx, yTop + vRiseLen * 0.5, zPipeR);
  group.add(vertR);
  yTop += vRiseLen;

  // 90° elbow bending into +Z (along wall)
  const elbowR = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.017, 8, 14, Math.PI / 2), pvc);
  elbowR.rotation.x = Math.PI / 2;
  elbowR.position.set(wallPx, yTop + 0.046, zPipeR - 0.001);
  group.add(elbowR);

  const horizLenR = 0.44;
  const hyR = yTop + 0.048;
  const horizR = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, horizLenR, 12), pvc);
  horizR.rotation.x = Math.PI / 2;
  horizR.position.set(wallPx, hyR, zPipeR + horizLenR * 0.5 + 0.046);
  group.add(horizR);

  const coupEndR = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.034, 12), pvcJoint);
  coupEndR.rotation.x = Math.PI / 2;
  coupEndR.position.set(wallPx, hyR, zPipeR + horizLenR + 0.058);
  group.add(coupEndR);

  // --- Top-left conduit: stub going –Z direction (second conduit run along wall) ---
  const zPipeL = -width * 0.28;
  const nippleTopL = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.058, 10), pvc);
  nippleTopL.position.set(wallPx, halfH + 0.029, zPipeL);
  group.add(nippleTopL);

  const elbowL = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.016, 8, 14, Math.PI / 2), pvc);
  elbowL.rotation.x = -Math.PI / 2;
  elbowL.position.set(wallPx, halfH + 0.042, zPipeL + 0.001);
  group.add(elbowL);

  const horizLenL = 0.28;
  const horizL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, horizLenL, 10), pvc);
  horizL.rotation.x = Math.PI / 2;
  horizL.position.set(wallPx, halfH + 0.078, zPipeL - horizLenL * 0.5 - 0.04);
  group.add(horizL);

  // --- Bottom conduit stub (coming from below) ---
  const nippleBtm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 10), pvc);
  nippleBtm.position.set(wallPx, -halfH - 0.06, 0);
  group.add(nippleBtm);

  const capBtm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.028, 10), pvcJoint);
  capBtm.position.set(wallPx, -halfH - 0.134, 0);
  group.add(capBtm);

  // --- Loose copper conductors hang from FRONT FACE (room side) — exposed hazard ---
  for (let i = 0; i < 9; i++) {
    const mat = i % 3 === 0 ? wireRed : i % 3 === 1 ? wireBlack : copper;
    const len = 0.18 + (i % 4) * 0.07;
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.006, len, 6), mat);
    strand.rotation.z = 0.45 + i * 0.14;
    strand.rotation.x = 0.28 + (i % 3) * 0.16;
    strand.position.set(
      depth * 0.5 + 0.04 + (i % 3) * 0.022,   // hang from front face into room
      -height * 0.25 - 0.06 - (i % 2) * 0.05,
      -width * 0.15 + i * 0.034,
    );
    group.add(strand);
  }

  // Earth sheath cable draping from bottom-front
  const earthSheath = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.42, 8),
    new THREE.MeshStandardMaterial({ color: 0xd4b830, roughness: 0.55, metalness: 0.18 }),
  );
  earthSheath.rotation.z = 0.78;
  earthSheath.rotation.x = 0.12;
  earthSheath.position.set(depth * 0.5 + 0.055, -height * 0.35, width * 0.08);
  group.add(earthSheath);

  // Conduit saddle clips on wall plate (visual detail)
  for (let s = 0; s < 3; s++) {
    const clip = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 10, Math.PI), pvcJoint);
    clip.rotation.z = Math.PI / 2;
    clip.position.set(wallPx - 0.008, halfH + 0.12 + s * 0.14, zPipeR);
    group.add(clip);
  }

  root.add(group);

  // Return label position in front of box (into room)
  const labelPos = new THREE.Vector3(wallX + depth + 0.18, mountY + height * 0.35, mountZ);
  return labelPos;
}

/** Secondary smaller junction box on same wall, linked by horizontal conduit run. */
function addSecondaryJunctionBox(THREE, root, bounds, floorY, mainZ) {
  const wallX = bounds.min.x + 0.01;
  const depth = 0.06;
  const height = 0.16;
  const width = 0.14;
  const mountY = floorY + ELECTRICAL_BOX_CLEARANCE_ABOVE_FLOOR_M + 0.38;
  const jz = THREE.MathUtils.clamp(mainZ + 0.52, bounds.min.z + 0.25, bounds.max.z - 0.2);

  const g = new THREE.Group();
  g.name = "bedroom_junction_box_secondary";
  g.position.set(wallX + depth * 0.5, mountY, jz);

  const steel = new THREE.MeshStandardMaterial({ color: 0x606470, roughness: 0.6, metalness: 0.4 });
  const steelDk = new THREE.MeshStandardMaterial({ color: 0x3a3d45, roughness: 0.68, metalness: 0.35 });
  const pvc = new THREE.MeshStandardMaterial({ color: 0x8b9099, roughness: 0.78, metalness: 0.08 });

  const box = new THREE.Mesh(new THREE.BoxGeometry(depth, height, width), steel);
  g.add(box);
  const bp = new THREE.Mesh(new THREE.BoxGeometry(0.01, height + 0.02, width + 0.018), steelDk);
  bp.position.set(-depth * 0.5 - 0.003, 0, 0);
  g.add(bp);

  // Conduit link going in –Z back to main box
  const linkLen = 0.46;
  const link = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, linkLen, 10), pvc);
  link.rotation.x = Math.PI / 2;
  link.position.set(-depth * 0.5 + 0.005, 0.04, -linkLen * 0.5 - 0.01);
  g.add(link);

  root.add(g);
}

/** Yellow-and-black caution tape strung between two anchor points at knee–waist height. */
function addCautionTape(THREE, root, fromPos, toPos, height) {
  const tapeY = height;
  const dir = new THREE.Vector3().subVectors(toPos, fromPos);
  const len = dir.length();
  if (len < 0.1) return;
  dir.normalize();

  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xf5c800, roughness: 0.85, metalness: 0.0, side: 2 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.88, metalness: 0.0, side: 2 });

  // Tape ribbon as a thin horizontal box
  const tape = new THREE.Mesh(new THREE.BoxGeometry(len, 0.072, 0.004), tapeMat);
  const mid = new THREE.Vector3().addVectors(fromPos, toPos).multiplyScalar(0.5);
  tape.position.set(mid.x, tapeY, mid.z);
  const angle = Math.atan2(dir.x, dir.z);
  tape.rotation.y = angle;
  root.add(tape);

  // Black diagonal stripes across tape
  const stripeCount = Math.max(3, Math.round(len / 0.14));
  for (let i = 0; i < stripeCount; i++) {
    const t = (i + 0.5) / stripeCount;
    const sp = new THREE.Vector3().lerpVectors(fromPos, toPos, t);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.075, 0.006), blackMat);
    stripe.position.set(sp.x, tapeY, sp.z);
    stripe.rotation.y = angle + Math.PI * 0.18;
    root.add(stripe);
  }

  // Anchor posts (thin metal stakes)
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.45, metalness: 0.55 });
  for (const p of [fromPos, toPos]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, tapeY * 2, 8), postMat);
    post.position.set(p.x, tapeY, p.z);
    root.add(post);
  }
}

/** Procedural electric space heater — a common bedroom construction hazard (fire risk). */
function addSpaceHeater(THREE, root, pos, rotY) {
  const g = new THREE.Group();
  g.name = "bedroom_space_heater";
  g.position.copy(pos);
  g.rotation.y = rotY;

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.65, metalness: 0.3 });
  const grillMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.7, metalness: 0.55 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xff4500, roughness: 0.4, metalness: 0.0, emissive: 0xff2200, emissiveIntensity: 0.45,
  });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.6, metalness: 0.4 });

  // Main body
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.16), bodyMat);
  body.position.y = 0.17 + 0.06;
  g.add(body);

  // Heating grill strips (horizontal, visible from front +X)
  for (let r = 0; r < 5; r++) {
    const grill = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.018, 0.14), grillMat);
    grill.position.set(0.143, 0.12 + r * 0.055, 0);
    g.add(grill);
  }

  // Glowing element (visible through grill)
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.21, 0.10), glowMat);
  glow.position.set(0.13, 0.22, 0);
  g.add(glow);

  // Base legs
  for (const lz of [-0.06, 0.06]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.025), legMat);
    leg.position.set(0, 0.03, lz);
    g.add(leg);
  }

  // Power cable running from heater across floor
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.8, metalness: 0.05 });
  for (let s = 0; s < 6; s++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6), cableMat);
    seg.rotation.x = Math.PI / 2;
    seg.rotation.z = (s % 2) * 0.15;
    seg.position.set(-0.08 - s * 0.17, 0.012, 0.04 + (s % 2) * 0.06);
    g.add(seg);
  }

  root.add(g);
}

/** Slip-hazard floor sign (yellow diamond shape on a stake). */
function addSlipHazardSign(THREE, root, pos) {
  const g = new THREE.Group();
  g.position.copy(pos);

  const stakeMat = new THREE.MeshStandardMaterial({ color: 0xf5c800, roughness: 0.5, metalness: 0.2 });
  const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 8), stakeMat);
  stake.position.y = 0.31;
  g.add(stake);

  // Diamond sign board
  const signMat = new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.6, metalness: 0.0, side: 2 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.008), signMat);
  board.position.y = 0.58;
  board.rotation.y = Math.PI * 0.15;
  board.rotation.z = Math.PI / 4; // rotated 45° = diamond shape
  g.add(board);

  const textMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8, metalness: 0.0, side: 2 });
  const textBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.028, 0.01), textMat);
  textBar.position.y = 0.578;
  textBar.rotation.z = Math.PI / 4;
  g.add(textBar);

  root.add(g);
}

function proceduralCableCoil(THREE, root, pos) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xff6200, roughness: 0.72, metalness: 0.05 });
  const tor = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 28), mat);
  tor.rotation.x = Math.PI / 2;
  tor.position.copy(pos);
  tor.position.y += 0.045;
  root.add(tor);
}

function proceduralRubblePile(THREE, root, pos) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x8f7a68, roughness: 0.96, metalness: 0.02 });
  for (let i = 0; i < 12; i++) {
    const s = 0.06 + Math.random() * 0.1;
    const m = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.7, s * 0.9), mat);
    m.name = "procedural_rubble_brick_frag";
    m.position.set(pos.x + (Math.random() - 0.5) * 0.5, pos.y + s * 0.35, pos.z + (Math.random() - 0.5) * 0.5);
    m.rotation.set(Math.random(), Math.random() * Math.PI, Math.random());
    root.add(m);
  }
}

function proceduralWorkbench(THREE, root, pos) {
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a28, roughness: 0.94, metalness: 0.02 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.055, 0.62), wood);
  const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.82, 0.06), wood);
  const leg2 = leg1.clone();
  leg1.position.set(-0.62, 0.41, -0.24);
  leg2.position.set(0.62, 0.41, -0.24);
  const leg3 = leg1.clone();
  const leg4 = leg1.clone();
  leg3.position.set(-0.62, 0.41, 0.24);
  leg4.position.set(0.62, 0.41, 0.24);
  top.position.y = 0.82;
  const g = new THREE.Group();
  g.name = "carpenters_workbench_procedural";
  g.add(top, leg1, leg2, leg3, leg4);
  g.position.copy(pos);
  g.rotation.y = 0.12;
  root.add(g);
  const plank = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.04, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x7a5530, roughness: 0.95, metalness: 0.02 }),
  );
  plank.name = "carpentry_plank_loose";
  plank.position.set(pos.x + 0.35, pos.y + 0.55, pos.z + 0.42);
  plank.rotation.set(0.18, 0.4, 0.1);
  root.add(plank);
}

function proceduralBagsOnly(THREE, root, pos) {
  const bag = new THREE.MeshStandardMaterial({ color: 0xb8b0a0, roughness: 0.97, metalness: 0.01 });
  for (let b = 0; b < 3; b++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.26), bag);
    m.position.set(pos.x + b * 0.18, pos.y + 0.06, pos.z + b * 0.12);
    m.rotation.y = b * 0.4;
    root.add(m);
  }
}

function proceduralBucket(THREE, root, pos) {
  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.088, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: 0xc94a3a, roughness: 0.55, metalness: 0.35 }),
  );
  bucket.position.set(pos.x + 0.55, pos.y + 0.11, pos.z);
  root.add(bucket);
}

function scatterNails(THREE, root, floorY, cx, cz) {
  const nailMat = new THREE.MeshStandardMaterial({ color: 0xb0b0b8, metalness: 0.82, roughness: 0.22 });
  for (let i = 0; i < 14; i++) {
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.003, 0.045, 5), nailMat);
    n.name = "scatter_nail_floor_fastener";
    n.rotation.z = Math.PI / 2 + (Math.random() - 0.5) * 0.8;
    n.rotation.y = Math.random() * Math.PI;
    n.position.set(cx + (Math.random() - 0.5) * 1.2, floorY + 0.012, cz + (Math.random() - 0.5) * 1.0);
    root.add(n);
  }
}

function hardHatMesh(THREE, pos) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xf0b800, roughness: 0.48, metalness: 0.08 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mat);
  dome.position.set(0, 0.055, 0);
  g.add(dome);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.135, 0.022, 14, 1, true), mat.clone());
  brim.position.set(0, 0.012, 0);
  g.add(brim);
  g.position.copy(pos);
  g.rotation.y = 0.5;
  return g;
}

function addBedroomCeilingSlabHazard(THREE, root, bounds, floorY, roomCenter) {
  const ceilY = bounds.max.y - 0.018;
  const w = bounds.max.x - bounds.min.x;
  const d = bounds.max.z - bounds.min.z;
  const inset = 0.12;
  const slabCX = roomCenter.x;
  const slabCZ = roomCenter.z;
  const slabW = Math.max(w - inset * 2, 0.8);
  const slabD = Math.max(d - inset * 2, 0.8);

  const dampMat = new THREE.MeshStandardMaterial({
    color: 0xb3aca2,
    roughness: 0.98,
    metalness: 0,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });
  const stainMat = new THREE.MeshStandardMaterial({
    color: 0x6a5848,
    roughness: 0.98,
    metalness: 0.01,
    transparent: true,
    opacity: 0.74,
    side: THREE.DoubleSide,
  });
  const crackMat = new THREE.MeshStandardMaterial({ color: 0x1a1715, roughness: 0.94, metalness: 0 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x8d857b, roughness: 0.92, metalness: 0.03 });

  const base = new THREE.Mesh(new THREE.PlaneGeometry(slabW, slabD), dampMat);
  base.rotation.x = Math.PI / 2;
  base.position.set(slabCX, ceilY - 0.003, slabCZ);
  root.add(base);

  const falseCeilShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(slabW - 0.16, 0.6), Math.max(slabD - 0.16, 0.6)),
    new THREE.MeshStandardMaterial({
      color: 0x7a756d,
      roughness: 0.98,
      metalness: 0,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
    }),
  );
  falseCeilShadow.rotation.x = Math.PI / 2;
  falseCeilShadow.position.set(slabCX, ceilY - 0.002, slabCZ);
  root.add(falseCeilShadow);

  const stain1 = new THREE.Mesh(new THREE.PlaneGeometry(slabW * 0.78, slabD * 0.22), stainMat);
  stain1.rotation.x = Math.PI / 2;
  stain1.rotation.z = -0.28;
  stain1.position.set(slabCX - slabW * 0.08, ceilY - 0.002, slabCZ - slabD * 0.02);
  root.add(stain1);

  const stain2 = new THREE.Mesh(new THREE.PlaneGeometry(slabW * 0.38, slabD * 0.16), stainMat.clone());
  stain2.rotation.x = Math.PI / 2;
  stain2.rotation.z = 0.4;
  stain2.position.set(slabCX + slabW * 0.18, ceilY - 0.0015, slabCZ - slabD * 0.18);
  root.add(stain2);

  const crackSpecs = [
    { x: slabCX - slabW * 0.08, z: slabCZ - slabD * 0.02, len: slabW * 0.78, yaw: -0.24, wid: 0.02 },
    { x: slabCX + slabW * 0.12, z: slabCZ - slabD * 0.16, len: slabW * 0.34, yaw: 0.56, wid: 0.015 },
    { x: slabCX - slabW * 0.34, z: slabCZ - slabD * 0.2, len: slabW * 0.2, yaw: -0.48, wid: 0.012 },
    { x: slabCX + slabW * 0.22, z: slabCZ + slabD * 0.14, len: slabW * 0.28, yaw: 0.08, wid: 0.014 },
  ];
  for (const spec of crackSpecs) {
    const crack = new THREE.Mesh(new THREE.BoxGeometry(spec.len, 0.006, spec.wid), crackMat);
    crack.position.set(spec.x, ceilY - 0.01, spec.z);
    crack.rotation.y = spec.yaw;
    root.add(crack);
  }

  const voidPatch = new THREE.Mesh(
    new THREE.BoxGeometry(slabW * 0.24, 0.04, slabD * 0.1),
    crackMat.clone(),
  );
  voidPatch.position.set(slabCX - slabW * 0.12, ceilY - 0.018, slabCZ - slabD * 0.06);
  voidPatch.rotation.y = -0.3;
  root.add(voidPatch);

  const brokenLip = new THREE.Mesh(
    new THREE.BoxGeometry(slabW * 0.3, 0.03, slabD * 0.07),
    edgeMat,
  );
  brokenLip.position.set(slabCX - slabW * 0.02, ceilY - 0.028, slabCZ + slabD * 0.08);
  brokenLip.rotation.set(0.18, -0.22, 0.08);
  root.add(brokenLip);
}

function addBedroomFullBoundaryHazards(THREE, root, bounds, floorY, roomCenter) {
  const spots = [
    { x: bounds.min.x + 0.42, z: bounds.min.z + 0.55 },
    { x: roomCenter.x - 0.45, z: roomCenter.z + 0.15 },
    { x: roomCenter.x + 0.48, z: roomCenter.z - 0.28 },
    { x: bounds.max.x - 0.5, z: bounds.max.z - 0.52 },
  ];
  for (const spot of spots) {
    proceduralRubblePile(THREE, root, new THREE.Vector3(spot.x, floorY, spot.z));
    scatterNails(THREE, root, floorY, spot.x, spot.z);
  }

  const plankMat = new THREE.MeshStandardMaterial({ color: 0x7b5832, roughness: 0.95, metalness: 0.02 });
  [
    { x: roomCenter.x - 0.72, z: roomCenter.z - 0.58, len: 0.78, yaw: 0.36 },
    { x: roomCenter.x + 0.68, z: roomCenter.z + 0.46, len: 0.92, yaw: -0.22 },
    { x: roomCenter.x + 0.12, z: bounds.max.z - 0.34, len: 0.66, yaw: 0.58 },
  ].forEach(({ x, z, len, yaw }) => {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.12), plankMat.clone());
    plank.position.set(x, floorY + 0.025, z);
    plank.rotation.y = yaw;
    root.add(plank);
  });

  root.add(hardHatMesh(THREE, new THREE.Vector3(bounds.min.x + 0.58, floorY + 0.04, bounds.max.z - 0.42)));
  root.add(hardHatMesh(THREE, new THREE.Vector3(bounds.max.x - 0.62, floorY + 0.04, bounds.min.z + 0.62)));

  proceduralBagsOnly(THREE, root, new THREE.Vector3(bounds.max.x - 0.86, floorY, roomCenter.z + 0.36));
  proceduralBucket(THREE, root, new THREE.Vector3(bounds.min.x + 0.3, floorY, roomCenter.z - 0.42));
}

/**
 * @param {object} opts
 * @param {import("three").Scene} opts.scene
 * @param {import("three")} opts.THREE
 * @param {object} opts.zone
 * @param {number} opts.floorY
 * @param {Array} opts.hazards
 * @param {Map} opts.hazardCache
 * @param {Array} opts.allIfcObjects
 */
function buildBedroomReferenceHazardSceneLegacy(opts) {
  const { scene, THREE, zone, floorY, hazards, hazardCache, allIfcObjects } = opts;
  const bounds = zone.bounds;
  const center = bounds.getCenter(new THREE.Vector3());
  const w = bounds.max.x - bounds.min.x;
  const d = bounds.max.z - bounds.min.z;

  const prev = scene.getObjectByName(GROUP_NAME);
  if (prev?.parent) prev.parent.remove(prev);

  const root = new THREE.Group();
  root.name = GROUP_NAME;
  root.userData = { ...(root.userData || {}), bedroomHazardsRef: hazards };
  scene.add(root);
  hazards.push(root);

  const greyFloorMat = new THREE.MeshStandardMaterial({
    color: 0x8b8e95,
    roughness: 0.86,
    metalness: 0.04,
  });
  const greyFloor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), greyFloorMat);
  greyFloor.rotation.x = -Math.PI / 2;
  greyFloor.position.set(center.x, floorY + 0.006, center.z);
  greyFloor.receiveShadow = true;
  greyFloor.name = "bedroom_grey_floor_overlay";
  root.add(greyFloor);

  const primaryDoorAnchor = getPrimaryDoorAnchor(bounds, floorY, allIfcObjects || [], THREE);
  const doorHazardReports = [];
  addDoorHazard(THREE, root, primaryDoorAnchor, floorY, doorHazardReports);

  let wins = collectWindowAnchorsFromIfc(bounds, allIfcObjects || [], THREE);
  if (wins.length === 0) wins = defaultWindowAnchors(bounds, floorY, THREE);
  for (let i = 0; i < wins.length; i++) {
    if (i === 1) addBentLintel(THREE, root, bounds, floorY, wins[i], center);
    else         addLintel(THREE, root, bounds, floorY, wins[i], center);
  }

  /** Floating severity/action sprites disabled for bedroom (geometry-only hazards). */
  const mk = () => {};

  const cx = center.x;
  const cz = center.z;

  // --- ELECTRICAL CLUSTER (min-X wall, facing into room) ---
  // Main box: conduit runs along wall surface (wall side), door opens into room.
  const elecZ = THREE.MathUtils.clamp(cz - w * 0.1, bounds.min.z + 0.5, bounds.max.z - 0.5);
  const elecLabelPos = addWallMountedExposedElectricalWithConduit(THREE, root, bounds, floorY, elecZ);
  mk(
    "Exposed electrical box & loose wires (wall-mounted, PVC conduit)",
    "High",
    "De-energise circuit, fit enclosure cover, terminate conductors in gland plate, secure PVC in saddles, test by a competent electrician.",
    elecLabelPos.x, elecLabelPos.y, elecLabelPos.z,
  );

  // Secondary junction box to the +Z side of main box, linked by conduit
  addSecondaryJunctionBox(THREE, root, bounds, floorY, elecZ);

  // Wall cable bundle (orange coils) slightly offset in Z from electrical cluster
  const wallCableZ = THREE.MathUtils.clamp(elecZ + w * 0.22, bounds.min.z + 0.35, bounds.max.z - 0.35);
  for (const m of createWallHangingCableBundleMeshes(THREE, bounds, floorY, wallCableZ)) root.add(m);
  mk(
    "Loose floor cable",
    "High",
    "Remove or reroute cable, use cable protectors / overhead runs, keep walkways clear.",
    bounds.min.x + 0.12, floorY + 0.95, wallCableZ,
  );

  // --- WORKBENCH against the max-Z wall (interior wall — no windows on this face) ---
  // Windows are on min-Z and max-X walls, so max-Z is safe for a large prop.
  // The GLB can be up to 2.2 m in its largest dimension; keep the centre 1.25 m from
  // both max-Z and side walls so the prop never overflows the boundary.
  const propHalf = 1.1; // half of maxSize 2.2 m
  const benchX = THREE.MathUtils.clamp(
    center.x + w * 0.2,
    bounds.min.x + propHalf + 0.15,
    bounds.max.x - propHalf - 0.15,
  );
  const benchZ = THREE.MathUtils.clamp(
    bounds.max.z - propHalf - 0.12,
    bounds.min.z + propHalf + 0.15,
    bounds.max.z - 0.18,
  );
  const benchPos = new THREE.Vector3(benchX, floorY, benchZ);
  // rotationY = 0 keeps the bench length along X (parallel to max-Z wall face).
  if (!tryPlaceProp(hazardCache, "carpenters_workbench", THREE, root, benchPos, 0, 2.2))
    proceduralWorkbench(THREE, root, benchPos);
  mk(
    "Unstable workbench & stacked planks",
    "High",
    "Level footing, brace frame, secure planks, rated load signage, keep clear swing zone.",
    benchPos.x, floorY + 1.25, benchPos.z,
  );

  // Hard hat lying on workbench top
  const hatOnBench = new THREE.Vector3(benchPos.x - 0.22, floorY + 0.86, benchPos.z + 0.1);
  root.add(hardHatMesh(THREE, hatOnBench));

  // Tape measure on workbench (procedural yellow cylinder roll)
  const tapeMeasureMat = new THREE.MeshStandardMaterial({ color: 0xf5b800, roughness: 0.5, metalness: 0.3 });
  const tapeMeasure = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.042, 14), tapeMeasureMat);
  tapeMeasure.rotation.z = Math.PI / 2;
  tapeMeasure.position.set(benchPos.x + 0.22, floorY + 0.858, benchPos.z - 0.06);
  root.add(tapeMeasure);

  // Under-table wood chips and carpentry tools to match the reference clutter.
  addUnderBenchCarpentryClutter(THREE, root, floorY, benchPos);

  // --- CAUTION TAPE in FRONT of the workbench (toward room centre, i.e. lower Z) ---
  const tapeZ = THREE.MathUtils.clamp(benchPos.z - 0.55, bounds.min.z + 0.1, bounds.max.z - 0.1);
  const tapeFrom = new THREE.Vector3(
    THREE.MathUtils.clamp(benchPos.x - 0.7, bounds.min.x + 0.1, bounds.max.x - 0.1),
    floorY, tapeZ,
  );
  const tapeTo = new THREE.Vector3(
    THREE.MathUtils.clamp(benchPos.x + 0.7, bounds.min.x + 0.1, bounds.max.x - 0.1),
    floorY, tapeZ,
  );
  addCautionTape(THREE, root, tapeFrom, tapeTo, floorY + 0.84);
  mk(
    "Restricted zone — workbench / caution tape",
    "Medium",
    "Remove or properly cordon hazard; brief all workers on exclusion zone.",
    cx, floorY + 1.05, benchPos.z + 0.45,
  );

  // --- SPACE HEATER near min-X wall (fire / burn hazard) ---
  const heaterZ = THREE.MathUtils.clamp(cz + d * 0.28, bounds.min.z + 0.3, bounds.max.z - 0.3);
  const heaterPos = new THREE.Vector3(
    THREE.MathUtils.clamp(bounds.min.x + 0.28, bounds.min.x + 0.2, bounds.max.x - 0.5),
    floorY,
    heaterZ,
  );
  addSpaceHeater(THREE, root, heaterPos, 0.35);
  mk(
    "Unguarded electric space heater (fire / burn hazard)",
    "High",
    "Remove non-rated heaters; use site-approved heating; maintain 1m clearance from combustibles.",
    heaterPos.x + 0.4, floorY + 0.7, heaterPos.z,
  );

  // --- SLIP HAZARD SIGN near centre (reference: sign visible on floor) ---
  const signPos = new THREE.Vector3(
    clampXZ(THREE, bounds, cx + w * 0.12, cz + d * 0.08, 0.25).x,
    floorY,
    clampXZ(THREE, bounds, cx + w * 0.12, cz + d * 0.08, 0.25).z,
  );
  addSlipHazardSign(THREE, root, signPos);

  // --- SAFETY CONE (GLB) — load in background so bedroom hazards appear faster ---
  void attachSafetyConeGlbBedroomCenter(THREE, root, bounds, floorY);

  // --- DEBRIS / RUBBLE pile in doorway (cement bags / bricks — same cell as addDoorHazard) ---
  const doorBlock = primaryDoorAnchor.center.clone().add(primaryDoorAnchor.inward.clone().multiplyScalar(0.42));
  doorBlock.y = floorY;
  const rXZ = clampXZ(THREE, bounds, doorBlock.x, doorBlock.z, 0.35);
  const rubblePos = new THREE.Vector3(rXZ.x, floorY, rXZ.z);
  if (!tryPlaceProp(hazardCache, "construction_rubble_scan", THREE, root, rubblePos, 0.2, 1.2)) {
    if (!tryPlaceProp(hazardCache, "construction_rubble_zip", THREE, root, rubblePos, 0.2, 1.2))
      proceduralRubblePile(THREE, root, rubblePos);
  }
  mk("Debris / rubble on floor", "Medium", "Clear and segregate waste, barrow out regularly.", rubblePos.x, floorY + 0.85, rubblePos.z);

  // --- NAILS scattered near rubble ---
  scatterNails(THREE, root, floorY, rubblePos.x - 0.3, rubblePos.z + 0.2);
  mk("Sharp loose items / nails", "High", "Magnetic sweep, remove sharps, wear cut-resistant gloves.", rubblePos.x, floorY + 0.55, rubblePos.z);

  // --- PAINT BUCKET + MATERIAL BAGS in walkway ---
  const wXZ = clampXZ(THREE, bounds, cx - w * 0.08, bounds.max.z - d * 0.15, 0.38);
  const walkPos = new THREE.Vector3(wXZ.x, floorY, wXZ.z);
  const bucketPos = walkPos.clone().add(new THREE.Vector3(0.28, 0, 0.1));
  if (!tryPlaceProp(hazardCache, "paint_bucket_red", THREE, root, bucketPos, 0.28, 0.42))
    proceduralBucket(THREE, root, bucketPos);
  proceduralBagsOnly(THREE, root, walkPos);
  mk(
    "Walkway obstructed (buckets / bags)",
    "High",
    "Relocate materials to designated laydown; maintain 600 mm+ clear walkway.",
    walkPos.x, floorY + 0.9, walkPos.z,
  );

  // --- HARD HAT on floor (PPE not worn) ---
  const hXZ = clampXZ(THREE, bounds, cx - w * 0.14, cz - d * 0.15, 0.28);
  const hatFloorPos = new THREE.Vector3(hXZ.x, floorY + 0.04, hXZ.z);
  root.add(hardHatMesh(THREE, hatFloorPos));
  mk("Hard hats not worn (PPE)", "Medium", "Enforce mandatory head protection; brief all entrants.", hatFloorPos.x, floorY + 0.75, hatFloorPos.z);

  // Spread secondary debris/clutter across the whole bedroom so the boundary reads as fully hazardous.
  addBedroomFullBoundaryHazards(THREE, root, bounds, floorY, center);

  // --- CEILING SLAB hazard + LINTELS at window openings ---
  addBedroomCeilingSlabHazard(THREE, root, bounds, floorY, center);
  mk("Poor housekeeping / general clutter", "Low",
    "End-of-shift tidy, tool shadow boards, waste streams, weekly audit.", cx, floorY + 2.0, cz);

  return root;
}

export async function buildBedroomReferenceHazardScene(opts) {
  const { THREE, zone, floorY, hazards, allIfcObjects } = opts;
  const bounds = zone.bounds;
  const center = bounds.getCenter(new THREE.Vector3());
  const w = bounds.max.x - bounds.min.x;
  const d = bounds.max.z - bounds.min.z;
  const root = buildBedroomReferenceHazardSceneLegacy(opts);
  root.userData = root.userData || {};
  root.userData.hazardLogic = {
    ...(root.userData.hazardLogic || {}),
    ignoreInRoomCount: true,
  };

  const hazardReports = [];

  const elecZ = THREE.MathUtils.clamp(center.z - w * 0.1, bounds.min.z + 0.5, bounds.max.z - 0.5);
  const electricalListPos = computeBedroomElectricalListMarkerWorldPos(THREE, bounds, floorY, elecZ);
  const electricalTag = addWarningMarkerLabel(THREE, root, {
    markerPoint: new THREE.Vector3(bounds.min.x + 0.24, floorY, elecZ + 0.04),
    hazard: "Grouped electrical wall hazard",
    risk: "Open panel, loose wiring, and cable contact",
    fix: "Isolate supply, enclose wiring, and secure cable runs",
    listMarkerWorldPos: electricalListPos,
    hazardId: "exposed_electrical_board",
  });
  electricalTag.name = "bedroom_grouped_electrical_tag";
  electricalTag.userData = { hazardLogic: { subtype: "improper_wiring", category: "electrical", label: "Grouped hazard — electrical (panel & loose wiring)", countMode: "single", clusterRadius: 0 } };
  electricalTag.userData.type = "hazardMarker";
  electricalTag.userData.hazardId = "exposed_electrical_board";
  addHazardRecord(hazardReports, "Grouped hazard — electrical (panel & loose wiring)", "wall", electricalTag.position, "Isolate supply, enclose wiring, and secure cable runs");

  const benchX = THREE.MathUtils.clamp(center.x + w * 0.2, bounds.min.x + 1.25, bounds.max.x - 1.25);
  const benchZ = THREE.MathUtils.clamp(bounds.max.z - 1.22, bounds.min.z + 1.25, bounds.max.z - 0.18);
  const benchListPos = new THREE.Vector3(benchX - 0.18, bedroomFloorHazardTagY(floorY), benchZ - 0.72);
  const benchTag = addWarningMarkerLabel(THREE, root, {
    markerPoint: new THREE.Vector3(benchX - 0.18, floorY, benchZ - 0.72),
    hazard: "Grouped workbench and plank hazard",
    risk: "Trips, struck-by risk, and unstable stored material",
    fix: "Stabilize bench and stack planks in a designated storage area",
    listMarkerWorldPos: benchListPos,
  });
  benchTag.name = "bedroom_grouped_workbench_tag";
  benchTag.userData = { hazardLogic: { subtype: "carpentry_floor", category: "housekeeping", label: "Grouped hazard — wooden carpentry / screws & tools", countMode: "single", clusterRadius: 0 } };
  addHazardRecord(hazardReports, "Grouped hazard — wooden carpentry / screws & tools", "floor", benchTag.position, "Stabilize bench and stack planks in a designated storage area");

  const doorForTags = getPrimaryDoorAnchor(bounds, floorY, allIfcObjects || [], THREE);
  const rubbleBlock = doorForTags.center.clone().add(doorForTags.inward.clone().multiplyScalar(0.42));
  rubbleBlock.y = floorY;
  const rubbleXZ = clampXZ(THREE, bounds, rubbleBlock.x, rubbleBlock.z, 0.35);
  const rubbleListPos = new THREE.Vector3(rubbleXZ.x, bedroomFloorHazardTagY(floorY), rubbleXZ.z);
  const rubbleTag = addWarningMarkerLabel(THREE, root, {
    markerPoint: new THREE.Vector3(rubbleXZ.x + 0.1, floorY, rubbleXZ.z + 0.08),
    hazard: "Grouped rubble, bricks, and cement",
    risk: "Trip, puncture, and material handling injury",
    fix: "Collect debris, remove nails, and clear broken material from the floor",
    listMarkerWorldPos: rubbleListPos,
  });
  rubbleTag.name = "bedroom_grouped_rubble_tag";
  rubbleTag.userData = { hazardLogic: { subtype: "cement_rubble_floor", category: "housekeeping", label: "Grouped hazard — random rubble / cement (doorway)", countMode: "single", clusterRadius: 0 } };
  addHazardRecord(hazardReports, "Grouped hazard — random rubble / cement (doorway)", "floor", rubbleTag.position, "Collect debris, remove nails, and clear broken material from the floor");

  const walkXZ = clampXZ(THREE, bounds, center.x - w * 0.08, bounds.max.z - d * 0.15, 0.38);
  const walkListPos = new THREE.Vector3(walkXZ.x - 0.12, bedroomFloorHazardTagY(floorY), walkXZ.z - 0.34);
  const walkTag = addWarningMarkerLabel(THREE, root, {
    markerPoint: new THREE.Vector3(walkXZ.x - 0.12, floorY, walkXZ.z - 0.34),
    hazard: "Grouped spill and blocked walkway materials",
    risk: "Slip hazard and obstructed movement path",
    fix: "Clean the spill and move buckets and bags out of the walkway",
    listMarkerWorldPos: walkListPos,
    hazardId: "chemical_spill_floor",
  });
  walkTag.name = "bedroom_grouped_walkway_tag";
  walkTag.userData = { hazardLogic: { subtype: "spill", category: "housekeeping", label: "Grouped hazard - spill with obstructed walkway materials", countMode: "single", clusterRadius: 0 } };
  walkTag.userData.type = "hazardMarker";
  walkTag.userData.hazardId = "chemical_spill_floor";
  addHazardRecord(hazardReports, "Grouped hazard - spill with obstructed walkway materials", "floor", walkTag.position, "Clean the spill and move buckets and bags out of the walkway");

  const heaterZ = THREE.MathUtils.clamp(center.z + d * 0.28, bounds.min.z + 0.3, bounds.max.z - 0.3);
  const heaterListPos = new THREE.Vector3(bounds.min.x + 0.52, bedroomFloorHazardTagY(floorY), heaterZ);
  const heaterTag = addWarningMarkerLabel(THREE, root, {
    markerPoint: new THREE.Vector3(bounds.min.x + 0.52, floorY, heaterZ),
    hazard: "Grouped heater hazard",
    risk: "Burn risk and ignition near nearby materials",
    fix: "Remove temporary heater or keep safe clearance from combustibles",
    listMarkerWorldPos: heaterListPos,
  });
  heaterTag.name = "bedroom_grouped_heater_tag";
  heaterTag.userData = { hazardLogic: { subtype: "room_hazard", category: "general", label: "Grouped hazard - unguarded heater", countMode: "single", clusterRadius: 0 } };
  addHazardRecord(hazardReports, "Grouped hazard - unguarded heater", "floor", heaterTag.position, "Remove temporary heater or keep safe clearance from combustibles");

  const ceilListPos = new THREE.Vector3(center.x + 0.18, bounds.max.y - 0.28, center.z - 0.22);
  const ceilTag = addWarningMarkerLabel(THREE, root, {
    markerPoint: new THREE.Vector3(center.x + 0.18, floorY, center.z - 0.22),
    hazard: "Grouped ceiling slab hazard",
    risk: "Falling plaster and structural deterioration overhead",
    fix: "Barricade below and repair cracked or spalled ceiling surfaces",
    listMarkerWorldPos: ceilListPos,
    hazardId: "broken_ceiling",
  });
  ceilTag.name = "bedroom_grouped_ceiling_tag";
  ceilTag.userData = { hazardLogic: { subtype: "slab_crack", category: "structural", label: "Grouped hazard - damaged ceiling slab", countMode: "single", clusterRadius: 0 } };
  ceilTag.userData.type = "hazardMarker";
  ceilTag.userData.hazardId = "broken_ceiling";
  addHazardRecord(hazardReports, "Grouped hazard - damaged ceiling slab", "ceiling", new THREE.Vector3(center.x + 0.18, bounds.max.y - 0.03, center.z - 0.22), "Barricade below and repair cracked or spalled ceiling surfaces");

  const windowAnchorMeta = getPrimaryWindowAnchor(bounds, floorY, allIfcObjects || [], THREE);
  const lintelListPos = computeBedroomLintelListMarkerWorldPos(THREE, bounds, floorY, windowAnchorMeta, center);
  const lintelFloorPt = windowAnchorMeta.center.clone().addScaledVector(windowAnchorMeta.inward, 0.38);
  lintelFloorPt.y = floorY;
  const lintelTag = addWarningMarkerLabel(THREE, root, {
    markerPoint: lintelFloorPt,
    hazard: "Grouped window and lintel hazard",
    risk: "Failure at the opening and falling material near the window",
    fix: "Inspect and repair the lintel and secure the window opening",
    listMarkerWorldPos: lintelListPos,
    hazardId: "unsafe_lintel",
  });
  lintelTag.name = "bedroom_grouped_window_lintel_tag";
  lintelTag.userData = { hazardLogic: { subtype: "lintel_defect", category: "structural", label: "Grouped hazard — unsafe window / lintel", countMode: "single", clusterRadius: 0 } };
  lintelTag.userData.type = "hazardMarker";
  lintelTag.userData.hazardId = "unsafe_lintel";
  addHazardRecord(hazardReports, "Grouped hazard — unsafe window / lintel", "window", lintelFloorPt, "Inspect and repair the lintel and secure the window opening");

  console.groupCollapsed(`[Bedroom hazards] ${hazardReports.length} grouped hazard tags placed in ${zone.name || "Bedroom Boundary"}`);
  console.log(`total hazards detected/tagged: ${hazardReports.length}`);
  console.table(hazardReports.map((entry) => ({
    hazard: entry.name,
    type: entry.type,
    x: entry.x,
    y: entry.y,
    z: entry.z,
    fix: entry.fix,
  })));
  for (const entry of hazardReports) {
    console.log(
      `${entry.name} | hazard type: ${entry.type} | coordinates: x=${entry.x}, y=${entry.y}, z=${entry.z} | suggested correction action: ${entry.fix}`,
    );
  }
  console.groupEnd();
  return root;
}
