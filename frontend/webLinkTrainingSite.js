import * as THREE from "three";

import { OSHA_TOPIC_LINKS, createConfiguredHazardRecord } from "../src/oshaHazards.js";

export const DEFAULT_WEB_LINK_TRAINING_SITE_CONFIG_URL = "/config/web-link-training-site.json";

const DEFAULT_ZONE_ID = "exterior";
const DEFAULT_ZONE_NAME = "Exterior of building";
const DEFAULT_COMMON_PPE = ["hard_hat", "high_visibility_vest", "safety_boots"];
const DEFAULT_SITE_PADDING_X = 10;
const DEFAULT_SITE_PADDING_Z = 14;

function toFiniteNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function cloneQuizRounds(rounds = []) {
  return rounds.map((round) => ({
    prompt: typeof round?.prompt === "string" ? round.prompt : "",
    options: Array.isArray(round?.options)
      ? round.options.map((option) => ({
          text: typeof option?.text === "string" ? option.text : "",
          correct: !!option?.correct,
        }))
      : [],
  }));
}

function normalizePositionSpec(spec = null, fallback = null) {
  if (Array.isArray(spec) && spec.length >= 3) {
    return {
      space: "center-offset",
      x: toFiniteNumber(spec[0]),
      y: toFiniteNumber(spec[1]),
      z: toFiniteNumber(spec[2]),
    };
  }
  if (!spec || typeof spec !== "object") return fallback;
  return {
    space: typeof spec.space === "string" ? spec.space : (fallback?.space || "site"),
    x: toFiniteNumber(spec.x, fallback?.x ?? 0.5),
    y: toFiniteNumber(spec.y, fallback?.y ?? 0),
    z: toFiniteNumber(spec.z, fallback?.z ?? 0.5),
  };
}

function normalizeVectorSpec(spec = null, fallback = [0, 0, 0]) {
  if (Array.isArray(spec) && spec.length >= 3) {
    return {
      x: toFiniteNumber(spec[0]),
      y: toFiniteNumber(spec[1]),
      z: toFiniteNumber(spec[2]),
    };
  }
  if (!spec || typeof spec !== "object") {
    return {
      x: toFiniteNumber(fallback[0]),
      y: toFiniteNumber(fallback[1]),
      z: toFiniteNumber(fallback[2]),
    };
  }
  return {
    x: toFiniteNumber(spec.x, fallback[0]),
    y: toFiniteNumber(spec.y, fallback[1]),
    z: toFiniteNumber(spec.z, fallback[2]),
  };
}

function normalizeWorker(worker = {}, index = 0) {
  return {
    id: typeof worker.id === "string" ? worker.id : `web-link-worker-${index + 1}`,
    name: typeof worker.name === "string" ? worker.name : `Worker ${index + 1}`,
    listLabel: typeof worker.listLabel === "string" ? worker.listLabel : `Worker ${index + 1}`,
    title: typeof worker.title === "string" ? worker.title : "Worker PPE check",
    helmetColor: typeof worker.helmetColor === "string" ? worker.helmetColor : "",
    outfitColor: typeof worker.outfitColor === "string" ? worker.outfitColor : "",
    tool: typeof worker.tool === "string" ? worker.tool : "",
    workZone: typeof worker.workZone === "string" ? worker.workZone : "general_site",
    roleLabel: typeof worker.roleLabel === "string" ? worker.roleLabel : "",
    basicPPE: Array.isArray(worker.basicPPE) ? worker.basicPPE.slice() : DEFAULT_COMMON_PPE.slice(),
    specialPPE: Array.isArray(worker.specialPPE) ? worker.specialPPE.slice() : [],
    requiredPPE: Array.isArray(worker.requiredPPE) ? worker.requiredPPE.slice() : DEFAULT_COMMON_PPE.slice(),
    steps: Array.isArray(worker.steps) ? worker.steps.slice() : [],
    quizRounds: cloneQuizRounds(worker.quizRounds),
    failMessage: typeof worker.failMessage === "string" ? worker.failMessage : "PPE check failed.",
    markerColor: toFiniteNumber(worker.markerColor, 0xf97316),
    position: normalizePositionSpec(worker.position, {
      space: "site",
      x: 0.2 + (index % 4) * 0.18,
      y: 0,
      z: 0.32 + Math.floor(index / 4) * 0.12,
    }),
  };
}

