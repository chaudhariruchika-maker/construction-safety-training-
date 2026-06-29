import * as THREE from "three";

function worldNormal(hit) {
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
  return n;
}

function isMostlyHorizontalUp(n, minDot = 0.65) {
  return n.y >= minDot;
}

function isMostlyHorizontalDown(n, maxDot = -0.65) {
  return n.y <= maxDot;
}

function isWallish(n) {
  return Math.abs(n.y) < 0.42;
}

export function gatherBuildingMeshes(buildingRoot) {
  const meshes = [];
  buildingRoot.updateMatrixWorld(true);
  buildingRoot.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry) return;
    const pos = o.geometry.attributes?.position;
    if (!pos || pos.count === 0) return;
    meshes.push(o);
  });
  return meshes;
}

/**
 * @param {THREE.Object3D} buildingRoot
 * @param {object} zone axes-aligned room bounds (world)
 */
export function createRoomRaycastContext(buildingRoot, zone) {
  const meshes = gatherBuildingMeshes(buildingRoot);
  buildingRoot.updateMatrixWorld(true);
  const buildingBox = new THREE.Box3().setFromObject(buildingRoot, true);
  const rayTopY = buildingBox.isEmpty() ? zone.ceilingY + 8 : buildingBox.max.y + 3;
  const rayBottomY = buildingBox.isEmpty() ? zone.floorY - 2 : buildingBox.min.y - 1;

  const raycaster = new THREE.Raycaster();

  const castAll = (origin, dir, maxDist = 200) => {
    raycaster.set(origin, dir.clone().normalize());
    raycaster.far = maxDist;
    return raycaster.intersectObjects(meshes, false);
  };

  const castFirstWall = (origin, dir, maxDist = 200) => {
    const hits = castAll(origin, dir, maxDist);
    for (const h of hits) {
      const n = worldNormal(h);
      if (isWallish(n)) return h;
    }
    return null;
  };

  const findFloorY = (x, z) => {
    const top = Math.max(rayTopY, zone.floorY + 4);
    const origin = new THREE.Vector3(x, top, z);
    const hits = castAll(origin, new THREE.Vector3(0, -1, 0), top - rayBottomY + 4);
    for (const h of hits) {
      const n = worldNormal(h);
      if (isMostlyHorizontalUp(n, 0.55)) return h.point.y;
    }
    return zone.floorY;
  };

  const findCeilingY = (x, z) => {
    const bottom = Math.min(zone.floorY + 1.2, rayBottomY + 2);
    const origin = new THREE.Vector3(x, bottom, z);
    const hits = castAll(origin, new THREE.Vector3(0, 1, 0), rayTopY - bottom + 6);
    for (const h of hits) {
      const n = worldNormal(h);
      if (isMostlyHorizontalDown(n, -0.52)) return h.point.y;
    }
    return zone.ceilingY;
  };

  return {
    meshes,
    castAll,
    castFirstWall,
    findFloorY,
    findCeilingY,
    worldNormal
  };
}

export function sampleWallHitsFromCenter(zone, rayCtx, options = {}) {
  const cx = zone.centerX;
  const cz = zone.centerZ;
  const hy = THREE.MathUtils.clamp(
    zone.floorY + (zone.ceilingY - zone.floorY) * (options.sampleHeightT ?? 0.45),
    zone.floorY + 0.95,
    zone.ceilingY - 0.35
  );
  const maxReach = Math.max(zone.width, zone.depth, options.minReach ?? 80) * (options.reachScale ?? 0.55);
  const dirs = [
    { key: "negX", d: new THREE.Vector3(-1, 0, 0) },
    { key: "posX", d: new THREE.Vector3(1, 0, 0) },
    { key: "negZ", d: new THREE.Vector3(0, 0, -1) },
    { key: "posZ", d: new THREE.Vector3(0, 0, 1) }
  ];
  const out = [];
  for (const { key, d } of dirs) {
    const hit = rayCtx.castFirstWall(new THREE.Vector3(cx, hy, cz), d, maxReach);
    if (!hit) continue;
    out.push({ key, hit });
  }
  out.sort((a, b) => (b.hit.distance ?? 0) - (a.hit.distance ?? 0));
  return out;
}

