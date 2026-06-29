import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { PlayerController } from "./PlayerController.js";

const WORLD_BOUNDS = Object.freeze({
  minX: -18,
  maxX: 18,
  minZ: -18,
  maxZ: 18,
});

function makeCanvasTexture(draw, width = 512, height = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createSignTexture(title, subtitle, accent = "#ea580c") {
  return makeCanvasTexture((ctx, width, height) => {
    ctx.fillStyle = "rgba(242,244,247,0.95)";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 18;
    ctx.strokeRect(12, 12, width - 24, height - 24);
    ctx.fillStyle = "#111827";
    ctx.font = "bold 62px Trebuchet MS";
    ctx.fillText(title, 40, 88);
    ctx.fillStyle = "#334155";
    ctx.font = "36px Trebuchet MS";
    ctx.fillText(subtitle, 40, 150);
  });
}

function createIconTexture(label = "!") {
  return makeCanvasTexture((ctx, width, height) => {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, Math.min(width, height) * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff7ed";
    ctx.font = "bold 172px Trebuchet MS";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, width / 2, height / 2 + 8);
  }, 256, 256);
}

function createLabelTexture(text, options = {}) {
  const accent = options.accent || "#16a34a";
  return makeCanvasTexture((ctx, width, height) => {
    ctx.fillStyle = "rgba(255,255,255,0.94)";
    ctx.fillRect(10, 10, width - 20, height - 20);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, width - 20, height - 20);
    ctx.fillStyle = "#102018";
    ctx.font = "bold 40px Trebuchet MS";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, width / 2, height / 2);
  }, 640, 160);
}

function createBrickTexture() {
  return makeCanvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#8b4a3e";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#ddb7af";
    ctx.lineWidth = 10;
    const rowH = 68;
    const brickW = 132;
    for (let y = 0; y < height + rowH; y += rowH) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
      const offset = ((y / rowH) % 2) * (brickW / 2);
      for (let x = -offset; x < width + brickW; x += brickW) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + rowH);
        ctx.stroke();
      }
    }
  }, 1024, 512);
}

function createRoadTexture() {
  return makeCanvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#2f3742";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#e5e7eb";
    for (let y = 0; y < height; y += 96) {
      ctx.fillRect(width * 0.47, y + 18, width * 0.06, 54);
    }
  }, 512, 1024);
}

function createVestTexture(color = "#f97316") {
  return makeCanvasTexture((ctx, width, height) => {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = color;
    ctx.fillRect(60, 30, width - 120, height - 60);
    ctx.fillStyle = "#e5e7eb";
    ctx.fillRect(98, 38, 28, height - 76);
    ctx.fillRect(width - 126, 38, 28, height - 76);
    ctx.fillRect(50, height * 0.44, width - 100, 22);
    ctx.fillRect(50, height * 0.64, width - 100, 22);
  }, 256, 256);
}

function createSimpleWorker({ vestColor = "#f97316", hardHatColor = "#f8d34d", scale = 1, carrying = false } = {}) {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xeab38a });
  const dark = new THREE.MeshStandardMaterial({ color: 0x334155 });
  const vestMat = new THREE.MeshStandardMaterial({ map: createVestTexture(vestColor), transparent: true });
  const helmetMat = new THREE.MeshStandardMaterial({ color: hardHatColor });

  const legA = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.92, 10), dark);
  legA.position.set(-0.12, 0.46, 0);
  const legB = legA.clone();
  legB.position.x = 0.12;
  group.add(legA, legB);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.84, 0.32), vestMat);
  body.position.y = 1.12;
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 18), skin);
  head.position.y = 1.72;
  group.add(head);

  const helmet = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.12, 18), helmetMat);
  helmet.position.y = 1.9;
  group.add(helmet);

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.72, 10), skin);
  arm.rotation.z = Math.PI * 0.08;
  arm.position.set(-0.39, 1.16, 0);
  const arm2 = arm.clone();
  arm2.rotation.z = -Math.PI * 0.08;
  arm2.position.x = 0.39;
  group.add(arm, arm2);

  if (carrying) {
    const tool = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.12), new THREE.MeshStandardMaterial({ color: 0x4b5563 }));
    tool.position.set(0.48, 1.1, 0.02);
    tool.rotation.z = -0.32;
    group.add(tool);
  }

  group.scale.setScalar(scale);
  group.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return group;
}