function normalizeHazard(hazard = {}, index = 0) {
  return {
    id: typeof hazard.id === "string" ? hazard.id : `web-link-hazard-${index + 1}`,
    zoneId: typeof hazard.zoneId === "string" ? hazard.zoneId : DEFAULT_ZONE_ID,
    title: typeof hazard.title === "string" ? hazard.title : `Hazard ${index + 1}`,
    listLabel: typeof hazard.listLabel === "string" ? hazard.listLabel : `Hazard ${index + 1}`,
    category: typeof hazard.category === "string" ? hazard.category : "housekeeping",
    severity: typeof hazard.severity === "string" ? hazard.severity : "Medium",
    subtype: typeof hazard.subtype === "string" ? hazard.subtype : "",
    position: normalizePositionSpec(hazard.position, {
      space: "site",
      x: 0.24 + (index % 3) * 0.22,
      y: 0.12,
      z: 0.55 + Math.floor(index / 3) * 0.08,
    }),
    markerOffset: normalizeVectorSpec(hazard.markerOffset, [0, 1.35, 0]),
    observation: typeof hazard.observation === "string" ? hazard.observation : "Observe the hazard before acting.",
    risk: typeof hazard.risk === "string" ? hazard.risk : "This condition can injure workers if the area remains open.",
    oshaReason: typeof hazard.oshaReason === "string" ? hazard.oshaReason : "Control the source before returning the area to service.",
    controlSteps: Array.isArray(hazard.controlSteps) ? hazard.controlSteps.slice() : [],
    quizPrompt: typeof hazard.quizPrompt === "string" ? hazard.quizPrompt : "What is the safest first control action?",
    quizOptions: Array.isArray(hazard.quizOptions) ? hazard.quizOptions.slice() : [],
    correctOption: typeof hazard.correctOption === "string" ? hazard.correctOption : "",
    wrongFeedback: typeof hazard.wrongFeedback === "string" ? hazard.wrongFeedback : "Stop and control the source before continuing work.",
    learningNote: typeof hazard.learningNote === "string" ? hazard.learningNote : "",
    resourceUrl: typeof hazard.resourceUrl === "string" ? hazard.resourceUrl : "",
  };
}

function normalizeSiteCamera(site = {}) {
  return {
    basicView: site?.camera?.basicView
      ? {
          label: typeof site.camera.basicView.label === "string" ? site.camera.basicView.label : "Basic PPE training",
          position: normalizePositionSpec(site.camera.basicView.position),
          lookAt: normalizePositionSpec(site.camera.basicView.lookAt),
        }
      : null,
    advancedView: site?.camera?.advancedView
      ? {
          label: typeof site.camera.advancedView.label === "string" ? site.camera.advancedView.label : "Exterior hazard review",
          position: normalizePositionSpec(site.camera.advancedView.position),
          lookAt: normalizePositionSpec(site.camera.advancedView.lookAt),
        }
      : null,
  };
}

