import * as THREE from "three";

function srnd(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function createBranchingCrackOverlayCanvas(size = 1024, seed = 701) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.fillStyle = "#bcbcbc";
  ctx.fillRect(0, 0, size, size);

  function branch(x, y, angleDeg, lenPx, depth, s) {
    if (depth > 7 || lenPx < 6) return;
    const rad = (angleDeg * Math.PI) / 180;
    const bend = (srnd(s) - 0.5) * lenPx * 0.22;
    const cx = x + Math.cos(rad) * lenPx * 0.5 + bend * 0.4;
    const cy = y + Math.sin(rad) * lenPx * 0.5 + bend * 0.35;
    const ex = x + Math.cos(rad) * lenPx + (srnd(s + 1) - 0.5) * lenPx * 0.12;
    const ey = y + Math.sin(rad) * lenPx + (srnd(s + 2) - 0.5) * lenPx * 0.12;

    ctx.strokeStyle = "#2e2c29";
    ctx.lineWidth = 0.9 + srnd(s + 3) * 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha = 0.5 + srnd(s + 4) * 0.45;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
    ctx.globalAlpha = 1;

    const spread = 28 + srnd(s + 5) * 42;
    branch(ex, ey, angleDeg + spread, lenPx * (0.42 + srnd(s + 6) * 0.18), depth + 1, s + 101);
    if (srnd(s + 7) > 0.28) {
      branch(ex, ey, angleDeg - spread * (0.75 + srnd(s + 8) * 0.35), lenPx * (0.38 + srnd(s + 9) * 0.16), depth + 1, s + 307);
    }
    if (depth < 4 && srnd(s + 10) > 0.72) {
      branch(ex, ey, angleDeg + (srnd(s + 11) - 0.5) * 110, lenPx * (0.28 + srnd(s + 12) * 0.12), depth + 2, s + 509);
    }
  }

  const roots = 8 + Math.floor(srnd(seed + 999) * 6);
  for (let r = 0; r < roots; r += 1) {
    const sx = srnd(seed + r * 13) * size;
    const sy = srnd(seed + r * 29) * size;
    const ang = srnd(seed + r * 41) * 360;
    const len = 70 + srnd(seed + r * 53) * size * 0.38;
    branch(sx, sy, ang, len, 0, seed + r * 999);
  }

  return canvas;
}

