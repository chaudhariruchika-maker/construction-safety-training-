import * as THREE from "three";

const DEBUG_NAME = "main_hall_room_boundary_debug";

/**
 * Wireframe box + translucent floor slab showing the fitted main-hall zone (world space).
 */
export function attachRoomBoundaryDebug(scene, zone, visible = true) {
  detachRoomBoundaryDebug(scene);

  const root = new THREE.Group();
  root.name = DEBUG_NAME;
  root.userData.isRoomBoundaryDebug = true;

  const h = Math.max(zone.ceilingY - zone.floorY, 0.05);
  const geom = new THREE.BoxGeometry(zone.width, h, zone.depth);
  const edges = new THREE.EdgesGeometry(geom);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0x5cf098, transparent: true, opacity: 0.92 })
  );
  line.position.set(zone.centerX, zone.floorY + h * 0.5, zone.centerZ);
  root.add(line);

  const floorGeom = new THREE.PlaneGeometry(zone.width * 0.998, zone.depth * 0.998);
  const floorMat = new THREE.MeshBasicMaterial({
    color: 0x3cfa9a,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const floorPl = new THREE.Mesh(floorGeom, floorMat);
  floorPl.rotation.x = -Math.PI / 2;
  floorPl.position.set(zone.centerX, zone.floorY + 0.008, zone.centerZ);
  root.add(floorPl);

  root.visible = visible;
  scene.add(root);
  return root;
}

export function detachRoomBoundaryDebug(scene) {
  const prev = scene.getObjectByName(DEBUG_NAME);
  if (prev?.parent) prev.parent.remove(prev);
}

export function setRoomBoundaryDebugVisible(scene, visible) {
  const prev = scene.getObjectByName(DEBUG_NAME);
  if (prev) prev.visible = visible;
}
