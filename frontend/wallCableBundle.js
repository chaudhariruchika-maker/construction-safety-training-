/**
 * Shared procedural orange cable bundle on a vertical wall (YZ plane at min-X).
 * Used by bedroom reference scene and procedural bedroom fallback in app.js.
 */
export function createWallHangingCableBundleMeshes(THREE, bounds, floorY, wallZ) {
  const wallX = bounds.min.x + 0.055;
  const mat = new THREE.MeshStandardMaterial({ color: 0xff6200, roughness: 0.72, metalness: 0.05 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0xcc4a00, roughness: 0.78, metalness: 0.06 });
  const out = [];

  const mainY = floorY + 1.18;
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.034, 8, 26), mat);
  coil.rotation.y = Math.PI / 2;
  coil.position.set(wallX, mainY, wallZ);
  out.push(coil);

  const coilLo = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.026, 8, 20), matDark);
  coilLo.rotation.y = Math.PI / 2;
  coilLo.rotation.z = 0.35;
  coilLo.position.set(wallX + 0.008, floorY + 0.72, wallZ + 0.14);
  out.push(coilLo);

  for (let i = 0; i < 5; i++) {
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.28 + (i % 3) * 0.08, 6), mat);
    strand.rotation.z = 0.65 + i * 0.2;
    strand.rotation.x = 0.4 + (i % 2) * 0.25;
    strand.position.set(
      wallX + 0.012,
      floorY + 0.55 + i * 0.07,
      wallZ - 0.16 + i * 0.05,
    );
    out.push(strand);
  }
  return out;
}