function canvasToTexture(canvas, colorSpace, repeatU = 1, repeatV = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatU, repeatV);
  tex.colorSpace = colorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildConstructionSlabMaterial(baseSlabMapTexture, renderer, seed = 811) {
  const size = 1024;
  const crackCanvas = createBranchingCrackOverlayCanvas(size, seed);
  const dust = document.createElement("canvas");
  dust.width = size;
  dust.height = size;
  const dctx = dust.getContext("2d");
  if (dctx) {
    dctx.fillStyle = "#cfcac2";
    dctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 55000; i += 1) {
      dctx.fillStyle = srnd(seed + i * 0.1) > 0.5 ? "#ddd9d2" : "#a9a59e";
      dctx.globalAlpha = 0.02 + srnd(seed + i) * 0.05;
      dctx.fillRect((srnd(seed + i * 2) * size) | 0, (srnd(seed + i * 3) * size) | 0, 2, 2);
    }
    dctx.globalAlpha = 1;
  }

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext("2d");
  if (actx) {
    if (baseSlabMapTexture?.image && baseSlabMapTexture.image.complete !== false) {
      try {
        actx.drawImage(baseSlabMapTexture.image, 0, 0, size, size);
      } catch {
        actx.fillStyle = "#b8b5af";
        actx.fillRect(0, 0, size, size);
      }
    } else {
      actx.fillStyle = "#b8b5af";
      actx.fillRect(0, 0, size, size);
    }
    actx.globalCompositeOperation = "soft-light";
    actx.globalAlpha = 0.55;
    actx.drawImage(dust, 0, 0);
    actx.globalAlpha = 1;
    actx.globalCompositeOperation = "multiply";
    actx.globalAlpha = 0.38;
    actx.drawImage(crackCanvas, 0, 0);
    actx.globalAlpha = 1;
    actx.globalCompositeOperation = "source-over";
  }

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d");
  if (rctx) {
    rctx.fillStyle = "#9a9a9a";
    rctx.fillRect(0, 0, size, size);
    rctx.globalCompositeOperation = "lighter";
    rctx.globalAlpha = 0.55;
    rctx.drawImage(crackCanvas, 0, 0);
    rctx.globalAlpha = 1;
    rctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < 8000; i += 1) {
      rctx.fillStyle = srnd(seed + 7000 + i) > 0.5 ? "#aeaeae" : "#868686";
      rctx.globalAlpha = 0.06;
      rctx.fillRect((srnd(seed + 8000 + i) * size) | 0, (srnd(seed + 9000 + i) * size) | 0, 3, 3);
    }
    rctx.globalAlpha = 1;
  }

  const mapTex = canvasToTexture(albedoCanvas, THREE.SRGBColorSpace, 1, 1);
  const roughTex = canvasToTexture(roughCanvas, THREE.NoColorSpace, 1, 1);
  const bumpTex = canvasToTexture(crackCanvas, THREE.NoColorSpace, 1, 1);

  const maxAniso = renderer?.capabilities?.getMaxAnisotropy?.() ?? 4;
  mapTex.anisotropy = maxAniso;
  roughTex.anisotropy = maxAniso;
  bumpTex.anisotropy = maxAniso;

  return new THREE.MeshStandardMaterial({
    map: mapTex,
    roughnessMap: roughTex,
    bumpMap: bumpTex,
    bumpScale: 0.045,
    roughness: 0.94,
    metalness: 0.025,
    color: 0xffffff
  });
}

export function buildConstructionWallMaterial(brickMapTexture, renderer, seed = 923) {
  const size = 1024;
  const brickCanvas = document.createElement("canvas");
  brickCanvas.width = size;
  brickCanvas.height = size;
  const bctx = brickCanvas.getContext("2d");
  if (bctx) {
    if (brickMapTexture?.image && brickMapTexture.image.complete !== false) {
      try {
        bctx.drawImage(brickMapTexture.image, 0, 0, size, size);
      } catch {
        bctx.fillStyle = "#8d4a38";
        bctx.fillRect(0, 0, size, size);
      }
    } else {
      bctx.fillStyle = "#8d4a38";
      bctx.fillRect(0, 0, size, size);
    }

    bctx.globalCompositeOperation = "soft-light";
    for (let p = 0; p < 9; p += 1) {
      const px = srnd(seed + p * 17) * size;
      const py = srnd(seed + p * 23) * size;
      const pr = 60 + srnd(seed + p * 31) * 160;
      const grd = bctx.createRadialGradient(px, py, pr * 0.15, px, py, pr);
      grd.addColorStop(0, `rgba(232, 226, 218, ${0.35 + srnd(seed + p * 41) * 0.35})`);
      grd.addColorStop(0.55, `rgba(210, 202, 190, ${0.15 + srnd(seed + p * 43) * 0.15})`);
      grd.addColorStop(1, "rgba(210,202,190,0)");
      bctx.fillStyle = grd;
      bctx.beginPath();
      bctx.arc(px, py, pr, 0, Math.PI * 2);
      bctx.fill();
    }

    bctx.globalCompositeOperation = "multiply";
    bctx.globalAlpha = 0.55;
    const tear = createBranchingCrackOverlayCanvas(size, seed + 444);
    bctx.drawImage(tear, 0, 0);
    bctx.globalAlpha = 1;
    bctx.globalCompositeOperation = "source-over";

    for (let e = 0; e < 16; e += 1) {
      bctx.strokeStyle = `rgba(185, 178, 168, ${0.22 + srnd(seed + e * 11) * 0.35})`;
      bctx.lineWidth = 4 + srnd(seed + e * 19) * 18;
      bctx.lineCap = "round";
      bctx.beginPath();
      const x0 = srnd(seed + e * 7) * size;
      const y0 = srnd(seed + e * 13) * size;
      const x1 = x0 + (srnd(seed + e * 29) - 0.5) * 220;
      const y1 = y0 + (srnd(seed + e * 37) - 0.5) * 180;
      const cx = (x0 + x1) / 2 + (srnd(seed + e * 43) - 0.5) * 90;
      const cy = (y0 + y1) / 2 + (srnd(seed + e * 47) - 0.5) * 70;
      bctx.moveTo(x0, y0);
      bctx.quadraticCurveTo(cx, cy, x1, y1);
      bctx.stroke();
    }
  }

  const bumpCanvas = createBranchingCrackOverlayCanvas(size, seed + 1201);
  const mapTex = canvasToTexture(brickCanvas, THREE.SRGBColorSpace, 1, 1);
  const bumpTex = canvasToTexture(bumpCanvas, THREE.NoColorSpace, 1, 1);
  const maxAniso = renderer?.capabilities?.getMaxAnisotropy?.() ?? 4;
  mapTex.anisotropy = maxAniso;
  bumpTex.anisotropy = maxAniso;

  return new THREE.MeshStandardMaterial({
    map: mapTex,
    bumpMap: bumpTex,
    bumpScale: 0.055,
    roughness: 0.93,
    metalness: 0.03,
    color: 0xffffff
  });
}

