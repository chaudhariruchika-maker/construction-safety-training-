import * as THREE from "three";
import { getHazardPropInstance } from "./hazardPropLoader.js";
import { attachConstructionCeilingDamageDecor } from "./constructionDamageVisuals.js";
import { inwardWallNormalXZ, sampleWallHitsFromCenter } from "./roomRaycast.js";

const GROUP_NAME = "construction_site_hazard_props";

function rnd(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function normalizePivotFloorCenter(obj) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj, true);
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  obj.position.x -= center.x;
  obj.position.z -= center.z;
  obj.position.y -= box.min.y;
  obj.updateMatrixWorld(true);
}

function scaleToHeight(obj, h) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj, true);
  if (box.isEmpty()) return;
  const sy = Math.max(1e-6, box.max.y - box.min.y);
  obj.scale.multiplyScalar(h / sy);
  obj.updateMatrixWorld(true);
}

function scaleToSpanXZ(obj, span) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj, true);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  const s = Math.max(1e-6, size.x, size.z);
  obj.scale.multiplyScalar(span / s);
  obj.updateMatrixWorld(true);
}

function clampXZ(zone, inset, x, z) {
  const pad = Math.max(Math.min(zone.width, zone.depth) * 0.05, 0.18) + (inset || 0);
  return {
    x: THREE.MathUtils.clamp(x, zone.minX + pad, zone.maxX - pad),
    z: THREE.MathUtils.clamp(z, zone.minZ + pad, zone.maxZ - pad)
  };
}

function deepClamp(zone, baseInset, x, z) {
  const pad = baseInset + Math.min(zone.width, zone.depth) * 0.055;
  return {
    x: THREE.MathUtils.clamp(x, zone.minX + pad, zone.maxX - pad),
    z: THREE.MathUtils.clamp(z, zone.minZ + pad, zone.maxZ - pad)
  };
}

function applyMetalWear(root, bumpMetal = 0.22, roughMul = 0.92) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => {
      if (!m || typeof m.metalness !== "number") return;
      m.metalness = THREE.MathUtils.clamp((m.metalness ?? 0.12) + bumpMetal, 0, 1);
      m.roughness = THREE.MathUtils.clamp((m.roughness ?? 0.78) * roughMul, 0.06, 1);
      m.needsUpdate = true;
    });
  });
}

function orientOnWallPlane(obj, hit, inward, mountYWorld, surfaceOffset = 0.07) {
  const pos = hit.point.clone().addScaledVector(inward, surfaceOffset);
  pos.y = mountYWorld;
  obj.position.copy(pos);
  const up = new THREE.Vector3(0, 1, 0);
  let xAxis = new THREE.Vector3().crossVectors(up, inward);
  if (xAxis.lengthSq() < 1e-7) {
    xAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(1, 0, 0), inward);
  }
  xAxis.normalize();
  const yAxis = new THREE.Vector3().crossVectors(inward, xAxis).normalize();
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, inward));
}

function orientWallDecalFacingRoom(obj, hit, inward, mountYWorld, surfaceOffset = 0.05) {
  const pos = hit.point.clone().addScaledVector(inward, surfaceOffset);
  pos.y = mountYWorld;
  obj.position.copy(pos);
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), inward.clone().normalize());
}