export function inwardWallNormalXZ(hit, rayCtx, roomCx, roomCz) {
  const n = rayCtx.worldNormal(hit);
  const nh = new THREE.Vector3(n.x, 0, n.z);
  if (nh.lengthSq() < 1e-8) return new THREE.Vector3(0, 0, 1);
  nh.normalize();
  const toCenter = new THREE.Vector3(roomCx - hit.point.x, 0, roomCz - hit.point.z);
  if (toCenter.lengthSq() > 1e-8) {
    toCenter.normalize();
    if (nh.dot(toCenter) < 0) nh.negate();
  }
  return nh;
}

/** Pull vertical extents toward real slab / ceiling hits (median over interior grid). */
export function refineZoneFloorCeiling(zone, rayCtx, gridN = 7) {
  const xs = [];
  const zs = [];
  const stepX = (zone.maxX - zone.minX) / Math.max(gridN - 1, 1);
  const stepZ = (zone.maxZ - zone.minZ) / Math.max(gridN - 1, 1);
  for (let i = 0; i < gridN; i += 1) {
    for (let j = 0; j < gridN; j += 1) {
      const x = zone.minX + i * stepX;
      const z = zone.minZ + j * stepZ;
      xs.push(rayCtx.findFloorY(x, z));
      zs.push(rayCtx.findCeilingY(x, z));
    }
  }
  xs.sort((a, b) => a - b);
  zs.sort((a, b) => a - b);
  const mid = Math.floor(xs.length / 2);
  if (xs.length) zone.floorY = xs[mid];
  if (zs.length) zone.ceilingY = zs[mid];

  zone.centerX = (zone.minX + zone.maxX) * 0.5;
  zone.centerZ = (zone.minZ + zone.maxZ) * 0.5;
  zone.width = zone.maxX - zone.minX;
  zone.depth = zone.maxZ - zone.minZ;
}

/** Shrink XZ to interior walls seen from room center (skips floors when filtering wallish). */
export function refineZoneWallsFromCenter(zone, rayCtx, wallInset = 0.52) {
  const cx = zone.centerX;
  const cz = zone.centerZ;
  const hy = THREE.MathUtils.clamp(
    zone.floorY + (zone.ceilingY - zone.floorY) * 0.42,
    zone.floorY + 0.9,
    zone.ceilingY - 0.35
  );
  const maxReach = Math.max(zone.width, zone.depth, 120) * 0.5;

  const hitNegX = rayCtx.castFirstWall(new THREE.Vector3(cx, hy, cz), new THREE.Vector3(-1, 0, 0), maxReach);
  const hitPosX = rayCtx.castFirstWall(new THREE.Vector3(cx, hy, cz), new THREE.Vector3(1, 0, 0), maxReach);
  const hitNegZ = rayCtx.castFirstWall(new THREE.Vector3(cx, hy, cz), new THREE.Vector3(0, 0, -1), maxReach);
  const hitPosZ = rayCtx.castFirstWall(new THREE.Vector3(cx, hy, cz), new THREE.Vector3(0, 0, 1), maxReach);

  if (hitNegX) zone.minX = Math.max(zone.minX, hitNegX.point.x + wallInset);
  if (hitPosX) zone.maxX = Math.min(zone.maxX, hitPosX.point.x - wallInset);
  if (hitNegZ) zone.minZ = Math.max(zone.minZ, hitNegZ.point.z + wallInset);
  if (hitPosZ) zone.maxZ = Math.min(zone.maxZ, hitPosZ.point.z - wallInset);

  zone.centerX = (zone.minX + zone.maxX) * 0.5;
  zone.centerZ = (zone.minZ + zone.maxZ) * 0.5;
  zone.width = Math.max(zone.maxX - zone.minX, 0.6);
  zone.depth = Math.max(zone.maxZ - zone.minZ, 0.6);
}