export function buildConstructionCeilingDamageGroup(zone, seed = 501) {
  const root = new THREE.Group();
  root.name = "construction_ceiling_damage_root";

  const floorY = zone.floorY;
  const ceilingY = zone.ceilingY;
  if (!Number.isFinite(floorY) || !Number.isFinite(ceilingY) || !(ceilingY > floorY + 1.65)) {
    return root;
  }

  root.userData.constructionDamageDecor = true;

  const inset = 0.62;
  const minX = zone.minX + inset;
  const maxX = zone.maxX - inset;
  const minZ = zone.minZ + inset;
  const maxZ = zone.maxZ - inset;
  const cx = (zone.minX + zone.maxX) * 0.5;
  const cz = (zone.minZ + zone.maxZ) * 0.5;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  if (spanX < 1.2 || spanZ < 1.2) return root;

  const cy = ceilingY - 0.018;

  const tileMat = new THREE.MeshStandardMaterial({
    color: 0xeae8e4,
    roughness: 0.91,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  const dirtyTileMat = tileMat.clone();
  dirtyTileMat.color.setHex(0xd9d5cf);

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b4f38,
    roughness: 0.92,
    metalness: 0.02
  });
  const ropeCordMat = new THREE.MeshStandardMaterial({
    color: 0x8a7355,
    roughness: 0.91,
    metalness: 0.015
  });

  const voidDarkMat = new THREE.MeshBasicMaterial({ color: 0x070809 });

  const markDecor = (o) => {
    o.traverse((x) => {
      if (x.isMesh) {
        x.userData.constructionDamageDecor = true;
        x.userData.walkableGround = false;
      }
    });
  };

  const voidW = Math.min(spanX * 0.42, 2.15);
  const voidD = Math.min(spanZ * 0.38, 1.95);
  const vx = cx + (srnd(seed + 2) - 0.5) * spanX * 0.22 + (srnd(seed + 3) - 0.5) * 0.35;
  const vz = cz + (srnd(seed + 4) - 0.5) * spanZ * 0.18 + (srnd(seed + 5) - 0.5) * 0.28;

  const voidPlane = new THREE.Mesh(new THREE.PlaneGeometry(voidW, voidD), voidDarkMat);
  voidPlane.rotation.x = -Math.PI / 2;
  voidPlane.position.set(vx, ceilingY - 0.28, vz);
  root.add(voidPlane);

  const joistMat = new THREE.MeshStandardMaterial({
    color: 0x4a3829,
    roughness: 0.94,
    metalness: 0.02
  });
  const joistH = 0.14;
  const joistW = 0.08;
  for (let j = 0; j < 5; j += 1) {
    const jx = vx - voidW * 0.5 + (j / 4) * voidW + (srnd(seed + 30 + j) - 0.5) * 0.08;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(joistW, joistH, voidD * 1.05), joistMat);
    beam.position.set(jx, ceilingY - 0.14 - joistH * 0.5, vz + (srnd(seed + 40 + j) - 0.5) * 0.12);
    beam.rotation.y = (srnd(seed + 50 + j) - 0.5) * 0.06;
    root.add(beam);
  }
  for (let k = 0; k < 4; k += 1) {
    const kz = vz - voidD * 0.5 + (k / 3) * voidD;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(voidW * 1.05, joistH * 0.85, joistW), joistMat);
    beam.position.set(vx + (srnd(seed + 60 + k) - 0.5) * 0.12, ceilingY - 0.12 - joistH * 0.42, kz);
    root.add(beam);
  }

  const nTiles = 5;
  for (let t = 0; t < nTiles; t += 1) {
    const tw = 0.42 + srnd(seed + 70 + t) * 0.38;
    const td = 0.42 + srnd(seed + 80 + t) * 0.36;
    const tx = THREE.MathUtils.clamp(cx + (srnd(seed + 90 + t) - 0.5) * spanX * 0.72, minX + tw * 0.5, maxX - tw * 0.5);
    const tz = THREE.MathUtils.clamp(cz + (srnd(seed + 100 + t) - 0.5) * spanZ * 0.72, minZ + td * 0.5, maxZ - td * 0.5);
    if (Math.abs(tx - vx) < voidW * 0.65 && Math.abs(tz - vz) < voidD * 0.65) continue;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(tw, 0.022, td),
      srnd(seed + 110 + t) > 0.45 ? dirtyTileMat : tileMat
    );
    mesh.rotation.y = (srnd(seed + 120 + t) - 0.5) * 0.35;
    mesh.rotation.x = (srnd(seed + 130 + t) - 0.5) * 0.08;
    mesh.rotation.z = (srnd(seed + 140 + t) - 0.5) * 0.07;
    mesh.position.set(tx, cy + (srnd(seed + 150 + t) - 0.5) * 0.02, tz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  for (let h = 0; h < 3; h += 1) {
    const hx = THREE.MathUtils.clamp(vx + (srnd(seed + 200 + h) - 0.5) * voidW * 0.85, minX + 0.35, maxX - 0.35);
    const hz = THREE.MathUtils.clamp(vz + (srnd(seed + 210 + h) - 0.5) * voidD * 0.85, minZ + 0.35, maxZ - 0.35);
    const hang = new THREE.Group();
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.014, 0.42 + srnd(seed + 220 + h) * 0.35, 8),
      ropeCordMat
    );
    cord.position.y = -0.21;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.55 + srnd(seed + 230 + h) * 0.35, 0.035, 0.38), woodMat);
    board.position.y = -0.46;
    board.rotation.z = (srnd(seed + 240 + h) - 0.5) * 0.25;
    board.rotation.x = (srnd(seed + 250 + h) - 0.5) * 0.15;
    hang.add(cord, board);
    hang.position.set(hx, cy - 0.05, hz);
    hang.rotation.y = (srnd(seed + 260 + h) - 0.5) * 0.9;
    hang.rotation.x = THREE.MathUtils.degToRad(-18 + (srnd(seed + 270 + h) - 0.5) * 14);
    root.add(hang);
  }

  markDecor(root);
  return root;
}

export function attachConstructionCeilingDamageDecor(sceneRoot, zone) {
  if (!sceneRoot || !zone) return null;
  const existing = sceneRoot.getObjectByName("construction_ceiling_damage_root");
  if (existing?.parent) existing.parent.remove(existing);
  const grp = buildConstructionCeilingDamageGroup(zone);
  if (grp.children.length) sceneRoot.add(grp);
  return grp;
}