function normalizeManifest(raw = {}) {
  return {
    schema: typeof raw?.__schema === "string" ? raw.__schema : "",
    title: typeof raw?.title === "string" ? raw.title : "Web-link Construction Training",
    description: typeof raw?.description === "string" ? raw.description : "",
    enabled: raw?.enabled !== false,
    commonPPE: Array.isArray(raw?.commonPPE) ? raw.commonPPE.slice() : DEFAULT_COMMON_PPE.slice(),
    site: {
      label: typeof raw?.site?.label === "string" ? raw.site.label : DEFAULT_ZONE_NAME,
      modelUrl: typeof raw?.site?.modelUrl === "string" ? raw.site.modelUrl : "",
      referenceUrl: typeof raw?.site?.referenceUrl === "string" ? raw.site.referenceUrl : "",
      preferBuiltinExteriorScene: raw?.site?.preferBuiltinExteriorScene !== false,
      modelScale: toFiniteNumber(raw?.site?.modelScale, 1),
      modelPosition: normalizePositionSpec(raw?.site?.modelPosition, { space: "site", x: 0.5, y: 0, z: 0.5 }),
      camera: normalizeSiteCamera(raw?.site),
    },
    workers: Array.isArray(raw?.workers) ? raw.workers.map(normalizeWorker) : [],
    hazards: Array.isArray(raw?.hazards) ? raw.hazards.map(normalizeHazard) : [],
  };
}