function createSprite(texture, scaleX, scaleY) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(scaleX, scaleY, 1);
  sprite.renderOrder = 10;
  return sprite;
}

function createBoxCollider(minX, minY, minZ, maxX, maxY, maxZ) {
  return new THREE.Box3(new THREE.Vector3(minX, minY, minZ), new THREE.Vector3(maxX, maxY, maxZ));
}

export class SceneManager {
  constructor({ host, setStatus }) {
    this.host = host;
    this.setStatus = setStatus;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.loader = new GLTFLoader();
    this.fbxLoader = new FBXLoader();
    this.playerController = null;
    this.colliders = [];
    this.raycastTargets = [];
    this.hazardIcons = new Map();
    this.hazardAnchors = new Map();
    this.corrections = new Map();
    this.resetters = new Map();
    this.canvas = null;
    this.started = false;
    this.exteriorLadderPlaceholder = null;
  }

  async init() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xb6d4e5);
    this.scene.fog = new THREE.Fog(0xb6d4e5, 42, 88);

    this.camera = new THREE.PerspectiveCamera(68, 1, 0.1, 180);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.host.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;

    const hemi = new THREE.HemisphereLight(0xf4fbff, 0x7b5d3b, 1.1);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7e0, 1.6);
    sun.position.set(20, 28, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(2048);
    sun.shadow.camera.left = -26;
    sun.shadow.camera.right = 26;
    sun.shadow.camera.top = 26;
    sun.shadow.camera.bottom = -26;
    this.scene.add(sun);

    this.resize();
    window.addEventListener("resize", this.handleResize);

    this.buildEnvironment();
    this.playerController = new PlayerController({
      domElement: this.canvas,
      camera: this.camera,
      colliders: this.colliders,
      bounds: WORLD_BOUNDS,
    });

    await this.loadDecorativeModels();
    this.setStatus("Scene ready. Press Start to begin the safety route.");
  }

  handleResize = () => {
    this.resize();
  };

  resize() {
    if (!this.renderer || !this.camera) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  buildEnvironment() {
    const brickTexture = createBrickTexture();
    brickTexture.wrapS = THREE.RepeatWrapping;
    brickTexture.wrapT = THREE.RepeatWrapping;
    brickTexture.repeat.set(3.2, 1.8);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(72, 72),
      new THREE.MeshStandardMaterial({ color: 0x9f7b5a, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const roadTexture = createRoadTexture();
    roadTexture.wrapS = THREE.RepeatWrapping;
    roadTexture.wrapT = THREE.RepeatWrapping;
    roadTexture.repeat.set(1, 3);
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 30),
      new THREE.MeshStandardMaterial({ map: roadTexture, roughness: 0.9 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(-11.5, 0.01, -1);
    road.receiveShadow = true;
    this.scene.add(road);

    const path = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 4),
      new THREE.MeshStandardMaterial({ color: 0xc5b49d, roughness: 1 })
    );
    path.rotation.x = -Math.PI / 2;
    path.position.set(-0.5, 0.015, 7);
    path.receiveShadow = true;
    this.scene.add(path);

    const clearPath = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 1.6),
      new THREE.MeshBasicMaterial({ color: 0x84cc16, transparent: true, opacity: 0.0 })
    );
    clearPath.rotation.x = -Math.PI / 2;
    clearPath.position.set(-0.5, 0.02, 7);
    clearPath.visible = false;
    this.scene.add(clearPath);

    const concrete = new THREE.MeshStandardMaterial({ color: 0xc7ced6, roughness: 1 });
    const brick = new THREE.MeshStandardMaterial({ map: brickTexture, roughness: 1 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x98a1aa, metalness: 0.3, roughness: 0.8 });
    const plank = new THREE.MeshStandardMaterial({ color: 0x8f5e37, roughness: 1 });

    const buildingGroup = new THREE.Group();
    const slabBase = new THREE.Mesh(new THREE.BoxGeometry(12, 0.3, 8), concrete);
    slabBase.position.set(5, 0.15, -1);
    slabBase.receiveShadow = true;
    buildingGroup.add(slabBase);

    const slabUpper = slabBase.clone();
    slabUpper.position.y = 3.35;
    buildingGroup.add(slabUpper);

    const roofStrip = new THREE.Mesh(new THREE.BoxGeometry(10, 0.25, 2.8), concrete);
    roofStrip.position.set(6, 6.45, -3.4);
    buildingGroup.add(roofStrip);

    const wallSegments = [
      { size: [12, 3, 0.25], pos: [5, 1.65, -5] },
      { size: [4, 3, 0.25], pos: [0.5, 1.65, 3] },
      { size: [4.2, 3, 0.25], pos: [9.9, 1.65, 3] },
      { size: [0.25, 3, 8], pos: [-1, 1.65, -1] },
      { size: [0.25, 3, 4.8], pos: [11, 1.65, -2.6] },
      { size: [0.25, 2.2, 2.5], pos: [11, 1.25, 2.1] },
      { size: [12, 2.7, 0.25], pos: [5, 4.8, -0.95] },
      { size: [12, 2.7, 0.25], pos: [5, 4.8, -5] },
      { size: [0.25, 2.7, 4.05], pos: [-1, 4.8, -2.95] },
      { size: [0.25, 2.7, 4.05], pos: [11, 4.8, -2.95] },
    ];
    wallSegments.forEach((segment, index) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...segment.size), brick);
      mesh.position.set(...segment.pos);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = `buildingWall${index + 1}`;
      buildingGroup.add(mesh);
      this.colliders.push(new THREE.Box3().setFromObject(mesh));
    });

    const columnGeo = new THREE.CylinderGeometry(0.18, 0.22, 6.5, 18);
    [
      [0.2, 3.25, -4.7],
      [10.3, 3.25, -4.7],
      [0.2, 3.25, 2.7],
      [10.3, 3.25, 2.7],
    ].forEach((position) => {
      const column = new THREE.Mesh(columnGeo, concrete);
      column.position.set(...position);
      column.castShadow = true;
      column.receiveShadow = true;
      buildingGroup.add(column);
    });

    const toolRoom = new THREE.Group();
    const roomFloor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 3.2), new THREE.MeshStandardMaterial({ color: 0x8f7662 }));
    roomFloor.position.set(8.25, 0.36, 0.45);
    toolRoom.add(roomFloor);

    const roomSegments = [
      { size: [0.12, 2.5, 3.2], pos: [6.6, 1.55, 0.45], collider: true },
      { size: [3.4, 2.5, 0.12], pos: [8.25, 1.55, -1.1], collider: true },
      { size: [1.05, 2.5, 0.12], pos: [7.15, 1.55, 2], collider: true },
      { size: [1.05, 2.5, 0.12], pos: [9.35, 1.55, 2], collider: true },
      { size: [3.4, 0.12, 3.2], pos: [8.25, 2.76, 0.45], collider: false },
    ];
    roomSegments.forEach((segment) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...segment.size), brick);
      mesh.position.set(...segment.pos);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      toolRoom.add(mesh);
      if (segment.collider) {
        this.colliders.push(new THREE.Box3().setFromObject(mesh));
      }
    });

    const toolBench = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.9, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 1 })
    );
    toolBench.position.set(7.35, 0.8, -0.1);
    toolBench.castShadow = true;
    toolBench.receiveShadow = true;
    toolRoom.add(toolBench);
    this.colliders.push(new THREE.Box3().setFromObject(toolBench));

    const storageShelves = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 1.8, 2.7),
      new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 1 })
    );
    storageShelves.position.set(9.8, 1.0, 0.42);
    toolRoom.add(storageShelves);
    this.colliders.push(new THREE.Box3().setFromObject(storageShelves));
    buildingGroup.add(toolRoom);

    const stairGroup = new THREE.Group();
    stairGroup.name = "exterior-staircase-group";
    const stairMat = new THREE.MeshStandardMaterial({ color: 0xb8bfc8, roughness: 1 });
    const stairStartX = -1.95;
    const stairStartZ = 1.15;
    const stepRun = 0.58;
    const stepWidth = 1.5;
    const stepHeight = 0.1;
    const riserHeight = 0.1;
    const stepDepth = 0.46;

    for (let i = 0; i < 4; i += 1) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(stepRun, stepHeight, stepDepth),
        stairMat
      );
      step.position.set(
        stairStartX + i * stepRun,
        stepHeight * 0.5 + i * riserHeight,
        stairStartZ
      );
      step.castShadow = true;
      step.receiveShadow = true;
      stairGroup.add(step);
    }

    const landing = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.12, stepWidth),
      stairMat
    );
    landing.position.set(0.15, 0.46, stairStartZ);
    landing.castShadow = true;
    landing.receiveShadow = true;
    stairGroup.add(landing);

    const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.2, roughness: 0.75 });
    for (const zOffset of [-stepWidth * 0.5 + 0.08, stepWidth * 0.5 - 0.08]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.05, 0.05), railMat);
      rail.position.set(-0.55, 0.86, stairStartZ + zOffset);
      rail.rotation.z = THREE.MathUtils.degToRad(17);
      stairGroup.add(rail);

      for (let i = 0; i < 4; i += 1) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.05), railMat);
        post.position.set(stairStartX - 0.2 + i * 0.74, 0.36 + i * 0.1, stairStartZ + zOffset);
        stairGroup.add(post);
      }
    }

    this.scene.add(stairGroup);
    this.colliders.push(createBoxCollider(-2.35, 0, 0.25, 0.75, 1.2, 2.0));
    this.scene.add(buildingGroup);

    const introSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.6),
      new THREE.MeshBasicMaterial({
        map: createSignTexture("Safety Training", "Observe risky situations and choose corrective actions."),
      })
    );
    introSign.position.set(-4, 2.6, 10.7);
    introSign.rotation.y = 0.35;
    this.scene.add(introSign);

    const scaffoldFront = new THREE.Group();
    for (let x = 0; x < 5; x += 1) {
      for (let z = 0; z < 2; z += 1) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5.6, 10), metal);
        pole.position.set(0.7 + x * 1.55, 2.85, 4.1 - z * 1.5);
        scaffoldFront.add(pole);
      }
    }
    for (let level = 0; level < 2; level += 1) {
      const platform = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.12, 1.3), plank);
      platform.position.set(4.3, 1.8 + level * 2.1, 3.35);
      platform.castShadow = true;
      platform.receiveShadow = true;
      scaffoldFront.add(platform);
    }
    this.scene.add(scaffoldFront);
    this.colliders.push(createBoxCollider(0.8, 0, 2.2, 8.0, 3.2, 4.7));

    const unsafeLadderGroup = new THREE.Group();
    unsafeLadderGroup.name = "unsafe-ladder-work-group";
    for (const x of [-0.17, 0.17]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.7, 12), metal);
      rail.position.set(x, 1.85, 0);
      unsafeLadderGroup.add(rail);
    }
    for (let y = 0.48; y < 3.3; y += 0.42) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 10), metal);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(0, y, 0);
      unsafeLadderGroup.add(rung);
    }
    unsafeLadderGroup.position.set(11.8, 0, -0.5);
    unsafeLadderGroup.rotation.z = 0.38;
    unsafeLadderGroup.rotation.y = -0.4;
    this.scene.add(unsafeLadderGroup);

    const unsafeWorker = createSimpleWorker({ vestColor: "#f97316", hardHatColor: "#f8d34d", scale: 0.9 });
    unsafeWorker.position.set(10.45, 1.15, -0.3);
    unsafeWorker.rotation.y = -1.3;
    this.scene.add(unsafeWorker);

    const safePlatformGroup = new THREE.Group();
    safePlatformGroup.name = "safe-ladder-correction-group";
    safePlatformGroup.visible = false;
    const baseFrame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 1.5), plank);
    baseFrame.position.set(11.25, 2.25, -0.6);
    safePlatformGroup.add(baseFrame);
    for (const x of [-1, 1]) {
      for (const z of [-0.6, 0.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 10), metal);
        post.position.set(11.25 + x, 1.15, -0.6 + z);
        safePlatformGroup.add(post);
      }
    }
    [
      [0, 2.1, -1.2, 2.1, 0.08, 1.5],
      [0, 2.1, 0, 2.1, 0.08, 1.5],
      [-1.0, 2.1, -0.6, 0.08, 0.08, 1.2],
      [1.0, 2.1, -0.6, 0.08, 0.08, 1.2],
    ].forEach(([ox, oy, oz, sx, sy, sz]) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), metal);
      rail.position.set(11.25 + ox, oy, oz);
      safePlatformGroup.add(rail);
    });
    const safeWorker = createSimpleWorker({ vestColor: "#f97316", hardHatColor: "#f8d34d", scale: 0.88, carrying: true });
    safeWorker.position.set(11.15, 2.45, -0.55);
    safeWorker.rotation.y = Math.PI;
    safePlatformGroup.add(safeWorker);
    this.scene.add(safePlatformGroup);
    this.colliders.push(createBoxCollider(10.0, 0, -1.65, 12.5, 2.6, 0.25));

    const shovelGround = new THREE.Group();
    shovelGround.name = "trip-hazard-shovel-ground";
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 10), new THREE.MeshStandardMaterial({ color: 0x8b5a2b }));
    handle.rotation.z = Math.PI / 2.4;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.32), new THREE.MeshStandardMaterial({ color: 0x64748b }));
    blade.position.set(-0.46, -0.2, 0);
    shovelGround.add(handle, blade);
    shovelGround.position.set(-0.8, 0.16, 7.15);
    shovelGround.rotation.y = 0.4;
    this.scene.add(shovelGround);

    const shovelStored = shovelGround.clone();
    shovelStored.name = "trip-hazard-shovel-stored";
    shovelStored.position.set(7.95, 0.22, 1.1);
    shovelStored.rotation.y = -0.7;
    shovelStored.visible = false;
    this.scene.add(shovelStored);

    const storageZone = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 3.1),
      new THREE.MeshStandardMaterial({ color: 0x6b7280, transparent: true, opacity: 0.16 })
    );
    storageZone.rotation.x = -Math.PI / 2;
    storageZone.position.set(8.5, 0.03, 1.1);
    this.scene.add(storageZone);

    const materialStack = new THREE.Group();
    for (let i = 0; i < 2; i += 1) {
      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.9, 1.1),
        new THREE.MeshStandardMaterial({ color: 0xb45309 })
      );
      stack.position.set(11.7 + i * 2.05, 0.45, -7.35);
      stack.castShadow = true;
      stack.receiveShadow = true;
      materialStack.add(stack);
      this.colliders.push(new THREE.Box3().setFromObject(stack));
    }
    this.scene.add(materialStack);

    const pipes = new THREE.Group();
    for (let i = 0; i < 4; i += 1) {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 2.4, 18),
        new THREE.MeshStandardMaterial({ color: 0x6b7280 })
      );
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(13.2, 0.38 + i * 0.22, -5 + (i % 2) * 0.4);
      pipes.add(pipe);
    }
    this.scene.add(pipes);
    this.colliders.push(createBoxCollider(11.9, 0, -6.1, 14.6, 1.2, -4.1));

    const barricadeGroup = new THREE.Group();
    barricadeGroup.visible = false;
    for (let i = 0; i < 6; i += 1) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.52, 18),
        new THREE.MeshStandardMaterial({ color: 0xf97316 })
      );
      cone.position.set(-7.4 + i * 0.78, 0.26, 1.5);
      barricadeGroup.add(cone);
    }
    for (let i = 0; i < 3; i += 1) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), metal);
      post.position.set(-9 + i * 1.3, 0.45, 2.15);
      barricadeGroup.add(post);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.09, 0.08), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
      rail.position.set(-8.35 + i * 1.3, 0.75, 2.15);
      barricadeGroup.add(rail);
    }
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1),
      new THREE.MeshBasicMaterial({ map: createSignTexture("STOP", "Spotter-controlled delivery zone", "#dc2626") })
    );
    sign.position.set(-9.2, 1.7, 1.3);
    barricadeGroup.add(sign);
    const spotter = createSimpleWorker({ vestColor: "#22c55e", hardHatColor: "#fde047", scale: 0.84 });
    spotter.position.set(-9.8, 0, 0.65);
    spotter.rotation.y = 0.75;
    barricadeGroup.add(spotter);
    const zone = new THREE.Mesh(
      new THREE.PlaneGeometry(4.3, 2.2),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.18 })
    );
    zone.rotation.x = -Math.PI / 2;
    zone.position.set(-8.3, 0.02, 1.2);
    barricadeGroup.add(zone);
    this.scene.add(barricadeGroup);

    const safeFenceGroup = new THREE.Group();
    for (let i = 0; i < 10; i += 1) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 0.08), metal);
      post.position.set(-15.3 + i * 1.5, 0.7, -8.7);
      safeFenceGroup.add(post);
      if (i < 9) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.08), metal);
        rail.position.set(-14.55 + i * 1.5, 0.82, -8.7);
        safeFenceGroup.add(rail);
      }
    }
    this.scene.add(safeFenceGroup);

    const cuttingWorker = createSimpleWorker({ vestColor: "#f97316", hardHatColor: "#f8d34d", scale: 0.88, carrying: true });
    cuttingWorker.position.set(7.95, 0, 0.35);
    cuttingWorker.rotation.y = -0.9;
    this.scene.add(cuttingWorker);

    const ppeIcons = new THREE.Group();
    ppeIcons.visible = false;
    const goggles = createSprite(new THREE.TextureLoader().load("/assets/eye-glasses-clear.png"), 0.38, 0.38);
    goggles.position.set(7.55, 2.45, 0.25);
    const gloves = createSprite(new THREE.TextureLoader().load("/assets/glove-leather.png"), 0.42, 0.42);
    gloves.position.set(8.05, 2.45, 0.25);
    const hearing = createSprite(createLabelTexture("H", { accent: "#2563eb" }), 0.34, 0.24);
    hearing.position.set(8.55, 2.45, 0.25);
    ppeIcons.add(goggles, gloves, hearing);
    this.scene.add(ppeIcons);

    const ppeLabel = createSprite(createLabelTexture("PPE compliance corrected."), 3.2, 0.8);
    ppeLabel.position.set(8.1, 3.0, 0.3);
    ppeLabel.visible = false;
    this.scene.add(ppeLabel);

    [
      { position: [-0.5, 0, 5.7], rotation: 0.3, vest: "#22c55e" },
      { position: [3.2, 0, 6.0], rotation: -0.5, vest: "#0ea5e9" },
      { position: [-12.4, 0, 4.2], rotation: 1.1, vest: "#f97316" },
    ].forEach((entry) => {
      const worker = createSimpleWorker({ vestColor: entry.vest, hardHatColor: "#f8d34d", scale: 0.84 });
      worker.position.set(...entry.position);
      worker.rotation.y = entry.rotation;
      this.scene.add(worker);
    });

    const hazardDefinitions = [
      {
        id: "unsafe-cutting-operation",
        zoneSize: [1.6, 1.8, 1.4],
        position: [7.9, 1.0, 0.15],
        iconPosition: [8.05, 2.8, 0.3],
      },
      {
        id: "trip-hazard-shovel",
        zoneSize: [1.8, 1.1, 1.6],
        position: [-0.6, 0.55, 7.1],
        iconPosition: [-0.55, 1.55, 7.05],
      },
      {
        id: "unsafe-ladder-work",
        zoneSize: [1.8, 2.8, 1.8],
        position: [10.8, 1.55, -0.5],
        iconPosition: [10.95, 3.35, -0.55],
      },
      {
        id: "delivery-zone-risk",
        zoneSize: [3.3, 1.8, 2.4],
        position: [-8.1, 0.9, 0.95],
        iconPosition: [-8.1, 2.6, 1.0],
      },
    ];

    hazardDefinitions.forEach((hazard) => {
      const zone = new THREE.Mesh(
        new THREE.BoxGeometry(...hazard.zoneSize),
        new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.0, depthWrite: false })
      );
      zone.position.set(...hazard.position);
      zone.name = hazard.id;
      zone.userData.hazardId = hazard.id;
      this.scene.add(zone);
      this.raycastTargets.push(zone);

      const icon = createSprite(createIconTexture("!"), 0.75, 0.75);
      icon.position.set(...hazard.iconPosition);
      icon.visible = false;
      this.scene.add(icon);
      this.hazardIcons.set(hazard.id, icon);
      this.hazardAnchors.set(hazard.id, new THREE.Vector3(...hazard.iconPosition));
    });

    this.corrections.set("unsafe-cutting-operation", () => {
      ppeIcons.visible = true;
      ppeLabel.visible = true;
    });
    this.corrections.set("trip-hazard-shovel", () => {
      shovelGround.visible = false;
      shovelStored.visible = true;
      clearPath.visible = true;
    });
    this.corrections.set("unsafe-ladder-work", () => {
      unsafeLadderGroup.visible = false;
      unsafeWorker.visible = false;
      safePlatformGroup.visible = true;
    });
    this.corrections.set("delivery-zone-risk", () => {
      barricadeGroup.visible = true;
    });

    this.resetters.set("unsafe-cutting-operation", () => {
      ppeIcons.visible = false;
      ppeLabel.visible = false;
    });
    this.resetters.set("trip-hazard-shovel", () => {
      shovelGround.visible = true;
      shovelStored.visible = false;
      clearPath.visible = false;
    });
    this.resetters.set("unsafe-ladder-work", () => {
      unsafeLadderGroup.visible = true;
      unsafeWorker.visible = true;
      safePlatformGroup.visible = false;
    });
    this.resetters.set("delivery-zone-risk", () => {
      barricadeGroup.visible = false;
    });

    const ladderPlaceholder = new THREE.Group();
    ladderPlaceholder.name = "exterior-metal-ladder-placeholder";
    const ladderRailMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.25, roughness: 0.78 });
    for (const x of [-0.16, 0.16]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.85, 10), ladderRailMat);
      rail.position.set(x, 1.42, 0);
      ladderPlaceholder.add(rail);
    }
    for (let y = 0.42; y < 2.55; y += 0.32) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.38, 10), ladderRailMat);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(0, y, 0);
      ladderPlaceholder.add(rung);
    }
    ladderPlaceholder.position.set(11.42, 0, 1.72);
    ladderPlaceholder.rotation.order = "YXZ";
    ladderPlaceholder.rotation.y = Math.PI;
    ladderPlaceholder.rotation.z = THREE.MathUtils.degToRad(12);
    ladderPlaceholder.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    this.scene.add(ladderPlaceholder);
    this.exteriorLadderPlaceholder = ladderPlaceholder;
  }

  async loadDecorativeModels() {
    const replacements = [
      {
        url: "/props/construction_truck.glb",
        position: new THREE.Vector3(-8.3, 0, 0.8),
        scale: 0.84,
        rotationY: 1.57,
        fallback: this.createVehiclePlaceholder({ color: 0xc2410c, size: [3.8, 1.6, 1.9], position: [-8.3, 0.8, 0.8] }),
      },
      {
        url: "/props/jcb_backhoe_loader_3cx_tractor.glb",
        position: new THREE.Vector3(10.8, 0, -9.1),
        scale: 0.95,
        rotationY: 0.65,
        fallback: this.createVehiclePlaceholder({ color: 0xeab308, size: [3.3, 1.5, 1.8], position: [10.8, 0.75, -9.1] }),
      },
      {
        url: "/props/tower_crane.glb",
        position: new THREE.Vector3(14.5, 0, -10.5),
        scale: 1.2,
        rotationY: 0,
        fallback: this.createCranePlaceholder(new THREE.Vector3(14.5, 0, -10.5)),
      },
    ];

    await Promise.all(
      replacements.map(async (entry) => {
        if (entry.fallback) this.scene.add(entry.fallback);
        try {
          const gltf = await this.loader.loadAsync(entry.url);
          const root = gltf.scene || gltf.scenes?.[0];
          if (!root) return;
          const box = new THREE.Box3().setFromObject(root);
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z, 0.01);
          const target = 5.2 * entry.scale;
          const scaleFactor = target / maxDim;
          root.scale.setScalar(scaleFactor);
          root.position.copy(entry.position);
          root.rotation.y = entry.rotationY;
          root.traverse((obj) => {
            if (obj.isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          this.scene.add(root);
          entry.fallback.visible = false;
        } catch {
          // Keep the fallback geometry grounded in scene.
        }
      })
    );

    await this.loadExteriorLadder();
  }

  async loadExteriorLadder() {
    if (this.exteriorLadderPlaceholder) this.exteriorLadderPlaceholder.visible = true;
    try {
      const root = await this.fbxLoader.loadAsync("/props/metal_ladder.fbx");
      if (!root) return;

      const box = new THREE.Box3().setFromObject(root, true);
      const size = box.getSize(new THREE.Vector3());
      const maxHeight = Math.max(size.y, 0.01);
      const scaleFactor = 2.85 / maxHeight;
      root.scale.setScalar(scaleFactor);

      const scaledBox = new THREE.Box3().setFromObject(root, true);
      const center = scaledBox.getCenter(new THREE.Vector3());
      const min = scaledBox.min.clone();
      root.position.sub(new THREE.Vector3(center.x, min.y, center.z));

      root.position.set(11.42, 0, 1.72);
      root.rotation.order = "YXZ";
      root.rotation.y = Math.PI;
      root.rotation.z = THREE.MathUtils.degToRad(12);
      root.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });

      this.scene.add(root);
      if (this.exteriorLadderPlaceholder) this.exteriorLadderPlaceholder.visible = false;
    } catch {
      // Keep the grounded placeholder ladder if the FBX fails to load.
    }
  }

  createVehiclePlaceholder({ color, size, position }) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), new THREE.MeshStandardMaterial({ color }));
    body.position.set(...position);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    for (const offsetX of [-size[0] * 0.28, size[0] * 0.28]) {
      for (const offsetZ of [-size[2] * 0.36, size[2] * 0.36]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.28, 16), new THREE.MeshStandardMaterial({ color: 0x111827 }));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(position[0] + offsetX, position[1] - 0.55, position[2] + offsetZ);
        group.add(wheel);
      }
    }
    return group;
  }

  createCranePlaceholder(position) {
    const group = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.2, roughness: 0.8 });
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.5, 14, 0.5), metal);
    mast.position.copy(position).add(new THREE.Vector3(0, 7, 0));
    group.add(mast);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(11, 0.26, 0.26), metal);
    jib.position.copy(position).add(new THREE.Vector3(-2, 13.3, 0));
    group.add(jib);
    const counterJib = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 0.2), metal);
    counterJib.position.copy(position).add(new THREE.Vector3(4.4, 13.2, 0));
    group.add(counterJib);
    const hookLine = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.2, 10), new THREE.MeshStandardMaterial({ color: 0x111827 }));
    hookLine.position.copy(position).add(new THREE.Vector3(-5.1, 11.1, 0));
    group.add(hookLine);
    return group;
  }

  startExperience() {
    this.started = true;
    this.playerController.setEnabled(true);
    this.requestPointerLock();
  }

  requestPointerLock() {
    this.playerController?.requestPointerLock();
  }

  exitPointerLock() {
    this.playerController?.exitPointerLock();
  }

  isPointerLocked() {
    return this.playerController?.isLocked() || false;
  }

  update(dt) {
    this.playerController?.update(dt);
    this.renderer?.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener("resize", this.handleResize);
    this.playerController?.exitPointerLock();
    this.renderer?.dispose();
  }

  getCamera() {
    return this.camera;
  }

  getCanvasElement() {
    return this.canvas;
  }

  getRaycastTargets() {
    return this.raycastTargets;
  }

  getPlayerPosition() {
    return this.playerController?.getPosition() || new THREE.Vector3();
  }

  getHazardAnchorPosition(id) {
    return this.hazardAnchors.get(id)?.clone() || new THREE.Vector3();
  }

  setHazardIconState(id, visible) {
    const icon = this.hazardIcons.get(id);
    if (icon) icon.visible = visible;
  }

  applyHazardCorrection(id) {
    this.corrections.get(id)?.();
  }

  resetHazardState(id) {
    this.resetters.get(id)?.();
    this.setHazardIconState(id, false);
  }
}