function adjustFootprint(obj, zone, boundaryInset, allowShrink = true) {
  const pad = Math.max(boundaryInset, Math.min(zone.width, zone.depth) * 0.035);
  const minX = zone.minX + pad;
  const maxX = zone.maxX - pad;
  const minZ = zone.minZ + pad;
  const maxZ = zone.maxZ - pad;
  const roomW = maxX - minX;
  const roomD = maxZ - minZ;
  if (roomW < 0.35 || roomD < 0.35) return;

  for (let iter = 0; iter < 6; iter += 1) {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj, true);
    if (box.isEmpty()) return;

    const sx = box.max.x - box.min.x;
    const sz = box.max.z - box.min.z;

    if (allowShrink && (sx > roomW * 0.995 || sz > roomD * 0.995)) {
      const fx = (roomW * 0.93) / Math.max(sx, 1e-6);
      const fz = (roomD * 0.93) / Math.max(sz, 1e-6);
      const f = Math.min(fx, fz, 1);
      if (f < 0.998) {
        obj.scale.multiplyScalar(f);
        continue;
      }
    }

    let dx = 0;
    let dz = 0;
    if (box.min.x < minX) dx = minX - box.min.x;
    else if (box.max.x > maxX) dx = maxX - box.max.x;
    if (box.min.z < minZ) dz = minZ - box.min.z;
    else if (box.max.z > maxZ) dz = maxZ - box.max.z;

    if (dx !== 0) obj.position.x += dx;
    if (dz !== 0) obj.position.z += dz;

    if (Math.abs(dx) < 1e-8 && Math.abs(dz) < 1e-8) break;
  }
}

function labelAbove(_target, _text, _hex) {}

function wireBundleFallback() {
  const rootWire = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x2c2826, roughness: 0.92, metalness: 0.015 });
  for (let i = 0; i < 9; i += 1) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.35 + i * 0.04, 0.01 + (i % 3) * 0.01, -0.22),
      new THREE.Vector3(-0.18 + i * 0.03, 0.03 + (i % 2) * 0.015, 0.0),
      new THREE.Vector3(0.12 - i * 0.02, 0.02 + (i % 4) * 0.01, 0.18),
      new THREE.Vector3(0.28 - i * 0.03, 0.01, 0.26)
    ]);
    rootWire.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.012, 8, false), mat));
  }
  return rootWire;
}

function electricalFallback() {
  const rootBox = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x9099a3, roughness: 0.56, metalness: 0.44 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x252220, roughness: 0.9, metalness: 0.02 });
  const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.64, 0.14), bodyMat);
  boxMesh.position.set(0, 0.32, 0);
  rootBox.add(boxMesh);
  for (let i = 0; i < 6; i += 1) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.75 + i * 0.06, 7), cableMat);
    c.position.set(-0.16 + i * 0.065, -0.1 - i * 0.03, 0.04);
    c.rotation.z = -0.18 + i * 0.05;
    rootBox.add(c);
  }
  return rootBox;
}

function damagedWallFallback() {
  const rootPatch = new THREE.Group();
  const plaster = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.0),
    new THREE.MeshStandardMaterial({ color: 0xc4bbb0, roughness: 0.95, metalness: 0.02, side: THREE.DoubleSide })
  );
  rootPatch.add(plaster);
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x8a3e2f, roughness: 0.92, metalness: 0.03 });
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      const brick = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.035), brickMat);
      brick.position.set(-0.44 + c * 0.21 + (r % 2) * 0.05, -0.24 + r * 0.12, 0.015);
      rootPatch.add(brick);
    }
  }
  return rootPatch;
}