export async function fetchWebLinkTrainingSiteManifest(url = DEFAULT_WEB_LINK_TRAINING_SITE_CONFIG_URL) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Web-link training config load failed: ${response.status} ${response.statusText}`);
  }
  const raw = await response.json();
  return normalizeManifest(raw);
}

export function isWebLinkTrainingSiteManifestEnabled(manifest) {
  return !!manifest?.enabled;
}

export function buildWebLinkWorkerPpeConfig(manifest) {
  const normalized = normalizeManifest(manifest);
  return {
    schema: normalized.schema,
    title: normalized.title,
    description: normalized.description,
    commonPPE: normalized.commonPPE.slice(),
    workers: normalized.workers.map((worker) => ({
      id: worker.id,
      name: worker.name,
      listLabel: worker.listLabel,
      title: worker.title,
      helmetColor: worker.helmetColor,
      outfitColor: worker.outfitColor,
      tool: worker.tool,
      workZone: worker.workZone,
      basicPPE: worker.basicPPE.slice(),
      specialPPE: worker.specialPPE.slice(),
      requiredPPE: worker.requiredPPE.slice(),
      steps: worker.steps.slice(),
      quizRounds: cloneQuizRounds(worker.quizRounds),
      failMessage: worker.failMessage,
    })),
  };
}

function buildSiteBox(modelBounds) {
  const size = modelBounds.getSize(new THREE.Vector3());
  const padX = Math.max(DEFAULT_SITE_PADDING_X, size.x * 0.22);
  const padZ = Math.max(DEFAULT_SITE_PADDING_Z, size.z * 0.35);
  return new THREE.Box3(
    new THREE.Vector3(modelBounds.min.x - padX, modelBounds.min.y, modelBounds.min.z - padZ),
    new THREE.Vector3(modelBounds.max.x + padX, modelBounds.max.y, modelBounds.max.z + padZ),
  );
}

function resolvePosition(spec, { modelBounds, siteBox, floorY }) {
  const resolved = normalizePositionSpec(spec, { space: "site", x: 0.5, y: 0, z: 0.5 });
  const modelCenter = modelBounds.getCenter(new THREE.Vector3());
  if (resolved.space === "world") {
    return new THREE.Vector3(resolved.x, resolved.y, resolved.z);
  }
  if (resolved.space === "bounds") {
    return new THREE.Vector3(
      THREE.MathUtils.lerp(modelBounds.min.x, modelBounds.max.x, resolved.x),
      floorY + resolved.y,
      THREE.MathUtils.lerp(modelBounds.min.z, modelBounds.max.z, resolved.z),
    );
  }
  if (resolved.space === "center-offset") {
    return new THREE.Vector3(
      modelCenter.x + resolved.x,
      floorY + resolved.y,
      modelCenter.z + resolved.z,
    );
  }
  return new THREE.Vector3(
    THREE.MathUtils.lerp(siteBox.min.x, siteBox.max.x, resolved.x),
    floorY + resolved.y,
    THREE.MathUtils.lerp(siteBox.min.z, siteBox.max.z, resolved.z),
  );
}

function createWorkerAnchorVisual(worker) {
  const group = new THREE.Group();
  group.name = `${worker.id}-anchor`;

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.18, 0.72, 6, 10),
    new THREE.MeshStandardMaterial({ color: worker.markerColor, roughness: 0.62, metalness: 0.08 }),
  );
  body.position.y = 0.72;
  group.add(body);

  const vest = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.4, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.12 }),
  );
  vest.position.set(0, 0.78, 0.02);
  group.add(vest);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xf3d7c5, roughness: 0.92, metalness: 0 }),
  );
  head.position.y = 1.3;
  group.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.42, metalness: 0.14 }),
  );
  helmet.position.y = 1.36;
  group.add(helmet);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.03, 10, 28),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.88 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.06;
  group.add(ring);

  return group;
}

function colorForSeverity(severity = "") {
  const normalized = String(severity).toLowerCase();
  if (normalized === "high") return 0xef4444;
  if (normalized === "low") return 0x22c55e;
  return 0xf59e0b;
}

function createHazardAnchorVisual(hazard) {
  const color = colorForSeverity(hazard.severity);
  const group = new THREE.Group();
  group.name = `${hazard.id}-anchor`;

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 0.12, 18),
    new THREE.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.14 }),
  );
  base.position.y = 0.06;
  group.add(base);

  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.84, 12),
    new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.72, metalness: 0.2 }),
  );
  post.position.y = 0.48;
  group.add(post);

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.22, 0.05),
    new THREE.MeshStandardMaterial({ color, roughness: 0.36, metalness: 0.18 }),
  );
  sign.position.set(0, 0.92, 0);
  group.add(sign);

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 1.48, 0.72),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.001, depthWrite: false }),
  );
  hitbox.position.y = 0.74;
  group.add(hitbox);

  return group;
}

function buildRiskOptions(hazard) {
  const category = String(hazard.category || "").toLowerCase();
  const distractors = [];
  if (category === "electrical") {
    distractors.push("Minor housekeeping issue only.", "Sun glare only.", "Tool maintenance only.");
  } else if (category === "scaffolding" || category === "ladders") {
    distractors.push("Low-priority cosmetic issue only.", "Noise exposure only.", "Scheduling delay only.");
  } else if (category === "material storage" || category === "housekeeping") {
    distractors.push("Comfort issue only.", "Lighting preference only.", "No meaningful risk.");
  } else {
    distractors.push("Administrative paperwork only.", "Noise exposure only.", "No meaningful risk.");
  }
  return [
    { id: `${hazard.id}-risk-correct`, label: hazard.risk, isCorrect: true },
    ...distractors.map((label, index) => ({
      id: `${hazard.id}-risk-${index + 1}`,
      label,
      isCorrect: false,
    })),
  ];
}

function buildFirstActionDistractors(hazard) {
  const correctLabel = hazard.correctOption || hazard.controlSteps[0] || "Secure the area first.";
  return hazard.quizOptions
    .filter((option) => option !== correctLabel)
    .map((option, index) => ({
      id: `${hazard.id}-first-action-${index + 1}`,
      label: option,
      isCorrect: false,
      unsafeAction: true,
      ppeOnly: /ppe|helmet|glove|vest|boots|goggles/i.test(option),
    }));
}

function buildFullSequenceDistractors(hazard) {
  return hazard.quizOptions
    .filter((option) => option !== (hazard.correctOption || hazard.controlSteps[0] || ""))
    .slice(0, 3)
    .map((option, index) => ({
      id: `${hazard.id}-full-sequence-${index + 1}`,
      label: option,
      isCorrect: false,
      unsafeAction: true,
      ppeOnly: /ppe|helmet|glove|vest|boots|goggles/i.test(option),
    }));
}

function buildHazardRecord(hazard, zoneName) {
  const correctSteps = Array.isArray(hazard.controlSteps) && hazard.controlSteps.length > 0
    ? hazard.controlSteps
    : ["Secure the area and isolate the hazard source.", "Apply the permanent control.", "Verify the area is safe before reopening."];
  const category = hazard.category || "housekeeping";
  return createConfiguredHazardRecord({
    id: hazard.id,
    title: hazard.title,
    category,
    severity: hazard.severity,
    location: zoneName,
    description: hazard.observation,
    observationClues: [hazard.observation],
    riskDescription: hazard.risk,
    oshaReason: hazard.oshaReason,
    correctControlSteps: correctSteps,
    wrongActionFeedback: hazard.wrongFeedback,
    learningMessage: hazard.learningNote,
    resourceLink: hazard.resourceUrl || OSHA_TOPIC_LINKS[category] || OSHA_TOPIC_LINKS.general,
    riskOptions: buildRiskOptions(hazard),
    firstActionPrompt: hazard.quizPrompt || "What is the safest first control action?",
    fullSequencePrompt: "Select the full corrective sequence in the safest order.",
    firstActionDistractors: buildFirstActionDistractors(hazard),
    fullSequenceDistractors: buildFullSequenceDistractors(hazard),
  });
}

async function loadOptionalExternalModel({ root, manifest, modelBounds, floorY, gltfLoader, warnings }) {
  const modelUrl = manifest?.site?.modelUrl || "";
  if (!modelUrl) return null;
  try {
    const gltf = await new Promise((resolve, reject) => {
      gltfLoader.load(
        modelUrl,
        resolve,
        undefined,
        reject,
      );
    });
    const modelRoot = gltf?.scene || gltf?.scenes?.[0] || null;
    if (!modelRoot) {
      warnings.push("Web-link site model loaded with no scene graph. Using built-in exterior visual only.");
      return null;
    }
    const position = resolvePosition(manifest.site.modelPosition, {
      modelBounds,
      siteBox: buildSiteBox(modelBounds),
      floorY,
    });
    modelRoot.position.copy(position);
    modelRoot.scale.multiplyScalar(toFiniteNumber(manifest.site.modelScale, 1));
    root.add(modelRoot);
    return modelRoot;
  } catch (error) {
    warnings.push("Web-link site model failed to load. Using built-in exterior visual with training anchors.");
    return null;
  }
}

function derivePresetFromPoints(points, fallbackPosition, fallbackLookAt, label) {
  const validPoints = points.filter((point) => point instanceof THREE.Vector3);
  if (validPoints.length === 0) {
    return {
      position: fallbackPosition.clone(),
      lookAt: fallbackLookAt.clone(),
      label,
    };
  }
  const center = validPoints.reduce((acc, point) => acc.add(point), new THREE.Vector3()).multiplyScalar(1 / validPoints.length);
  return {
    position: fallbackPosition.clone(),
    lookAt: center,
    label,
  };
}

export async function attachWebLinkTrainingSiteToExteriorScene({
  exteriorRoot,
  modelBounds,
  floorY = 0,
  gltfLoader,
  manifest,
  zoneId = DEFAULT_ZONE_ID,
  zoneName = DEFAULT_ZONE_NAME,
} = {}) {
  const normalized = normalizeManifest(manifest);
  const root = new THREE.Group();
  root.name = "web-link-training-site";
  exteriorRoot?.add(root);

  const warnings = [];
  const siteBox = buildSiteBox(modelBounds);
  const workers = [];
  const workerPoints = [];
  const hazardPoints = [];

  await loadOptionalExternalModel({
    root,
    manifest: normalized,
    modelBounds,
    floorY,
    gltfLoader,
    warnings,
  });

  for (const worker of normalized.workers) {
    const anchor = createWorkerAnchorVisual(worker);
    const point = resolvePosition(worker.position, { modelBounds, siteBox, floorY });
    anchor.position.copy(point);
    root.add(anchor);
    workers.push({
      ...worker,
      root: anchor,
      walk: false,
      inspect: false,
      phase: Math.random() * Math.PI * 2,
      baseX: point.x,
      baseZ: point.z,
      amp: 0,
      speed: 0.25,
    });
    workerPoints.push(point.clone());
  }

  const detectableHazards = [];
  for (const hazard of normalized.hazards) {
    const anchor = createHazardAnchorVisual(hazard);
    const point = resolvePosition(hazard.position, { modelBounds, siteBox, floorY });
    anchor.position.copy(point);
    root.add(anchor);
    const markerOffset = new THREE.Vector3(hazard.markerOffset.x, hazard.markerOffset.y, hazard.markerOffset.z);
    detectableHazards.push({
      object: anchor,
      partial: {
        manifestId: hazard.id,
        zoneId: hazard.zoneId || zoneId,
        zoneName,
        subtype: hazard.subtype || hazard.id,
        category: hazard.category,
        title: hazard.title,
        listLabel: hazard.listLabel,
        listMarkerWorldPos: point.clone().add(markerOffset),
        steps: hazard.controlSteps.slice(),
        oshaRecord: buildHazardRecord(hazard, zoneName),
      },
    });
    hazardPoints.push(point.clone());
  }

  const fallbackBasicPosition = new THREE.Vector3(
    THREE.MathUtils.lerp(siteBox.min.x, siteBox.max.x, 0.2),
    floorY + 0.1,
    THREE.MathUtils.lerp(siteBox.min.z, siteBox.max.z, 0.22),
  );
  const fallbackAdvancedPosition = new THREE.Vector3(
    THREE.MathUtils.lerp(siteBox.min.x, siteBox.max.x, 0.5),
    floorY + 0.1,
    THREE.MathUtils.lerp(siteBox.min.z, siteBox.max.z, 0.14),
  );
  const fallbackLookAt = new THREE.Vector3(
    THREE.MathUtils.lerp(siteBox.min.x, siteBox.max.x, 0.5),
    floorY + 1.2,
    THREE.MathUtils.lerp(siteBox.min.z, siteBox.max.z, 0.56),
  );

  const basicView = normalized.site.camera.basicView?.position
    ? {
        position: resolvePosition(normalized.site.camera.basicView.position, { modelBounds, siteBox, floorY }),
        lookAt: normalized.site.camera.basicView.lookAt
          ? resolvePosition(normalized.site.camera.basicView.lookAt, { modelBounds, siteBox, floorY })
          : derivePresetFromPoints(workerPoints, fallbackBasicPosition, fallbackLookAt, "Basic PPE training").lookAt,
        label: normalized.site.camera.basicView.label || "Basic PPE training",
      }
    : derivePresetFromPoints(workerPoints, fallbackBasicPosition, fallbackLookAt, "Basic PPE training");

  const advancedView = normalized.site.camera.advancedView?.position
    ? {
        position: resolvePosition(normalized.site.camera.advancedView.position, { modelBounds, siteBox, floorY }),
        lookAt: normalized.site.camera.advancedView.lookAt
          ? resolvePosition(normalized.site.camera.advancedView.lookAt, { modelBounds, siteBox, floorY })
          : derivePresetFromPoints(hazardPoints, fallbackAdvancedPosition, fallbackLookAt, "Exterior hazard review").lookAt,
        label: normalized.site.camera.advancedView.label || "Exterior hazard review",
      }
    : derivePresetFromPoints(hazardPoints, fallbackAdvancedPosition, fallbackLookAt, "Exterior hazard review");

  if (workers.length === 0) {
    warnings.push("Web-link PPE anchors are missing. Falling back to the default exterior workers.");
  }
  if (detectableHazards.length === 0) {
    warnings.push("Web-link hazard manifest is empty. Falling back to the built-in exterior hazards.");
  }

  return {
    root,
    workers,
    detectableHazards,
    presets: {
      basicView,
      advancedView,
    },
    warnings,
    manifest: normalized,
  };
}
