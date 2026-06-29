import * as THREE from "three";

/**
 * Derive a rectangular construction zone from a loaded GLB root's world AABB.
 */
export function deriveConstructionZoneFromModel(modelRoot, options = {}) {
  const xzInset = Number.isFinite(options.xzInset) ? options.xzInset : 0.35;
  const floorBias = Number.isFinite(options.floorBias) ? options.floorBias : 0.03;
  const ceilingBias = Number.isFinite(options.ceilingBias) ? options.ceilingBias : 0.06;

  modelRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(modelRoot, true);
  if (box.isEmpty()) return null;

  const spanX = Math.max(box.max.x - box.min.x - xzInset * 2, 0.5);
  const spanZ = Math.max(box.max.z - box.min.z - xzInset * 2, 0.5);

  const zone = {
    minX: box.min.x + xzInset,
    maxX: box.max.x - xzInset,
    minZ: box.min.z + xzInset,
    maxZ: box.max.z - xzInset,
    floorY: box.min.y + floorBias,
    ceilingY: box.max.y - ceilingBias,
    centerX: (box.min.x + box.max.x) * 0.5,
    centerZ: (box.min.z + box.max.z) * 0.5,
    centerY: (box.min.y + box.max.y) * 0.5,
    width: spanX,
    depth: spanZ
  };

  if (!(zone.ceilingY > zone.floorY + 1.5)) {
    zone.ceilingY = zone.floorY + Math.min(3.2, Math.max(2.4, (box.max.y - box.min.y) * 0.92));
  }

  return zone;
}