function slabHole(radius, depth) {
  const rootHole = new THREE.Group();
  const innerMat = new THREE.MeshStandardMaterial({
    color: 0x070809,
    roughness: 0.97,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  const pit = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.9, radius * 1.05, depth, 26, 1, true), innerMat);
  pit.position.y = -depth * 0.5 + 0.02;
  rootHole.add(pit);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.042, 8, 36),
    new THREE.MeshStandardMaterial({ color: 0xa3a7ad, roughness: 0.9, metalness: 0.04 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.016;
  rootHole.add(rim);
  return rootHole;
}

/**
 * Places main-hall style hazards inside `zone` (GLB-derived). All URLs resolve under `/props/` via hazard cache.
 */
export async function placeMainHallConstructionHazards(sceneRoot, renderer, zone, hazardPropCache, options = {}) {
  if (!sceneRoot || !zone || !hazardPropCache) return null;

  const prev = sceneRoot.getObjectByName(GROUP_NAME);
  if (prev?.parent) prev.parent.remove(prev);

  const group = new THREE.Group();
  group.name = GROUP_NAME;
  sceneRoot.add(group);

  const cache = hazardPropCache;
  const rayCtx = options.rayCtx;
  const slabYAt = (x, z) => (rayCtx ? rayCtx.findFloorY(x, z) : zone.floorY);
  const boundaryInset = Math.max(Math.min(zone.width, zone.depth) * 0.05, 0.18);
  const cx = zone.centerX;
  const cz = zone.centerZ;
  const w = zone.width;
  const d = zone.depth;

  const wallHits = rayCtx ? sampleWallHitsFromCenter(zone, rayCtx) : [];
  let electricalHit = wallHits[0]?.hit ?? null;
  let patchHit = wallHits.length > 1 ? wallHits[1].hit : electricalHit;
  if (
    electricalHit &&
    patchHit &&
    patchHit.object === electricalHit.object &&
    patchHit.point.distanceToSquared(electricalHit.point) < 0.06
  ) {
    const alt = wallHits.find((h) => h.hit && h.hit !== electricalHit)?.hit;
    patchHit = alt ?? patchHit;
  }

  const snapFeet = (o, shrink = true) => {
    adjustFootprint(o, zone, boundaryInset, shrink);
    o.position.y = slabYAt(o.position.x, o.position.z);
  };

  const wirePos = clampXZ(zone, 0, zone.minX + w * 0.18, zone.maxZ - d * 0.16);
  let wire =
    getHazardPropInstance(cache, "bunch_of_electric_wires") ||
    getHazardPropInstance(cache, "bunch_electric_wires") ||
    wireBundleFallback();
  wire.name = "main_hall_wire_bundle";
  scaleToSpanXZ(wire, Math.max(Math.min(w, d) * 0.24, 0.72));
  wire.position.set(wirePos.x, slabYAt(wirePos.x, wirePos.z), wirePos.z);
  wire.rotation.y = 0.35;
  group.add(wire);
  snapFeet(wire);
  labelAbove(wire, "Tangled Wire Bundle");

  const mountYBox = THREE.MathUtils.clamp(zone.floorY + 1.48, zone.floorY + 1.18, zone.ceilingY - 0.52);
  const mountYPatch = THREE.MathUtils.clamp(zone.floorY + 1.54, zone.floorY + 1.22, zone.ceilingY - 0.42);
  let boxMesh =
    getHazardPropInstance(cache, "electrical_enclosure_box") ||
    getHazardPropInstance(cache, "electric_box") ||
    electricalFallback();
  boxMesh.name = "main_hall_electrical_box";
  scaleToHeight(boxMesh, Math.max((zone.ceilingY - zone.floorY) * 0.32, 0.78));
  if (electricalHit && rayCtx) {
    const inward = inwardWallNormalXZ(electricalHit, rayCtx, cx, cz);
    orientOnWallPlane(boxMesh, electricalHit, inward, mountYBox, 0.08);
    boxMesh.rotateOnAxis(new THREE.Vector3(0, 1, 0), (rnd(701) - 0.5) * 0.12);
  } else {
    boxMesh.position.set(zone.minX + boundaryInset + 0.08, mountYBox, cz - d * 0.05);
    boxMesh.rotation.y = Math.PI / 2;
  }
  group.add(boxMesh);
  labelAbove(boxMesh, "Exposed Electrical Box");

  let wallPatch = getHazardPropInstance(cache, "damaged_wall") || damagedWallFallback();
  wallPatch.name = "main_hall_damaged_wall";
  scaleToSpanXZ(wallPatch, Math.max(Math.min(w, d) * 0.28, 0.95));
  const patchPosFallback = new THREE.Vector3(
    zone.maxX - boundaryInset - 0.06,
    mountYPatch,
    zone.minZ + boundaryInset + 0.12
  );
  if (patchHit && rayCtx) {
    const inwardP = inwardWallNormalXZ(patchHit, rayCtx, cx, cz);
    orientWallDecalFacingRoom(wallPatch, patchHit, inwardP, mountYPatch, 0.055);
    wallPatch.rotateOnAxis(new THREE.Vector3(0, 0, 1), (rnd(709) - 0.5) * 0.08);
  } else {
    wallPatch.position.copy(patchPosFallback);
    wallPatch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0));
    wallPatch.position.addScaledVector(new THREE.Vector3(-1, 0, 0), 0.02);
  }
  group.add(wallPatch);
  labelAbove(wallPatch, "Damaged Wall Plaster");

  /* Floor hazards */
  const toolZone = clampXZ(zone, 0, cx - w * 0.18, cz + d * 0.22);

  let rubbleProto =
    getHazardPropInstance(cache, "construction_rubble_scan") || getHazardPropInstance(cache, "construction_rubble_zip");
  const patchAnchor = wallPatch.position.clone();
  const rubblePts = [
    clampXZ(zone, 0, patchAnchor.x + (rnd(20) - 0.5) * w * 0.12, patchAnchor.z + (rnd(21) - 0.5) * d * 0.14),
    clampXZ(zone, 0, zone.maxX - w * 0.12, zone.minZ + d * 0.16),
    clampXZ(zone, 0, zone.minX + w * 0.11, zone.maxZ - d * 0.14),
    clampXZ(zone, 0, zone.maxX - w * 0.2, cz + (rnd(27) - 0.5) * d * 0.12)
  ];
  rubblePts.forEach((fp, idx) => {
    if (rubbleProto) {
      const pile = rubbleProto.clone(true);
      pile.name = `main_hall_rubble_${idx}`;
      scaleToSpanXZ(pile, THREE.MathUtils.clamp(0.42 + rnd(30 + idx) * 0.35, 0.38, 0.95));
      pile.position.set(fp.x, slabYAt(fp.x, fp.z), fp.z);
      group.add(pile);
      snapFeet(pile);
    }
  });

  let toolsRoot =
    getHazardPropInstance(cache, "tools_pack") || getHazardPropInstance(cache, "tools_pack_alt");
  if (toolsRoot) {
    for (let t = 0; t < 3; t += 1) {
      const inst = toolsRoot.clone(true);
      scaleToSpanXZ(inst, 0.48 + rnd(90 + t) * 0.12);
      const pp = clampXZ(zone, 0, toolZone.x + (rnd(100 + t) - 0.5) * w * 0.14, toolZone.z + (rnd(101 + t) - 0.5) * d * 0.12);
      normalizePivotFloorCenter(inst);
      inst.position.set(pp.x, slabYAt(pp.x, pp.z), pp.z);
      group.add(inst);
      snapFeet(inst);
    }
  }

  let screw = getHazardPropInstance(cache, "screwdriver_highpoly");
  if (screw) {
    scaleToHeight(screw, 0.26);
    const sp = clampXZ(zone, 0, toolZone.x + w * 0.05 + 0.2, toolZone.z - 0.15);
    screw.rotation.set(Math.PI / 2, 0, 0.55);
    normalizePivotFloorCenter(screw);
    screw.position.set(sp.x, slabYAt(sp.x, sp.z), sp.z);
    group.add(screw);
    snapFeet(screw);
  }

  let saw = getHazardPropInstance(cache, "hand_saw");
  if (saw) {
    scaleToHeight(saw, 0.34);
    const hp = clampXZ(zone, 0, toolZone.x - 0.15, toolZone.z + 0.12);
    saw.rotation.set(Math.PI / 2, 0, -0.35);
    normalizePivotFloorCenter(saw);
    saw.position.set(hp.x, slabYAt(hp.x, hp.z), hp.z);
    group.add(saw);
    snapFeet(saw);
  }

  let rope = getHazardPropInstance(cache, "coiled_rope");
  const ropeArea = clampXZ(zone, 0, zone.maxX - w * 0.2, zone.minZ + d * 0.17);
  if (rope) {
    rope = rope.clone(true);
    scaleToSpanXZ(rope, THREE.MathUtils.clamp(Math.min(w, d) * 0.11, 0.42, 0.75));
    normalizePivotFloorCenter(rope);
    rope.position.set(ropeArea.x, slabYAt(ropeArea.x, ropeArea.z), ropeArea.z);
    group.add(rope);
    snapFeet(rope);
  }

  const holeRMax = THREE.MathUtils.clamp(Math.min(w, d) * 0.065, 0.24, 0.38);
  const ha = clampXZ(zone, 0, cx + w * 0.12, cz + d * 0.06);
  const holeA = slabHole(holeRMax, 0.18);
  holeA.position.set(ha.x, slabYAt(ha.x, ha.z), ha.z);
  group.add(holeA);
  snapFeet(holeA);

  const hb = clampXZ(zone, 0, cx + w * 0.22, cz - d * 0.06);
  const holeB = slabHole(THREE.MathUtils.clamp(holeRMax * 0.82, 0.18, 0.3), 0.15);
  holeB.position.set(hb.x, slabYAt(hb.x, hb.z), hb.z);
  group.add(holeB);
  snapFeet(holeB);

  /* Scaffold / ladder / bench */
  const roomClear = zone.ceilingY - zone.floorY;
  let scaffoldPos = deepClamp(
    zone,
    boundaryInset,
    cx + (rnd(600) - 0.5) * w * 0.12,
    cz + (rnd(601) - 0.5) * d * 0.1,
  );

  let scaffold = getHazardPropInstance(cache, "metal_scaffolding") || getHazardPropInstance(cache, "scaffold_zip");
  if (scaffold) {
    scaffold = scaffold.clone(true);
    normalizePivotFloorCenter(scaffold);
    scaleToHeight(scaffold, THREE.MathUtils.clamp(roomClear * 0.5, 1.92, 2.52));
    scaffold.position.set(scaffoldPos.x, slabYAt(scaffoldPos.x, scaffoldPos.z), scaffoldPos.z);
    scaffold.rotation.y = rnd(602) * Math.PI * 2 + 0.41;
    applyMetalWear(scaffold);
    group.add(scaffold);
    snapFeet(scaffold);
  }

  // Welder worker beside metal scaffold (human height ~1.75 m, faces scaffold).
  {
    const scaffoldAnchorX = scaffold?.position.x ?? scaffoldPos.x;
    const scaffoldAnchorZ = scaffold?.position.z ?? scaffoldPos.z;
    let scaffSpanX = 1.1;
    let scaffSpanZ = 0.65;
    if (scaffold) {
      scaffold.updateMatrixWorld(true);
      const scaffBox = new THREE.Box3().setFromObject(scaffold, true);
      const scaffSize = scaffBox.getSize(new THREE.Vector3());
      scaffSpanX = Math.max(scaffSize.x, 0.85);
      scaffSpanZ = Math.max(scaffSize.z, 0.5);
    }
    let welder = getHazardPropInstance(cache, "male_worker_welder");
    const welderPos = deepClamp(
      zone,
      boundaryInset,
      scaffoldAnchorX + scaffSpanX * 0.48 - 2 * 0.3048,
      scaffoldAnchorZ + scaffSpanZ * 0.92 + 2 * 0.3048,
    );
    if (welder) {
      welder = welder.clone(true);
      normalizePivotFloorCenter(welder);
      scaleToHeight(welder, 1.75);
      welder.position.set(welderPos.x, slabYAt(welderPos.x, welderPos.z), welderPos.z);
      welder.rotation.y = Math.atan2(scaffoldAnchorX - welderPos.x, scaffoldAnchorZ - welderPos.z);
      welder.name = "main_hall_welder_near_scaffold";
      group.add(welder);
      snapFeet(welder);
    }
  }

  // Worker already holding a power tool (single combined GLB — tool is part of the rig).
  {
    let drillWorker = getHazardPropInstance(cache, "worker_with_drill");

    // Use a wall hit not taken by the electrical box or wall patch.
    const drillWallHit = wallHits.find(
      (h) => h.hit && h.hit !== electricalHit && h.hit !== patchHit
    )?.hit ?? null;

    const drillPos = deepClamp(zone, boundaryInset, cx - w * 0.22, zone.minZ + d * 0.18);
    let drillFacingY = Math.PI * 0.5;

    if (drillWallHit && rayCtx) {
      const inward = inwardWallNormalXZ(drillWallHit, rayCtx, cx, cz);
      const wp = drillWallHit.point.clone().addScaledVector(inward, 0.48);
      drillPos.x = THREE.MathUtils.clamp(wp.x, zone.minX + boundaryInset, zone.maxX - boundaryInset);
      drillPos.z = THREE.MathUtils.clamp(wp.z, zone.minZ + boundaryInset, zone.maxZ - boundaryInset);
      // Face the wall (opposite of inward normal).
      drillFacingY = Math.atan2(-inward.x, -inward.z);
    }

    if (drillWorker) {
      drillWorker = drillWorker.clone(true);
      normalizePivotFloorCenter(drillWorker);
      scaleToHeight(drillWorker, 1.75);
      drillWorker.position.set(drillPos.x, slabYAt(drillPos.x, drillPos.z), drillPos.z);
      drillWorker.rotation.y = drillFacingY;
      drillWorker.name = "main_hall_drill_worker";
      group.add(drillWorker);
      snapFeet(drillWorker);
    }
  }

  let ladder = getHazardPropInstance(cache, "metal_ladder_fbx");
  if (ladder) {
    ladder = ladder.clone(true);
    normalizePivotFloorCenter(ladder);
    scaleToHeight(ladder, 1.76 + (rnd(608) - 0.5) * 0.16);
    const lf = clampXZ(zone, 0, patchAnchor.x - 0.55, patchAnchor.z + 0.35);
    ladder.position.set(lf.x, slabYAt(lf.x, lf.z), lf.z);
    ladder.rotation.order = "YXZ";
    ladder.rotation.y = Math.PI * 0.65 + (rnd(610) - 0.5) * 0.22;
    ladder.rotation.x = THREE.MathUtils.degToRad(-12 + (rnd(611) - 0.5) * 7);
    applyMetalWear(ladder);
    group.add(ladder);
    snapFeet(ladder);
  }

  let bench =
    getHazardPropInstance(cache, "carpenters_workbench") ||
    getHazardPropInstance(cache, "bedroom_workbench") ||
    null;
  if (bench) {
    bench = bench.clone(true);
    normalizePivotFloorCenter(bench);
    scaleToSpanXZ(bench, THREE.MathUtils.clamp(w * 0.36, 1.55, 2.05));
    const fb = clampXZ(zone, 0, cx + (rnd(618) - 0.5) * w * 0.14, zone.minZ + boundaryInset + d * 0.24);
    bench.rotation.y = rnd(619) * Math.PI * 2 + 0.2;
    bench.position.set(fb.x, slabYAt(fb.x, fb.z) + 0.01, fb.z);
    group.add(bench);
    adjustFootprint(bench, zone, boundaryInset);
    bench.position.y = slabYAt(bench.position.x, bench.position.z) + 0.01;
  }

  const clutterOrigin = bench
    ? bench.position.clone()
    : new THREE.Vector3(toolZone.x, slabYAt(toolZone.x, toolZone.z), toolZone.z);
  let paintProto = getHazardPropInstance(cache, "paint_bucket_red");
  if (paintProto) {
    for (let p = 0; p < 3; p += 1) {
      const pb = paintProto.clone(true);
      pb.name = `main_hall_paint_${p}`;
      scaleToHeight(pb, 0.26 + rnd(720 + p) * 0.08);
      const jp = clampXZ(
        zone,
        0,
        clutterOrigin.x + (rnd(730 + p) - 0.5) * w * 0.12,
        clutterOrigin.z + (rnd(731 + p) - 0.5) * d * 0.11
      );
      pb.rotation.y = rnd(740 + p) * Math.PI * 2;
      pb.rotation.z = (rnd(741 + p) - 0.5) * 0.35;
      normalizePivotFloorCenter(pb);
      pb.position.set(jp.x, slabYAt(jp.x, jp.z), jp.z);
      group.add(pb);
      snapFeet(pb);
    }
  }

  const oilRoot = new THREE.Group();
  const oilPos = clampXZ(
    zone,
    0,
    clutterOrigin.x + w * 0.14,
    clutterOrigin.z + d * 0.2,
  );
  let oil = getHazardPropInstance(cache, "oil_spill");
  if (oil) {
    scaleToSpanXZ(oil, THREE.MathUtils.clamp(Math.min(w, d) * 0.16, 0.52, 1.1));
    oil.rotation.set(-Math.PI / 2, 0, rnd(11) * Math.PI);
    normalizePivotFloorCenter(oil);
    oil.position.set(0, 0, 0);
    oilRoot.add(oil);
  } else {
    const spillShape = new THREE.Shape();
    const spillPts = [
      [-0.44, -0.1],
      [-0.26, 0.24],
      [0.06, 0.34],
      [0.4, 0.2],
      [0.5, -0.08],
      [0.26, -0.32],
      [-0.12, -0.3],
      [-0.38, -0.18]
    ];
    spillShape.moveTo(spillPts[0][0], spillPts[0][1]);
    spillPts.slice(1).forEach(([sx, sz]) => spillShape.lineTo(sx, sz));
    spillShape.closePath();
    const decal = new THREE.Mesh(
      new THREE.ShapeGeometry(spillShape),
      new THREE.MeshStandardMaterial({
        color: 0x181410,
        roughness: 0.11,
        metalness: 0.24,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide
      })
    );
    decal.rotation.x = -Math.PI / 2;
    decal.position.y = 0.004;
    decal.rotation.z = rnd(12) * Math.PI * 2;
    oilRoot.add(decal);
  }
  oilRoot.position.set(oilPos.x, slabYAt(oilPos.x, oilPos.z), oilPos.z);
  group.add(oilRoot);
  snapFeet(oilRoot);
  labelAbove(oilRoot, "Chemical Spill — Slip Hazard");

  const clutterMat = new THREE.MeshStandardMaterial({ color: 0x7d6b52, roughness: 0.92, metalness: 0.04 });
  for (let c = 0; c < 4; c += 1) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.38 + rnd(750 + c) * 0.22, 0.22, 0.28 + rnd(751 + c) * 0.14), clutterMat);
    const cp = clampXZ(
      zone,
      0,
      clutterOrigin.x + (rnd(760 + c) - 0.5) * w * 0.16,
      clutterOrigin.z + (rnd(761 + c) - 0.5) * d * 0.14
    );
    crate.position.set(cp.x, slabYAt(cp.x, cp.z) + 0.11, cp.z);
    crate.rotation.y = rnd(770 + c) * Math.PI * 2;
    crate.castShadow = true;
    crate.receiveShadow = true;
    crate.name = `main_hall_clutter_crate_${c}`;
    group.add(crate);
  }

  group.visible = options.visible !== false;

  if (options.ceilingDamage !== false) {
    attachConstructionCeilingDamageDecor(sceneRoot, zone);
  }

  group.userData.constructionHazardZone = zone;
  return group;
}