export function computeMainHallZoneFromModel(buildingRoot, opts = {}) {
  const base = deriveFractionalZone(buildingRoot, opts);
  if (!base) return null;

  const rayCtx = createRoomRaycastContext(buildingRoot, base);
  refineZoneWallsFromCenter(base, rayCtx, opts.wallInset ?? 0.52);
  refineZoneFloorCeiling(base, rayCtx, opts.floorCeilingGrid ?? 7);

  if (!(base.ceilingY > base.floorY + 1.45)) {
    base.ceilingY = base.floorY + 2.65;
  }

  return { zone: base, rayCtx };
}

/**
 * Build a placement zone + ray context from a locked world AABB (e.g. bedroom boundary JSON).
 * Refines floor/ceiling against the GLB; keeps XZ footprint unless opts.refineWalls is true.
 */
export function buildPlacementZoneFromBoxBounds(buildingRoot, bounds, opts = {}) {
  if (!buildingRoot || !bounds) return null;
  const b = bounds instanceof THREE.Box3 ? bounds.clone() : new THREE.Box3().copy(bounds);
  if (b.isEmpty()) return null;

  const floorBias = Number.isFinite(opts.floorBias) ? opts.floorBias : 0.02;
  const ceilingBias = Number.isFinite(opts.ceilingBias) ? opts.ceilingBias : 0.08;

  const zone = {
    minX: b.min.x,
    maxX: b.max.x,
    minZ: b.min.z,
    maxZ: b.max.z,
    floorY: b.min.y + floorBias,
    ceilingY: b.max.y - ceilingBias,
    centerX: (b.min.x + b.max.x) * 0.5,
    centerZ: (b.min.z + b.max.z) * 0.5,
    centerY: (b.min.y + b.max.y) * 0.5,
    width: Math.max(b.max.x - b.min.x, 0.6),
    depth: Math.max(b.max.z - b.min.z, 0.6),
  };

  if (!(zone.ceilingY > zone.floorY + 1.45)) {
    zone.ceilingY = zone.floorY + 2.65;
  }

  const rayCtx = createRoomRaycastContext(buildingRoot, zone);
  refineZoneFloorCeiling(zone, rayCtx, opts.floorCeilingGrid ?? 7);

  if (opts.refineWalls === true) {
    const inset = Number.isFinite(opts.wallInset) ? opts.wallInset : 0.12;
    refineZoneWallsFromCenter(zone, rayCtx, inset);
  }

  if (!(zone.ceilingY > zone.floorY + 1.45)) {
    zone.ceilingY = zone.floorY + 2.65;
  }

  return { zone, rayCtx };
}

function deriveFractionalZone(modelRoot, options = {}) {
  const frac = Number.isFinite(options.fractionInset) ? options.fractionInset : 0.11;
  const floorBias = Number.isFinite(options.floorBias) ? options.floorBias : 0.02;
  const ceilingBias = Number.isFinite(options.ceilingBias) ? options.ceilingBias : 0.08;

  modelRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(modelRoot, true);
  if (box.isEmpty()) return null;

  const wx = box.max.x - box.min.x;
  const wz = box.max.z - box.min.z;
  const dx = wx * frac;
  const dz = wz * frac;

  const zone = {
    minX: box.min.x + dx,
    maxX: box.max.x - dx,
    minZ: box.min.z + dz,
    maxZ: box.max.z - dz,
    floorY: box.min.y + floorBias,
    ceilingY: box.max.y - ceilingBias,
    centerX: (box.min.x + box.max.x) * 0.5,
    centerZ: (box.min.z + box.max.z) * 0.5,
    centerY: (box.min.y + box.max.y) * 0.5,
    width: Math.max(wx - dx * 2, 0.6),
    depth: Math.max(wz - dz * 2, 0.6)
  };

  if (!(zone.ceilingY > zone.floorY + 1.5)) {
    zone.ceilingY = zone.floorY + Math.min(3.2, Math.max(2.5, (box.max.y - box.min.y) * 0.85));
  }

  return zone;
}
