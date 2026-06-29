import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { GhostMarkerLayer } from "./frontend/ghostMarkers.js";
import { ProposalsPanel } from "./frontend/proposalsPanel.js";
import { absoluteAssetUrl, pushRoomPayload } from "./frontend/api.js";
import { initTrainingAnalytics, trackTrainingEvent, updateTrainingAnalyticsContext } from "./frontend/trainingAnalytics.js";
import {
  buildToiletRoomRebuild,
  clearToiletRoomRebuild,
  clearWrongToiletObjects,
  pickToiletMarker,
  syncToiletRebuildDebugVisibility,
  TOILET_GROUP_NAME,
  LEGACY_TOILET_GROUP_NAME,
  toggleToiletHazardDebug,
  toggleToiletDebug,
  updateToiletLeakProximity,
} from "./frontend/toiletRoomRebuild.js";
import { buildBedroomReferenceHazardScene, placeSafetyConeGlbBedroomMiddle } from "./frontend/bedroomReferenceHazards.js";
import { initBedroomHazardInteraction } from "./frontend/bedroomHazardInteraction.js";
import { createWallHangingCableBundleMeshes } from "./frontend/wallCableBundle.js";
import { buildHazardPropCacheFromCatalog } from "./src/construction/hazardPropLoader.js";
import { deriveIfcSemanticHazards } from "./src/construction/ifcHazardRules.js";
import { buildIfcSemanticRoomModel } from "./src/construction/ifcSemanticModel.js";
import { clusterObjectsForRoomHazardRegistration } from "./src/construction/roomHazardGrouping.js";
import { summarizeGroupedHazards } from "./src/construction/vlmHazardPipeline.js";
import { buildHazardVisualActionPlan } from "./src/oshaHazards.js";
import {
  DEFAULT_WEB_LINK_TRAINING_SITE_CONFIG_URL,
  attachWebLinkTrainingSiteToExteriorScene,
  buildWebLinkWorkerPpeConfig,
  fetchWebLinkTrainingSiteManifest,
  isWebLinkTrainingSiteManifestEnabled,
} from "./frontend/webLinkTrainingSite.js";
import {
  initHazardBriefingModal,
  registerInteractiveHazard,
  clearHazardBriefingRegistry,
  isHazardBriefingModalBlocking,
  openRegisteredHazardForObject,
  openRegisteredHazardByHazardId,
  getRoomHazardSummary,
  syncRoomHazardListUi,
  reopenRoomHazardPanel,
  resetHazardTagsVisible,
  setHazardTagsVisible,
  setHazardTrainingMode,
  getHazardTrainingMode,
  finalizeRoomTrainingForZone,
  resetHazardTrainingProgress,
  startFreshTrainingSession,
  completePhysicalMitigation,
  updateProximityHazardDetection,
  updateHazardProximityHighlights,
  updateHazardBlinkEffects,
  getPlayerNextStepGuidance,
  getRoomTrainingScore,
  getTotalTrainingScore,
  setTrainingScoreDisplaySync,
} from "./frontend/hazardBriefingModal.js";
import {
  initHazardStepModelAnimation,
  updateHazardStepModelAnimations,
} from "./frontend/hazardStepModelAnimation.js";
import { fetchWorkerPpeTrainingConfig, buildWorkerPpeBriefingsFromConfig } from "./frontend/workerPpeTrainingConfig.js";
import {
  initBasicPpeGuide,
  showBasicPpeGuide,
  hideBasicPpeGuide,
  isBasicPpeGuideVisible,
} from "./frontend/basicPpeGuide.js";
import { initVoiceTrainer, refreshVoiceTrainerContext, speakTrainerText } from "./frontend/voiceTrainer.js";
import {
  ensureRolePlayManifest,
  getActiveRolePlay,
  setActiveRolePlayId,
} from "./frontend/iSafeContext.js";
import {
  initISafeInstructor,
  setISafeInstructorSpeaking,
  setISafeInstructorVisible,
  updateISafeInstructor,
} from "./frontend/iSafeInstructor.js";
import { openVoicePpeGate, isVoicePpeGateOpen, hasVoicePpeGateCleared, resetVoicePpeGateCleared } from "./frontend/voicePpeGate.js";
import { initHazardCoachLoop, syncHazardCoachHud, resetHazardCoachLoop } from "./frontend/hazardCoachLoop.js";
import {
  initPhysicalMitigation,
  setupPhysicalMitigationTasks,
  tryHandlePhysicalMitigationClick,
  disposePhysicalMitigationTasks,
} from "./frontend/physicalMitigation.js";
import { bindTrainingVideoModal } from "./frontend/trainingVideoRecommend.js";
import { initPostSessionSurvey, maybeOpenPostSessionSurvey, resetPostSessionSurveyState } from "./frontend/postSessionSurvey.js";
import { initTrainingFastSummary } from "./frontend/trainingFastSummary.js";
import {
  initRealisticRendering,
  toggleRealisticRender,
  isRealisticRenderEnabled,
  refreshRealisticRenderForModel,
  registerShadowCaster,
  onRendererResize as onRealisticRendererResize,
} from "./frontend/realisticRendering.js";
import { runVlmAnalysisForRoom } from "./frontend/roomVlmAnalysis.js";

const routeParams = new URLSearchParams(window.location.search);
const liteDevelopedMode = routeParams.get("liteDeveloped") === "1";
const ROUTE_FLAGS = Object.freeze({
  ...(window.__GMODEL_ROUTE_FLAGS || {}),
  ...(liteDevelopedMode ? {
    disableShadows: true,
    disableBedroomVideo: true,
    disableRoomVlmAnalysis: true,
    defaultGameMode: "advanced",
    skipStartOverlay: true,
    disableExteriorPpeBoot: true,
    deferPlayerBoot: true,
    deferExteriorBoot: true,
  } : {}),
});
const DISABLE_SCENE_SHADOWS = !!ROUTE_FLAGS.disableShadows;
const DISABLE_BEDROOM_VIDEO = !!ROUTE_FLAGS.disableBedroomVideo;
const DISABLE_ROOM_VLM_ANALYSIS = !!ROUTE_FLAGS.disableRoomVlmAnalysis;
const DISABLE_EXTERIOR_PPE_BOOT = !!ROUTE_FLAGS.disableExteriorPpeBoot;
const DEFAULT_GAME_MODE = ROUTE_FLAGS.defaultGameMode === "advanced" ? "advanced"
  : ROUTE_FLAGS.defaultGameMode === "basic" ? "basic"
  : null;
const USE_WEB_LINK_TRAINING_SITE = !!ROUTE_FLAGS.webLinkTrainingSite || routeParams.get("trainingSite") === "web-link";
const WEB_LINK_TRAINING_SITE_CONFIG_URL =
  typeof ROUTE_FLAGS.webLinkTrainingConfigUrl === "string" && ROUTE_FLAGS.webLinkTrainingConfigUrl
    ? ROUTE_FLAGS.webLinkTrainingConfigUrl
    : DEFAULT_WEB_LINK_TRAINING_SITE_CONFIG_URL;
const SKIP_START_OVERLAY = !!ROUTE_FLAGS.skipStartOverlay;
const REALISTIC_RENDER_START = routeParams.get("realistic") === "1" || !!ROUTE_FLAGS.realisticRender;
const FORCE_HAZARD_MODE_ON = !!ROUTE_FLAGS.forceHazardModeOn;
const IS_CONSTRUCTION_PAGE = !!document.getElementById("lockMainHallBoundaryBtn");
const IS_HOSTED_STUDENT_SITE = /onrender\.com|netlify\.app/i.test(typeof window !== "undefined" ? window.location.hostname : "")
  || !!ROUTE_FLAGS.hostedStudentSite;
const CONSTRUCTION_PERF_MODE = IS_CONSTRUCTION_PAGE && !liteDevelopedMode;
/** Allow explicit defer flag, but do not disable movement by default on construction.html. */
const DEFER_PLAYER_BOOT = !!ROUTE_FLAGS.deferPlayerBoot;
const DEFER_EXTERIOR_BOOT = !!ROUTE_FLAGS.deferExteriorBoot;
/** construction.html: skip ~123 MB IFC parse until user clicks Detect Hazards. */
const DEFER_IFC_HAZARD_FINDING = IS_CONSTRUCTION_PAGE;
/** construction.html: never parse the raw IFC in-browser; keep hazard finding on the lightweight fallback path. */
const DISABLE_RUNTIME_IFC_METADATA = IS_CONSTRUCTION_PAGE;
const MAIN_HALL_ONLY_MODE = typeof ROUTE_FLAGS.mainHallOnlyMode === "boolean"
  ? ROUTE_FLAGS.mainHallOnlyMode
  : false;
const SINGLE_ROOM_HAZARD_KIND = MAIN_HALL_ONLY_MODE ? "main-hall" : null;
const SINGLE_ROOM_HAZARD_LABEL = SINGLE_ROOM_HAZARD_KIND === "kitchen"
  ? "kitchen"
  : SINGLE_ROOM_HAZARD_KIND === "main-hall"
    ? "main hall"
    : "selected";

function useLiteCameraWithoutPlayer() {
  return !playerObject && (liteDevelopedMode || DEFER_PLAYER_BOOT);
}
if (liteDevelopedMode) {
  document.body.dataset.liteDeveloped = "1";
}

// Default to a lighter exported GLB for faster startup.
const MODEL_PATH = "/model-light.glb";
const PLAYER_PATH = "/player_worker_orange_vest.glb";
/** Fallback when the player GLB has no walk clips (skinned walk cycle). */
const PLAYER_WALK_FALLBACK_PATH = "/props/worker_taking_a_walk.glb";
const IFC_FILE_PATH = "./udayproject2.ifc";
/** Precomputed (offline, from udayproject2.ifc) GlobalIds for IFCCOVERING (ceiling finish) and
 *  IFCROOF elements. Kept as a tiny JSON instead of fetching the 124MB raw IFC file at runtime. */
const IFC_HIDDEN_CEILING_COVERING_IDS_PATH = "/config/ifc-hidden-ceiling-covering-ids.json";
const IFC_WALL_TEXTURE_PATH = "/assets/textures/ifcwall.jpg";
const IFC_WALL_TEXTURE_FALLBACK_PATH = "./assets/textures/ifcwall.jpg";
const IFC_HIDDEN_DOOR_ENTITY_IDS = Object.freeze([11264, 11753, 13693]);
const IFC_HIDDEN_DOOR_MATCH_TOKENS = Object.freeze([
  "11264",
  "11753",
  "13693",
  "38b2vl6_z6buij0dri23rd",
  "2wdyikvy9079hh69$bkmch",
  "2wdyikvy9079hh69$bkm36",
  "2wdyikvy9079hh69$bknd4",
  "1ly1cnhmz9to93lnssa_5l",
  "extsgl w side panel:1360mm opening",
  "m_single-flush:0762 x 2032mm",
  "356912",
  "361632",
  "376573",
]);
const IFC_WALL_BRICK_U_TILES_PER_METER = 1.25;
const IFC_WALL_BRICK_V_TILES_PER_METER = 0.625;
const PLAYER_SCALE = 0.5;
const PLAYER_HEIGHT = 1.75 * PLAYER_SCALE;
/** Eye level above player root; lowered ~6 in (0.15 m) from prior 1.2 m default. */
const EYE_HEIGHT = 1.05 * PLAYER_SCALE;
const LITE_CAMERA_EYE_OFFSET = 1.4 * PLAYER_SCALE;
const PLAYER_GROUND_OFFSET = 0.06;
const SPAWN_CLEARANCE_Y = 0.006;
const GROUND_RAY_START_Y = 40;
const GROUND_RAY_LENGTH = 120;
const GROUND_SNAP_TOLERANCE = 0.015;
const PLAYER_FORWARD_OFFSET = 0;
const MAX_GROUND_STEP = 0.4;
const MAX_DROP_HEIGHT = 1.15;
const FOOT_SAMPLE_RADIUS = 0.1;
const FOOT_VISUAL_LIFT = 0.002;
const LEVEL_ONE_MIN_Y_OFFSET = -0.2;
const LEVEL_ONE_MAX_Y_OFFSET = 1.2;
const LOOK_AHEAD_DISTANCE = 2.4;
/** Body yaw blend toward walk direction (rad/s scale). Lower = less snappy, more natural. */
const PLAYER_TURN_SMOOTH = 6.5;
const ROOM_ZONE_OPACITY = 0;
const HIDE_ROOM_BOUNDARY_MESHES = true;
const ROOM_ZONE_LINE_COLOR = 0x3b82f6;
const ROOM_ZONE_PALETTE = [0x3b82f6, 0x22c55e, 0xf97316, 0xa855f7, 0xeab308, 0x14b8a6, 0xef4444];
const HAZARD_OPACITY = 0.12;
/** Kitchen hazard debug outlines (pink boxes) — off for production training view. */
const SHOW_KITCHEN_HAZARD_OUTLINE_BOXES = false;
const HAZARD_LINE_COLOR = 0xec4899;
const HAZARD_BOX_SIZE = new THREE.Vector3(1.0, 0.6, 1.0);
const DISABLE_BUILTIN_HAZARDS = false;
const LOCAL_MODEL_MARKER_GROUP_NAME = "local_model_hazard_markers";
const BEDROOM_HAZARD_ROOT_NAME = "bedroom_reference_hazard_root";
const BEDROOM_HAZARD_SELECTION_COLOR = 0xfacc15;
const ROOM_DEBUG_FLOOR_COLOR = 0x38bdf8;
const ROOM_DEBUG_WALL_COLOR = 0xf59e0b;
const ROOM_DEBUG_FURNITURE_COLOR = 0x22c55e;
const ROOM_DEBUG_METADATA_COLOR = 0xa855f7;
/** Scales setback width of green + white site bands (perimeter strip vs building). 0.5 = half width. */
const EXTERIOR_SITE_STRIP_GEOMETRY_SCALE = 0.5;
/** Shift along Z for site strip only (scaffolding/plant/props/NPCs — not roads / street lamps / perimeter cars). */
const EXTERIOR_SCENE_SHIFT_FEET = -35;
const EXTERIOR_SCENE_SHIFT_M = EXTERIOR_SCENE_SHIFT_FEET * 0.3048;
/** Parked construction vehicles shift (excavator/JCB/truck/mixer). */
const EXTERIOR_PLANT_SHIFT_FEET = -25;
const EXTERIOR_PLANT_SHIFT_M = EXTERIOR_PLANT_SHIFT_FEET * 0.3048;
/** Crane shift is separate so crane can be moved independently. */
const EXTERIOR_CRANE_SHIFT_FEET = -15;
const EXTERIOR_CRANE_SHIFT_M = EXTERIOR_CRANE_SHIFT_FEET * 0.3048;
const BOUNDARY_WALL_SCAN_HEIGHTS = [0.85, 1.25, 1.65];
const BOUNDARY_MAX_SCAN_DISTANCE = 12;
/** Extra XZ origins so one ray line doesn’t “miss” a wall and snap to the next opening */
const BOUNDARY_RAY_ORIGIN_OFFSETS_XZ = [
  [0, 0],
  [0.35, 0],
  [-0.35, 0],
  [0, 0.35],
  [0, -0.35],
];
/** Below 0.5 (median): tighter box when some samples overshoot through doors/windows */
const BOUNDARY_DISTANCE_PERCENTILE = 0.38;
/** Pull final AABB slightly inward after raycast (reduces bleed past plaster/openings) */
const BOUNDARY_BOX_INSET_XZ = 0.08;
const BOUNDARY_BOX_INSET_Y = 0.05;
const ROOM_MIN_WIDTH = 1.4;
const ROOM_MIN_DEPTH = 1.4;
const ROOM_MIN_HEIGHT = 2.0;
const ROOM_MAX_HEIGHT = 4.5;
const ROOM_MAX_AREA = 140;
const PLAYER_COLLISION_RADIUS = 0.32 * PLAYER_SCALE;
const PLAYER_COLLISION_SCAN_HEIGHTS = [0.45, 0.95, 1.45].map((h) => h * PLAYER_SCALE);
const PLAYER_COLLISION_RAY_COUNT = 12;
const PLAYER_COLLISION_MARGIN = 0.08 * PLAYER_SCALE;
const ALLOW_WALL_PASS_THROUGH = false;
const ROOM_TAG_STORAGE_KEY = "gmodel-room-tag-targets-v1";
const MAIN_HALL_BOUNDARY_STORAGE_KEY = "gmodel-main-hall-boundary-lock-v1";
/** Vite serves repo `public/` at URL root — use `/config/...`, not `/public/config/...` */
const MAIN_HALL_BOUNDARY_CONFIG_URL = "/config/main-hall-boundary-lock.json";
const LOCKED_MAIN_HALL_FALLBACK_ZONE_ID = "gmodel-locked-main-hall-v1";
const TOILET_BOUNDARY_STORAGE_KEY = "gmodel-toilet-boundary-lock-v1";
const EXTERIOR_PPE_TRAINING_ZONE_ID = "gmodel-exterior-ppe-training-v1";
const EXTERIOR_PPE_TRAINING_ZONE_NAME = "Exterior PPE Training";
const EXTERIOR_HAZARD_ZONE_ID = "exterior";
const EXTERIOR_HAZARD_ZONE_NAME = "Exterior of building";
const TOILET_BOUNDARY_CONFIG_URL = "/config/bedroom-boundary-lock.json";
const TOILET_ROOM_BOUNDARY_STORAGE_KEY = "gmodel-toilet-room-boundary-lock-v1";
const TOILET_ROOM_BOUNDARY_CONFIG_URL = "/config/toilet-room-boundary-lock.json";
const VIEWER_DEFAULTS_CONFIG_URL = "/config/viewer-defaults.json";
/** Overrides repo `viewer-defaults.json` for this browser (Save defaults). */
const VIEWER_DEFAULTS_OVERRIDE_STORAGE_KEY = "gmodel-viewer-defaults-override-v1";
/** Keeps working session (selected boundary + hazard mode) across reloads. */
const WORKING_SESSION_STORAGE_KEY = "gmodel-working-session-v1";
const LOCKED_TOILET_FALLBACK_ZONE_ID = "gmodel-locked-toilet-v1";
const LOCKED_TOILET_ROOM_FALLBACK_ZONE_ID = "gmodel-locked-toilet-room-v1";
/** Default Level 1 bedroom footprint (yellow wireframe). */
const LOCKED_TOILET_ZONE_ROOM_NAME = "Level 1 - Bedroom1 locked boundary";
const LOCKED_TOILET_ZONE_SOURCE = "locked Level 1 bedroom1 boundary";
const LOCKED_TOILET_ROOM_ZONE_NAME = "Level 1 - Toilet locked boundary";
const LOCKED_TOILET_ROOM_ZONE_SOURCE = "locked Level 1 toilet boundary";
const KITCHEN_BOUNDARY_STORAGE_KEY = "gmodel-kitchen-boundary-lock-v1";
const KITCHEN_BOUNDARY_CONFIG_URL = "/config/kitchen-boundary-lock.json";
const LOCKED_KITCHEN_FALLBACK_ZONE_ID = "gmodel-locked-kitchen-v1";
const LOCKED_KITCHEN_ZONE_NAME = "Level 1 - Kitchen locked boundary";
const LOCKED_KITCHEN_ZONE_SOURCE = "locked Level 1 kitchen boundary";
/** On disk: `public/props/...` — URLs must be `/props/...` under Vite (see vite.dev guide/static-assets) */
const LOOK_SENSITIVITY_X = 0.003;
const LOOK_SENSITIVITY_Y = 0.0022;
const MIN_CAMERA_PITCH = -1.55;
const MAX_CAMERA_PITCH = 1.55;

function setChildPosition(child, x, y, z) {
  child.position.set(x, y, z);
  return child;
}

const canvas = document.getElementById("app");
const statusEl = document.getElementById("status");
const selectionSummaryEl = document.getElementById("selectionSummary");
const lockBtn = document.getElementById("lockBtn");
const roomSelectEl = document.getElementById("roomSelect");
const hazardModeBtn = document.getElementById("hazardModeBtn");
const clearHazardsBtn = document.getElementById("clearHazardsBtn");
const generateHazardsBtn = document.getElementById("generateHazardsBtn");
const detectHazardsBtn = document.getElementById("detectHazardsBtn");
const debugModeBtn = document.getElementById("debugModeBtn");
const collisionDebugBtn = document.getElementById("collisionDebugBtn");
const roomTagBadgeEl = document.getElementById("roomTagBadge");
const orbitInfoEl = document.getElementById("orbitInfo");
const workerMovementHintEl = document.getElementById("workerMovementHint");
const workerMovementHintControlsEl = document.getElementById("workerMovementHintControls");
const workerMovementHintNextTextEl = document.getElementById("workerMovementHintNextText");
const roomTagSelectEl = document.getElementById("roomTagSelect");
const jumpRoomTagBtn = document.getElementById("jumpRoomTagBtn");
const saveBackupBtn = document.getElementById("saveBackupBtn");
const loadBackupBtn = document.getElementById("loadBackupBtn");
const backupFileInputEl = document.getElementById("backupFileInput");
const coordXEl = document.getElementById("coordX");
const coordYEl = document.getElementById("coordY");
const coordZEl = document.getElementById("coordZ");
const capturePlayerCoordsBtn = document.getElementById("capturePlayerCoordsBtn");
const jumpCoordsBtn = document.getElementById("jumpCoordsBtn");
const hudEditToggleBtn = document.getElementById("hudEditToggleBtn");
const hudEditPanel = document.getElementById("hudEditPanel");
const freeMoveBtn = document.getElementById("freeMoveBtn");
const boundaryModeSelectEl = document.getElementById("boundaryModeSelect");
const detectBoundaryBtn = document.getElementById("detectBoundaryBtn");
const lockMainHallBoundaryBtn = document.getElementById("lockMainHallBoundaryBtn");
const lockLivingRoomToBlueBtn = document.getElementById("lockLivingRoomToBlueBtn");
const clearMainHallBoundaryBtn = document.getElementById("clearMainHallBoundaryBtn");
const downloadViewerDefaultsBtn = document.getElementById("downloadViewerDefaultsBtn");
const clearViewerDefaultsOverrideBtn = document.getElementById("clearViewerDefaultsOverrideBtn");
const saveAllSiteDefaultsBtn = document.getElementById("saveAllSiteDefaultsBtn");
const lockToiletBoundaryBtn = document.getElementById("lockToiletBoundaryBtn");
const clearToiletBoundaryBtn = document.getElementById("clearToiletBoundaryBtn");
const lockToiletRoomBoundaryBtn = document.getElementById("lockToiletRoomBoundaryBtn");
const clearToiletRoomBoundaryBtn = document.getElementById("clearToiletRoomBoundaryBtn");
const lockKitchenBoundaryBtn = document.getElementById("lockKitchenBoundaryBtn");
const clearKitchenBoundaryBtn = document.getElementById("clearKitchenBoundaryBtn");
const pointPickModeBtn = document.getElementById("pointPickModeBtn");
const buildZoneFromPointsBtn = document.getElementById("buildZoneFromPointsBtn");
const clearPickedPointsBtn = document.getElementById("clearPickedPointsBtn");
const hazardPanelToggleBtn = document.getElementById("hazardPanelToggleBtn");
const identifyHazardModeBtn = document.getElementById("identifyHazardModeBtn");
const controlHazardModeBtn = document.getElementById("controlHazardModeBtn");
const resetHazardTrainingBtn = document.getElementById("resetHazardTrainingBtn");
const roomHazardPanelEl = document.getElementById("roomHazardPanel");
const startGameOverlayEl = document.getElementById("startGameOverlay");
const startBasicModeBtn = document.getElementById("startBasicModeBtn");
const startAdvancedModeBtn = document.getElementById("startAdvancedModeBtn");
const trainingWorkflowStepEl = document.getElementById("trainingWorkflowStep");
const trainingWorkflowMetaEl = document.getElementById("trainingWorkflowMeta");
const trainingWorkflowGuideEl = document.getElementById("trainingWorkflowGuide");
const voiceTrainerPanelEl = document.getElementById("voiceTrainerPanel");
const gameScoreHudColumnEl = document.getElementById("gameScoreHudColumn");
const gameTotalScoreHudEl = document.getElementById("gameTotalScoreHud");
const gameTotalScoreValueEl = document.getElementById("gameTotalScoreValue");
const gameRoomScoreValueEl = document.getElementById("gameRoomScoreValue");
const gameRoomScoreLabelEl = document.getElementById("gameRoomScoreLabel");

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  70,
  window.innerWidth / window.innerHeight,
  0.1,
  2000
);
camera.position.set(0, 1.55, 6);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !liteDevelopedMode,
  powerPreference: liteDevelopedMode ? "high-performance" : "default",
});
renderer.setSize(window.innerWidth, window.innerHeight);

scene.background = IS_CONSTRUCTION_PAGE ? new THREE.Color(0xdce4ee) : null;

const hemiLight = new THREE.HemisphereLight(0xf4f8ff, 0x8a949e, IS_CONSTRUCTION_PAGE ? 1.08 : 0.9);
scene.add(hemiLight);
const dirLight = new THREE.DirectionalLight(0xfff8ef, IS_CONSTRUCTION_PAGE ? 1.32 : 1.0);
dirLight.position.set(8, 14, 10);
scene.add(dirLight);
if (IS_CONSTRUCTION_PAGE) {
  const ambientFill = new THREE.AmbientLight(0xffffff, 0.38);
  ambientFill.name = "constructionAmbientFill";
  scene.add(ambientFill);
}

const grid = new THREE.GridHelper(120, 120, 0x777777, 0x444444);
scene.add(grid);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(240, 240),
  new THREE.MeshStandardMaterial({ color: 0xcfcfcf, roughness: 0.92, metalness: 0 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.001;
scene.add(ground);

const realisticRenderBtn = document.getElementById("realisticRenderBtn");

const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.target.set(0, 1.5, 0);
orbitControls.enableDamping = !liteDevelopedMode;
orbitControls.dampingFactor = 0.08;
orbitControls.enableZoom = false;
orbitControls.enablePan = false;
orbitControls.enabled = true;

let useOrbit = false;
let modelLoaded = false;
let playerLoaded = false;
let playerBootRequested = !DEFER_PLAYER_BOOT;
let exteriorBootRequested = !DEFER_EXTERIOR_BOOT && !MAIN_HALL_ONLY_MODE;
let autoMove = false;
let levelOneY = 0;
let modelCenter = new THREE.Vector3(0, 0, 0);
let playerObject = null;
let playerMixer = null;
const playerLocomotion = { walk: null, idle: null };
let playerIsWalking = false;
let playerWalkSpeedRatio = 0;
let playerRootToFeet = 0;
let lastSafePlayerY = levelOneY + PLAYER_GROUND_OFFSET + SPAWN_CLEARANCE_Y;
let playerYaw = Math.PI;
let cameraPitch = 0.12;
let followDistance = 4.5;
const lookDirection = new THREE.Vector3(0, 0, 1);
let isRightMouseLooking = false;
let activeMouseButton = null;
let mouseDragDistance = 0;
let suppressCanvasClickUntil = 0;
let lastPlayerRoomSyncAt = 0;
let activeRoomTagId = "exterior";
const collidableMeshes = [ground];
const groundRaycaster = new THREE.Raycaster();
const interactionRaycaster = new THREE.Raycaster();
const floorPlacementRaycaster = new THREE.Raycaster();
const boundaryRaycaster = new THREE.Raycaster();
const wallCollisionRaycaster = new THREE.Raycaster();
wallCollisionRaycaster.firstHitOnly = true;
const objLoader = new OBJLoader();
const textureLoader = new THREE.TextureLoader();
const rayDown = new THREE.Vector3(0, -1, 0);
const pointerNdc = new THREE.Vector2();
let loadedModel = null;
let modelBounds = null;
let roomZones = [];
let selectedRoomId = null;
let startupViewpointApplied = false;
/** Construction viewer defaults ON so clicks place hazards without extra toggle */
let hazardMode = true;
const hazards = [];
let constructionHazardPropCachePromise = null;
let workerPpeTrainingConfigPromise = null;
const LOCAL_MODEL_HAZARD_ANALYSIS = new Map();
/** Full GLTF payloads for skinned room workers (scene + animations). */
const roomWorkerGltfCache = new Map();
const roomWorkerMixers = new Set();
const roomHazardActorUpdaters = new Set();
const frontExteriorScene = {
  root: null,
  movers: [],
  workers: [],
  trainingWorkers: [],
  scriptedActors: [],
  detectableHazards: [],
  buildingIfcHazards: [],
  webLinkDetectableHazards: [],
  webLinkAdapterRoot: null,
  webLinkPresets: null,
  webLinkWarnings: [],
  beacon: null,
  built: false,
  vehicleAssetCache: new Map(),
  fbxAssetCache: new Map(),
  objAssetCache: new Map(),
  craneSwingTargets: [],
};
let webLinkTrainingManifestPromise = null;
let webLinkTrainingManifest = null;
let webLinkTrainingPpeConfig = null;
let webLinkTrainingAttachPromise = null;
let currentGameMode = null;
let pendingPpeGuideAction = null;

const TRAINING_WORKFLOW_GUIDE =
  "Search the work area, identify hazards one by one, then practice the safest control sequence for each.";
const HAZARD_TRAINING_POINTING_WORKER_GLB = "/props/pointing_construction_worker.glb";
const hazardTrainingSceneActors = {
  root: null,
  supervisor: null,
  supervisorGlbRoot: null,
  supervisorMixer: null,
  supervisorLoadPromise: null,
  active: false,
  stage: "",
  workerPose: "idle",
  pulseTime: 0,
  workerTarget: new THREE.Vector3(),
  supervisorTarget: new THREE.Vector3(),
  lookTarget: new THREE.Vector3(),
  playerReturnState: null,
};

function ensureConstructionHazardPropCache() {
  if (!constructionHazardPropCachePromise) {
    constructionHazardPropCachePromise = buildHazardPropCacheFromCatalog({ scale: 0.35, maxSize: 1.7 }).then(
      (r) => r.cache,
    );
  }
  return constructionHazardPropCachePromise;
}

function ensureWorkerPpeTrainingConfig() {
  if (!workerPpeTrainingConfigPromise) {
    workerPpeTrainingConfigPromise = fetchWorkerPpeTrainingConfig();
  }
  return workerPpeTrainingConfigPromise;
}

async function ensureWebLinkTrainingManifestLoaded() {
  if (!USE_WEB_LINK_TRAINING_SITE) return null;
  if (!webLinkTrainingManifestPromise) {
    webLinkTrainingManifestPromise = fetchWebLinkTrainingSiteManifest(WEB_LINK_TRAINING_SITE_CONFIG_URL)
      .then((manifest) => {
        webLinkTrainingManifest = manifest;
        webLinkTrainingPpeConfig = buildWebLinkWorkerPpeConfig(manifest);
        return manifest;
      })
      .catch((error) => {
        console.warn("[G-Model] Web-link training config failed:", error);
        webLinkTrainingManifest = null;
        webLinkTrainingPpeConfig = null;
        return null;
      });
  }
  return webLinkTrainingManifestPromise;
}

if (USE_WEB_LINK_TRAINING_SITE) {
  document.body.dataset.trainingSite = "web-link";
  void ensureWebLinkTrainingManifestLoaded();
}

function getExteriorInteractiveWorkers() {
  return frontExteriorScene.trainingWorkers.length > 0 ? frontExteriorScene.trainingWorkers : frontExteriorScene.workers;
}

const EXTERIOR_BUILTIN_MANIFEST_ALIASES = {
  scaffold: "exterior-scaffold-platform",
  spill: "exterior-spill-route",
  ladder_setup: "exterior-ladder-drill",
  one_hand_drilling_on_ladder: "exterior-ladder-drill",
  distracted_workers_near_moving_equipment: "exterior-shovel-distraction",
  slab_gap: "exterior-open-edge-railing",
};

function getExteriorDetectableHazardsSource() {
  const builtin = [
    ...frontExteriorScene.detectableHazards,
    ...frontExteriorScene.buildingIfcHazards,
  ];
  const webLink = frontExteriorScene.webLinkDetectableHazards;
  if (webLink.length === 0) return builtin;

  const coveredManifestIds = new Set();
  const coveredSubtypes = new Set();
  for (const candidate of builtin) {
    const manifestId = candidate.partial?.manifestId || "";
    const subtype = candidate.partial?.subtype || "";
    if (manifestId) coveredManifestIds.add(manifestId);
    const alias = EXTERIOR_BUILTIN_MANIFEST_ALIASES[subtype];
    if (alias) coveredManifestIds.add(alias);
    if (subtype) coveredSubtypes.add(subtype);
  }

  const merged = [...builtin];
  for (const candidate of webLink) {
    const manifestId = candidate.partial?.manifestId || "";
    const subtype = candidate.partial?.subtype || "";
    const aliasId = EXTERIOR_BUILTIN_MANIFEST_ALIASES[subtype] || manifestId;
    if (manifestId && coveredManifestIds.has(manifestId)) continue;
    if (aliasId && coveredManifestIds.has(aliasId)) continue;
    if (subtype === "ladder_setup" && coveredSubtypes.has("one_hand_drilling_on_ladder")) continue;
    merged.push(candidate);
  }
  return merged;
}

function applyExteriorTrainingViewPreset(presetKey = "advancedView") {
  const preset = frontExteriorScene.webLinkPresets?.[presetKey];
  if (!preset?.position) return false;
  const label = preset.label || "Exterior training";
  const position = preset.position;
  const lookAt = preset.lookAt || null;
  if (lookAt) {
    const dx = lookAt.x - position.x;
    const dz = lookAt.z - position.z;
    const dy = lookAt.y - position.y;
    playerYaw = Math.atan2(dx, dz);
    const horizontalDistance = Math.max(0.001, Math.hypot(dx, dz));
    cameraPitch = THREE.MathUtils.clamp(
      Math.atan2(dy, horizontalDistance),
      MIN_CAMERA_PITCH * 0.75,
      MAX_CAMERA_PITCH * 0.75,
    );
  }
  if (useLiteCameraWithoutPlayer()) {
    applyLiteCameraViewpoint(position.x, position.y, position.z, label);
  } else {
    teleportPlayerToManualPosition(position.x, position.y, position.z, label);
    updateFollowCamera();
  }
  return true;
}

async function applyWebLinkTrainingSiteToExteriorScene() {
  if (!USE_WEB_LINK_TRAINING_SITE || !frontExteriorScene.root || !frontExteriorScene.built || !modelBounds) return null;
  if (webLinkTrainingAttachPromise) return webLinkTrainingAttachPromise;
  webLinkTrainingAttachPromise = (async () => {
    const manifest = await ensureWebLinkTrainingManifestLoaded();
    if (!isWebLinkTrainingSiteManifestEnabled(manifest)) return null;
    if (frontExteriorScene.webLinkAdapterRoot?.parent) {
      frontExteriorScene.webLinkAdapterRoot.parent.remove(frontExteriorScene.webLinkAdapterRoot);
    }
    frontExteriorScene.webLinkAdapterRoot = null;
    frontExteriorScene.trainingWorkers.length = 0;
    frontExteriorScene.webLinkDetectableHazards.length = 0;
    const attached = await attachWebLinkTrainingSiteToExteriorScene({
      exteriorRoot: frontExteriorScene.root,
      modelBounds: modelBounds.clone(),
      floorY: Math.max(levelOneY, ground.position.y) + 0.01,
      gltfLoader,
      manifest,
      zoneId: EXTERIOR_HAZARD_ZONE_ID,
      zoneName: EXTERIOR_HAZARD_ZONE_NAME,
    });
    frontExteriorScene.webLinkAdapterRoot = attached?.root || null;
    if (Array.isArray(attached?.workers)) {
      frontExteriorScene.trainingWorkers.push(...attached.workers);
    }
    if (Array.isArray(attached?.detectableHazards)) {
      frontExteriorScene.webLinkDetectableHazards.push(...attached.detectableHazards);
    }
    frontExteriorScene.webLinkPresets = attached?.presets || null;
    frontExteriorScene.webLinkWarnings = Array.isArray(attached?.warnings) ? attached.warnings.slice() : [];
    await registerExteriorWorkerPpeTraining(frontExteriorScene.root);
    return attached || null;
  })().finally(() => {
    webLinkTrainingAttachPromise = null;
  });
  return webLinkTrainingAttachPromise;
}

function getTrainingAnalyticsRouteContext() {
  const zone = getRoomZoneForHazardUi();
  const hazardSummary = zone ? getRoomHazardSummary(zone.id) : null;
  return {
    gameMode: currentGameMode || "start",
    zoneId: zone?.id || "",
    zoneName: zone?.name || "",
    hazardMode: getHazardTrainingMode(),
    hazardSummary,
  };
}

function getTrainingFastSummaryContext() {
  const zone = getRoomZoneForHazardUi();
  const summary = zone ? getRoomHazardSummary(zone.id) : {};
  return {
    zoneName: zone?.name || EXTERIOR_HAZARD_ZONE_NAME,
    hazardMode: getHazardTrainingMode(),
    identifiedCount: summary.identifiedCount || 0,
    clearedCount: summary.clearedCount || 0,
    totalCount: summary.totalCount || 0,
    roomScore: zone?.id ? getRoomTrainingScore(zone.id) : 0,
    gameTotal: getTotalTrainingScore(),
  };
}

function syncTrainingContextSignals(extraContext = {}) {
  const context = {
    ...getTrainingAnalyticsRouteContext(),
    ...extraContext,
  };
  updateTrainingAnalyticsContext(context);
  if (voiceTrainerPanelEl && !voiceTrainerPanelEl.hidden) {
    refreshVoiceTrainerContext();
  }
}

function trackTrainingEventNow(eventType, payload = {}) {
  syncTrainingContextSignals();
  void trackTrainingEvent(eventType, payload);
}

function updateTrainingWorkflowUi() {
  const zone = getRoomZoneForHazardUi();
  const mode = getHazardTrainingMode();
  const hazardSummary = zone ? getRoomHazardSummary(zone.id) : null;
  const identified = Number(hazardSummary?.identifiedCount || 0);
  const resolved = Number(hazardSummary?.clearedCount || 0);
  const total = Number(hazardSummary?.totalCount || 0);
  const progressBits = total > 0 ? ` · Identified ${identified}/${total} · Resolved ${resolved}/${total}` : "";
  if (trainingWorkflowMetaEl) {
    trainingWorkflowMetaEl.textContent = `Mode: ${mode === "control" ? "Control" : "Identify"}${progressBits}`;
  }
  if (trainingWorkflowGuideEl) {
    const zoneText = zone ? ` Area: ${zone.name}.` : "";
    trainingWorkflowGuideEl.textContent = `${TRAINING_WORKFLOW_GUIDE}${zoneText}`;
  }
  if (trainingWorkflowStepEl) {
    let step = "Site safety training";
    if (zone && total > 0 && resolved < total) step = "Solve highlighted hazards from the list in any order";
    else if (zone && total > 0 && resolved >= total) step = "Training complete for this area";
    const summary = zone ? `${step} · ${zone.name}` : step;
    trainingWorkflowStepEl.textContent = summary;
  }
  syncHazardCoachHud({
    zone,
    summary: hazardSummary,
    mode,
    stepEl: trainingWorkflowStepEl,
    guideEl: trainingWorkflowGuideEl,
    announce: false,
  });
  syncTrainingContextSignals();
  syncWorkerMovementHint();
}

function refreshPhysicalMitigationTasks() {
  if (!frontExteriorScene.built) return;
  const anchors = [];
  for (const candidate of getExteriorDetectableHazardsSource()) {
    const rawId = candidate.partial?.manifestId || candidate.partial?.subtype || "";
    const manifestId = rawId === "scaffold"
      ? "exterior-scaffold-platform"
      : rawId === "spill"
        ? "exterior-spill-route"
        : rawId;
    if (manifestId !== "exterior-scaffold-platform" && manifestId !== "exterior-spill-route") continue;
    if (!candidate?.object) continue;
    candidate.object.updateMatrixWorld(true);
    const position = candidate.object.getWorldPosition(new THREE.Vector3());
    anchors.push({
      manifestId,
      position,
      label: candidate.partial?.listLabel || manifestId,
    });
  }
  setupPhysicalMitigationTasks(anchors);
}

function handleTrainingProgressEvent(eventType) {
  const zone = getRoomZoneForHazardUi();
  const summary = zone ? getRoomHazardSummary(zone.id) : null;
  const mode = getHazardTrainingMode();
  if (zone) {
    syncHazardCoachHud({
      zone,
      summary,
      mode,
      stepEl: trainingWorkflowStepEl,
      guideEl: trainingWorkflowGuideEl,
      announce: eventType === "hazard_identified" || eventType === "hazard_cleared",
    });
  }
  updateTrainingWorkflowUi();
  syncTrainingScoreDisplays();
  if (eventType === "hazard_cleared" && zone) {
    maybeOpenPostSessionSurvey(zone, summary);
  }
}

function syncGameTotalScoreHud() {
  const zone = getRoomZoneForHazardUi();
  const zoneId = zone?.id || "";
  const zoneName = zone?.name || (zoneId === EXTERIOR_HAZARD_ZONE_ID ? EXTERIOR_HAZARD_ZONE_NAME : "Select a room");
  const roomScore = zoneId ? getRoomTrainingScore(zoneId) : 0;
  const total = getTotalTrainingScore();
  if (gameTotalScoreValueEl) gameTotalScoreValueEl.textContent = String(total);
  if (gameRoomScoreValueEl) gameRoomScoreValueEl.textContent = String(roomScore);
  if (gameRoomScoreLabelEl) gameRoomScoreLabelEl.textContent = zoneName;
  if (gameScoreHudColumnEl) gameScoreHudColumnEl.hidden = currentGameMode !== "advanced";
}

function syncTrainingScoreDisplays() {
  syncGameTotalScoreHud();
}

let lastHudSyncAt = 0;
const HUD_SYNC_INTERVAL_MS = 320;

function syncGameplayHudThrottled(force = false) {
  const now = performance.now();
  if (!force && now - lastHudSyncAt < HUD_SYNC_INTERVAL_MS) return;
  lastHudSyncAt = now;
  syncLiveRoomHazardBadge();
  syncTrainingScoreDisplays();
  updateTrainingWorkflowUi();
}

async function waitForExteriorSceneReady({ maxWaitMs = 120000 } = {}) {
  const started = Date.now();
  while (Date.now() - started < maxWaitMs) {
    const ready = await ensureExteriorSceneLoaded();
    if (ready) return true;
    if (!modelBounds) {
      setStatus("Loading building model… the hazard site will open when the model is ready.");
      await new Promise((resolve) => setTimeout(resolve, 400));
      continue;
    }
    return false;
  }
  setStatus("Site scene timed out. Press R to reload, or wait for the model to finish loading.");
  return false;
}

async function finishAdvancedTrainingBoot({ announce = true } = {}) {
  const ok = await applyPersonalizedTrainingRoute({ announce });
  if (!ok) return false;
  refreshPhysicalMitigationTasks();
  const zone = getRoomZoneForHazardUi();
  if (zone) {
    const summary = getRoomHazardSummary(zone.id);
    syncHazardCoachHud({
      zone,
      summary,
      mode: getHazardTrainingMode(),
      stepEl: trainingWorkflowStepEl,
      guideEl: trainingWorkflowGuideEl,
      announce: true,
    });
  }
  return true;
}

function startAdvancedModeWithPpeGate() {
  if (hasVoicePpeGateCleared()) {
    void finishAdvancedTrainingBoot({ announce: true });
    return;
  }
  if (isVoicePpeGateOpen()) return;
  ensurePlayerCharacterLoaded();
  exteriorBootRequested = true;
  void ensureExteriorSceneLoaded();
  openVoicePpeGate({
    onSpeak: speakTrainerText,
    setStatus,
    onCleared: () => {
      void finishAdvancedTrainingBoot({ announce: true });
    },
  });
}

async function applyHostedStudentInteriorRoute({ announce = true } = {}) {
  for (let i = 0; i < 90; i += 1) {
    if (modelLoaded && loadedModel) {
      const hasInterior = roomZones.some((z) =>
        z.id === LOCKED_KITCHEN_FALLBACK_ZONE_ID
        || z.id === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID
        || getHazardPresetKindForZone(z) === "kitchen"
        || getHazardPresetKindForZone(z) === "main-hall",
      );
      if (hasInterior) break;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  if (!loadedModel || !modelLoaded) {
    if (announce) {
      setStatus("Loading building model… kitchen hazards will appear when the model is ready.");
    }
    return false;
  }

  hazardMode = true;
  refreshHazardModeUI();
  applyConstructionHazardModeSideEffects();
  setHazardTrainingMode("identify");
  syncHazardTrainingModeUi();

  const kitchenLocked = roomZones.find((z) => z.id === LOCKED_KITCHEN_FALLBACK_ZONE_ID);
  const mainHallLocked = roomZones.find((z) => z.id === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID);
  const kitchenZone = kitchenLocked || roomZones.find((z) => getHazardPresetKindForZone(z) === "kitchen");
  const interiorZone = kitchenZone || mainHallLocked || roomZones.find((z) => getHazardPresetKindForZone(z) === "main-hall");

  if (kitchenLocked) {
    applyRoomTagJump("level1-kitchen-locked");
  } else if (interiorZone) {
    activeRoomTagId = interiorZone.id === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID ? "level1-main-hall" : "level1-kitchen";
    if (roomTagSelectEl) roomTagSelectEl.value = activeRoomTagId;
    setSelectedRoom(interiorZone.id, true);
  }

  if (interiorZone?.bounds) {
    const center = interiorZone.bounds.getCenter(new THREE.Vector3());
    if (useLiteCameraWithoutPlayer()) {
      applyLiteCameraViewpoint(center.x, interiorZone.bounds.min.y + 0.05, center.z, interiorZone.name);
    } else if (modelBounds && !modelBounds.isEmpty()) {
      placeCameraForLevelOne(modelBounds);
    }
  } else if (modelBounds && !modelBounds.isEmpty()) {
    placeCameraForLevelOne(modelBounds);
  }

  await ensureAutoPresetHazardsForSelectedRoom();
  playerBootRequested = true;
  ensurePlayerCharacterLoaded();
  showRoomHazardListForZone(interiorZone || getRoomZoneForHazardUi());

  await ensureRolePlayManifest();
  setActiveRolePlayId("site_safety_route");
  setISafeInstructorVisible(true);
  updateTrainingWorkflowUi();
  trackTrainingEventNow("training_route_ready", {
    zoneId: interiorZone?.id || "",
    zoneName: interiorZone?.name || "Interior training",
    autoDetect: true,
    hosted: true,
  });
  if (announce) {
    setStatus(
      interiorZone
        ? `Training ready in ${interiorZone.name}. Building + hazards loaded — use WASD to walk and open the hazard list.`
        : "Building model loaded. Select Kitchen or Main hall from the room list to start hazards.",
    );
  }
  return !!interiorZone;
}

async function applyPersonalizedTrainingRoute({ announce = true } = {}) {
  if (currentGameMode !== "advanced") return false;

  if (IS_HOSTED_STUDENT_SITE && IS_CONSTRUCTION_PAGE && !USE_WEB_LINK_TRAINING_SITE) {
    return applyHostedStudentInteriorRoute({ announce });
  }

  const exteriorReady = await waitForExteriorSceneReady();
  if (!exteriorReady) {
    updateTrainingWorkflowUi();
    return false;
  }

  if (USE_WEB_LINK_TRAINING_SITE) {
    await applyWebLinkTrainingSiteToExteriorScene();
  }

  setExteriorSelection();
  applyExteriorTrainingViewPreset("advancedView");
  hazardMode = true;
  refreshHazardModeUI();
  applyConstructionHazardModeSideEffects();
  setHazardTrainingMode("identify");
  syncHazardTrainingModeUi();
  autoDetectExteriorHazards({ showTags: false });

  activeRoomTagId = "exterior";
  if (roomTagSelectEl) roomTagSelectEl.value = "exterior";
  showExteriorHazardListPanel();
  updateTrainingWorkflowUi();
  trackTrainingEventNow("training_route_ready", {
    zoneId: EXTERIOR_HAZARD_ZONE_ID,
    zoneName: EXTERIOR_HAZARD_ZONE_NAME,
    autoDetect: true,
    ...(USE_WEB_LINK_TRAINING_SITE ? { trainingSite: "web-link" } : {}),
  });
  await ensureRolePlayManifest();
  setActiveRolePlayId("site_safety_route");
  setISafeInstructorVisible(true);
  if (announce) {
    const opening = getActiveRolePlay().openingLine || "";
    const siteLabel = USE_WEB_LINK_TRAINING_SITE
      ? "Web-link exterior training"
      : EXTERIOR_HAZARD_ZONE_NAME;
    setStatus(
      `Site safety training ready at ${siteLabel}. Identify hazards, then practice mitigation steps. OSHA-informed simulation only.`
      + (opening ? ` iSafeST: ${opening}` : "")
    );
  }
  return true;
}

initTrainingAnalytics(getTrainingAnalyticsRouteContext());
updateTrainingWorkflowUi();

function setStartGameOverlayVisible(visible) {
  if (!startGameOverlayEl) return;
  startGameOverlayEl.hidden = !visible;
  startGameOverlayEl.setAttribute("aria-hidden", visible ? "false" : "true");
  syncWorkerMovementHint();
}

function syncWorkerMovementHint() {
  if (!workerMovementHintEl) return;
  if (startGameOverlayEl && !startGameOverlayEl.hidden) {
    workerMovementHintEl.hidden = true;
    return;
  }
  workerMovementHintEl.hidden = false;

  let controlsText = "WASD — move your construction worker · drag mouse to look around";
  let nextStepText = "Walk the work area and look for numbered yellow hazard tags.";

  if (isVoicePpeGateOpen()) {
    controlsText = "Voice gate open — answer the PPE check before walking the hazard route.";
    nextStepText = "Confirm your PPE is ready, or review the poster before entering the site.";
  } else if (isBasicPpeGuideVisible()) {
    controlsText = "WASD — move your construction worker · drag mouse to look around";
    nextStepText = "Match each worker's PPE kit on the board, then click Start training.";
  } else if (currentGameMode === "basic") {
    nextStepText = "Click an outside worker to start the PPE kit check for that trade.";
  } else if (hazardTrainingSceneActors.active) {
    controlsText = "Your worker walks to the hazard automatically while you solve controls.";
    const guidance = getPlayerNextStepGuidance(getRoomZoneForHazardUi()?.id || null);
    nextStepText = guidance.nextStep || "Pick the correct control step on the right panel.";
  } else if (useOrbit) {
    controlsText = "Orbit review — drag mouse to orbit the site · click Orbit Review to follow your worker again.";
    const guidance = getPlayerNextStepGuidance(getRoomZoneForHazardUi()?.id || null);
    nextStepText = guidance.nextStep || "Return to follow mode when you are ready to walk the route.";
  } else if (isHazardBriefingModalBlocking()) {
    controlsText = "WASD paused while the hazard panel is open — use the right panel to answer.";
    const guidance = getPlayerNextStepGuidance(getRoomZoneForHazardUi()?.id || null);
    nextStepText = guidance.nextStep || "Read the hazard card and pick the best answer below.";
  } else if (currentGameMode === "advanced") {
    const zone = getRoomZoneForHazardUi();
    const guidance = getPlayerNextStepGuidance(zone?.id || null);
    nextStepText = guidance.nextStep || "Open hazards one by one from the right list, or walk closer to auto-highlight.";
  }

  if (workerMovementHintControlsEl) workerMovementHintControlsEl.textContent = controlsText;
  if (workerMovementHintNextTextEl) workerMovementHintNextTextEl.textContent = nextStepText;
}

function focusExteriorPpeTrainingArea() {
  if (applyExteriorTrainingViewPreset("basicView")) return true;
  const activeWorkers = getExteriorInteractiveWorkers();
  if (!playerObject || activeWorkers.length === 0) return false;
  const sample = activeWorkers.slice(0, Math.min(3, activeWorkers.length));
  const center = new THREE.Vector3();
  for (const worker of sample) center.add(worker.root.getWorldPosition(new THREE.Vector3()));
  center.multiplyScalar(1 / sample.length);
  const lookTarget = sample[0].root.getWorldPosition(new THREE.Vector3());
  const standPos = center.clone();
  standPos.x += 0.35;
  standPos.z += 2.1;
  teleportPlayerToManualPosition(standPos.x, Math.max(levelOneY + 0.2, center.y + 0.2), standPos.z, "Basic PPE training");
  playerYaw = Math.atan2(lookTarget.x - standPos.x, lookTarget.z - standPos.z);
  cameraPitch = 0.08;
  updateFollowCamera();
  return true;
}

function handlePpeGuideStartTraining(clearance = null) {
  const action = pendingPpeGuideAction;
  pendingPpeGuideAction = null;
  trackTrainingEventNow("ppe_gate_cleared", {
    action: action || "basic",
    workerId: clearance?.workerId || "",
    workerName: clearance?.workerName || "",
    requiredPPE: clearance?.requiredPPE || [],
  });
  if (action === "advanced-start") {
    applyGameModeSelection("advanced");
    const workerName = clearance?.workerName || "Selected worker";
    setStatus(`${workerName} cleared. Advanced site safety training unlocked.`);
    return;
  }
  if (action === "advanced-refresh") {
    const workerName = clearance?.workerName || "Selected worker";
    updateTrainingWorkflowUi();
    setStatus(`${workerName} PPE check passed. Continue hazard training on site.`);
    return;
  }
  enterBasicPpeTraining(clearance);
}

function returnToStartMenu() {
  pendingPpeGuideAction = null;
  hideBasicPpeGuide();
  if (MAIN_HALL_ONLY_MODE) {
    applyGameModeSelection("advanced");
    setStatus(`PPE/basic training is disabled on this page. ${SINGLE_ROOM_HAZARD_LABEL} hazard mode only.`);
    return;
  }
  currentGameMode = "start";
  document.body.dataset.gameMode = "start";
  setStartGameOverlayVisible(true);
  setStatus("Choose Basic or Advanced training.");
}

function enterBasicPpeTraining(clearance = null) {
  if (MAIN_HALL_ONLY_MODE) {
    applyGameModeSelection("advanced");
    setStatus(`PPE/basic training is disabled on this page. ${SINGLE_ROOM_HAZARD_LABEL} hazard mode only.`);
    return;
  }
  hideBasicPpeGuide();
  if (focusExteriorPpeTrainingArea()) {
    const workerName = clearance?.workerName ? `${clearance.workerName} cleared. ` : "";
    setStatus(`${workerName}Basic PPE training: click an outside worker to match the required PPE kit.`);
  } else {
    setStatus("Basic PPE training: scene loading — click a worker when markers appear.");
  }
}

function syncHazardTrainingModeUi() {
  const mode = getHazardTrainingMode();
  identifyHazardModeBtn?.classList.toggle("active", mode === "identify");
  controlHazardModeBtn?.classList.toggle("active", mode === "control");
}

function applyBasicGameMode() {
  if (MAIN_HALL_ONLY_MODE) {
    applyGameModeSelection("advanced");
    setStatus(`Basic/exterior training is disabled on this page. ${SINGLE_ROOM_HAZARD_LABEL} hazard mode only.`);
    return;
  }
  ensurePlayerCharacterLoaded();
  ensureExteriorSceneLoaded();
  hazardMode = false;
  refreshHazardModeUI();
  setHazardTagsVisible(true);
  setHazardTrainingMode("identify");
  syncHazardTrainingModeUi();
  if (roomHazardPanelEl) roomHazardPanelEl.hidden = true;
  if (hazardPanelToggleBtn) hazardPanelToggleBtn.disabled = true;
  if (detectHazardsBtn) detectHazardsBtn.disabled = true;
  setMode(false);
  setExteriorSelection();
  pendingPpeGuideAction = "basic";
  void ensureRolePlayManifest().then(() => {
    setActiveRolePlayId("ppe_gate");
    setISafeInstructorVisible(true);
  });
  void showBasicPpeGuide({
    startLabel: "Practice on 3D site ->",
    introFeedback: "Pick a worker above, then click PPE graphics on the six panels to dress them.",
  });
  trackTrainingEventNow("game_mode_started", {
    mode: "basic",
  });
  setStatus("Use the PPE poster — click graphics to dress each worker, then practice on site.");
}

function isStartMenuGameMode(mode = currentGameMode) {
  return mode === "start" || mode === null;
}

function applyGameModeSelection(mode, { bootstrapAdvanced = false } = {}) {
  const previousMode = currentGameMode;
  const launchingFromStartMenu = isStartMenuGameMode(previousMode);
  currentGameMode = mode === "basic" ? "basic" : "advanced";
  pendingPpeGuideAction = null;
  document.body.dataset.gameMode = currentGameMode;
  setStartGameOverlayVisible(false);
  setHudEditPanelOpen(false);
  hideBasicPpeGuide();
  updateTrainingWorkflowUi();
  syncTrainingScoreDisplays();

  if (currentGameMode === "basic") {
    applyBasicGameMode();
    return;
  }

  if (bootstrapAdvanced && launchingFromStartMenu) {
    startFreshTrainingSession();
    resetVoicePpeGateCleared();
  }

  // Keep initial page boot light, but once the user starts Advanced mode
  // we should load the controllable worker automatically so the scene is usable.
  ensurePlayerCharacterLoaded();

  setHazardTagsVisible(false);
  setHazardTrainingMode("identify");
  syncHazardTrainingModeUi();
  if (selectedRoomId) {
    if (detectHazardsBtn) detectHazardsBtn.disabled = false;
  } else if (detectHazardsBtn) {
    detectHazardsBtn.disabled = true;
  }
  if (MAIN_HALL_ONLY_MODE) {
    void finishAdvancedTrainingBoot({ announce: true });
  } else if (hasVoicePpeGateCleared()) {
    setStatus("Advanced mode: continuing site safety training.");
    void finishAdvancedTrainingBoot({ announce: true });
  } else {
    setStatus("Advanced mode: iSafeST will confirm your PPE before the hazard route begins.");
    startAdvancedModeWithPpeGate();
  }
  trackTrainingEventNow("game_mode_started", {
    mode: "advanced",
  });
}

window.__GMODEL_START_GAME = (mode) => {
  const launchingFromStartMenu = isStartMenuGameMode();
  applyGameModeSelection(mode, {
    bootstrapAdvanced: mode === "advanced" && launchingFromStartMenu,
  });
};

function findHazardBriefingTargetObject(object3d) {
  let node = object3d || null;
  while (node) {
    if (node.userData?.hazardBriefingId) return node;
    node = node.parent || null;
  }
  return null;
}

function getExteriorHazardZoneRef() {
  return { id: EXTERIOR_HAZARD_ZONE_ID, name: EXTERIOR_HAZARD_ZONE_NAME };
}

function isExteriorTrainingRouteActive() {
  return currentGameMode === "advanced" && !selectedRoomId && !MAIN_HALL_ONLY_MODE;
}

function showExteriorHazardListPanel() {
  if (roomHazardPanelEl) roomHazardPanelEl.hidden = false;
  if (hazardPanelToggleBtn) hazardPanelToggleBtn.disabled = false;
  syncRoomHazardListUi(getExteriorHazardZoneRef());
}

function showRoomHazardListForZone(zone) {
  if (!zone?.id) return;
  reopenRoomHazardPanel();
  if (roomHazardPanelEl) roomHazardPanelEl.hidden = false;
  if (hazardPanelToggleBtn) hazardPanelToggleBtn.disabled = false;
  syncRoomHazardListUi({
    id: zone.id,
    name: zone.name || zone.roomName || zone.longName || zone.id,
  });
}

function isExteriorHazardUiActive() {
  if (selectedRoomId) return false;
  if (isExteriorTrainingRouteActive()) return true;
  const tagId = `${activeRoomTagId || roomTagSelectEl?.value || EXTERIOR_HAZARD_ZONE_ID}`;
  return tagId === EXTERIOR_HAZARD_ZONE_ID || tagId.startsWith("exterior-");
}

function registerExteriorHazardCandidate(object3d, partial = {}) {
  if (!object3d) return;
  frontExteriorScene.detectableHazards.push({ object: object3d, partial });
}

function registerExteriorSceneHazards() {
  if (!frontExteriorScene.built) return 0;
  const zone = getExteriorHazardZoneRef();
  for (const candidate of getExteriorDetectableHazardsSource()) {
    if (!candidate?.object) continue;
    candidate.object.updateMatrixWorld?.(true);
    let listMarkerWorldPos = null;
    const explicitPos = candidate.object.userData?.hazardListMarkerWorldPos;
    if (explicitPos && Number.isFinite(explicitPos.x) && Number.isFinite(explicitPos.y) && Number.isFinite(explicitPos.z)) {
      listMarkerWorldPos = explicitPos.clone();
    } else {
      const box = new THREE.Box3().setFromObject(candidate.object);
      if (!box.isEmpty()) {
        listMarkerWorldPos = box.getCenter(new THREE.Vector3());
        listMarkerWorldPos.y = box.max.y + 0.34;
      } else {
        listMarkerWorldPos = candidate.object.getWorldPosition(new THREE.Vector3());
        listMarkerWorldPos.y += 0.9;
      }
    }
    registerInteractiveHazard(candidate.object, {
      zoneId: zone.id,
      zoneName: zone.name,
      listMarkerWorldPos,
      ...candidate.partial,
    });
  }
  syncRoomHazardListUi(zone);
  syncTrainingScoreDisplays();
  return getRoomHazardSummary(zone.id).totalCount || 0;
}

function autoDetectExteriorHazards({ showTags = false } = {}) {
  if (!frontExteriorScene.built) return 0;
  const total = registerExteriorSceneHazards();
  resetHazardTagsVisible();
  if (showTags && total > 0) setHazardTagsVisible(true);
  if (detectHazardsBtn) detectHazardsBtn.disabled = true;
  refreshPhysicalMitigationTasks();
  showExteriorHazardListPanel();
  updateTrainingWorkflowUi();
  return total;
}

async function registerExteriorWorkerPpeTraining(sceneRoot) {
  if (DISABLE_EXTERIOR_PPE_BOOT) return;
  try {
    if (frontExteriorScene.root !== sceneRoot) return;
    const targetWorkers = getExteriorInteractiveWorkers();
    if (targetWorkers.length === 0) return;
    let config = null;
    let workers = targetWorkers;
    if (USE_WEB_LINK_TRAINING_SITE && frontExteriorScene.trainingWorkers.length > 0) {
      await ensureWebLinkTrainingManifestLoaded();
      config = webLinkTrainingPpeConfig;
      workers = frontExteriorScene.trainingWorkers;
    } else {
      config = await ensureWorkerPpeTrainingConfig();
      workers = frontExteriorScene.workers;
    }
    if (!config) return;
    const briefings = buildWorkerPpeBriefingsFromConfig(config, {
      zoneId: EXTERIOR_PPE_TRAINING_ZONE_ID,
      zoneName: EXTERIOR_PPE_TRAINING_ZONE_NAME,
    });
    workers.forEach((worker, index) => {
      if (!worker?.root || worker.root.userData?.hazardBriefingId) return;
      const briefing = briefings[index % briefings.length];
      if (!briefing) return;
      const markerWorldPos = worker.root.getWorldPosition(new THREE.Vector3());
      markerWorldPos.y += 2.05;
      registerInteractiveHazard(worker.root, {
        ...briefing,
        listLabel: briefing.workerProfile?.name || briefing.listLabel || `Worker ${index + 1}`,
        listMarkerWorldPos: markerWorldPos,
      });
      worker.root.userData.workerPpeProfile = briefing.workerProfile || null;
    });
    if (currentGameMode === "basic" && !isBasicPpeGuideVisible()) {
      focusExteriorPpeTrainingArea();
      setStatus("Basic PPE training: click an outside worker to start the PPE quiz.");
    }
  } catch (error) {
    console.warn("[G-Model] Exterior PPE training config failed:", error);
  }
}

function tryOpenExteriorWorkerPpeFromClick(event) {
  if (MAIN_HALL_ONLY_MODE) return false;
  const activeWorkers = getExteriorInteractiveWorkers();
  if (!frontExteriorScene.built || activeWorkers.length === 0) return false;
  const roots = activeWorkers
    .map((worker) => worker?.root)
    .filter(Boolean);
  if (roots.length === 0) return false;
  interactionRaycaster.setFromCamera(getMouseNdc(event), camera);
  const hits = interactionRaycaster.intersectObjects(roots, true);
  for (const hit of hits) {
    const target = findHazardBriefingTargetObject(hit.object);
    if (target && openRegisteredHazardForObject(target)) return true;
  }
  return false;
}

function tryOpenSceneHazardFromClick(event) {
  const zone = getRoomZoneForHazardUi();
  if (!zone) return false;
  interactionRaycaster.setFromCamera(getMouseNdc(event), camera);
  const hitSources = [];
  if (zone.id === EXTERIOR_HAZARD_ZONE_ID) {
    if (frontExteriorScene.root) hitSources.push(frontExteriorScene.root);
  } else if (hazards.length > 0) {
    hitSources.push(...hazards);
  }
  if (loadedModel) hitSources.push(loadedModel);
  if (hitSources.length === 0) return false;
  const hits = interactionRaycaster.intersectObjects(hitSources, true).sort((a, b) => a.distance - b.distance);
  for (const hit of hits) {
    const target = findHazardBriefingTargetObject(hit.object);
    if (!target) continue;
    if (openRegisteredHazardForObject(target)) return true;
    setStatus("This hazard is already resolved or not available for training right now.");
    return true;
  }
  return false;
}

function disposeFrontExteriorScene() {
  if (frontExteriorScene.root?.parent) frontExteriorScene.root.parent.remove(frontExteriorScene.root);
  frontExteriorScene.root?.traverse((node) => {
    if (node.geometry?.dispose) node.geometry.dispose();
    const mat = node.material;
    if (Array.isArray(mat)) mat.forEach((m) => m?.dispose?.());
    else mat?.dispose?.();
  });
  frontExteriorScene.root = null;
  frontExteriorScene.movers.length = 0;
  frontExteriorScene.workers.length = 0;
  frontExteriorScene.trainingWorkers.length = 0;
  frontExteriorScene.scriptedActors.length = 0;
  frontExteriorScene.detectableHazards.length = 0;
  frontExteriorScene.webLinkDetectableHazards.length = 0;
  frontExteriorScene.webLinkAdapterRoot = null;
  frontExteriorScene.webLinkPresets = null;
  frontExteriorScene.webLinkWarnings = [];
  disposePhysicalMitigationTasks();
  frontExteriorScene.beacon = null;
  frontExteriorScene.craneSwingTargets.length = 0;
  frontExteriorScene.built = false;
}

function createSimpleVehicle({
  color = 0x3f51b5,
  bodySize = [2.4, 0.8, 1.2],
  cabSize = [0.95, 0.65, 1.05],
  wheelRadius = 0.22,
  wheelWidth = 0.14,
} = {}) {
  const group = new THREE.Group();
  const [bw, bh, bd] = bodySize;
  const [cw, ch, cd] = cabSize;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(bw, bh, bd),
    new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.15 }),
  );
  body.position.y = bh * 0.5;
  group.add(body);

  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(cw, ch, cd),
    new THREE.MeshStandardMaterial({ color: 0xd6dbe1, roughness: 0.52, metalness: 0.22 }),
  );
  cab.position.set(bw * 0.24, bh + ch * 0.5 - 0.05, 0);
  group.add(cab);

  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1f1f1f, roughness: 0.55, metalness: 0.36 });
  const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 14);
  const wheelOffsets = [
    [-bw * 0.34, wheelRadius, -bd * 0.52],
    [bw * 0.34, wheelRadius, -bd * 0.52],
    [-bw * 0.34, wheelRadius, bd * 0.52],
    [bw * 0.34, wheelRadius, bd * 0.52],
  ];
  for (const [x, y, z] of wheelOffsets) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.position.set(x, y, z);
    wheel.rotation.z = Math.PI / 2;
    group.add(wheel);
  }

  return { group, bodyHeight: bh, fullHeight: bh + ch, length: bw, depth: bd };
}

function createSimpleWorker({ color = 0xf59e0b } = {}) {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.86, metalness: 0.03 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe8b388, roughness: 0.9, metalness: 0.01 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.16), bodyMat);
  torso.position.y = 1.1;
  root.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), skinMat);
  head.position.y = 1.42;
  root.add(head);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), bodyMat);
  helmet.position.y = 1.49;
  root.add(helmet);

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.1), darkMat);
  const legR = legL.clone();
  legL.position.set(-0.07, 0.66, 0);
  legR.position.set(0.07, 0.66, 0);
  root.add(legL);
  root.add(legR);

  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), bodyMat);
  const armR = armL.clone();
  armL.position.set(-0.21, 1.08, 0);
  armR.position.set(0.21, 1.08, 0);
  root.add(armL);
  root.add(armR);

  return { root, armL, armR, legL, legR };
}

function createSceneActorBadge(text, bg = "#0f172a", fg = "#f8fafc") {
  const canvas = document.createElement("canvas");
  canvas.width = 220;
  canvas.height = 88;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = bg;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(10, 10, canvas.width - 20, canvas.height - 20, 18);
      ctx.fill();
    } else {
      ctx.fillRect(10, 10, canvas.width - 20, canvas.height - 20);
    }
    ctx.fillStyle = fg;
    ctx.font = "bold 28px Arial, Helvetica, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width * 0.5, canvas.height * 0.5);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  }));
  sprite.scale.set(0.9, 0.36, 1);
  return sprite;
}

function createSawSparkEffect() {
  const root = new THREE.Group();
  root.name = "container_saw_sparks";

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xffb300,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xff6a00,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
  });

  const core = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.03), coreMat);
  core.position.set(0.02, 0, 0);
  root.add(core);

  const streaks = [];
  for (let i = 0; i < 6; i += 1) {
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(0.22 + i * 0.02, 0.012 + i * 0.0015), streakMat.clone());
    const trailAngle = -1.0 + i * 0.09;
    streak.position.set(0.09 + i * 0.04, -0.02 - i * 0.014, 0.002 * i);
    streak.rotation.z = trailAngle;
    root.add(streak);
    streaks.push({
      mesh: streak,
      baseX: streak.position.x,
      baseY: streak.position.y,
      baseZ: streak.position.z,
      baseRotZ: streak.rotation.z,
      phase: i * 0.61,
    });
  }

  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), glowMat);
  glow.position.set(0.03, -0.005, 0);
  root.add(glow);

  root.userData.sparkEffect = { streaks, glow, core };
  return root;
}

function createTrainingSiteActor(role = "worker") {
  const primary = role === "worker" ? 0xf59e0b : 0x38bdf8;
  const accent = role === "worker" ? 0x1f2937 : 0x0f172a;
  const skin = new THREE.MeshStandardMaterial({ color: 0xe8b388, roughness: 0.9, metalness: 0.01 });
  const cloth = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.82, metalness: 0.06 });
  const dark = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.86, metalness: 0.03 });
  const root = new THREE.Group();
  root.name = `hazard_training_${role}`;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.18), cloth);
  torso.position.y = 1.08;
  root.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), skin);
  head.position.y = 1.43;
  root.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: role === "worker" ? 0xfacc15 : 0xbfdbfe, roughness: 0.7 }),
  );
  helmet.position.y = 1.5;
  root.add(helmet);

  const armL = new THREE.Group();
  armL.position.set(-0.22, 1.14, 0);
  const armLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.08), cloth);
  armLMesh.position.y = -0.18;
  armL.add(armLMesh);
  root.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.22, 1.14, 0);
  const armRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.08), cloth);
  armRMesh.position.y = -0.18;
  armR.add(armRMesh);
  root.add(armR);

  const legL = new THREE.Group();
  legL.position.set(-0.09, 0.84, 0);
  const legLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.1), dark);
  legLMesh.position.y = -0.25;
  legL.add(legLMesh);
  root.add(legL);

  const legR = new THREE.Group();
  legR.position.set(0.09, 0.84, 0);
  const legRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.1), dark);
  legRMesh.position.y = -0.25;
  legR.add(legRMesh);
  root.add(legR);

  const badge = createSceneActorBadge(role === "worker" ? "Worker" : "Supervisor", role === "worker" ? "#f59e0b" : "#38bdf8", "#04111f");
  badge.position.set(0, 1.95, 0);
  root.add(badge);

  root.userData.poseRefs = { armL, armR, legL, legR, head, torso, badge, role };
  return root;
}

function snapHazardTrainingSupervisorToFloor() {
  const supervisor = hazardTrainingSceneActors.supervisor;
  if (!supervisor) return;
  const floorY = sampleFloorHeightAt(supervisor.position.x, supervisor.position.z);
  if (floorY == null) return;
  supervisor.position.y = floorY;
}

function snapHazardTrainingPlayerToFloor() {
  if (!playerObject) return;
  const floorY = sampleFloorHeightAt(playerObject.position.x, playerObject.position.z);
  if (floorY == null) return;
  playerObject.position.y = floorY + SPAWN_CLEARANCE_Y + FOOT_VISUAL_LIFT - playerRootToFeet;
  lastSafePlayerY = playerObject.position.y;
}

function turnHazardTrainingPlayerToward(target, delta) {
  if (!playerObject || !target) return;
  const dx = target.x - playerObject.position.x;
  const dz = target.z - playerObject.position.z;
  if ((dx * dx) + (dz * dz) < 1e-6) return;
  const desiredYaw = Math.atan2(dx, dz);
  let dy = desiredYaw - playerYaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  playerYaw += dy * Math.min(1, delta * 6);
  playerObject.rotation.y = playerYaw + PLAYER_FORWARD_OFFSET;
}

function loadHazardTrainingPointingWorker(anchor) {
  if (!anchor || hazardTrainingSceneActors.supervisorGlbRoot) return hazardTrainingSceneActors.supervisorLoadPromise;
  if (hazardTrainingSceneActors.supervisorLoadPromise) return hazardTrainingSceneActors.supervisorLoadPromise;

  hazardTrainingSceneActors.supervisorLoadPromise = new Promise((resolve) => {
    const url = absoluteAssetUrl(HAZARD_TRAINING_POINTING_WORKER_GLB);
    if (!url) {
      resolve(null);
      return;
    }
    let cachedPromise = roomWorkerGltfCache.get(url);
    if (!cachedPromise) {
      cachedPromise = new Promise((res, reject) => {
        loader.load(url, (gltf) => res(gltf), undefined, reject);
      });
      roomWorkerGltfCache.set(url, cachedPromise);
    }
    cachedPromise
      .then((gltf) => {
        const root = SkeletonUtils.clone(gltf.scene || gltf.scenes?.[0] || new THREE.Group());
        root.traverse((node) => {
          if (!node.isMesh) return;
          node.castShadow = true;
          node.receiveShadow = true;
          node.frustumCulled = false;
        });
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root, true);
        const size = box.getSize(new THREE.Vector3());
        const targetHeight = 1.75;
        const h = Math.max(size.y, 1e-6);
        root.scale.setScalar(targetHeight / h);
        root.updateMatrixWorld(true);
        const boxScaled = new THREE.Box3().setFromObject(root, true);
        if (!boxScaled.isEmpty()) root.position.y = -boxScaled.min.y;

        let mixer = null;
        if (gltf.animations?.length) {
          mixer = new THREE.AnimationMixer(root);
          const clip =
            gltf.animations.find((item) => /point|gesture|talk|idle/i.test(item.name))
            || gltf.animations[0];
          const action = mixer.clipAction(clip);
          action.play();
          action.setEffectiveTimeScale(0.85);
          hazardTrainingSceneActors.supervisorMixer = mixer;
        }

        anchor.add(root);
        anchor.userData.glbModel = true;
        hazardTrainingSceneActors.supervisorGlbRoot = root;
        resolve(root);
      })
      .catch((error) => {
        console.warn("[G-Model] Pointing worker GLB failed:", error);
        resolve(null);
      });
  });
  return hazardTrainingSceneActors.supervisorLoadPromise;
}

function ensureHazardTrainingActorsRoot() {
  if (hazardTrainingSceneActors.root) return hazardTrainingSceneActors.root;
  const root = new THREE.Group();
  root.name = "hazard_training_scene_actors";
  root.visible = false;
  const supervisor = new THREE.Group();
  supervisor.name = "hazard_training_supervisor_anchor";
  root.add(supervisor);
  void loadHazardTrainingPointingWorker(supervisor);
  hazardTrainingSceneActors.root = root;
  hazardTrainingSceneActors.supervisor = supervisor;
  scene.add(root);
  return root;
}

function applyTrainingActorPose(actor, pose = "idle", time = 0) {
  if (!actor?.userData?.poseRefs) return;
  const { armL, armR, legL, legR, torso, head } = actor.userData.poseRefs;
  const sway = Math.sin(time * 3.2) * 0.06;
  armL.rotation.set(0, 0, 0);
  armR.rotation.set(0, 0, 0);
  legL.rotation.set(0, 0, 0);
  legR.rotation.set(0, 0, 0);
  torso.rotation.set(0, 0, 0);
  head.rotation.set(0, 0, 0);

  if (pose === "walk") {
    armL.rotation.x = sway;
    armR.rotation.x = -sway;
    legL.rotation.x = -sway * 1.35;
    legR.rotation.x = sway * 1.35;
    torso.rotation.z = sway * 0.08;
    return;
  }
  if (pose === "point") {
    armR.rotation.z = -1.15;
    armR.rotation.x = -0.22;
    armL.rotation.z = 0.18;
    head.rotation.y = -0.18;
    return;
  }
  if (pose === "inspect") {
    armR.rotation.x = -0.55;
    armL.rotation.x = -0.15;
    torso.rotation.x = 0.08;
    head.rotation.x = 0.1;
    return;
  }
  if (pose === "repair") {
    armL.rotation.x = -0.95;
    armR.rotation.x = -1.12;
    torso.rotation.x = 0.15;
    head.rotation.x = 0.12;
    return;
  }
  if (pose === "alert") {
    armL.rotation.z = 0.45;
    armR.rotation.z = -0.45;
    torso.rotation.z = Math.sin(time * 6) * 0.04;
    return;
  }
  if (pose === "celebrate") {
    armL.rotation.z = 1.1;
    armR.rotation.z = -1.1;
    head.rotation.y = Math.sin(time * 4) * 0.08;
  }
}

function moveTrainingActorToward(actor, target, delta) {
  if (!actor || !target) return;
  const to = target.clone().sub(actor.position);
  const dist = to.length();
  if (dist < 0.001) return;
  const step = Math.min(dist, delta * 1.8);
  actor.position.addScaledVector(to.normalize(), step);
}

function turnTrainingActorToward(actor, target, delta) {
  if (!actor || !target) return;
  const dx = target.x - actor.position.x;
  const dz = target.z - actor.position.z;
  if ((dx * dx) + (dz * dz) < 1e-6) return;
  const desiredYaw = Math.atan2(dx, dz);
  let dy = desiredYaw - actor.rotation.y;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  actor.rotation.y += dy * Math.min(1, delta * 6);
}

function getHazardTrainingActorTargets(entry, stage, payload = null) {
  entry.object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(entry.object);
  const center = box.getCenter(new THREE.Vector3());
  const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 0.8);
  const radius = span * 0.7 + 0.7;
  const workerTarget = center.clone().add(new THREE.Vector3(radius * 0.62, 0, radius * 0.32));
  const supervisorTarget = center.clone().add(new THREE.Vector3(-radius * 0.72, 0, radius * 0.48));
  let workerPose = "idle";
  let supervisorPose = "point";
  let lookTarget = center.clone();

  if (stage === "identify") {
    workerPose = "walk";
    supervisorPose = "point";
  } else if (stage === "start-solving") {
    workerTarget.copy(center.clone().add(new THREE.Vector3(radius * 0.38, 0, radius * 0.18)));
    workerPose = "inspect";
    supervisorPose = "point";
  } else if (stage === "wrong-step") {
    workerTarget.copy(center.clone().add(new THREE.Vector3(radius * 0.9, 0, radius * 0.45)));
    workerPose = "alert";
    supervisorPose = "point";
  } else if (stage === "resolved") {
    workerTarget.copy(center.clone().add(new THREE.Vector3(radius * 0.54, 0, radius * 0.26)));
    supervisorTarget.copy(center.clone().add(new THREE.Vector3(-radius * 0.62, 0, radius * 0.34)));
    workerPose = "celebrate";
    supervisorPose = "celebrate";
  } else if (stage === "correct-step") {
    const plan = buildHazardVisualActionPlan(entry.oshaRecord, entry.oshaRecord?.category);
    const completedIndex = Math.max(0, Number(payload?.nextIndex || 1) - 1);
    const action = plan[completedIndex];
    if (action?.kind === "barricade" || action?.kind === "guard" || action?.kind === "stabilize") {
      workerPose = "point";
      supervisorPose = "point";
    } else if (action?.kind === "repair" || action?.kind === "isolate") {
      workerTarget.copy(center.clone().add(new THREE.Vector3(radius * 0.24, 0, radius * 0.12)));
      workerPose = "repair";
      supervisorPose = "inspect";
    } else if (action?.kind === "notify") {
      lookTarget = supervisorTarget.clone();
      workerPose = "point";
      supervisorPose = "alert";
    } else if (action?.kind === "cleanup" || action?.kind === "spill") {
      workerTarget.copy(center.clone().add(new THREE.Vector3(radius * 0.18, 0, radius * 0.1)));
      workerPose = "inspect";
      supervisorPose = "point";
    } else {
      workerPose = "inspect";
      supervisorPose = "point";
    }
  }

  return { center, workerTarget, supervisorTarget, workerPose, supervisorPose, lookTarget };
}

function syncHazardTrainingSceneAction(entry, stage, payload = null) {
  if (!entry?.object || !scene) return;
  ensurePlayerCharacterLoaded();
  ensureHazardTrainingActorsRoot();
  const root = hazardTrainingSceneActors.root;
  const supervisor = hazardTrainingSceneActors.supervisor;
  if (!root || !supervisor || !playerObject) return;

  const targets = getHazardTrainingActorTargets(entry, stage, payload);
  const rootWasVisible = root.visible;
  hazardTrainingSceneActors.active = true;
  hazardTrainingSceneActors.stage = stage;
  hazardTrainingSceneActors.workerPose = targets.workerPose;
  hazardTrainingSceneActors.lookTarget.copy(targets.lookTarget);
  hazardTrainingSceneActors.workerTarget.copy(targets.workerTarget);
  hazardTrainingSceneActors.supervisorTarget.copy(targets.supervisorTarget);

  if (!hazardTrainingSceneActors.playerReturnState) {
    hazardTrainingSceneActors.playerReturnState = {
      position: playerObject.position.clone(),
      rotationY: playerObject.rotation.y,
      playerYaw,
    };
  }

  root.visible = true;
  supervisor.visible = true;
  playerObject.visible = true;
  if (!rootWasVisible) {
    playerObject.position.copy(targets.workerTarget);
    supervisor.position.copy(targets.supervisorTarget);
    snapHazardTrainingPlayerToFloor();
    snapHazardTrainingSupervisorToFloor();
  }
  if (!useOrbit) setMode(true);
}

function clearHazardTrainingSceneAction() {
  hazardTrainingSceneActors.active = false;
  hazardTrainingSceneActors.stage = "";
  hazardTrainingSceneActors.pulseTime = 0;
  if (hazardTrainingSceneActors.root) hazardTrainingSceneActors.root.visible = false;
  if (hazardTrainingSceneActors.playerReturnState && playerObject) {
    const saved = hazardTrainingSceneActors.playerReturnState;
    playerObject.position.copy(saved.position);
    playerObject.rotation.y = saved.rotationY;
    playerYaw = saved.playerYaw;
    hazardTrainingSceneActors.playerReturnState = null;
    snapHazardTrainingPlayerToFloor();
    updateFollowCamera();
  }
}

function updateHazardTrainingSceneAction(delta) {
  if (!hazardTrainingSceneActors.active || !playerObject) return;
  const { supervisor, workerTarget, supervisorTarget, lookTarget } = hazardTrainingSceneActors;
  if (!supervisor) return;

  hazardTrainingSceneActors.pulseTime += delta;
  moveTrainingActorToward(playerObject, workerTarget, delta);
  moveTrainingActorToward(supervisor, supervisorTarget, delta);
  snapHazardTrainingPlayerToFloor();
  snapHazardTrainingSupervisorToFloor();
  turnHazardTrainingPlayerToward(lookTarget, delta);
  turnTrainingActorToward(supervisor, lookTarget, delta);

  const workerMoving = playerObject.position.distanceToSquared(workerTarget) > 0.04;
  playerIsWalking = workerMoving;
  playerWalkSpeedRatio = workerMoving ? 0.95 : 0;
  if (playerMixer) updatePlayerLocomotion(delta);
  if (hazardTrainingSceneActors.supervisorMixer) {
    hazardTrainingSceneActors.supervisorMixer.update(delta);
  }
}

function createScaffoldingFallback({ width = 2.6, height = 4.8, depth = 1.1 } = {}) {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x8d939b, roughness: 0.45, metalness: 0.62 });
  const plankMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.72, metalness: 0.28 });
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, height, 10);
  const px = width * 0.5;
  const pz = depth * 0.5;
  const poleOffsets = [
    [-px, height * 0.5, -pz],
    [px, height * 0.5, -pz],
    [-px, height * 0.5, pz],
    [px, height * 0.5, pz],
  ];
  for (const [x, y, z] of poleOffsets) {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(x, y, z);
    g.add(pole);
  }
  for (const level of [1.6, 3.2]) {
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.09, depth),
      plankMat,
    );
    deck.position.set(0, level, 0);
    g.add(deck);
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.05, 0.06),
      poleMat,
    );
    rail.position.set(0, level + 0.85, -pz);
    g.add(rail);
  }
  return { group: g };
}

function createLadderFallback({ height = 2.8, width = 0.42 } = {}) {
  const g = new THREE.Group();
  const railMat = new THREE.MeshStandardMaterial({ color: 0x98a1aa, roughness: 0.45, metalness: 0.55 });
  const railGeo = new THREE.CylinderGeometry(0.028, 0.028, height, 10);
  const halfW = width * 0.5;

  const leftRail = new THREE.Mesh(railGeo, railMat);
  leftRail.position.set(-halfW, height * 0.5, 0);
  g.add(leftRail);

  const rightRail = new THREE.Mesh(railGeo, railMat.clone());
  rightRail.position.set(halfW, height * 0.5, 0);
  g.add(rightRail);

  for (let y = 0.36; y < height - 0.18; y += 0.3) {
    const rung = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, width * 0.86, 10),
      railMat.clone(),
    );
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, y, 0);
    g.add(rung);
  }
  return { group: g };
}

function createCraneFallback({ height = 10.5, boomLength = 9.5 } = {}) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65, metalness: 0.32 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.72, metalness: 0.2 });

  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.55, height, 0.55), metal);
  mast.position.y = height * 0.5;
  g.add(mast);

  const boom = new THREE.Mesh(new THREE.BoxGeometry(boomLength, 0.28, 0.28), metal);
  boom.position.set(boomLength * 0.46, height - 0.45, 0);
  g.add(boom);

  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 0.24), dark);
  counter.position.set(-1.15, height - 0.45, 0);
  g.add(counter);

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.36, 1.35), dark);
  base.position.y = 0.18;
  g.add(base);

  return { group: g };
}

function createDrillToolFallback() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.58, metalness: 0.28 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.78, metalness: 0.12 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.38, metalness: 0.72 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.11), bodyMat);
  body.position.set(0, 0.09, 0);
  group.add(body);

  const rear = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 14), darkMat);
  rear.rotation.z = Math.PI / 2;
  rear.position.set(-0.14, 0.09, 0);
  group.add(rear);

  const chuck = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.08, 14), steelMat);
  chuck.rotation.z = Math.PI / 2;
  chuck.position.set(0.16, 0.09, 0);
  group.add(chuck);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.17, 0.06), darkMat);
  handle.position.set(-0.02, -0.005, 0);
  group.add(handle);

  const battery = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.085), darkMat);
  battery.position.set(-0.02, -0.1, 0);
  group.add(battery);

  return { group };
}

function createCircularSawFallback() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.58, metalness: 0.22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8, metalness: 0.08 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.3, metalness: 0.78 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.16), darkMat);
  base.position.set(0, 0.025, 0);
  group.add(base);

  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.1), bodyMat);
  housing.position.set(-0.015, 0.11, 0);
  group.add(housing);

  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 24), bladeMat);
  blade.rotation.x = Math.PI / 2;
  blade.position.set(0.065, 0.085, 0);
  group.add(blade);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.04), darkMat);
  handle.position.set(-0.045, 0.18, 0);
  handle.rotation.z = THREE.MathUtils.degToRad(18);
  group.add(handle);

  return { group };
}

function findWorkerBone(root, patterns) {
  let found = null;
  root?.traverse((node) => {
    if (found || !node?.isBone) return;
    const name = String(node.name || "").toLowerCase();
    if (patterns.every((pattern) => name.includes(pattern))) found = node;
  });
  return found;
}

function poseWorkbenchWorker(root) {
  if (!root) return;
  root.rotation.z = THREE.MathUtils.degToRad(-4);

  const spine =
    findWorkerBone(root, ["spine"])
    || findWorkerBone(root, ["spine", "1"])
    || findWorkerBone(root, ["chest"]);
  const neck = findWorkerBone(root, ["neck"]);
  const head = findWorkerBone(root, ["head"]);
  const upperArmL = findWorkerBone(root, ["left", "arm"]) || findWorkerBone(root, ["upperarm", "l"]);
  const forearmL = findWorkerBone(root, ["left", "forearm"]) || findWorkerBone(root, ["forearm", "l"]);
  const handL = findWorkerBone(root, ["left", "hand"]) || findWorkerBone(root, ["hand", "l"]);
  const upperArmR = findWorkerBone(root, ["right", "arm"]) || findWorkerBone(root, ["upperarm", "r"]);
  const forearmR = findWorkerBone(root, ["right", "forearm"]) || findWorkerBone(root, ["forearm", "r"]);
  const handR = findWorkerBone(root, ["right", "hand"]) || findWorkerBone(root, ["hand", "r"]);

  if (spine) spine.rotation.z += THREE.MathUtils.degToRad(10);
  if (neck) neck.rotation.z += THREE.MathUtils.degToRad(-8);
  if (head) {
    head.rotation.x += THREE.MathUtils.degToRad(10);
    head.rotation.y += THREE.MathUtils.degToRad(-8);
  }
  if (upperArmL) {
    upperArmL.rotation.x += THREE.MathUtils.degToRad(18);
    upperArmL.rotation.z += THREE.MathUtils.degToRad(12);
  }
  if (forearmL) {
    forearmL.rotation.x += THREE.MathUtils.degToRad(-42);
    forearmL.rotation.z += THREE.MathUtils.degToRad(14);
  }
  if (handL) handL.rotation.x += THREE.MathUtils.degToRad(12);
  if (upperArmR) {
    upperArmR.rotation.x += THREE.MathUtils.degToRad(22);
    upperArmR.rotation.z += THREE.MathUtils.degToRad(-16);
  }
  if (forearmR) {
    forearmR.rotation.x += THREE.MathUtils.degToRad(-50);
    forearmR.rotation.z += THREE.MathUtils.degToRad(-16);
  }
  if (handR) handR.rotation.x += THREE.MathUtils.degToRad(14);
}

function posePaintingWorker(root) {
  if (!root) return null;
  root.rotation.z = THREE.MathUtils.degToRad(-2);

  const spine =
    findWorkerBone(root, ["spine"])
    || findWorkerBone(root, ["spine", "1"])
    || findWorkerBone(root, ["chest"]);
  const neck = findWorkerBone(root, ["neck"]);
  const head = findWorkerBone(root, ["head"]);
  const upperArmL = findWorkerBone(root, ["left", "arm"]) || findWorkerBone(root, ["upperarm", "l"]);
  const forearmL = findWorkerBone(root, ["left", "forearm"]) || findWorkerBone(root, ["forearm", "l"]);
  const handL = findWorkerBone(root, ["left", "hand"]) || findWorkerBone(root, ["hand", "l"]);
  const upperArmR = findWorkerBone(root, ["right", "arm"]) || findWorkerBone(root, ["upperarm", "r"]);
  const forearmR = findWorkerBone(root, ["right", "forearm"]) || findWorkerBone(root, ["forearm", "r"]);
  const handR = findWorkerBone(root, ["right", "hand"]) || findWorkerBone(root, ["hand", "r"]);

  if (spine) {
    spine.rotation.y += THREE.MathUtils.degToRad(12);
    spine.rotation.z += THREE.MathUtils.degToRad(5);
  }
  if (neck) neck.rotation.y += THREE.MathUtils.degToRad(8);
  if (head) {
    head.rotation.x += THREE.MathUtils.degToRad(8);
    head.rotation.y += THREE.MathUtils.degToRad(16);
  }
  if (upperArmL) {
    upperArmL.rotation.x += THREE.MathUtils.degToRad(18);
    upperArmL.rotation.z += THREE.MathUtils.degToRad(6);
  }
  if (forearmL) {
    forearmL.rotation.x += THREE.MathUtils.degToRad(-28);
    forearmL.rotation.z += THREE.MathUtils.degToRad(10);
  }
  if (handL) handL.rotation.x += THREE.MathUtils.degToRad(10);
  if (upperArmR) {
    upperArmR.rotation.x += THREE.MathUtils.degToRad(-92);
    upperArmR.rotation.z += THREE.MathUtils.degToRad(-8);
    upperArmR.rotation.y += THREE.MathUtils.degToRad(28);
  }
  if (forearmR) {
    forearmR.rotation.x += THREE.MathUtils.degToRad(-8);
    forearmR.rotation.z += THREE.MathUtils.degToRad(-10);
    forearmR.rotation.y += THREE.MathUtils.degToRad(18);
  }
  if (handR) {
    handR.rotation.x += THREE.MathUtils.degToRad(8);
    handR.rotation.z += THREE.MathUtils.degToRad(-2);
  }

  return {
    spine,
    upperArmR,
    forearmR,
    handR,
  };
}

function removeContainerPosterMeshes(root) {
  if (!root) return;
  root.traverse((node) => {
    if (!node?.isMesh) return;
    const nodeName = String(node.name || "").toLowerCase();
    const materialNames = []
      .concat(Array.isArray(node.material) ? node.material : [node.material])
      .filter(Boolean)
      .map((material) => String(material.name || "").toLowerCase());
    const looksLikePoster = /poster_|picture_0\d|wand_deko|wallpaper_0\d/.test(nodeName)
      || materialNames.some((name) => /poster_|picture_0\d|wand_deko|wallpaper_0\d/.test(name));
    if (!looksLikePoster) return;
    node.visible = false;
  });
}

function removeClosedContainerShutter(root) {
  if (!root) return;
  root.traverse((node) => {
    const nodeName = String(node?.name || "").toLowerCase();
    if (nodeName !== "container_door_01" && nodeName !== "container_door_01_container_0") return;
    node.visible = false;
  });
}

function keepOnlyContainerWorkerSide(root) {
  if (!root) return;
  root.updateMatrixWorld(true);
  const rootBounds = new THREE.Box3().setFromObject(root, true);
  if (rootBounds.isEmpty()) return;
  const splitZ = (rootBounds.min.z + rootBounds.max.z) * 0.5;
  const centerWorld = new THREE.Vector3();
  root.traverse((node) => {
    if (!node?.isMesh) return;
    const nodeName = String(node.name || "").toLowerCase();
    if (nodeName.includes("poster") || nodeName.includes("picture") || nodeName.includes("wallpaper")) return;
    const meshBounds = new THREE.Box3().setFromObject(node, true);
    if (meshBounds.isEmpty()) return;
    meshBounds.getCenter(centerWorld);
    if (centerWorld.z > splitZ) node.visible = false;
  });
}

function placePropOnContainerTable(root, propAnchor, {
  insetX = 0,
  insetZ = -0.02,
  heightOffset = 0.06,
} = {}) {
  if (!root || !propAnchor) return false;
  const tableMeshes = [];
  root.traverse((node) => {
    if (!node?.isMesh) return;
    const nodeName = String(node.name || "").toLowerCase();
    if (!nodeName.includes("table")) return;
    tableMeshes.push(node);
  });
  if (tableMeshes.length === 0) return false;

  let bestMesh = null;
  let bestScore = -Infinity;
  for (const mesh of tableMeshes) {
    const box = new THREE.Box3().setFromObject(mesh, true);
    if (box.isEmpty()) continue;
    const size = box.getSize(new THREE.Vector3());
    const centerWorld = box.getCenter(new THREE.Vector3());
    const centerLocal = root.worldToLocal(centerWorld.clone());
    // Prefer the table nearest the doorway, then the widest surface.
    const doorwayBias = -centerLocal.z * 10;
    const widthBias = size.x * 2;
    const depthBias = size.z;
    const score = doorwayBias + widthBias + depthBias;
    if (score > bestScore) {
      bestScore = score;
      bestMesh = mesh;
    }
  }
  if (!bestMesh) return false;

  const box = new THREE.Box3().setFromObject(bestMesh, true);
  const topPointWorld = new THREE.Vector3(
    THREE.MathUtils.lerp(box.min.x, box.max.x, 0.52) + insetX,
    box.max.y + heightOffset,
    THREE.MathUtils.lerp(box.min.z, box.max.z, 0.12) + insetZ,
  );
  const topPointLocal = root.worldToLocal(topPointWorld.clone());
  propAnchor.position.copy(topPointLocal);
  return true;
}

function attachVehicleAssetOrFallback(anchor, assetPath, fallbackFactory, {
  targetLength = 2.8,
  yOffset = 0,
} = {}) {
  const url = absoluteAssetUrl(assetPath);
  if (!url) {
    const fallback = fallbackFactory?.();
    if (fallback?.group) anchor.add(fallback.group);
    return;
  }
  let cachedPromise = frontExteriorScene.vehicleAssetCache.get(url);
  if (!cachedPromise) {
    cachedPromise = new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => resolve(gltf.scene || gltf.scenes?.[0] || new THREE.Group()),
        undefined,
        (error) => reject(error),
      );
    });
    frontExteriorScene.vehicleAssetCache.set(url, cachedPromise);
  }
  cachedPromise
    .then((baseScene) => {
      // clone shares geometry/material refs: lower memory than re-loading each file.
      const root = baseScene.clone(true);
      root.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = false;
        node.receiveShadow = false;
        node.frustumCulled = true;
        if (node.material) {
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach((m) => {
            if (m?.map) {
              m.map.anisotropy = 1;
              m.map.generateMipmaps = false;
            }
          });
        }
      });
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const len = Math.max(size.x, size.z, 1e-6);
      const scale = targetLength / len;
      root.scale.setScalar(scale);
      root.updateMatrixWorld(true);
      const boxScaled = new THREE.Box3().setFromObject(root);
      root.position.y = yOffset - boxScaled.min.y;
      anchor.add(root);
    })
    .catch(() => {
      const fallback = fallbackFactory?.();
      if (fallback?.group) anchor.add(fallback.group);
    });
}

function attachVehicleAssetAlternatesOrFallback(anchor, assetPaths, fallbackFactory, {
  targetLength = 2.8,
  yOffset = 0,
} = {}) {
  const paths = Array.isArray(assetPaths) ? assetPaths.filter(Boolean) : [];
  const tryLoadAt = (idx) => {
    if (idx >= paths.length) {
      const fallback = fallbackFactory?.();
      if (fallback?.group) anchor.add(fallback.group);
      return;
    }
    const url = absoluteAssetUrl(paths[idx]);
    if (!url) {
      tryLoadAt(idx + 1);
      return;
    }
    let cachedPromise = frontExteriorScene.vehicleAssetCache.get(url);
    if (!cachedPromise) {
      cachedPromise = new Promise((resolve, reject) => {
        loader.load(
          url,
          (gltf) => resolve(gltf.scene || gltf.scenes?.[0] || new THREE.Group()),
          undefined,
          (error) => reject(error),
        );
      });
      frontExteriorScene.vehicleAssetCache.set(url, cachedPromise);
    }
    cachedPromise
      .then((baseScene) => {
        const root = SkeletonUtils.clone(baseScene);
        root.traverse((node) => {
          if (!node.isMesh) return;
          node.castShadow = false;
          node.receiveShadow = false;
          node.frustumCulled = false;
        });
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const len = Math.max(size.x, size.z, 1e-6);
        root.scale.setScalar(targetLength / len);
        root.updateMatrixWorld(true);
        const boxScaled = new THREE.Box3().setFromObject(root);
        root.position.y = yOffset - boxScaled.min.y;
        anchor.add(root);
      })
      .catch(() => tryLoadAt(idx + 1));
  };
  tryLoadAt(0);
}

function pickAnimationClip(clips, patterns) {
  if (!clips?.length) return null;
  for (const pat of patterns) {
    const found = clips.find((c) => pat.test(c.name));
    if (found) return found;
  }
  return clips[0];
}

function setupPlayerLocomotion(gltf) {
  playerMixer = null;
  playerLocomotion.walk = null;
  playerLocomotion.idle = null;
  if (!playerObject || !gltf?.animations?.length) return false;

  playerMixer = new THREE.AnimationMixer(playerObject);
  const walkClip = pickAnimationClip(gltf.animations, [/walk/i, /run/i, /locomotion/i, /move/i]);
  const idleClip = pickAnimationClip(gltf.animations, [/idle/i, /stand/i, /rest/i, /pose/i]);

  if (walkClip) {
    playerLocomotion.walk = playerMixer.clipAction(walkClip);
    playerLocomotion.walk.setLoop(THREE.LoopRepeat, Infinity);
    playerLocomotion.walk.play();
  }
  if (idleClip && idleClip !== walkClip) {
    playerLocomotion.idle = playerMixer.clipAction(idleClip);
    playerLocomotion.idle.setLoop(THREE.LoopRepeat, Infinity);
    playerLocomotion.idle.play();
  }
  return !!playerLocomotion.walk;
}

function updatePlayerLocomotion(delta) {
  if (!playerMixer) return;
  const moving = playerIsWalking;
  const rate = THREE.MathUtils.clamp(playerWalkSpeedRatio || (moving ? 1 : 0), 0.35, 1.45);

  if (playerLocomotion.walk) {
    playerLocomotion.walk.paused = false;
    playerLocomotion.walk.setEffectiveWeight(moving ? 1 : 0);
    playerLocomotion.walk.setEffectiveTimeScale(moving ? rate : 1);
  }
  if (playerLocomotion.idle) {
    playerLocomotion.idle.paused = false;
    playerLocomotion.idle.setEffectiveWeight(moving ? 0 : 1);
    playerLocomotion.idle.setEffectiveTimeScale(1);
  }
  playerMixer.update(delta);
}

function attachExteriorWorkerGlb(anchor, { walk = false, fallbackColor = 0xfacc15 } = {}) {
  const path = walk ? "/props/worker_taking_a_walk.glb" : "/props/construction_worker_in_training.glb";
  attachRoomWorkerGlb(anchor, path, {
    targetHeight: 1.75,
    yOffset: 0,
    fallbackColor,
    playAnimation: walk,
    animationSpeed: walk ? 0.75 + Math.random() * 0.35 : 0,
    modelYawOffset: 0,
  });
}

/** Humanoid / skinned worker GLBs (animated workers need SkeletonUtils.clone). */
function attachRoomWorkerGlb(anchor, assetPath, {
  targetHeight = 1.75,
  yOffset = 0,
  fallbackColor = 0xfacc15,
  playAnimation = false,
  animationTime = 0,
  animationSpeed = 0.5,
  modelYawOffset = 0,
  onLoaded = null,
} = {}) {
  const url = absoluteAssetUrl(assetPath);
  if (!url) return;
  let cachedPromise = roomWorkerGltfCache.get(url);
  if (!cachedPromise) {
    cachedPromise = new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => resolve(gltf),
        undefined,
        (error) => reject(error),
      );
    });
    roomWorkerGltfCache.set(url, cachedPromise);
  }
  cachedPromise
    .then((gltf) => {
      const root = SkeletonUtils.clone(gltf.scene || gltf.scenes?.[0] || new THREE.Group());
      if (modelYawOffset) root.rotation.y = modelYawOffset;
      root.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = true;
        node.receiveShadow = true;
        node.frustumCulled = false;
      });

      let mixer = null;
      let action = null;
      if (gltf.animations?.length) {
        mixer = new THREE.AnimationMixer(root);
        const clip = gltf.animations[0].clone();
        action = mixer.clipAction(clip);
        action.play();
        action.time = animationTime;
        action.setEffectiveTimeScale(playAnimation ? animationSpeed : 0);
        mixer.update(0);
      }

      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root, true);
      const size = box.getSize(new THREE.Vector3());
      const upright = size.y / Math.max(size.x, size.z, 1e-6);
      if (mixer && upright < 1.15) {
        mixer.update(0);
      }
      const h = Math.max(size.y, 1e-6);
      root.scale.setScalar(targetHeight / h);
      root.updateMatrixWorld(true);
      const boxScaled = new THREE.Box3().setFromObject(root, true);
      if (!boxScaled.isEmpty()) {
        root.position.y = yOffset - boxScaled.min.y;
      }
      if (mixer) mixer.update(0);
      anchor.add(root);
      if (typeof onLoaded === "function") {
        try {
          onLoaded({ root, mixer, action, anchor });
        } catch (error) {
          console.warn("[G-Model] Worker onLoaded callback failed:", error);
        }
      }
      if (mixer) {
        roomWorkerMixers.add(mixer);
        anchor.userData.workerMixer = mixer;
        anchor.userData.workerWalkAction = action;
      }
    })
    .catch((err) => {
      console.warn(`[G-Model] Worker GLB failed (${url}):`, err);
      const fallback = createSimpleWorker({ color: fallbackColor });
      if (fallback?.root) anchor.add(fallback.root);
    });
}

function attachGlbAssetByHeightAlternatesOrFallback(anchor, assetPaths, fallbackFactory, {
  targetHeight = 10,
  yOffset = 0,
  centerXZ = false,
  onLoaded = null,
} = {}) {
  const paths = Array.isArray(assetPaths) ? assetPaths.filter(Boolean) : [];
  const tryLoadAt = (idx) => {
    if (idx >= paths.length) {
      const fallback = fallbackFactory?.();
      if (fallback?.group) anchor.add(fallback.group);
      return;
    }
    const url = absoluteAssetUrl(paths[idx]);
    if (!url) {
      tryLoadAt(idx + 1);
      return;
    }
    let cachedPromise = frontExteriorScene.vehicleAssetCache.get(url);
    if (!cachedPromise) {
      cachedPromise = new Promise((resolve, reject) => {
        loader.load(
          url,
          (gltf) => resolve(gltf.scene || gltf.scenes?.[0] || new THREE.Group()),
          undefined,
          (error) => reject(error),
        );
      });
      frontExteriorScene.vehicleAssetCache.set(url, cachedPromise);
    }
    cachedPromise
      .then((baseScene) => {
        const root = baseScene.clone(true);
        root.traverse((node) => {
          if (!node.isMesh) return;
          node.castShadow = false;
          node.receiveShadow = false;
          node.frustumCulled = true;
        });
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const h = Math.max(box.getSize(new THREE.Vector3()).y, 1e-6);
      root.scale.setScalar(targetHeight / h);
      root.updateMatrixWorld(true);
      const boxScaled = new THREE.Box3().setFromObject(root);
      if (centerXZ && !boxScaled.isEmpty()) {
        const center = boxScaled.getCenter(new THREE.Vector3());
        root.position.x = -center.x;
        root.position.z = -center.z;
        root.updateMatrixWorld(true);
        boxScaled.setFromObject(root);
      }
      root.position.y = yOffset - boxScaled.min.y;
      if (typeof onLoaded === "function") onLoaded(root);
      anchor.add(root);
    })
    .catch(() => tryLoadAt(idx + 1));
  };
  tryLoadAt(0);
}

function attachFbxAssetOrFallback(anchor, assetPath, fallbackFactory, {
  targetHeight = 5.2,
  yOffset = 0,
  onLoaded = null,
} = {}) {
  const url = absoluteAssetUrl(assetPath);
  if (!url) {
    const fallback = fallbackFactory?.();
    if (fallback?.group) anchor.add(fallback.group);
    return;
  }
  let cachedPromise = frontExteriorScene.fbxAssetCache.get(url);
  if (!cachedPromise) {
    cachedPromise = new Promise((resolve, reject) => {
      fbxLoader.load(
        url,
        (obj) => resolve(obj),
        undefined,
        (error) => reject(error),
      );
    });
    frontExteriorScene.fbxAssetCache.set(url, cachedPromise);
  }
  cachedPromise
    .then((baseObj) => {
      const root = baseObj.clone(true);
      root.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = false;
        node.receiveShadow = false;
        node.frustumCulled = true;
      });
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const h = Math.max(size.y, 1e-6);
      const scale = targetHeight / h;
      root.scale.setScalar(scale);
      root.updateMatrixWorld(true);
      const boxScaled = new THREE.Box3().setFromObject(root);
      root.position.y = yOffset - boxScaled.min.y;
      if (typeof onLoaded === "function") onLoaded(root);
      anchor.add(root);
    })
    .catch(() => {
      const fallback = fallbackFactory?.();
      if (fallback?.group) anchor.add(fallback.group);
    });
}

function attachObjAssetOrFallback(anchor, assetPath, fallbackFactory, {
  targetHeight = 1.2,
  yOffset = 0,
} = {}) {
  const url = absoluteAssetUrl(assetPath);
  if (!url) {
    const fallback = fallbackFactory?.();
    if (fallback?.group) anchor.add(fallback.group);
    return;
  }
  let cachedPromise = frontExteriorScene.objAssetCache.get(url);
  if (!cachedPromise) {
    cachedPromise = new Promise((resolve, reject) => {
      objLoader.load(url, (obj) => resolve(obj), undefined, (error) => reject(error));
    });
    frontExteriorScene.objAssetCache.set(url, cachedPromise);
  }
  cachedPromise
    .then((baseObj) => {
      const root = baseObj.clone(true);
      root.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = false;
        node.receiveShadow = false;
        node.frustumCulled = true;
        node.material = new THREE.MeshStandardMaterial({ color: 0x8d939b, roughness: 0.8, metalness: 0.15 });
      });
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const h = Math.max(box.getSize(new THREE.Vector3()).y, 1e-6);
      root.scale.setScalar(targetHeight / h);
      root.updateMatrixWorld(true);
      const boxScaled = new THREE.Box3().setFromObject(root);
      root.position.y = yOffset - boxScaled.min.y;
      anchor.add(root);
    })
    .catch(() => {
      const fallback = fallbackFactory?.();
      if (fallback?.group) anchor.add(fallback.group);
    });
}

function initSkyDome() {
  const skyAnchor = new THREE.Group();
  skyAnchor.name = "scene_sky_dome";
  skyAnchor.position.set(0, -8, 0);
  scene.add(skyAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    skyAnchor,
    ["/props/sky_dome_demo.glb"],
    null,
    {
      targetHeight: 320,
      yOffset: 0,
      centerXZ: true,
      onLoaded: (root) => {
        root.traverse((node) => {
          if (!node.isMesh) return;
          node.renderOrder = -1000;
          node.frustumCulled = false;
          if (node.material) {
            const materials = Array.isArray(node.material) ? node.material : [node.material];
            materials.forEach((mat) => {
              mat.side = THREE.BackSide;
              mat.depthWrite = false;
              mat.fog = false;
            });
          }
        });
      },
    },
  );
}

/**
 * One-hand drill / ladder hazard helpers.
 * These support the exterior "ladderDrillWorker" scripted actor: a worker standing on a
 * ladder, operating a drill against the wall with only the right hand.
 */

/** Find the first bone under `root` whose lowercase name contains every string in `patterns`. */
function findBoneByNames(root, patterns) {
  let found = null;
  root.traverse((node) => {
    if (found || !node.isBone) return;
    const name = (node.name || "").toLowerCase();
    if (patterns.every((pattern) => name.includes(pattern))) found = node;
  });
  return found;
}

/**
 * Attach the drill anchor to the worker's right-hand bone when one is found (true skeletal
 * attachment), otherwise leave it parented to the pre-positioned fallback group near the hand.
 * Returns true if the drill is bone-attached.
 */
function attachDrillToRightHand(drillAnchor, handBone) {
  if (!handBone || !drillAnchor) return false;
  // Bone-space attachment is left as a fallback-group attach (drillAnchor stays under the
  // worker rig at a hand-tuned offset) because the worker GLB's hand bone has its own scale/
  // pivot baked from the skinned mesh; reparenting directly into it would require re-tuning the
  // drill offset per worker model. Recording the bone keeps updateOneHandDrillAnimation able to
  // read live hand orientation without disturbing the already-tuned visual placement.
  drillAnchor.userData.rightHandBone = handBone;
  return false;
}

/** Small spinning bit + localized dust puff + a faint contact mark, all parented to the drill tip. */
function createDrillWallContactEffect(drillAnchor) {
  const effect = new THREE.Group();
  effect.name = "drillWallContactEffect";
  drillAnchor.add(effect);

  const bit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 0.09, 6),
    new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.4, metalness: 0.6 }),
  );
  bit.rotation.x = Math.PI / 2;
  bit.position.set(0, 0, 0.07);
  effect.add(bit);

  const mark = new THREE.Mesh(
    new THREE.CircleGeometry(0.025, 10),
    new THREE.MeshBasicMaterial({ color: 0x2a2a2a, transparent: true, opacity: 0 }),
  );
  mark.position.set(0, 0, 0.115);
  effect.add(mark);

  const dustCount = 10;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dustMaterial = new THREE.PointsMaterial({
    color: 0xc9b896,
    size: 0.012,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const dust = new THREE.Points(dustGeometry, dustMaterial);
  effect.add(dust);

  effect.userData = {
    bit,
    mark,
    dust,
    dustSeeds: Array.from({ length: dustCount }, () => Math.random() * Math.PI * 2),
  };
  return effect;
}

/** Per-frame pose for the bit spin + contact dust/mark, called once per scripted drilling actor. */
function updateOneHandDrillAnimation(actor, cycle, delta) {
  const effect = actor?.contactEffect;
  if (!effect) return;
  const { bit, mark, dust, dustSeeds } = effect.userData;
  if (bit) bit.rotation.z += delta * 38;
  if (mark?.material) {
    mark.material.opacity = 0.18 + Math.abs(Math.sin(cycle * 3.1)) * 0.1;
  }
  if (dust?.geometry) {
    const positions = dust.geometry.attributes.position.array;
    for (let i = 0; i < dustSeeds.length; i += 1) {
      const seed = dustSeeds[i] + cycle * 1.6;
      const spread = 0.05 + (i % 3) * 0.015;
      positions[i * 3] = Math.cos(seed) * spread;
      positions[i * 3 + 1] = Math.sin(seed * 1.3) * spread * 0.6;
      positions[i * 3 + 2] = 0.1 + Math.sin(seed * 0.7) * 0.02;
    }
    dust.geometry.attributes.position.needsUpdate = true;
    dust.material.opacity = 0.22 + Math.abs(Math.sin(cycle * 2.2)) * 0.18;
  }
}

const LADDER_DRILL_HAZARD_ZONE_ID = "gmodel-exterior-ladder-drill-v1";
const LADDER_DRILL_HAZARD_ZONE_NAME = "Exterior - Unsafe Ladder Drilling";

/**
 * Registers the one-hand-drilling-on-ladder hazard against `ladderAnchor` and seeds the
 * "Unsafe ladder drilling" viewpoint from its world position. Called once after the ladder,
 * worker, and drill have been attached in buildFrontExteriorScene.
 */
function setupOneHandDrillLadderAnimation(scene, ladderAnchor) {
  if (!ladderAnchor) return;
  ladderAnchor.updateMatrixWorld(true);
  const markerPos = ladderAnchor.getWorldPosition(new THREE.Vector3());
  markerPos.y += 1.35;
  registerExteriorHazardCandidate(ladderAnchor, {
    manifestId: "exterior-ladder-drill",
    subtype: "one_hand_drilling_on_ladder",
    category: "ladders",
    title: "Worker drilling from ladder without stable support",
    listLabel: "Ladder drilling setup",
    listMarkerWorldPos: markerPos,
    steps: [
      "Stop drilling and have the worker secure both hands or climb down first.",
      "Reposition for the task: a properly secured ladder, scaffold, or lift for overhead drilling.",
      "Keep one hand on the ladder for three-point contact, or use a tool belt/harness so drilling does not require an unsupported free hand.",
      "Resume work only once the worker has stable footing and ladder contact restored.",
    ],
  });

  const worldPos = ladderAnchor.getWorldPosition(new THREE.Vector3());
  const target = roomTagManualTargets["exterior-ladder-drilling"];
  if (target && !target.isSet) {
    target.x = worldPos.x + 3.2;
    target.y = worldPos.y + 2.4;
    target.z = worldPos.z + 3.2;
    target.isSet = true;
  }
}

function registerSurveyTripodVehicleHazard(teamAnchor, vanObject) {
  if (!teamAnchor) return;
  const anchor = new THREE.Group();
  anchor.name = "survey_tripod_vehicle_hazard";
  teamAnchor.add(anchor);
  anchor.position.set(0.8, 0, 0.35);
  const markerPos = new THREE.Vector3();
  teamAnchor.updateMatrixWorld(true);
  anchor.getWorldPosition(markerPos);
  markerPos.y += 1.35;
  registerExteriorHazardCandidate(anchor, {
    manifestId: "exterior-tripod-vehicle",
    subtype: "vehicle_backing_near_tripod",
    category: "struck-by",
    title: "Survey tripod in path of reversing site vehicle",
    listLabel: "Tripod / reversing vehicle zone",
    listMarkerWorldPos: markerPos,
    steps: [
      "Stop vehicle movement and keep the survey crew out of the reversing path.",
      "Barricade the tripod work zone and assign a spotter before any vehicle backs up.",
      "Move the survey setup to a protected area away from vehicle travel routes.",
      "Resume vehicle movement only after the route is clear and the spotter gives an all-clear.",
    ],
  });
  if (vanObject) {
    vanObject.userData.hazardLogic = {
      ...(vanObject.userData.hazardLogic || {}),
      subtype: "vehicle_backing_near_tripod",
      category: "struck-by",
      label: "Reversing vehicle near survey tripod",
    };
  }
}

/** Raycast click against the ladder/worker/drill hazard root and open its briefing if hit. */
function tryOpenLadderDrillHazardFromClick(event) {
  if (MAIN_HALL_ONLY_MODE) return false;
  const ladderActor = frontExteriorScene.scriptedActors.find((actor) => actor?.type === "ladderDrillWorker");
  if (!ladderActor?.ladder) return false;
  interactionRaycaster.setFromCamera(getMouseNdc(event), camera);
  const hits = interactionRaycaster.intersectObject(ladderActor.ladder, true);
  for (const hit of hits) {
    const target = findHazardBriefingTargetObject(hit.object);
    if (target && openRegisteredHazardForObject(target)) return true;
  }
  return false;
}

function buildFrontExteriorScene(modelBox) {
  disposeFrontExteriorScene();
  if (!modelBox) return;

  const size = modelBox.getSize(new THREE.Vector3());
  const floorY = Math.max(levelOneY, ground.position.y) + 0.01;
  const roadWidth = THREE.MathUtils.clamp(Math.max(size.x, size.z) * 0.08, 5.2, 7.8);
  const roadHalf = roadWidth * 0.5;
  const siteS = EXTERIOR_SITE_STRIP_GEOMETRY_SCALE;
  // Setback between building and road ring (green / white site bands); scaled together.
  const baseStripPad = 0.24;
  const roadOffset = roadHalf + baseStripPad * siteS;
  const xMin = modelBox.min.x - roadOffset;
  const xMax = modelBox.max.x + roadOffset;
  const zMin = modelBox.min.z - roadOffset;
  const zMax = modelBox.max.z + roadOffset;

  const root = new THREE.Group();
  root.name = "front-exterior-scene";
  scene.add(root);
  frontExteriorScene.root = root;

  // Roads + perimeter cars + street lamps stay at original layout Z; site strip follows EXTERIOR_SCENE_SHIFT_M.
  const roadTrafficRoot = new THREE.Group();
  roadTrafficRoot.name = "front-exterior-road-traffic";
  root.add(roadTrafficRoot);
  const siteShiftedRoot = new THREE.Group();
  siteShiftedRoot.name = "front-exterior-site-shifted";
  siteShiftedRoot.position.z = EXTERIOR_SCENE_SHIFT_M;
  root.add(siteShiftedRoot);
  const plantShiftedRoot = new THREE.Group();
  plantShiftedRoot.name = "front-exterior-plant-shifted";
  plantShiftedRoot.position.z = EXTERIOR_PLANT_SHIFT_M;
  root.add(plantShiftedRoot);
  const craneShiftedRoot = new THREE.Group();
  craneShiftedRoot.name = "front-exterior-crane-shifted";
  craneShiftedRoot.position.z = EXTERIOR_CRANE_SHIFT_M;
  root.add(craneShiftedRoot);

  const roadMat = new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 0.96, metalness: 0.05 });
  const roadSegments = [
    { axis: "x", centerX: (xMin + xMax) * 0.5, centerZ: zMin, length: xMax - xMin, min: xMin + 1.4, max: xMax - 1.4, laneShift: roadWidth * 0.2, yawForward: -Math.PI / 2, yawBackward: Math.PI / 2 },
    { axis: "x", centerX: (xMin + xMax) * 0.5, centerZ: zMax, length: xMax - xMin, min: xMin + 1.4, max: xMax - 1.4, laneShift: -roadWidth * 0.2, yawForward: -Math.PI / 2, yawBackward: Math.PI / 2 },
    { axis: "z", centerX: xMin, centerZ: (zMin + zMax) * 0.5, length: zMax - zMin, min: zMin + 1.4, max: zMax - 1.4, laneShift: -roadWidth * 0.2, yawForward: Math.PI, yawBackward: 0 },
    { axis: "z", centerX: xMax, centerZ: (zMin + zMax) * 0.5, length: zMax - zMin, min: zMin + 1.4, max: zMax - 1.4, laneShift: roadWidth * 0.2, yawForward: Math.PI, yawBackward: 0 },
  ];

  for (const seg of roadSegments) {
    const slab = new THREE.Mesh(
      new THREE.PlaneGeometry(seg.axis === "x" ? seg.length : roadWidth, seg.axis === "x" ? roadWidth : seg.length),
      roadMat,
    );
    slab.rotation.x = -Math.PI / 2;
    slab.position.set(seg.centerX, floorY + 0.002, seg.centerZ);
    roadTrafficRoot.add(slab);

    for (const edge of [-roadWidth * 0.46, roadWidth * 0.46]) {
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(seg.axis === "x" ? seg.length : 0.12, seg.axis === "x" ? 0.12 : seg.length),
        new THREE.MeshBasicMaterial({ color: 0xfafafa, transparent: true, opacity: 0.84 }),
      );
      line.rotation.x = -Math.PI / 2;
      if (seg.axis === "x") line.position.set(seg.centerX, floorY + 0.008, seg.centerZ + edge);
      else line.position.set(seg.centerX + edge, floorY + 0.008, seg.centerZ);
      roadTrafficRoot.add(line);
    }
    const dashCount = Math.max(8, Math.floor(seg.length / 2.8));
    for (let i = 0; i < dashCount; i += 1) {
      const dash = new THREE.Mesh(
        new THREE.PlaneGeometry(seg.axis === "x" ? 1.25 : 0.1, seg.axis === "x" ? 0.1 : 1.25),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      dash.rotation.x = -Math.PI / 2;
      const t = i / Math.max(1, dashCount - 1);
      if (seg.axis === "x") dash.position.set(THREE.MathUtils.lerp(seg.min, seg.max, t), floorY + 0.01, seg.centerZ);
      else dash.position.set(seg.centerX, floorY + 0.01, THREE.MathUtils.lerp(seg.min, seg.max, t));
      roadTrafficRoot.add(dash);
    }
  }

  // Back-side site strip only (green by the wall, white toward the road) — not on gray perimeter roads.
  const greenStripWidth = Math.max(0.15, roadOffset - roadHalf);
  const backRoadInnerZ = zMax - roadHalf;
  const backStripZMin = modelBox.max.z + 0.03;
  const backStripZMax = Math.max(backStripZMin + greenStripWidth * 0.08, backRoadInnerZ - 0.05);
  const backMidZ = THREE.MathUtils.lerp(backStripZMin, backStripZMax, 0.5);
  const backGreenZLo = backStripZMin;
  const backGreenZHi = backMidZ;
  const backWhiteZLo = backMidZ;
  const backWhiteZHi = backStripZMax;

  const backMoverXMin = xMin + 1.6;
  const backMoverXMax = xMax - 1.6;

  // Cars only on gray perimeter roads (moving traffic). Construction fleet is static on green strip below.
  const carMoversSpec = [
    { asset: "/props/cartoon_car.glb", segment: 0, speed: 3.2, dir: 1, targetLen: 2.8, fallback: () => createSimpleVehicle({ color: 0x2563eb, bodySize: [2.2, 0.76, 1.1], cabSize: [0.85, 0.6, 0.98] }) },
    { asset: "/props/cartoon_car.glb", segment: 1, speed: 2.9, dir: -1, targetLen: 2.8, fallback: () => createSimpleVehicle({ color: 0xdc2626, bodySize: [2.2, 0.76, 1.1], cabSize: [0.85, 0.6, 0.98] }) },
    { asset: "/props/cartoon_car.glb", segment: 2, speed: 3.0, dir: 1, targetLen: 2.8, fallback: () => createSimpleVehicle({ color: 0x15803d, bodySize: [2.2, 0.76, 1.1], cabSize: [0.85, 0.6, 0.98] }) },
    { asset: "/props/cartoon_car.glb", segment: 3, speed: 2.85, dir: -1, targetLen: 2.8, fallback: () => createSimpleVehicle({ color: 0x7c3aed, bodySize: [2.2, 0.76, 1.1], cabSize: [0.85, 0.6, 0.98] }) },
  ];
  for (const spec of carMoversSpec) {
    const seg = roadSegments[spec.segment];
    const anchor = new THREE.Group();
    if (seg.axis === "x") {
      anchor.position.set(spec.dir > 0 ? seg.min : seg.max, floorY, seg.centerZ + seg.laneShift);
    } else {
      anchor.position.set(seg.centerX + seg.laneShift, floorY, spec.dir > 0 ? seg.min : seg.max);
    }
    roadTrafficRoot.add(anchor);
    attachVehicleAssetOrFallback(anchor, spec.asset, spec.fallback, { targetLength: spec.targetLen, yOffset: 0 });
    frontExteriorScene.movers.push({
      object: anchor,
      axis: seg.axis,
      min: seg.min,
      max: seg.max,
      speed: spec.speed,
      dir: spec.dir,
      yawForward: seg.yawForward + Math.PI,
      yawBackward: seg.yawBackward + Math.PI,
    });
  }

  // Scaffold placement along back setback (mid strip; building back face = modelBox.max.z).
  const backCenterZ = THREE.MathUtils.lerp(backStripZMin, backStripZMax, 0.52);

  // Keep only 2 scaffoldings (reduced) on opposite building side faces.
  // Prefer extracted realistic GLB (from zip) if available; fallback to FBX, then procedural scaffold.
  const glbScaffoldPath = "/props/realistic_metal_scaffolding.glb";
  const fbxScaffoldPath = "/props/Metal Scaffolding.fbx";
  const scaffoldTargetH = THREE.MathUtils.clamp(size.y * 1.08, 4.6, 9.2);
  // Keep scaffolding tight to the building faces.
  // "Just touching" the wall: very small clearance from the building AABB.
  const scaffoldSideOffset = THREE.MathUtils.clamp(0.08 * siteS, 0.02, 0.14);
  // Slide scaffolding along side faces toward the balcony/front (smaller Z).
  const scaffoldTowardBalcony = THREE.MathUtils.clamp(size.z * 0.28, 1.2, 4.2);
  const scaffoldBaseZ = backCenterZ - scaffoldTowardBalcony;
  const scaffFbxAnchors = [
    { x: modelBox.max.x + scaffoldSideOffset, z: scaffoldBaseZ - 0.6, rotY: Math.PI / 2 },  // +X face (original)
    { x: modelBox.min.x - scaffoldSideOffset + 39 * 0.3048, z: scaffoldBaseZ + 0.6 - 10 * 0.3048, rotY: -Math.PI / 2 }, // -X face moved net +39 ft on X and -10 ft on Z
  ];
  scaffFbxAnchors.forEach((s, index) => {
    const anchor = new THREE.Group();
    anchor.position.set(s.x, floorY, s.z);
    anchor.rotation.y = s.rotY;
    siteShiftedRoot.add(anchor);
    registerExteriorHazardCandidate(anchor, {
      subtype: "scaffold",
      manifestId: "exterior-scaffold-platform",
      category: "scaffolding",
      title: `Scaffold hazard on exterior face ${index + 1}`,
      listLabel: `Exterior scaffold ${index + 1}`,
    });
    attachVehicleAssetOrFallback(
      anchor,
      glbScaffoldPath,
      () => {
        attachFbxAssetOrFallback(
          anchor,
          fbxScaffoldPath,
          () => createScaffoldingFallback({ width: 2.8, height: scaffoldTargetH, depth: 1.2 }),
          { targetHeight: scaffoldTargetH, yOffset: 0 },
        );
        return null;
      },
      { targetLength: scaffoldTargetH, yOffset: 0 },
    );
  });

  const ladderAnchor = new THREE.Group();
  ladderAnchor.position.set(
    modelBox.max.x - 15.52956,
    floorY,
    THREE.MathUtils.clamp(modelCenter.z + size.z * 0.16 + 3.048, zMin + 1.6, zMax - 1.6),
  );
  ladderAnchor.rotation.order = "YXZ";
  ladderAnchor.rotation.y = Math.PI / 2;
  ladderAnchor.rotation.x = THREE.MathUtils.degToRad(-15);
  ladderAnchor.rotation.z = 0;
  siteShiftedRoot.add(ladderAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    ladderAnchor,
    ["/props/ladder.glb"],
    () => createLadderFallback({ height: 2.8, width: 0.44 }),
    { targetHeight: 3.5, yOffset: 0 },
  );
  const ladderWorkerAnchor = new THREE.Group();
  ladderWorkerAnchor.position.set(0, 2.722, 0.08);
  ladderWorkerAnchor.rotation.order = "YXZ";
  ladderWorkerAnchor.rotation.y = THREE.MathUtils.degToRad(180);
  ladderWorkerAnchor.rotation.z = THREE.MathUtils.degToRad(6);
  ladderAnchor.add(ladderWorkerAnchor);
  const ladderDrillAnchor = new THREE.Group();
  ladderDrillAnchor.position.set(-0.28, 1.22, 0.14);
  ladderDrillAnchor.rotation.order = "YXZ";
  ladderDrillAnchor.rotation.y = THREE.MathUtils.degToRad(360);
  ladderDrillAnchor.rotation.x = THREE.MathUtils.degToRad(-10);
  ladderDrillAnchor.rotation.z = THREE.MathUtils.degToRad(18);
  let ladderWorkerBones = null;
  attachRoomWorkerGlb(ladderWorkerAnchor, "/props/construction_worker_in_training.glb", {
    targetHeight: 1.72,
    yOffset: 0,
    playAnimation: false,
    onLoaded: ({ root }) => {
      ladderWorkerBones = {
        upperArmR: findBoneByNames(root, ["right", "arm"]) || findBoneByNames(root, ["r", "upperarm"]) || findBoneByNames(root, ["upperarm", "r"]),
        forearmR: findBoneByNames(root, ["right", "forearm"]) || findBoneByNames(root, ["right", "lowerarm"]) || findBoneByNames(root, ["forearm", "r"]),
        handR: findBoneByNames(root, ["right", "hand"]) || findBoneByNames(root, ["hand", "r"]),
        upperArmL: findBoneByNames(root, ["left", "arm"]) || findBoneByNames(root, ["l", "upperarm"]) || findBoneByNames(root, ["upperarm", "l"]),
        forearmL: findBoneByNames(root, ["left", "forearm"]) || findBoneByNames(root, ["left", "lowerarm"]) || findBoneByNames(root, ["forearm", "l"]),
        handL: findBoneByNames(root, ["left", "hand"]) || findBoneByNames(root, ["hand", "l"]),
      };
      ladderWorkerAnchor.add(ladderDrillAnchor);
      ladderDrillAnchor.position.set(0.34, 1.18, -0.02);
      ladderDrillAnchor.rotation.order = "YXZ";
      ladderDrillAnchor.rotation.y = THREE.MathUtils.degToRad(132);
      ladderDrillAnchor.rotation.x = THREE.MathUtils.degToRad(84);
      ladderDrillAnchor.rotation.z = THREE.MathUtils.degToRad(2);
      ladderDrillAnchor.userData.basePose = {
        x: ladderDrillAnchor.position.x,
        y: ladderDrillAnchor.position.y,
        z: ladderDrillAnchor.position.z,
        rx: ladderDrillAnchor.rotation.x,
        ry: ladderDrillAnchor.rotation.y,
        rz: ladderDrillAnchor.rotation.z,
      };
      attachDrillToRightHand(ladderDrillAnchor, ladderWorkerBones.handR);
    },
  });
  attachGlbAssetByHeightAlternatesOrFallback(
    ladderDrillAnchor,
    ["/props/realistic_drill_machine_-_high-quality_3d_model.glb"],
    () => createSimpleTool({ color: 0x16a34a, size: [0.22, 0.12, 0.34] }),
    { targetHeight: 0.4, yOffset: 0 },
  );
  const ladderDrillContactEffect = createDrillWallContactEffect(ladderDrillAnchor);
  frontExteriorScene.scriptedActors.push({
    type: "ladderDrillWorker",
    ladder: ladderAnchor,
    worker: ladderWorkerAnchor,
    drill: ladderDrillAnchor,
    contactEffect: ladderDrillContactEffect,
    baseWorkerX: ladderWorkerAnchor.position.x,
    baseWorkerY: ladderWorkerAnchor.position.y,
    baseWorkerRotX: ladderWorkerAnchor.rotation.x,
    baseWorkerRotZ: ladderWorkerAnchor.rotation.z,
    baseDrillX: ladderDrillAnchor.position.x,
    baseDrillY: ladderDrillAnchor.position.y,
    baseDrillZ: ladderDrillAnchor.position.z,
    baseDrillRotX: ladderDrillAnchor.rotation.x,
    baseDrillRotY: ladderDrillAnchor.rotation.y,
    baseDrillRotZ: ladderDrillAnchor.rotation.z,
    getBones: () => ladderWorkerBones,
  });
  setupOneHandDrillLadderAnimation(siteShiftedRoot, ladderAnchor);

  // Back-side work props (2 brick piles + fire safety + available construction assets).
  const backBrickMat = new THREE.MeshStandardMaterial({ color: 0xa3472f, roughness: 0.92, metalness: 0.02 });
  const makeBrickPile = (baseX, baseZ) => {
    const pileRoot = new THREE.Group();
    pileRoot.position.set(baseX, floorY, baseZ);
    siteShiftedRoot.add(pileRoot);
    for (let r = 0; r < 10; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        for (let h = 0; h < 12; h += 1) {
          const brick = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), backBrickMat);
          brick.position.set(c * 0.26, 0.04 + h * 0.085, r * 0.14);
          pileRoot.add(brick);
        }
      }
    }
    return pileRoot;
  };
  const zBrickGreen = THREE.MathUtils.lerp(backGreenZLo, backGreenZHi, 0.52);
  const brickPileA = makeBrickPile(modelBox.min.x + 1.2 + 3 * 0.3048, zBrickGreen + 7.5 * 0.3048);
  const brickPileB = makeBrickPile(modelBox.max.x - 2.4, THREE.MathUtils.lerp(backGreenZLo, backGreenZHi, 0.38));
  registerExteriorHazardCandidate(brickPileA, {
    subtype: "rubble_cluster",
    category: "housekeeping",
    title: "Brick rubble and stacked debris on exterior strip",
    listLabel: "Brick pile / rubble cluster",
  });
  registerExteriorHazardCandidate(brickPileB, {
    subtype: "rubble_cluster",
    category: "housekeeping",
    title: "Brick rubble and stacked debris on exterior strip",
    listLabel: "Brick pile / rubble cluster",
  });

  const fireBucketAnchor = new THREE.Group();
  fireBucketAnchor.position.set(
    modelCenter.x - size.x * 0.12 - 10 * 0.3048,
    floorY,
    THREE.MathUtils.lerp(backGreenZLo, backGreenZHi, 0.45) + 2 * 0.3048,
  );
  siteShiftedRoot.add(fireBucketAnchor);
  attachFbxAssetOrFallback(
    fireBucketAnchor,
    "/props/fire-sand-bucket-from-safety-item/source/fire bucket.fbx",
    () => createSimpleVehicle({ color: 0xef4444, bodySize: [0.55, 0.45, 0.55], cabSize: [0.2, 0.16, 0.2], wheelRadius: 0.001, wheelWidth: 0.001 }),
    {
      targetHeight: 1.5,
      yOffset: 0,
      onLoaded: (root) => {
        root.traverse((node) => {
          if (!node.isMesh) return;
          const nodeName = String(node.name || "").toLowerCase();
          if (nodeName.includes("fire")) return;
          const sourceMaterial = Array.isArray(node.material) ? node.material[0] : node.material;
          const redMaterial = new THREE.MeshStandardMaterial({
            color: 0xcf2e2e,
            roughness: sourceMaterial?.roughness ?? 0.55,
            metalness: sourceMaterial?.metalness ?? 0.15,
          });
          if (Array.isArray(node.material)) node.material = node.material.map(() => redMaterial.clone());
          else node.material = redMaterial;
        });
      },
    },
  );
  const paintBucketAnchor = new THREE.Group();
  paintBucketAnchor.position.set(
    modelCenter.x + size.x * 0.08,
    floorY,
    THREE.MathUtils.lerp(backGreenZLo, backGreenZHi, 0.5),
  );
  siteShiftedRoot.add(paintBucketAnchor);
  const paintBucketColors = [0xef4444, 0x2563eb, 0xf59e0b, 0x22c55e, 0xa855f7];
  paintBucketColors.forEach((color, idx) => {
    const bucket = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.1, 0.22, 18),
      new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.06 })
    );
    body.position.y = 0.11;
    bucket.add(body);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.115, 0.012, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.38, metalness: 0.58 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.205;
    bucket.add(rim);
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.006, 6, 18, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.34, metalness: 0.68 })
    );
    handle.rotation.z = Math.PI;
    handle.position.y = 0.18;
    bucket.add(handle);
    bucket.position.set((idx % 3) * 0.28, 0, Math.floor(idx / 3) * 0.24);
    paintBucketAnchor.add(bucket);
  });
  registerExteriorHazardCandidate(paintBucketAnchor, {
    subtype: "material_clutter",
    category: "material storage",
    title: "Stored paint buckets inside the exterior work path",
    listLabel: "Paint bucket storage clutter",
  });
  const sawAnchor = new THREE.Group();
  sawAnchor.position.set(
    modelCenter.x + size.x * 0.18,
    floorY,
    THREE.MathUtils.lerp(backGreenZLo, backGreenZHi, 0.42),
  );
  sawAnchor.rotation.y = 0.45;
  siteShiftedRoot.add(sawAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    sawAnchor,
    ["/props/old_shovel.glb"],
    () => createSimpleVehicle({ color: 0x8b5a2b, bodySize: [0.8, 0.12, 0.2], cabSize: [0.001, 0.001, 0.001], wheelRadius: 0.001, wheelWidth: 0.001 }),
    {
      targetHeight: 0.075,
      yOffset: 0,
      centerXZ: true,
      onLoaded: (root) => {
        root.rotation.z = THREE.MathUtils.degToRad(80);
        root.rotation.y = THREE.MathUtils.degToRad(15);
      },
    },
  );
  const conversationZoneZ = THREE.MathUtils.lerp(backGreenZLo, backGreenZHi, 0.46);
  const sawConversationXOffset = 2 * 0.3048;
  const talkWorkerA = new THREE.Group();
  talkWorkerA.position.set(
    THREE.MathUtils.clamp(sawAnchor.position.x - 1.15 + 0.70104 + sawConversationXOffset + 1.5 * 0.3048, modelBox.min.x + 0.9, modelBox.max.x - 0.9),
    floorY,
    conversationZoneZ,
  );
  talkWorkerA.rotation.y = THREE.MathUtils.degToRad(34);
  siteShiftedRoot.add(talkWorkerA);
  let talkWorkerABones = null;
  attachRoomWorkerGlb(talkWorkerA, "/props/construction_worker_in_high_visibility.glb", {
    targetHeight: 1.74,
    yOffset: 0,
    playAnimation: false,
    onLoaded: ({ root }) => {
      const findBone = (patterns) => {
        let found = null;
        root.traverse((node) => {
          if (found || !node.isBone) return;
          const name = (node.name || "").toLowerCase();
          if (patterns.every((pattern) => name.includes(pattern))) found = node;
        });
        return found;
      };
      talkWorkerABones = {
        head: findBone(["head"]),
        upperArmR: findBone(["right", "arm"]) || findBone(["upperarm", "r"]),
        forearmR: findBone(["right", "forearm"]) || findBone(["forearm", "r"]),
        handR: findBone(["right", "hand"]) || findBone(["hand", "r"]),
      };
    },
  });
  const talkWorkerB = new THREE.Group();
  talkWorkerB.position.set(
    THREE.MathUtils.clamp(sawAnchor.position.x + 0.95 + 0.70104 + sawConversationXOffset, modelBox.min.x + 0.9, modelBox.max.x - 0.9),
    floorY,
    conversationZoneZ + 0.12,
  );
  talkWorkerB.rotation.y = THREE.MathUtils.degToRad(-152);
  siteShiftedRoot.add(talkWorkerB);
  let talkWorkerBBones = null;
  attachRoomWorkerGlb(talkWorkerB, "/props/construction_worker_in_high-visibility_vest.glb", {
    targetHeight: 1.76,
    yOffset: 0,
    playAnimation: false,
    onLoaded: ({ root }) => {
      const findBone = (patterns) => {
        let found = null;
        root.traverse((node) => {
          if (found || !node.isBone) return;
          const name = (node.name || "").toLowerCase();
          if (patterns.every((pattern) => name.includes(pattern))) found = node;
        });
        return found;
      };
      talkWorkerBBones = {
        head: findBone(["head"]),
        upperArmL: findBone(["left", "arm"]) || findBone(["upperarm", "l"]),
        forearmL: findBone(["left", "forearm"]) || findBone(["forearm", "l"]),
        handL: findBone(["left", "hand"]) || findBone(["hand", "l"]),
      };
    },
  });
  frontExteriorScene.scriptedActors.push({
    type: "conversationPair",
    workerA: talkWorkerA,
    workerB: talkWorkerB,
    shovel: sawAnchor,
    baseAY: talkWorkerA.position.y,
    baseBY: talkWorkerB.position.y,
    baseARotY: talkWorkerA.rotation.y,
    baseBRotY: talkWorkerB.rotation.y,
    getBonesA: () => talkWorkerABones,
    getBonesB: () => talkWorkerBBones,
  });
  const shovelDistractionMarker = new THREE.Vector3(
    (talkWorkerA.position.x + talkWorkerB.position.x) * 0.5,
    floorY + 1.35,
    (talkWorkerA.position.z + talkWorkerB.position.z) * 0.5,
  );
  registerExteriorHazardCandidate(sawAnchor, {
    manifestId: "exterior-shovel-distraction",
    subtype: "distracted_workers_near_moving_equipment",
    category: "struck-by",
    title: "Workers talking while equipment moves nearby",
    listLabel: "Shovel / distracted crew hazard",
    listMarkerWorldPos: shovelDistractionMarker,
    steps: [
      "Stop the moving equipment and call a time-out before anyone steps into the swing path.",
      "Separate the conversation zone from the equipment travel route with barricades or spotters.",
      "Confirm the operator sees all workers and gets an all-clear before moving the shovel or loader again.",
      "Resume work only after the route is clear and everyone knows the equipment may move.",
    ],
  });
  frontExteriorScene.movers.push({
    object: sawAnchor,
    axis: "x",
    min: sawAnchor.position.x - 0.28,
    max: sawAnchor.position.x + 0.62,
    speed: 0.24,
    dir: 1,
    yawForward: sawAnchor.rotation.y,
    yawBackward: sawAnchor.rotation.y,
  });
  const wallAnchor = new THREE.Group();
  wallAnchor.position.set(
    modelCenter.x - size.x * 0.28,
    floorY,
    THREE.MathUtils.lerp(backGreenZLo, backGreenZHi, 0.48),
  );
  wallAnchor.rotation.y = -0.2;
  siteShiftedRoot.add(wallAnchor);
  attachObjAssetOrFallback(
    wallAnchor,
    "/props/damaged-wall/source/SM_Wall_Damaged_2x1_A.obj",
    () => createScaffoldingFallback({ width: 1.8, height: 1.6, depth: 0.3 }),
    { targetHeight: 1.8, yOffset: 0 },
  );
  registerExteriorHazardCandidate(wallAnchor, {
    subtype: "wall_damage",
    category: "structural",
    title: "Damaged exterior wall section",
    listLabel: "Damaged wall section",
  });
  const cementPalletAnchor = new THREE.Group();
  cementPalletAnchor.position.set(
    modelBox.min.x + 2.15,
    floorY,
    50 * 0.3048,
  );
  cementPalletAnchor.rotation.y = Math.PI * 0.08;
  siteShiftedRoot.add(cementPalletAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    cementPalletAnchor,
    ["/props/cement_bag_pallet.glb"],
    () => createSimpleVehicle({
      color: 0xbca37f,
      bodySize: [1.4, 0.6, 1.0],
      cabSize: [0.001, 0.001, 0.001],
      wheelRadius: 0.001,
      wheelWidth: 0.001,
    }),
    { targetHeight: 1.2, yOffset: 0 },
  );
  registerExteriorHazardCandidate(cementPalletAnchor, {
    subtype: "material_clutter",
    category: "material storage",
    title: "Cement pallet stored in the exterior work area",
    listLabel: "Cement pallet in work zone",
  });
  const craneOfficeAnchor = new THREE.Group();
  craneOfficeAnchor.position.set(
    modelBox.max.x + Math.max(1.6, roadOffset * 0.38) - 30 * 0.3048,
    floorY,
    THREE.MathUtils.clamp(modelCenter.z + size.z * 0.1, zMin + 2.1, zMax - 2.1),
  );
  plantShiftedRoot.add(craneOfficeAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    craneOfficeAnchor,
    ["/props/office_of_a_crane_operator.glb"],
    () => createSimpleVehicle({
      color: 0xd6d3d1,
      bodySize: [3.2, 2.25, 2.2],
      cabSize: [1.1, 0.82, 1.0],
      wheelRadius: 0.001,
      wheelWidth: 0.001,
    }),
    {
      targetHeight: 2.6,
      yOffset: 0,
      onLoaded: (root) => {
        root.rotation.y = THREE.MathUtils.degToRad(180);
        root.scale.multiplyScalar(1);
        removeContainerPosterMeshes(root);
        removeClosedContainerShutter(root);

        const containerWorkerAnchor = new THREE.Group();
        // Worker stands at the bench facing the saw and work surface.
        containerWorkerAnchor.position.set(-0.6096 + 1 * 0.3048, 0, -3.6032);
        containerWorkerAnchor.rotation.y = THREE.MathUtils.degToRad(270);
        root.add(containerWorkerAnchor);
        const sawSparkRoot = createSawSparkEffect();
        sawSparkRoot.position.set(0.2276, 1.3448, -0.6296);
        sawSparkRoot.rotation.y = THREE.MathUtils.degToRad(-86);
        sawSparkRoot.rotation.x = THREE.MathUtils.degToRad(-10);
        sawSparkRoot.rotation.z = THREE.MathUtils.degToRad(180);
        sawSparkRoot.userData.basePosition = sawSparkRoot.position.clone();
        sawSparkRoot.userData.baseRotationZ = sawSparkRoot.rotation.z;
        containerWorkerAnchor.add(sawSparkRoot);
        attachRoomWorkerGlb(containerWorkerAnchor, "/props/worker_chain_saw (1).glb", {
          targetHeight: 1.76,
          yOffset: 0.12,
          playAnimation: false,
          onLoaded: ({ mixer }) => {
            if (mixer) mixer.update(0);
          },
        });
        frontExteriorScene.scriptedActors.push({
          type: "containerSawWorker",
          worker: containerWorkerAnchor,
          sparks: sawSparkRoot,
          phase: Math.random() * Math.PI * 2,
        });
        registerExteriorHazardCandidate(containerWorkerAnchor, {
          subtype: "scattered_tools",
          category: "housekeeping",
          title: "Unsafe cutting tool work at container bench",
          listLabel: "Container saw work area",
        });
      },
    },
  );

  // Explicit site model placements so these assets are clearly visible on site.
  // Parked plant on WHITE band (road side of green — other side of green from the wall).
  const siteModelAnchors = [];
  for (const m of siteModelAnchors) {
    const anchor = new THREE.Group();
    anchor.position.set(
      THREE.MathUtils.clamp(m.x, modelBox.min.x + 1.1, modelBox.max.x - 1.1),
      floorY,
      THREE.MathUtils.clamp(m.z, backWhiteZLo + 0.02, backWhiteZHi - 0.02),
    );
    anchor.rotation.y = m.rotY;
    plantShiftedRoot.add(anchor);
    attachVehicleAssetOrFallback(anchor, m.asset, m.fallback, { targetLength: m.len, yOffset: 0 });
  }

  const pointingWorkerAnchor = new THREE.Group();
  pointingWorkerAnchor.position.set(
    THREE.MathUtils.clamp(modelCenter.x + size.x * 0.28, backMoverXMin, backMoverXMax),
    floorY,
    THREE.MathUtils.lerp(backWhiteZLo, backWhiteZHi, 0.54),
  );
  pointingWorkerAnchor.rotation.y = Math.PI / 2;
  plantShiftedRoot.add(pointingWorkerAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    pointingWorkerAnchor,
    ["/props/construction_worker_in_training.glb"],
    () => createSimpleWorker({ color: 0xf97316 }),
    { targetHeight: 1.75, yOffset: 0 },
  );
  frontExteriorScene.movers.push({
    object: pointingWorkerAnchor,
    axis: "x",
    min: THREE.MathUtils.clamp(pointingWorkerAnchor.position.x - 2.4, backMoverXMin, backMoverXMax),
    max: THREE.MathUtils.clamp(pointingWorkerAnchor.position.x + 2.4, backMoverXMin, backMoverXMax),
    speed: 0.6,
    dir: 1,
    yawForward: Math.PI / 2,
    yawBackward: -Math.PI / 2,
  });

  // Tower crane on back white band (road-adjacent half of setback).
  const craneAnchor = new THREE.Group();
  craneAnchor.position.set(
    THREE.MathUtils.clamp(modelCenter.x + size.x * 0.24, modelBox.min.x + 1.0, modelBox.max.x - 1.0),
    floorY,
    THREE.MathUtils.lerp(backWhiteZLo, backWhiteZHi, 0.58),
  );
  craneAnchor.rotation.y = Math.PI * 0.12;
  craneShiftedRoot.add(craneAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    craneAnchor,
    [
      "/props/tower_crane.glb",
      "/props/Tower_Crane.glb",
      "/props/tower crane.glb",
      "/props/Tower Crane.glb",
      "/props/crane.glb",
      "/props/Crane.glb",
      "/props/tower_crane.gltf",
    ],
    () => createCraneFallback({
      height: THREE.MathUtils.clamp(size.y * 1.7, 8.5, 14),
      boomLength: THREE.MathUtils.clamp(size.x * 0.65, 8, 14),
    }),
    { targetHeight: THREE.MathUtils.clamp(size.y * 1.8, 10, 20), yOffset: 0 },
  );
  frontExteriorScene.craneSwingTargets.push({
    object: craneAnchor,
    baseYaw: craneAnchor.rotation.y,
    amplitude: 0.32, // ~18 deg side-to-side swing
    speed: 0.55,
  });

  // JCB parked beside the crane, outside the building and visible from the front work area.
  const jcbAnchor = new THREE.Group();
  jcbAnchor.position.set(
    -75 * 0.3048,
    floorY,
    THREE.MathUtils.clamp(craneAnchor.position.z + 0.95, backWhiteZLo + 0.08, backWhiteZHi - 0.08),
  );
  jcbAnchor.rotation.y = -Math.PI * 0.38;
  plantShiftedRoot.add(jcbAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    jcbAnchor,
    ["/props/jcb_loader_2k.glb"],
    () => createSimpleVehicle({
      color: 0xeab308,
      bodySize: [3.6, 1.7, 1.9],
      cabSize: [1.15, 0.9, 1.05],
      wheelRadius: 0.36,
      wheelWidth: 0.22,
    }),
    { targetHeight: 2.75, yOffset: 0 },
  );

  const teamAnchor = new THREE.Group();
  teamAnchor.position.set(
    -20 * 0.3048,
    floorY,
    THREE.MathUtils.clamp(craneAnchor.position.z + 0.95, backWhiteZLo + 0.08, backWhiteZHi - 0.08),
  );
  teamAnchor.rotation.y = -Math.PI * 0.38 + Math.PI / 2;
  plantShiftedRoot.add(teamAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    teamAnchor,
    ["/props/team_geo_scantou.glb"],
    () => createSimpleVehicle({
      color: 0x94a3b8,
      bodySize: [3.2, 1.6, 1.8],
      cabSize: [1.05, 0.85, 0.95],
      wheelRadius: 0.28,
      wheelWidth: 0.18,
    }),
    {
      targetHeight: 3.6,
      yOffset: 0,
      onLoaded: (root) => {
        root.traverse((node) => {
          if (node.isSkinnedMesh) node.visible = false;
          const nodeName = String(node.name || "").toLowerCase();
          if (nodeName.includes("drone")) node.visible = false;
        });

        const embeddedPeople = [
          "Technicienne_120",
          "Typing_121",
          "Assembly-13_122",
        ];
        embeddedPeople.forEach((name) => {
          const node = root.getObjectByName(name);
          if (node) node.visible = false;
        });

        const van = root.getObjectByName("Mercedes Benz Sprinter-GEO_Scantout-V2018_754");
        if (van) {
          van.position.x += 20 * 0.3048;
          van.userData.baseX = van.position.x;
          van.userData.baseYaw = van.rotation.y;
          frontExteriorScene.movers.push({
            object: van,
            axis: "x",
            min: van.position.x - 3.2,
            max: van.position.x + 1.2,
            speed: 0.95,
            dir: -1,
            yawForward: van.rotation.y + Math.PI,
            yawBackward: van.rotation.y + Math.PI,
          });
        }

        const tripodNames = [
          "Trimble X7 Ready To MoveV2018_162",
          "Topo Tel-500_732",
        ];
        tripodNames.forEach((name) => {
          const tripod = root.getObjectByName(name);
          if (tripod) tripod.scale.multiplyScalar(1.5);
        });
        registerSurveyTripodVehicleHazard(teamAnchor, van || null);
      },
    },
  );
  const surveyorAnchor = new THREE.Group();
  surveyorAnchor.position.set(
    1.2 * 0.3048,
    0,
    -11.5 * 0.3048,
  );
  surveyorAnchor.rotation.y = Math.PI;
  teamAnchor.add(surveyorAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    surveyorAnchor,
    ["/props/construction_worker_in_surveyor.glb"],
    () => createSimpleWorker({ color: 0xf59e0b }),
    { targetHeight: 1.75, yOffset: 0 },
  );

  // Street lights at regular interval around all 4 roads.
  const makeStreetLight = (x, z) => {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 4.2, 12),
      new THREE.MeshStandardMaterial({ color: 0x61656c, roughness: 0.62, metalness: 0.42 }),
    );
    pole.position.set(x, floorY + 2.1, z);
    roadTrafficRoot.add(pole);
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.06, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x707780, roughness: 0.6, metalness: 0.4 }),
    );
    arm.position.set(x + 0.24, floorY + 4.1, z);
    roadTrafficRoot.add(arm);
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.12, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xfff3bf, emissive: 0x5f4a18, emissiveIntensity: 0.6, roughness: 0.35, metalness: 0.1 }),
    );
    lamp.position.set(x + 0.48, floorY + 4.05, z);
    roadTrafficRoot.add(lamp);
  };
  const spacing = 16; // ~50% fewer lights
  for (let x = xMin + 1; x <= xMax - 1; x += spacing) {
    makeStreetLight(x, zMin - roadHalf * 0.58);
    makeStreetLight(x, zMax + roadHalf * 0.58);
  }
  for (let z = zMin + 1; z <= zMax - 1; z += spacing) {
    makeStreetLight(xMin - roadHalf * 0.58, z);
    makeStreetLight(xMax + roadHalf * 0.58, z);
  }

  // Extra brick stack + sand + mixer: all on back GREEN band (same side as NPC props).
  const stackMat = new THREE.MeshStandardMaterial({ color: 0xa3472f, roughness: 0.92, metalness: 0.02 });
  const extraBricksZ = THREE.MathUtils.lerp(backGreenZLo, backGreenZHi, 0.62);
  for (let r = 0; r < 10; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      for (let h = 0; h < 12; h += 1) {
        const brick = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), stackMat);
        brick.position.set(
          modelCenter.x - size.x * 0.15 + c * 0.26,
          floorY + 0.04 + h * 0.085,
          extraBricksZ + r * 0.14,
        );
        siteShiftedRoot.add(brick);
      }
    }
  }
  const sandPile = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 0.55, 20),
    new THREE.MeshStandardMaterial({ color: 0xc8a86a, roughness: 0.96, metalness: 0.01 }),
  );
  sandPile.position.set(
    modelCenter.x + size.x * 0.12,
    floorY + 0.28,
    THREE.MathUtils.lerp(backGreenZLo, backGreenZHi, 0.28),
  );
  siteShiftedRoot.add(sandPile);
  // NPC workers — back green surface only.
  const greenWalkZ = THREE.MathUtils.lerp(backGreenZLo, backGreenZHi, 0.5);
  const workerAnchors = [
    { x: xMin + 3.8, z: greenWalkZ - 0.03, walk: true },
    { x: xMax - 3.6, z: greenWalkZ + 0.03, carry: true },
  ];
  workerAnchors.forEach((a, idx) => {
    const anchor = new THREE.Group();
    anchor.position.set(
      THREE.MathUtils.clamp(a.x, xMin + 1.1, xMax - 1.1),
      floorY,
      THREE.MathUtils.clamp(a.z, backGreenZLo + 0.03, backGreenZHi - 0.03),
    );
    siteShiftedRoot.add(anchor);
    if (a.walk) {
      attachExteriorWorkerGlb(anchor, { walk: true, fallbackColor: idx % 2 ? 0xf97316 : 0xfacc15 });
    } else {
      attachGlbAssetByHeightAlternatesOrFallback(
        anchor,
        ["/props/construction_worker_in_training.glb"],
        () => createSimpleWorker({ color: idx % 2 ? 0xf97316 : 0xfacc15 }),
        { targetHeight: 1.75, yOffset: 0 },
      );
    }
    if (a.carry) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.16, 0.16),
        new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85, metalness: 0.03 }),
      );
      box.position.set(0.18, 1.05, 0.2);
      anchor.add(box);
    }
    frontExteriorScene.workers.push({
      root: anchor,
      walk: !!a.walk,
      inspect: !!a.inspect,
      phase: Math.random() * Math.PI * 2,
      baseX: anchor.position.x,
      baseZ: anchor.position.z,
      amp: 0.55 + Math.random() * 0.35,
      speed: 0.5 + Math.random() * 0.35,
    });
  });
  if (!USE_WEB_LINK_TRAINING_SITE) {
    void registerExteriorWorkerPpeTraining(root);
  }

  // Fire/emergency beacon 20m in front of building (min-Z side).
  const alertPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 1.6, 10),
    new THREE.MeshStandardMaterial({ color: 0x505050, roughness: 0.7, metalness: 0.33 }),
  );
  alertPole.position.set(
    (xMin + xMax) * 0.5 + 1.4,
    floorY + 0.8,
    modelBox.min.z - 20,
  );
  siteShiftedRoot.add(alertPole);
  const alertBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.2, 16),
    new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0x330000, emissiveIntensity: 0.2, roughness: 0.35, metalness: 0.12 }),
  );
  alertBeacon.position.set(alertPole.position.x, floorY + 1.65, alertPole.position.z);
  siteShiftedRoot.add(alertBeacon);
  frontExteriorScene.beacon = alertBeacon;

  frontExteriorScene.built = true;
  if (isExteriorHazardUiActive() && detectHazardsBtn) detectHazardsBtn.disabled = false;
  updateDeferredBootPanelState();
}

function updateFrontExteriorScene(delta) {
  if (!frontExteriorScene.built || !frontExteriorScene.root) return;
  const t = clock.elapsedTime;
  for (const m of frontExteriorScene.movers) {
    if (!m?.object) continue;
    if (m.axis === "x") {
      m.object.position.x += m.speed * m.dir * delta;
      if (m.object.position.x > m.max) {
        m.object.position.x = m.max;
        m.dir = m.oneWay ? 0 : -1;
      } else if (m.object.position.x < m.min) {
        m.object.position.x = m.min;
        m.dir = m.oneWay ? 0 : 1;
      }
      if (m.dir !== 0) m.object.rotation.y = m.dir > 0 ? m.yawForward : m.yawBackward;
      if (m.spin) m.spin.rotation.x += delta * m.speed * 1.7;
    } else if (m.axis === "z") {
      m.object.position.z += m.speed * m.dir * delta;
      if (m.object.position.z > m.max) {
        m.object.position.z = m.max;
        m.dir = m.oneWay ? 0 : -1;
      } else if (m.object.position.z < m.min) {
        m.object.position.z = m.min;
        m.dir = m.oneWay ? 0 : 1;
      }
      if (m.dir !== 0) m.object.rotation.y = m.dir > 0 ? m.yawForward : m.yawBackward;
    }
  }
  for (const w of frontExteriorScene.workers) {
    if (!w?.root) continue;
    const cycle = t * w.speed + w.phase;
    if (w.walk) {
      w.root.position.x = w.baseX + Math.sin(cycle) * w.amp;
      w.root.rotation.y = Math.sin(cycle) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      const walkAction = w.root.userData?.workerWalkAction;
      if (walkAction) {
        walkAction.setEffectiveTimeScale(THREE.MathUtils.clamp(w.speed * 1.15, 0.55, 1.35));
      }
      if (w.legL) w.legL.rotation.x = Math.sin(cycle * 1.7) * 0.42;
      if (w.legR) w.legR.rotation.x = -Math.sin(cycle * 1.7) * 0.42;
      if (w.armL) w.armL.rotation.x = -Math.sin(cycle * 1.7) * 0.5;
      if (w.armR) w.armR.rotation.x = Math.sin(cycle * 1.7) * 0.5;
    } else if (w.inspect) {
      w.root.rotation.y = -0.9 + Math.sin(cycle * 0.8) * 0.22;
      if (w.armR) w.armR.rotation.x = -0.6 + Math.sin(cycle * 1.4) * 0.15;
      if (w.armL) w.armL.rotation.x = -0.2;
    } else {
      w.root.rotation.y = 0.9 + Math.sin(cycle * 0.8) * 0.12;
      if (w.armL) w.armL.rotation.x = -0.35 + Math.sin(cycle * 1.2) * 0.1;
      if (w.armR) w.armR.rotation.x = -0.2;
    }
  }
  for (const actor of frontExteriorScene.scriptedActors) {
    if (actor?.type !== "ladderDrillWorker" || !actor.worker || !actor.drill) continue;
    const cycle = t * 8.6;
    const bones = actor.getBones?.() || null;
    const drillBase = actor.drill.userData?.basePose || {
      x: actor.baseDrillX,
      y: actor.baseDrillY,
      z: actor.baseDrillZ,
      rx: actor.baseDrillRotX,
      ry: actor.baseDrillRotY,
      rz: actor.baseDrillRotZ,
    };
    actor.worker.position.x = actor.baseWorkerX;
    actor.worker.position.y = actor.baseWorkerY;
    actor.worker.rotation.x = actor.baseWorkerRotX + Math.sin(cycle * 0.55) * 0.01;
    actor.worker.rotation.z = actor.baseWorkerRotZ + Math.sin(cycle * 0.8) * 0.004;
    if (bones?.upperArmR) {
      bones.upperArmR.rotation.x = -0.66;
      bones.upperArmR.rotation.y = 0.62;
      bones.upperArmR.rotation.z = 0.1;
    }
    if (bones?.forearmR) {
      bones.forearmR.rotation.x = -1.42 + Math.sin(cycle * 2.4) * 0.01;
      bones.forearmR.rotation.y = 0.56;
      bones.forearmR.rotation.z = 0.54;
    }
    if (bones?.handR) {
      bones.handR.rotation.x = THREE.MathUtils.degToRad(-8) + Math.sin(cycle * 2.4) * 0.01;
      bones.handR.rotation.y = THREE.MathUtils.degToRad(72);
      bones.handR.rotation.z = THREE.MathUtils.degToRad(-4);
    }
    if (bones?.upperArmL) {
      bones.upperArmL.rotation.x = -0.42;
      bones.upperArmL.rotation.y = -0.18;
      bones.upperArmL.rotation.z = 0.12;
    }
    if (bones?.forearmL) {
      bones.forearmL.rotation.x = -0.2;
      bones.forearmL.rotation.z = 0.08;
    }
    if (bones?.handL) {
      bones.handL.rotation.x = -0.05;
    }
    actor.drill.position.x = drillBase.x + Math.sin(cycle * 2.4) * 0.006;
    actor.drill.position.y = drillBase.y + Math.abs(Math.sin(cycle * 2.8)) * 0.01;
    actor.drill.position.z = drillBase.z + Math.abs(Math.sin(cycle * 3.1)) * 0.04;
    actor.drill.rotation.x = drillBase.rx + Math.sin(cycle * 3.4) * 0.03;
    actor.drill.rotation.y = drillBase.ry;
    actor.drill.rotation.z = drillBase.rz + Math.sin(cycle * 3.4) * 0.015;
    updateOneHandDrillAnimation(actor, cycle, delta);
  }
  for (const actor of frontExteriorScene.scriptedActors) {
    if (actor?.type !== "conversationPair" || !actor.workerA || !actor.workerB) continue;
    const cycle = t * 1.8;
    const bonesA = actor.getBonesA?.() || null;
    const bonesB = actor.getBonesB?.() || null;
    actor.workerA.position.y = actor.baseAY + Math.sin(cycle) * 0.015;
    actor.workerB.position.y = actor.baseBY + Math.sin(cycle + 1.2) * 0.01;
    actor.workerA.rotation.y = actor.baseARotY + Math.sin(cycle * 0.6) * 0.04;
    actor.workerB.rotation.y = actor.baseBRotY + Math.sin(cycle * 0.6 + 0.5) * 0.035;
    if (bonesA?.head) {
      bonesA.head.rotation.y = 0.14 + Math.sin(cycle * 0.9) * 0.1;
      bonesA.head.rotation.x = Math.sin(cycle * 0.5) * 0.05;
    }
    if (bonesA?.upperArmR) {
      bonesA.upperArmR.rotation.x = -0.72 + Math.sin(cycle * 1.5) * 0.12;
      bonesA.upperArmR.rotation.z = -0.35;
    }
    if (bonesA?.forearmR) {
      bonesA.forearmR.rotation.x = -0.55 + Math.sin(cycle * 1.5) * 0.18;
      bonesA.forearmR.rotation.z = -0.12;
    }
    if (bonesA?.handR) {
      bonesA.handR.rotation.x = -0.15;
    }
    if (bonesB?.head) {
      bonesB.head.rotation.y = -0.18 + Math.sin(cycle * 0.8 + 0.8) * 0.09;
      bonesB.head.rotation.x = Math.sin(cycle * 0.4 + 0.4) * 0.04;
    }
    if (bonesB?.upperArmL) {
      bonesB.upperArmL.rotation.x = -0.32 + Math.sin(cycle * 1.2 + 0.7) * 0.08;
      bonesB.upperArmL.rotation.z = 0.16;
    }
    if (bonesB?.forearmL) {
      bonesB.forearmL.rotation.x = -0.28 + Math.sin(cycle * 1.2 + 0.7) * 0.1;
      bonesB.forearmL.rotation.z = 0.08;
    }
    if (bonesB?.handL) {
      bonesB.handL.rotation.x = -0.08;
    }
  }
  for (const actor of frontExteriorScene.scriptedActors) {
    if (actor?.type !== "containerSawWorker" || !actor.sparks) continue;
    const sparkEffect = actor.sparks.userData?.sparkEffect;
    if (!sparkEffect) continue;
    const cycle = t * 18 + (actor.phase || 0);
    const basePos = actor.sparks.userData?.basePosition || actor.sparks.position;
    const baseRotationZ = actor.sparks.userData?.baseRotationZ ?? actor.sparks.rotation.z;
    actor.sparks.visible = true;
    actor.sparks.position.x = basePos.x;
    actor.sparks.position.y = basePos.y + Math.abs(Math.sin(cycle * 0.32)) * 0.008;
    actor.sparks.position.z = basePos.z;
    actor.sparks.rotation.z = baseRotationZ + Math.sin(cycle * 0.16) * 0.045;
    if (sparkEffect.core) {
      const corePulse = 0.85 + Math.abs(Math.sin(cycle * 2.4)) * 0.45;
      sparkEffect.core.scale.set(corePulse, 0.8 + Math.abs(Math.sin(cycle * 3.1)) * 0.35, 1);
      sparkEffect.core.material.opacity = THREE.MathUtils.clamp(0.75 + Math.abs(Math.sin(cycle * 2.2)) * 0.22, 0.75, 0.98);
    }
    for (const streak of sparkEffect.streaks) {
      const pulse = 0.72 + Math.abs(Math.sin(cycle * 1.1 + streak.phase)) * 0.7;
      streak.mesh.scale.x = pulse * (1 + streak.phase * 0.06);
      streak.mesh.scale.y = 0.82 + Math.abs(Math.sin(cycle * 2 + streak.phase)) * 0.28;
      streak.mesh.position.x = streak.baseX + Math.abs(Math.sin(cycle * 2.1 + streak.phase)) * 0.028;
      streak.mesh.position.y = streak.baseY - Math.abs(Math.sin(cycle * 2.6 + streak.phase)) * 0.03;
      streak.mesh.position.z = streak.baseZ + Math.sin(cycle * 1.3 + streak.phase) * 0.004;
      streak.mesh.rotation.z = streak.baseRotZ - Math.abs(Math.sin(cycle * 1.5 + streak.phase)) * 0.08;
      streak.mesh.material.opacity = THREE.MathUtils.clamp(0.42 + pulse * 0.32, 0.42, 0.9);
    }
    if (sparkEffect.glow) {
      const glowPulse = 0.55 + Math.abs(Math.sin(cycle * 1.8)) * 0.55;
      sparkEffect.glow.scale.setScalar(glowPulse);
      sparkEffect.glow.material.opacity = THREE.MathUtils.clamp(0.22 + glowPulse * 0.28, 0.22, 0.7);
    }
  }
  if (frontExteriorScene.beacon?.material) {
    const pulse = 0.35 + (Math.sin(t * 6.5) * 0.5 + 0.5) * 1.1;
    frontExteriorScene.beacon.material.emissiveIntensity = pulse;
  }
  for (const crane of frontExteriorScene.craneSwingTargets) {
    if (!crane?.object) continue;
    crane.object.rotation.y = crane.baseYaw + Math.sin(t * crane.speed) * crane.amplitude;
  }
}
let ifcMetadata = null;
let ifcMetadataPromise = null;
let allIfcObjects = [];
let allIfcSpaces = [];
let ifcSemanticInventoryReady = false;
let ifcHydrationPromise = null;
let debugOverlayGroup = null;
let selectedRoomData = null;
let debugMode = true;
let collisionDebugMode = false;
let boundaryDetectMode = "hybrid";
let lastBoundaryProbePoint = null;
let pointPickMode = false;
const pickedBoundaryPoints = [];
const pickedPointMarkers = [];
let collisionDebugGroup = null;
let selectedBedroomHazard = null;
let selectedBedroomHazardHelper = null;
/** Resolved from repo JSON between loads (see fetchMainHallBoundaryLockConfig) */
let builtInMainHallLockRaw = null;
/** Resolved from repo JSON between loads (see fetchToiletBoundaryLockConfig) */
let builtInToiletLockRaw = null;
/** Resolved from repo JSON between loads (see fetchToiletRoomBoundaryLockConfig) */
let builtInToiletRoomLockRaw = null;
/** Resolved from repo JSON between loads (see fetchKitchenBoundaryLockConfig) */
let builtInKitchenLockRaw = null;
/** Initial boundary/tag selection — committed defaults (`public/config/viewer-defaults.json`). Undefined until fetch settles. */
let builtInViewerDefaultsRaw;
let viewerDefaultsHelpHint = "";
let repoViewerDefaultsApplied = false;
let pendingWorkingSessionState = null;
const roomTagManualTargets = {
  exterior: { label: "Exterior of building", x: 0, y: 0, z: 0, isSet: false },
  "level1-main-hall": { label: "Level 1 - main hall", x: 0, y: 0, z: 0, isSet: false },
  "level1-kitchen": { label: "Level 1 kitchen", x: 0, y: 0, z: 0, isSet: false },
  "level1-kitchen-locked": { label: LOCKED_KITCHEN_ZONE_NAME, x: 0, y: 0, z: 0, isSet: false },
  "level1-bedroom": { label: "Level 1 bedroom", x: 0, y: 0, z: 0, isSet: false },
  /** Jump uses the locked boundary zone when present (same as Detected room ★ entry). */
  "level1-bedroom1-locked": { label: LOCKED_TOILET_ZONE_ROOM_NAME, x: 0, y: 0, z: 0, isSet: false },
  "level1-toilet-locked": { label: LOCKED_TOILET_ROOM_ZONE_NAME, x: 0, y: 0, z: 0, isSet: false },
  "level1-toilet": { label: "Level 1 toilet", x: 0, y: 0, z: 0, isSet: false },
  /** Framed on the exterior ladder/worker/drill actor; seeded at runtime from the actor's world position. */
  "exterior-ladder-drilling": { label: "Unsafe ladder drilling", x: 0, y: 0, z: 0, isSet: false }
};

function loadSavedRoomTagTargets() {
  try {
    const raw = window.localStorage.getItem(ROOM_TAG_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    for (const key of Object.keys(roomTagManualTargets)) {
      const saved = parsed?.[key];
      if (!saved) continue;
      const x = Number(saved.x);
      const y = Number(saved.y);
      const z = Number(saved.z);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      roomTagManualTargets[key].x = x;
      roomTagManualTargets[key].y = y;
      roomTagManualTargets[key].z = z;
      roomTagManualTargets[key].isSet = !!saved.isSet;
    }
    /* Do not restore __activeTagId — initial tag comes from viewer-defaults.json so every device matches. */
  } catch (error) {
    console.warn("Failed to load saved room tag targets:", error);
  }
}

function saveRoomTagTargets() {
  try {
    const payload = {};
    for (const key of Object.keys(roomTagManualTargets)) {
      const entry = roomTagManualTargets[key];
      payload[key] = {
        x: entry.x,
        y: entry.y,
        z: entry.z,
        isSet: !!entry.isSet
      };
    }
    window.localStorage.setItem(ROOM_TAG_STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.warn("Failed to save room tag targets:", error);
  }
}

function loadSavedWorkingSessionState() {
  try {
    const raw = window.localStorage.getItem(WORKING_SESSION_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return;
    if (parsed.__schema !== "gmodel-working-session-v1") return;
    pendingWorkingSessionState = parsed;
  } catch (error) {
    console.warn("Failed to load working session:", error);
  }
}

function saveWorkingSessionState() {
  try {
    const payload = {
      __schema: "gmodel-working-session-v1",
      __savedAt: new Date().toISOString(),
      selectedRoomId: selectedRoomId || null,
      activeRoomTagId: activeRoomTagId || "exterior",
      hazardMode: !!hazardMode,
    };
    window.localStorage.setItem(WORKING_SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.warn("Failed to save working session:", error);
  }
}

function applySavedWorkingSessionState() {
  const snapshot = pendingWorkingSessionState;
  if (!snapshot || !loadedModel) return;
  pendingWorkingSessionState = null;

  if (FORCE_HAZARD_MODE_ON) {
    hazardMode = true;
    refreshHazardModeUI();
    applyConstructionHazardModeSideEffects();
  } else if (typeof snapshot.hazardMode === "boolean") {
    hazardMode = snapshot.hazardMode;
    refreshHazardModeUI();
    applyConstructionHazardModeSideEffects();
  }

  if (snapshot.activeRoomTagId && roomTagManualTargets[snapshot.activeRoomTagId]) {
    activeRoomTagId = snapshot.activeRoomTagId;
    if (roomTagSelectEl) roomTagSelectEl.value = activeRoomTagId;
    setManualTargetInputs(activeRoomTagId);
  }

  if (snapshot.selectedRoomId && roomZones.some((z) => z.id === snapshot.selectedRoomId)) {
    setSelectedRoom(snapshot.selectedRoomId, false);
  } else {
    updateSelectionSummaryUI();
    void ensureAutoPresetHazardsForSelectedRoom();
  }
}

function buildRoomTagBackupPayload() {
  const payload = {
    __schema: "gmodel-room-tag-backup-v1",
    __savedAt: new Date().toISOString(),
    __activeTagId: activeRoomTagId
  };
  for (const key of Object.keys(roomTagManualTargets)) {
    const entry = roomTagManualTargets[key];
    payload[key] = {
      x: entry.x,
      y: entry.y,
      z: entry.z,
      isSet: !!entry.isSet
    };
  }
  return payload;
}

function applyRoomTagBackupPayload(payload) {
  if (!payload || typeof payload !== "object") return false;
  let restoredAny = false;
  for (const key of Object.keys(roomTagManualTargets)) {
    const saved = payload[key];
    if (!saved) continue;
    const x = Number(saved.x);
    const y = Number(saved.y);
    const z = Number(saved.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    roomTagManualTargets[key].x = x;
    roomTagManualTargets[key].y = y;
    roomTagManualTargets[key].z = z;
    roomTagManualTargets[key].isSet = !!saved.isSet;
    restoredAny = true;
  }
  const restoredActiveTagId = payload.__activeTagId;
  if (restoredActiveTagId && roomTagManualTargets[restoredActiveTagId]) {
    activeRoomTagId = restoredActiveTagId;
  }
  if (roomTagSelectEl) roomTagSelectEl.value = activeRoomTagId;
  setManualTargetInputs(activeRoomTagId);
  saveRoomTagTargets();
  updateSelectionSummaryUI();
  return restoredAny;
}

function downloadRoomTagBackup() {
  const payload = buildRoomTagBackupPayload();
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `gmodel-room-tags-backup-${Date.now()}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  setStatus("Backup file downloaded");
}

const keys = {
  KeyW: false,
  KeyA: false,
  KeyS: false,
  KeyD: false,
  Space: false,
  KeyQ: false,
  KeyE: false,
};

let freeMoveMode = false;

const clock = new THREE.Clock();
const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
const position = camera.position;
const moveSpeed = 6.5;
const wheelMoveSpeed = 0.008;
const autoOrbitSpeed = 0.25;
const CLICK_SUPPRESSION_AFTER_DRAG_MS = 220;
const DRAG_CLICK_THRESHOLD_PX = 6;
let deferredBootPanel = null;
let deferredPlayerBtn = null;
let deferredExteriorBtn = null;
let deferredBothBtn = null;

function setStatus(text) {
  statusEl.textContent = `Status: ${text}`;
}

initRealisticRendering({
  renderer,
  scene,
  dirLight,
  hemiLight,
  ground,
  grid,
  getLoadedModel: () => loadedModel,
  getModelBounds: () => modelBounds,
  initialEnabled: REALISTIC_RENDER_START,
  forceDisableShadows: DISABLE_SCENE_SHADOWS,
  onStatus: setStatus,
});
if (realisticRenderBtn) {
  const on = isRealisticRenderEnabled();
  realisticRenderBtn.textContent = on ? "Realistic: ON" : "Realistic view";
  realisticRenderBtn.classList.toggle("active", on);
  realisticRenderBtn.setAttribute("aria-pressed", on ? "true" : "false");
}

function updateDeferredBootPanelState() {
  if (!deferredBootPanel) return;
  if (deferredPlayerBtn) {
    deferredPlayerBtn.disabled = playerLoaded || playerBootRequested;
    deferredPlayerBtn.textContent = playerLoaded ? "Player loaded" : (playerBootRequested ? "Loading player..." : "Load player");
  }
  if (deferredExteriorBtn) {
    deferredExteriorBtn.disabled = frontExteriorScene.built || exteriorBootRequested || !modelLoaded;
    deferredExteriorBtn.textContent = frontExteriorScene.built ? "Site loaded" : (exteriorBootRequested ? "Loading site..." : "Load site NPCs");
  }
  if (deferredBothBtn) {
    const allLoaded = playerLoaded && frontExteriorScene.built;
    const loading = (playerBootRequested && !playerLoaded) || (exteriorBootRequested && !frontExteriorScene.built);
    deferredBothBtn.disabled = allLoaded || loading || !modelLoaded;
    deferredBothBtn.textContent = allLoaded ? "All loaded" : (loading ? "Loading..." : "Load both");
  }
}

function ensureDeferredBootPanel() {
  if (!DEFER_PLAYER_BOOT || deferredBootPanel) return;
  const hudFixed = document.getElementById("hudFixed") || document.getElementById("hud");
  if (!hudFixed) return;
  const panel = document.createElement("div");
  panel.style.display = "flex";
  panel.style.flexWrap = "wrap";
  panel.style.gap = "8px";
  panel.style.marginTop = "10px";
  panel.style.padding = "10px";
  panel.style.borderRadius = "10px";
  panel.style.background = "rgba(15, 23, 42, 0.72)";
  panel.style.border = "1px solid rgba(255,255,255,0.08)";
  panel.innerHTML = '<div style="width:100%;font-size:12px;color:#cbd5e1;">Boot controls: load the player (~24 MB) only when you need WASD movement.</div>';

  deferredPlayerBtn = document.createElement("button");
  deferredPlayerBtn.type = "button";
  deferredPlayerBtn.textContent = "Load player";
  deferredPlayerBtn.addEventListener("click", () => {
    ensurePlayerCharacterLoaded();
  });

  panel.appendChild(deferredPlayerBtn);
  if (!MAIN_HALL_ONLY_MODE) {
    deferredExteriorBtn = document.createElement("button");
    deferredExteriorBtn.type = "button";
    deferredExteriorBtn.textContent = "Load site NPCs";
    deferredExteriorBtn.addEventListener("click", () => {
      ensureExteriorSceneLoaded();
    });
    deferredBothBtn = document.createElement("button");
    deferredBothBtn.type = "button";
    deferredBothBtn.textContent = "Load both";
    deferredBothBtn.addEventListener("click", () => {
      ensurePlayerCharacterLoaded();
      ensureExteriorSceneLoaded();
    });
    panel.appendChild(deferredExteriorBtn);
    panel.appendChild(deferredBothBtn);
  } else {
    const note = document.createElement("div");
    note.style.width = "100%";
    note.style.fontSize = "11px";
    note.style.color = "#94a3b8";
    note.style.lineHeight = "1.45";
    note.textContent = "Exterior NPCs/site props live in the construction safety game (port 5173), not on this main-hall page.";
    panel.appendChild(note);
  }
  hudFixed.appendChild(panel);
  deferredBootPanel = panel;
  updateDeferredBootPanelState();
}

initHazardBriefingModal(scene, {
  setStatus,
  onSceneAction: syncHazardTrainingSceneAction,
  onClearSceneAction: clearHazardTrainingSceneAction,
  onFocusHazard: focusCameraOnHazardEntry,
  onTrainingEvent: (eventType, payload = {}) => {
    trackTrainingEventNow(eventType, payload);
    syncTrainingScoreDisplays();
  },
  onTrainingProgress: handleTrainingProgressEvent,
});
setTrainingScoreDisplaySync(syncTrainingScoreDisplays);
initHazardStepModelAnimation(scene);
initBasicPpeGuide({
  onBackToMenu: returnToStartMenu,
  onStartTraining: handlePpeGuideStartTraining,
});
initHazardCoachLoop({
  onSpeak: speakTrainerText,
  setStatus,
});
initPhysicalMitigation({
  scene,
  camera,
  canvas,
  getZoneId: () => getRoomZoneForHazardUi()?.id || EXTERIOR_HAZARD_ZONE_ID,
  setStatus,
  onComplete: (manifestId, zoneId) => {
    if (completePhysicalMitigation(manifestId, zoneId)) {
      handleTrainingProgressEvent("hazard_cleared");
    }
  },
});
initPostSessionSurvey({
  onSubmit: (payload) => {
    trackTrainingEventNow("post_session_survey_submitted", payload);
    setStatus("Thank you. Your post-session survey was saved.");
  },
  onOpenExternalForm: (payload) => {
    trackTrainingEventNow("post_training_google_form_opened", payload);
    setStatus("Student questionnaire opened in a new tab.");
  },
});
initTrainingFastSummary({
  getContext: getTrainingFastSummaryContext,
  onSpeak: speakTrainerText,
});
bindTrainingVideoModal();
initVoiceTrainer({
  getContext: getTrainingAnalyticsRouteContext,
  setStatus,
  onAnalyticsEvent: (eventType, payload = {}) => {
    trackTrainingEventNow(eventType, payload);
  },
  onInstructorVisible: setISafeInstructorVisible,
  onInstructorSpeaking: setISafeInstructorSpeaking,
});
void ensureRolePlayManifest();
syncHazardTrainingModeUi();

function toDegrees(radians) {
  return THREE.MathUtils.radToDeg(radians);
}

function updateOrbitInfo() {
  if (!orbitInfoEl) return;
  if (liteDevelopedMode) return;
  const playerPos = playerObject?.position || new THREE.Vector3(0, 0, 0);
  const target = orbitControls.target;
  const toTarget = target.clone().sub(camera.position);
  const azimuth = Math.atan2(toTarget.x, toTarget.z);
  const horizontalLen = Math.hypot(toTarget.x, toTarget.z);
  const elevation = Math.atan2(toTarget.y, horizontalLen);
  orbitInfoEl.textContent = `Mode: ${useOrbit ? "Orbit" : "Follow"} | Player XYZ: (${playerPos.x.toFixed(2)}, ${playerPos.y.toFixed(2)}, ${playerPos.z.toFixed(2)}) | Camera A/E: ${toDegrees(azimuth).toFixed(1)}deg / ${toDegrees(elevation).toFixed(1)}deg`;
  syncWorkerMovementHint();
}

setStatus("Loading model... (tip: use filtered-export model-light.glb for faster load)");
// IFC parsing is handled by backend; keep frontend focused on GLB rendering.

const loader = new GLTFLoader();
const fbxLoader = new FBXLoader();

initISafeInstructor({
  scene,
  loader,
  getPlayerPosition: () => playerObject?.position?.clone() || camera.position.clone(),
  getPlayerYaw: () => playerYaw,
});

function updatePlayerFeetOffset() {
  if (!playerObject) return;
  playerObject.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(playerObject);
  playerRootToFeet = box.min.y - playerObject.position.y;
}

function findWalkableHeightAt(x, z) {
  if (collidableMeshes.length === 0) return null;

  const rayStartY = Math.max(lastSafePlayerY, levelOneY) + GROUND_RAY_START_Y;
  groundRaycaster.set(new THREE.Vector3(x, rayStartY, z), rayDown);
  groundRaycaster.far = GROUND_RAY_LENGTH;

  const hits = groundRaycaster.intersectObjects(collidableMeshes, true);
  for (const hit of hits) {
    if (!hit.face) return hit.point.y;

    const normalMatrix = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
    const worldNormal = hit.face.normal.clone().applyMatrix3(normalMatrix).normalize();
    if (worldNormal.y > 0.45) return hit.point.y;
  }

  return null;
}

function sampleFloorHeightAt(x, z) {
  return findWalkableHeightAt(x, z);
}

/**
 * Walkable floor under preset hazards. Single-ray center hits often miss thin slabs and hit the world
 * ground mesh (~0) instead of the room deck (~0.88 m), so props spawn far below the yellow zone volume.
 * Prefer the player's feet when they stand in the zone, then multi-sample corners and take the highest
 * plausible slab (drops stray basement / ground hits when the room box is clearly multi-metre tall).
 */
function resolveHazardFloorY(bounds) {
  if (!bounds) return 0;

  function usableFloorY(y) {
    if (y === null || !Number.isFinite(y)) return false;
    return y >= bounds.min.y - 0.9 && y <= bounds.max.y - 0.18;
  }

  const hits = [];
  const pushHit = (x, z) => {
    const y = findWalkableHeightAt(x, z);
    if (usableFloorY(y)) hits.push(y);
  };

  if (playerObject) {
    const px = playerObject.position.x;
    const pz = playerObject.position.z;
    const m = 0.05;
    if (px >= bounds.min.x - m && px <= bounds.max.x + m && pz >= bounds.min.z - m && pz <= bounds.max.z + m) {
      pushHit(px, pz);
    }
  }

  const cx = (bounds.min.x + bounds.max.x) / 2;
  const cz = (bounds.min.z + bounds.max.z) / 2;
  const sx = Math.max(bounds.max.x - bounds.min.x, 0.15);
  const sz = Math.max(bounds.max.z - bounds.min.z, 0.15);
  const ix = Math.min(sx * 0.22, 0.38);
  const iz = Math.min(sz * 0.22, 0.38);
  pushHit(cx, cz);
  pushHit(bounds.min.x + ix, bounds.min.z + iz);
  pushHit(bounds.max.x - ix, bounds.min.z + iz);
  pushHit(bounds.min.x + ix, bounds.max.z - iz);
  pushHit(bounds.max.x - ix, bounds.max.z - iz);

  if (hits.length === 0) return bounds.min.y;

  const roomTall = bounds.max.y - bounds.min.y > 1.55;
  const deckHits = roomTall ? hits.filter((y) => y > bounds.min.y + 0.32) : hits;
  const pool = deckHits.length ? deckHits : hits;
  const yPick = Math.max(...pool);
  const raisedAlt = hits.filter((y) => y > levelOneY + 0.12);
  if (roomTall && yPick <= levelOneY + 0.06 && raisedAlt.length > 0) {
    return Math.max(...raisedAlt);
  }
  return yPick;
}

function findBestFloorHeightAt(x, z, currentFootY) {
  const samples = [
    [0, 0],
    [FOOT_SAMPLE_RADIUS, 0],
    [-FOOT_SAMPLE_RADIUS, 0],
    [0, FOOT_SAMPLE_RADIUS],
    [0, -FOOT_SAMPLE_RADIUS]
  ];

  let bestReachable = null;

  for (const [dx, dz] of samples) {
    const floorY = findWalkableHeightAt(x + dx, z + dz);
    if (floorY === null) continue;

    // Use only reachable heights near the player's current feet to avoid hovering.
    if (floorY <= currentFootY + MAX_GROUND_STEP) {
      if (bestReachable === null || floorY > bestReachable) bestReachable = floorY;
    }
  }

  return bestReachable;
}

function getSpawnEyeY(x, z) {
  const floorY = sampleFloorHeightAt(x, z);
  return floorY === null ? null : floorY + EYE_HEIGHT + SPAWN_CLEARANCE_Y;
}

function isMeshType(mesh, includesTerms) {
  const source = getArchitecturalMeshSourceText(mesh);
  return includesTerms.some((term) => source.includes(term));
}

function isOpeningLike(mesh) {
  const source = getArchitecturalMeshSourceText(mesh);
  return source.includes("ifcopening")
    || source.includes("ifc opening")
    || /\bvoid\b/.test(source)
    || source.includes("floor opening")
    || source.includes("floor_opening");
}

function shouldExcludeFromWallCollision(object) {
  if (!object?.isMesh) return true;
  if (shouldHideArchitecturalDoorMesh(object)) return true;
  if (isDoorLike(object) || isWindowLike(object) || isOpeningLike(object)) return true;
  if (shouldTransparentArchitecturalMesh(object)) return true;
  if (shouldHideArchitecturalMesh(object)) return true;
  return false;
}

function isPassThroughArchitecturalHit(hit) {
  if (!hit?.object) return false;
  if (shouldExcludeFromWallCollision(hit.object)) return true;
  return false;
}

function isFloorLike(mesh) {
  return isMeshType(mesh, ["slab", "floor", "ifcslab"]);
}

function isWallLike(mesh) {
  return isMeshType(mesh, ["wall", "ifcwall"]);
}

function isDoorLike(mesh) {
  return isMeshType(mesh, ["door", "ifcdoor"]);
}

function isWindowLike(mesh) {
  return isMeshType(mesh, ["window", "ifcwindow"]);
}

function isCeilingLike(mesh) {
  return isMeshType(mesh, ["ceiling", "roof", "ifcroof"]);
}

function getArchitecturalMeshSourceText(object) {
  if (!object) return "";
  let ancestorNames = object.name || "";
  let p = object.parent;
  for (let pi = 0; pi < 4 && p; pi += 1, p = p.parent) ancestorNames += ` ${p.name || ""}`;
  const geometryName = `${object.geometry?.name || ""}`.toLowerCase();
  const materialNames = []
    .concat(Array.isArray(object.material) ? object.material : [object.material])
    .filter(Boolean)
    .map((mat) => `${mat.name || ""}`.toLowerCase())
    .join(" ");
  const ifcType = `${object.userData?.ifcType || ""}`.toLowerCase();
  const objectType = `${object.userData?.objectType || ""}`.toLowerCase();
  const tag = `${object.userData?.tag || ""}`.toLowerCase();
  return `${ancestorNames} ${geometryName} ${materialNames} ${ifcType} ${objectType} ${tag}`.toLowerCase();
}

function shouldHideArchitecturalMesh(object) {
  const text = getArchitecturalMeshSourceText(object);
  return text.includes("ifccovering")
    || text.includes("ifc covering")
    || text.includes("covering")
    || text.includes("ifcslab")
    || text.includes("ifc slab")
    || text.includes("slab")
    || text.includes("floor")
    || text.includes("ifcroof")
    || text.includes("ifc roof")
    || text.includes("roof")
    || text.includes("false ceiling")
    || text.includes("false_ceiling")
    || text.includes("drop ceiling")
    || text.includes("drop_ceiling")
    || text.includes("suspended ceiling")
    || text.includes("suspended_ceiling")
    || text.includes("t-bar")
    || text.includes("ceiling tile")
    || text.includes("ceiling_tile")
    || text.includes("ceiling")
    || text.includes("soffit");
}

function shouldTransparentArchitecturalMesh(object) {
  const text = getArchitecturalMeshSourceText(object);
  return text.includes("ifcwindow")
    || text.includes("ifc window")
    || text.includes("window")
    || text.includes("ifcopening")
    || text.includes("ifc opening")
    || text.includes("openings")
    || text.includes("opening")
    || text.includes("ifcplate")
    || text.includes("ifc plate")
    || text.includes("plate");
}

function shouldHideArchitecturalDoorMesh(object) {
  const text = getArchitecturalMeshSourceText(object);
  return text.includes("ifcdoor")
    || text.includes("ifc door")
    || text.includes("door")
    || IFC_HIDDEN_DOOR_MATCH_TOKENS.some((token) => text.includes(token));
}

function clearMaterialTextureMaps(mat) {
  if (!mat) return;
  mat.map = null;
  mat.normalMap = null;
  mat.roughnessMap = null;
  mat.metalnessMap = null;
  mat.aoMap = null;
  mat.emissiveMap = null;
  mat.bumpMap = null;
  mat.alphaMap = null;
}

function removeMeshFromCollisionList(object) {
  const idx = collidableMeshes.indexOf(object);
  if (idx !== -1) collidableMeshes.splice(idx, 1);
}

function applyTransparentDoorTint(object, {
  opacity = 0.08,
  color = 0x7dd3fc,
  keepVisible = true,
} = {}) {
  if (!object?.isMesh) return false;
  forceTransparentDoorFallback(object, opacity);
  const materials = Array.isArray(object.material) ? object.material : [object.material];
  for (const mat of materials) {
    if (!mat) continue;
    mat.colorWrite = true;
    mat.color?.set?.(color);
    mat.needsUpdate = true;
  }
  object.visible = keepVisible;
  removeMeshFromCollisionList(object);
  return true;
}

function hideMeshCompletely(object, opacity = 0) {
  if (!applyTransparentDoorTint(object, { opacity, keepVisible: false })) return false;
  object.visible = false;
  return true;
}

function setObjectSubtreeDoorFallback(root, options = {}) {
  if (!root) return 0;
  let affectedCount = 0;
  root.traverse((object) => {
    if (!object?.isMesh) return;
    if (options.mode === "tint") {
      if (applyTransparentDoorTint(object, options)) affectedCount += 1;
      return;
    }
    if (hideMeshCompletely(object, options.opacity ?? 0)) affectedCount += 1;
  });
  return affectedCount;
}

function isIfcDoorHideMatch(object, entityIdSet, tokenList) {
  if (!object) return false;
  const sourceText = getArchitecturalMeshSourceText(object);
  const objectIfcEntityId = `${object.userData?.ifcEntityId || ""}`.trim();
  const matchedByEntityId = objectIfcEntityId && entityIdSet.has(objectIfcEntityId);
  const matchedByToken = tokenList.some((token) => sourceText.includes(token));
  return matchedByEntityId || matchedByToken;
}

function getIfcDoorHideRoot(object, entityIdSet, tokenList, model) {
  if (!object) return null;
  let candidate = object;
  let current = object;
  while (current && current !== model) {
    if (isIfcDoorHideMatch(current, entityIdSet, tokenList)) {
      candidate = current;
      current = current.parent;
      continue;
    }
    break;
  }
  return candidate;
}

function hideTargetedIfcDoorObjects(model, { entityIds = [], tokens = [], mode = "hide", opacity = 0, color = 0x7dd3fc } = {}) {
  if (!model) return 0;
  const entityIdSet = new Set(
    (Array.isArray(entityIds) ? entityIds : [])
      .map((value) => `${value || ""}`.trim())
      .filter(Boolean)
  );
  const tokenList = Array.from(
    new Set(
      (Array.isArray(tokens) ? tokens : [])
        .map((value) => `${value || ""}`.trim().toLowerCase())
        .filter(Boolean)
    )
  );
  if (entityIdSet.size === 0 && tokenList.length === 0) return 0;

  let hiddenCount = 0;
  const processedRoots = new WeakSet();
  model.traverse((object) => {
    if (!object?.isMesh) return;
    if (!isIfcDoorHideMatch(object, entityIdSet, tokenList)) return;
    const hideRoot = getIfcDoorHideRoot(object, entityIdSet, tokenList, model);
    if (!hideRoot || processedRoots.has(hideRoot)) return;
    processedRoots.add(hideRoot);
    hiddenCount += setObjectSubtreeDoorFallback(hideRoot, { mode, opacity, color });
  });
  return hiddenCount;
}

function hideOrFadeArchitecturalDoorMesh(object) {
  if (!object?.isMesh || !shouldHideArchitecturalDoorMesh(object)) return false;
  hideMeshCompletely(object, 0);
  return false;
}

function forceTransparentDoorFallback(object, opacity = 0) {
  if (!object?.isMesh) return false;
  const materials = Array.isArray(object.material) ? object.material : [object.material];
  let changed = false;
  for (const mat of materials) {
    if (!mat) continue;
    clearMaterialTextureMaps(mat);
    mat.transparent = true;
    mat.opacity = opacity;
    mat.alphaTest = 0;
    mat.depthWrite = false;
    mat.side = THREE.DoubleSide;
    mat.colorWrite = false;
    mat.needsUpdate = true;
    changed = true;
  }
  return changed;
}

function makeArchitecturalMeshTransparent(object) {
  const materials = Array.isArray(object.material) ? object.material : [object.material];
  for (const mat of materials) {
    if (!mat) continue;
    mat.transparent = true;
    mat.opacity = 0.03;
    mat.depthWrite = false;
    mat.side = THREE.DoubleSide;
    mat.needsUpdate = true;
  }
}

let sharedIfcWallTexture = null;
let sharedIfcWallTexturePromise = null;

function createProceduralIfcWallBrickTexture() {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#9a4a3a";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#d4b5a8";
    ctx.lineWidth = 8;
    const rowH = 64;
    const brickW = 128;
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
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

function finalizeIfcWallTextureFromImage(rawTexture) {
  try {
    const image = rawTexture.image;
    const srcW = image?.width || 0;
    const srcH = image?.height || 0;
    const maxSize = 1024;
    const scale = srcW > 0 && srcH > 0 ? Math.min(1, maxSize / Math.max(srcW, srcH)) : 1;
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement("canvas");
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext("2d");
    if (ctx && image) ctx.drawImage(image, 0, 0, dstW, dstH);
    rawTexture.dispose();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1);
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    return tex;
  } catch (error) {
    console.warn("IFC wall texture optimization failed:", error);
    rawTexture.dispose?.();
    return createProceduralIfcWallBrickTexture();
  }
}

function getOptimizedIfcWallTexture() {
  if (sharedIfcWallTexture) return Promise.resolve(sharedIfcWallTexture);
  if (sharedIfcWallTexturePromise) return sharedIfcWallTexturePromise;

  const texturePaths = [IFC_WALL_TEXTURE_PATH, IFC_WALL_TEXTURE_FALLBACK_PATH];

  sharedIfcWallTexturePromise = new Promise((resolve) => {
    const finish = (tex) => {
      sharedIfcWallTexture = tex || createProceduralIfcWallBrickTexture();
      resolve(sharedIfcWallTexture);
    };

    const tryAt = (index) => {
      if (index >= texturePaths.length) {
        finish(createProceduralIfcWallBrickTexture());
        return;
      }
      textureLoader.load(
        texturePaths[index],
        (rawTexture) => finish(finalizeIfcWallTextureFromImage(rawTexture)),
        undefined,
        () => tryAt(index + 1),
      );
    };
    tryAt(0);
  });

  return sharedIfcWallTexturePromise;
}

function applyIfcWallTexture(model, texture) {
  if (!texture) return;
  const tmpBox = new THREE.Box3();
  const tmpSize = new THREE.Vector3();
  const ensureWallUVs = (mesh) => {
    const srcGeom = mesh?.geometry;
    if (!srcGeom?.attributes?.position) return;
    const geom = srcGeom.index ? srcGeom.toNonIndexed() : srcGeom;
    const pos = geom.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const faceNormal = new THREE.Vector3();
    const worldPos = new THREE.Vector3();

    // Project per-face in world space to prevent merged/stretch artifacts on mixed-orientation wall meshes.
    for (let i = 0; i < pos.count; i += 3) {
      a.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
      b.set(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)).applyMatrix4(mesh.matrixWorld);
      c.set(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)).applyMatrix4(mesh.matrixWorld);

      ab.subVectors(b, a);
      ac.subVectors(c, a);
      faceNormal.crossVectors(ab, ac).normalize();
      const useWorldXForU = Math.abs(faceNormal.z) >= Math.abs(faceNormal.x);

      const writeUvAt = (idx, wp) => {
        const u = (useWorldXForU ? wp.x : wp.z) * IFC_WALL_BRICK_U_TILES_PER_METER;
        const v = wp.y * IFC_WALL_BRICK_V_TILES_PER_METER;
        uv[idx * 2] = u;
        uv[idx * 2 + 1] = v;
      };

      writeUvAt(i, a);
      writeUvAt(i + 1, b);
      writeUvAt(i + 2, c);
    }

    geom.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geom.attributes.uv.needsUpdate = true;
    if (geom !== srcGeom) mesh.geometry = geom;
  };
  const looksLikeWall = (mesh) => {
    if (!mesh?.geometry) return false;
    tmpBox.setFromObject(mesh);
    tmpBox.getSize(tmpSize);
    // Fallback for models with weak naming: tall + wide vertical surfaces are likely walls.
    return tmpSize.y > 1.6 && (tmpSize.x > 0.8 || tmpSize.z > 0.8);
  };
  model.traverse((object) => {
    if (!object?.isMesh) return;
    if (isDoorLike(object) || isWindowLike(object) || isFloorLike(object) || isCeilingLike(object)) return;
    if (!isWallLike(object) && !looksLikeWall(object)) return;
    ensureWallUVs(object);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const mat of materials) {
      if (!mat) continue;
      mat.map = texture;
      mat.color?.set?.(0xffffff);
      if ("roughness" in mat) mat.roughness = 0.88;
      if ("metalness" in mat) mat.metalness = 0.02;
      mat.needsUpdate = true;
    }
  });
}

function applyIfcFloorColor(model, hexColor = IS_CONSTRUCTION_PAGE ? 0xb8bcc2 : 0x9a9a9a) {
  if (!model) return;
  model.traverse((object) => {
    if (!object?.isMesh) return;
    const sourceText = getArchitecturalMeshSourceText(object);
    const looksLikeFloor = isFloorLike(object)
      || sourceText.includes("floor")
      || sourceText.includes("slab")
      || sourceText.includes("ifcslab");
    if (!looksLikeFloor) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const mat of materials) {
      if (!mat) continue;
      mat.map = null;
      mat.normalMap = null;
      mat.roughnessMap = null;
      mat.metalnessMap = null;
      mat.aoMap = null;
      mat.emissiveMap = null;
      mat.bumpMap = null;
      mat.alphaMap = null;
      mat.color?.set?.(hexColor);
      if ("roughness" in mat) mat.roughness = 0.85;
      if ("metalness" in mat) mat.metalness = 0.02;
      mat.needsUpdate = true;
    }
  });
}

function applyIfcCeilingBaseColor(model, hexColor = IS_CONSTRUCTION_PAGE ? 0xb0b5ba : 0x8f9499) {
  if (!model) return;
  model.traverse((object) => {
    if (!object?.isMesh) return;
    const sourceText = getArchitecturalMeshSourceText(object);
    const looksLikeCeilingBase = isCeilingLike(object)
      || sourceText.includes("ceiling")
      || sourceText.includes("soffit")
      || sourceText.includes("roof")
      || sourceText.includes("slabedge")
      || sourceText.includes("slab edge");
    if (!looksLikeCeilingBase) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const mat of materials) {
      if (!mat) continue;
      mat.map = null;
      mat.normalMap = null;
      mat.roughnessMap = null;
      mat.metalnessMap = null;
      mat.aoMap = null;
      mat.emissiveMap = null;
      mat.bumpMap = null;
      mat.alphaMap = null;
      mat.color?.set?.(hexColor);
      if ("roughness" in mat) mat.roughness = 0.9;
      if ("metalness" in mat) mat.metalness = 0.03;
      mat.needsUpdate = true;
    }
  });
}

function disableDoorTextures(model) {
  if (!model) return;
  model.traverse((object) => {
    if (!object?.isMesh) return;
    if (!isDoorLike(object)) {
      const sourceText = getArchitecturalMeshSourceText(object);
      if (!sourceText.includes("door") && !sourceText.includes("ifcdoor") && !sourceText.includes("ifc door")) return;
    }

    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const mat of materials) {
      if (!mat) continue;
      clearMaterialTextureMaps(mat);
      mat.needsUpdate = true;
    }
  });
}

function collectIfcEntityDescriptorsByIds(entityIds) {
  if (!ifcMetadata?.entities || !Array.isArray(entityIds) || entityIds.length === 0) return [];
  const results = [];
  for (const entityId of entityIds) {
    const entity = ifcMetadata.entities.get(Number(entityId));
    if (!entity) continue;
    results.push({
      entityId: Number(entityId),
      globalId: getIfcArg(entity.args, 0),
      name: getIfcArg(entity.args, 2),
      objectType: getIfcArg(entity.args, 9),
      tag: getIfcArg(entity.args, 4)
    });
  }
  return results;
}

function hideIfcDoorsByEntityIds(model, entityIds) {
  if (!model || !Array.isArray(entityIds) || entityIds.length === 0) return Promise.resolve(0);
  if (DISABLE_RUNTIME_IFC_METADATA) return Promise.resolve(0);
  return loadIfcMetadata().then(() => {
    const descriptors = collectIfcEntityDescriptorsByIds(entityIds);
    if (descriptors.length === 0) return 0;

    const entityIdSet = new Set(descriptors.map((item) => String(item.entityId)));
    const tokens = new Set();
    for (const item of descriptors) {
      for (const token of [item.globalId, item.name, item.objectType, item.tag]) {
        const normalized = `${token || ""}`.trim().toLowerCase();
        if (normalized) tokens.add(normalized);
      }
    }
    return hideTargetedIfcDoorObjects(model, {
      entityIds: Array.from(entityIdSet),
      tokens: Array.from(tokens),
    });
  });
}

let ifcHiddenCeilingCoveringIds = null;
const ifcHiddenCeilingCoveringIdsPromise = fetch(IFC_HIDDEN_CEILING_COVERING_IDS_PATH)
  .then((response) => (response.ok ? response.json() : { globalIds: [] }))
  .then((data) => {
    ifcHiddenCeilingCoveringIds = Array.isArray(data?.globalIds) ? data.globalIds : [];
    return ifcHiddenCeilingCoveringIds;
  })
  .catch(() => {
    ifcHiddenCeilingCoveringIds = [];
    return ifcHiddenCeilingCoveringIds;
  });

/**
 * Hides IFCCOVERING (ceiling finish) / IFCROOF meshes by matching the GlobalIds baked into each
 * mesh's node name against the precomputed list. Floor/slab (IFCSLAB) and hazard-prop geometry
 * are not in this list and stay untouched.
 */
function hideIfcCeilingAndCoveringMeshes(model, globalIds) {
  if (!model || !Array.isArray(globalIds) || globalIds.length === 0) return;
  model.traverse((object) => {
    if (!object?.isMesh) return;
    const name = object.name || "";
    if (!globalIds.some((id) => name.includes(id))) return;
    object.visible = false;
    const idx = collidableMeshes.indexOf(object);
    if (idx !== -1) collidableMeshes.splice(idx, 1);
  });
}

function clearOpenEdgeRailHazardAnchors() {
  for (const root of openEdgeRailHazardRoots) {
    if (root?.parent) root.parent.remove(root);
  }
  openEdgeRailHazardRoots.length = 0;
  frontExteriorScene.buildingIfcHazards.length = 0;
}

const openEdgeRailHazardRoots = [];
const openEdgeRailRaycaster = new THREE.Raycaster();
const openEdgeRayDown = new THREE.Vector3(0, -1, 0);

function meshLooksLikeFloorSlabUnderRailing(mesh, hitPoint, railingBottomY) {
  if (!mesh?.isMesh) return false;
  let names = (mesh.name || "").toLowerCase();
  let parent = mesh.parent;
  for (let i = 0; i < 4 && parent; i += 1, parent = parent.parent) {
    names += ` ${(parent.name || "").toLowerCase()}`;
  }
  if (/railing|guardrail|handrail|balustrade|balcony rail/.test(names)) return false;
  const gapBelow = railingBottomY - hitPoint.y;
  if (gapBelow < 0.04 || gapBelow > 1.85) return false;
  const slabBox = new THREE.Box3().setFromObject(mesh);
  const slabSize = slabBox.getSize(new THREE.Vector3());
  const horizontalSpan = Math.max(slabSize.x, slabSize.z);
  return horizontalSpan >= 0.3 || /slab|floor|deck|ifcslab|landing/.test(names);
}

/**
 * Upper-floor railings with no slab/deck directly beneath them are registered as fall hazards
 * (open edge / missing floor deck). Railings stay visible for training identification.
 */
function registerOpenEdgeRailHazards(model, baseLevelY) {
  if (!model) return;
  clearOpenEdgeRailHazardAnchors();
  const bbox = new THREE.Box3();
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  const rayOrigin = new THREE.Vector3();
  const seenKeys = new Set();
  const slabMeshes = [];
  model.updateMatrixWorld(true);
  model.traverse((object) => {
    if (!object?.isMesh) return;
    let names = (object.name || "").toLowerCase();
    let parent = object.parent;
    for (let i = 0; i < 3 && parent; i += 1, parent = parent.parent) {
      names += ` ${(parent.name || "").toLowerCase()}`;
    }
    if (/slab|floor|deck|ifcslab|landing/.test(names)) slabMeshes.push(object);
  });
  const rayTargets = slabMeshes.length > 0 ? slabMeshes : collidableMeshes;

  model.traverse((object) => {
    if (!object?.isMesh || !object.geometry) return;
    let ancestorNames = object.name || "";
    let parent = object.parent;
    for (let i = 0; i < 4 && parent; i += 1, parent = parent.parent) {
      ancestorNames += ` ${parent.name || ""}`;
    }
    const name = ancestorNames.toLowerCase();
    const isRailingLike = name.includes("railing")
      || name.includes("guardrail")
      || name.includes("handrail")
      || name.includes("balcony rail")
      || name.includes("balustrade");
    if (!isRailingLike) return;
    bbox.setFromObject(object);
    if (bbox.isEmpty()) return;
    bbox.getSize(size);
    bbox.getCenter(center);
    const isUpperFloorBand = center.y >= baseLevelY + 2.2 && center.y <= baseLevelY + 9.2;
    const isSlenderRailing = size.y <= 1.6 && (size.x >= 0.45 || size.z >= 0.45);
    if (!isUpperFloorBand || !isSlenderRailing) return;

    const railingBottomY = bbox.min.y;
    rayOrigin.set(center.x, railingBottomY - 0.05, center.z);
    openEdgeRailRaycaster.set(rayOrigin, openEdgeRayDown);
    const hits = openEdgeRailRaycaster.intersectObjects(rayTargets, true);
    let hasSlabBelow = false;
    for (const hit of hits) {
      if (meshLooksLikeFloorSlabUnderRailing(hit.object, hit.point, railingBottomY)) {
        hasSlabBelow = true;
        break;
      }
    }
    if (hasSlabBelow) return;

    const dedupeKey = `${center.x.toFixed(1)}::${center.z.toFixed(1)}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);

    const anchor = new THREE.Group();
    anchor.name = `open-edge-rail-hazard-${seenKeys.size}`;
    anchor.position.copy(center);
    scene.add(anchor);
    openEdgeRailHazardRoots.push(anchor);

    const markerPos = center.clone();
    markerPos.y = bbox.max.y + 0.2;
    frontExteriorScene.buildingIfcHazards.push({
      object: anchor,
      partial: {
        manifestId: seenKeys.size === 1 ? "exterior-open-edge-railing" : `exterior-open-edge-railing-${seenKeys.size}`,
        subtype: "slab_gap",
        category: "structural",
        title: seenKeys.size === 1
          ? "Upper-floor railing without floor slab"
          : `Upper-floor railing without floor slab (${seenKeys.size})`,
        listLabel: seenKeys.size === 1
          ? "Open edge - missing slab deck"
          : `Open edge - missing slab deck ${seenKeys.size}`,
        listMarkerWorldPos: markerPos,
        steps: [
          "Stop work at the open edge and keep workers back from the unprotected side.",
          "Install temporary guardrails, toe boards, or a rated floor deck before anyone leans on the rail.",
          "Have a competent person inspect the edge and confirm a complete slab or cover is in place.",
          "Reopen the area only after the missing deck and fall protection are restored.",
        ],
      },
    });
  });

  if (frontExteriorScene.built && isExteriorHazardUiActive()) {
    autoDetectExteriorHazards({ showTags: false });
  }
}

function hideUpperFloorRailings(model, baseLevelY) {
  registerOpenEdgeRailHazards(model, baseLevelY);
}

function loadIfcMetadata() {
  if (ifcMetadata?.entities instanceof Map) {
    return Promise.resolve(ifcMetadata);
  }
  if (DISABLE_RUNTIME_IFC_METADATA) {
    ifcMetadata = { text: "", entities: new Map() };
    return Promise.resolve(ifcMetadata);
  }
  if (ifcMetadataPromise) {
    return ifcMetadataPromise;
  }
  ifcMetadataPromise = fetch(IFC_FILE_PATH)
    .then((response) => {
      if (!response.ok) throw new Error(`IFC load failed: ${response.status}`);
      return response.text();
    })
    .then((text) => {
      const entityRegex = /#(\d+)\s*=\s*([A-Z0-9_]+)\((.*)\);/g;
      const entities = new Map();
      let match = null;
      while ((match = entityRegex.exec(text)) !== null) {
        const id = Number(match[1]);
        const type = match[2];
        const rawArgs = match[3];
        const args = rawArgs.split(/,(?=(?:[^']*'[^']*')*[^']*$)/).map((token) => token.trim());
        entities.set(id, { id, type, args, rawArgs });
      }
      ifcMetadata = { text, entities };
      return ifcMetadata;
    })
    .catch((error) => {
      console.warn("IFC metadata unavailable:", error);
      ifcMetadata = { text: "", entities: new Map() };
      return ifcMetadata;
    });
  return ifcMetadataPromise;
}

function getIfcArg(args, index) {
  if (!args || index < 0 || index >= args.length) return "";
  const raw = args[index] || "";
  if (raw === "$" || raw === "*") return "";
  return raw.replace(/^'/, "").replace(/'$/, "");
}

function resolveMeshForIfcEntity(space) {
  if (!loadedModel) return null;
  let found = null;
  loadedModel.traverse((mesh) => {
    if (found || !mesh.isMesh) return;
    const source = `${mesh.name || ""} ${(mesh.parent && mesh.parent.name) || ""}`.toLowerCase();
    if (space.globalId && source.includes(space.globalId.toLowerCase())) found = mesh;
    else if (space.roomName && source.includes(space.roomName.toLowerCase())) found = mesh;
  });
  return found;
}

function extractSpaceSurfaces(spaceEntityId) {
  if (!ifcMetadata) {
    return { floorElementId: "", ceilingElementId: "", wallElementIds: [], doorElementIds: [], windowElementIds: [] };
  }
  const wallElementIds = [];
  const doorElementIds = [];
  const windowElementIds = [];
  let floorElementId = "";
  let ceilingElementId = "";
  for (const entity of ifcMetadata.entities.values()) {
    if (!entity.type.startsWith("IFCRELSPACEBOUNDARY")) continue;
    if (!entity.rawArgs.includes(`#${spaceEntityId}`)) continue;
    const refs = entity.rawArgs.match(/#\d+/g) || [];
    for (const ref of refs) {
      const targetId = Number(ref.slice(1));
      const target = ifcMetadata.entities.get(targetId);
      if (!target) continue;
      if (target.type.includes("WALL")) wallElementIds.push(`#${targetId}`);
      if (target.type.includes("DOOR")) doorElementIds.push(`#${targetId}`);
      if (target.type.includes("WINDOW")) windowElementIds.push(`#${targetId}`);
      if (target.type.includes("SLAB") && !floorElementId) floorElementId = `#${targetId}`;
      if (target.type.includes("ROOF") && !ceilingElementId) ceilingElementId = `#${targetId}`;
    }
  }
  return {
    floorElementId,
    ceilingElementId,
    wallElementIds: Array.from(new Set(wallElementIds)),
    doorElementIds: Array.from(new Set(doorElementIds)),
    windowElementIds: Array.from(new Set(windowElementIds))
  };
}

function extractIfcSpaces() {
  if (!ifcMetadata) return [];
  const spaces = [];
  for (const entity of ifcMetadata.entities.values()) {
    if (entity.type !== "IFCSPACE") continue;
    const globalId = getIfcArg(entity.args, 0);
    const roomName = getIfcArg(entity.args, 2) || getIfcArg(entity.args, 8) || `Space-${entity.id}`;
    const longName = getIfcArg(entity.args, 8);
    const objectType = getIfcArg(entity.args, 9);
    const mesh = resolveMeshForIfcEntity({ globalId, roomName });
    const bounds = mesh ? new THREE.Box3().setFromObject(mesh) : null;
    const center = bounds ? bounds.getCenter(new THREE.Vector3()) : null;
    const surfaces = extractSpaceSurfaces(entity.id);
    spaces.push({
      id: `ifc-space-${entity.id}`,
      ifcEntityId: entity.id,
      globalId,
      roomName,
      longName,
      objectType,
      source: "IfcSpace",
      bounds,
      center,
      mesh,
      surfaces
    });
  }
  allIfcSpaces = spaces;
  return spaces;
}

function extractAllFurnitureAndFixtures() {
  if (!ifcMetadata) return [];
  const targetTypes = new Set([
    "IFCFURNITURE",
    "IFCFURNISHINGELEMENT",
    "IFCSYSTEMFURNITUREELEMENT",
    "IFCBUILDINGELEMENTPROXY",
    "IFCFLOWTERMINAL",
    "IFCSANITARYTERMINAL",
    "IFCDISTRIBUTIONELEMENT"
  ]);
  const objects = [];
  for (const entity of ifcMetadata.entities.values()) {
    if (!targetTypes.has(entity.type)) continue;
    const globalId = getIfcArg(entity.args, 0);
    const name = getIfcArg(entity.args, 2);
    const objectType = getIfcArg(entity.args, 9);
    const tag = getIfcArg(entity.args, 4);
    objects.push({
      ifcEntityId: entity.id,
      globalId,
      ifcType: entity.type,
      name,
      tag,
      objectType
    });
  }
  return objects;
}

function matchMeshForObject(item) {
  if (!loadedModel) return null;
  let mesh = null;
  loadedModel.traverse((candidate) => {
    if (mesh || !candidate.isMesh) return;
    const source = `${candidate.name || ""} ${(candidate.parent && candidate.parent.name) || ""}`.toLowerCase();
    if (item.globalId && source.includes(item.globalId.toLowerCase())) mesh = candidate;
    else if (item.name && source.includes(item.name.toLowerCase())) mesh = candidate;
  });
  return mesh;
}

function detectHiddenObjects(items) {
  return items.map((item) => {
    const mesh = matchMeshForObject(item);
    const hasGeometry = !!mesh;
    const visible = !!(mesh && mesh.visible);
    const hidden = !visible;
    const bbox = mesh ? new THREE.Box3().setFromObject(mesh) : null;
    return {
      ...item,
      mesh,
      hasGeometry,
      visible,
      hidden,
      bbox
    };
  });
}

function tagMeshWithIfcMetadata(mesh, item, roomId = "") {
  if (!mesh || !item) return;
  mesh.userData = mesh.userData || {};
  mesh.userData.ifcEntityId = item.ifcEntityId || mesh.userData.ifcEntityId || "";
  mesh.userData.globalId = item.globalId || mesh.userData.globalId || "";
  mesh.userData.ifcType = item.ifcType || mesh.userData.ifcType || "";
  mesh.userData.objectType = item.objectType || mesh.userData.objectType || "";
  mesh.userData.tag = item.tag || mesh.userData.tag || "";
  if (roomId) mesh.userData.roomId = roomId;
}

async function hydrateIfcSemanticInventory() {
  if (DISABLE_RUNTIME_IFC_METADATA) {
    allIfcObjects = [];
    allIfcSpaces = [];
    ifcSemanticInventoryReady = true;
    return allIfcObjects;
  }
  await loadIfcMetadata();
  extractIfcSpaces();
  const hiddenObjects = detectHiddenObjects(extractAllFurnitureAndFixtures());
  allIfcObjects = hiddenObjects;
  for (const item of hiddenObjects) {
    tagMeshWithIfcMetadata(item.mesh, item);
  }
  ifcSemanticInventoryReady = true;
  return hiddenObjects;
}

function ensureIfcSemanticInventory() {
  if (ifcSemanticInventoryReady) return Promise.resolve(allIfcObjects);
  if (ifcHydrationPromise) return ifcHydrationPromise;
  ifcHydrationPromise = hydrateIfcSemanticInventory()
    .catch((error) => {
      ifcHydrationPromise = null;
      throw error;
    });
  return ifcHydrationPromise;
}

function hashStringToIndex(value, modulo) {
  let hash = 0;
  const text = String(value || "");
  for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) - hash) + text.charCodeAt(i);
  return Math.abs(hash) % modulo;
}

function getZoneColor(zone) {
  if (zone?.source === "IfcSpace") {
    const idx = hashStringToIndex(zone.globalId || zone.id || zone.roomName, ROOM_ZONE_PALETTE.length);
    return ROOM_ZONE_PALETTE[idx];
  }
  return ROOM_ZONE_LINE_COLOR;
}

function hideAllRoomBoundaryMeshes() {
  if (!HIDE_ROOM_BOUNDARY_MESHES) return;
  for (const zone of roomZones) {
    if (!zone.mesh) continue;
    zone.mesh.visible = false;
    zone.mesh.traverse((child) => {
      child.visible = false;
    });
  }
}

function buildZoneMesh(bounds, color = ROOM_ZONE_LINE_COLOR, opts = {}) {
  const prominent = !!opts.prominent;
  const fillOpacity = 0;
  const edgeOpacity = 0;
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(size.x, size.y, size.z),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: fillOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  mesh.position.copy(center);
  mesh.userData.prominentFillOpacity = fillOpacity;
  mesh.userData.isProminentBoundary = prominent;
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: edgeOpacity })
  );
  mesh.add(edges);
  mesh.visible = !HIDE_ROOM_BOUNDARY_MESHES;
  return mesh;
}

function reconstructRoomsFromWalls(referencePoint = null) {
  if (!loadedModel) return [];
  const wallBoxes = [];
  const slabBoxes = [];
  loadedModel.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry) return;
    const box = new THREE.Box3().setFromObject(mesh);
    if (isWallLike(mesh)) wallBoxes.push({ mesh, box });
    if (isFloorLike(mesh)) slabBoxes.push({ mesh, box });
  });
  if (referencePoint === null || wallBoxes.length === 0) return [];

  const nearWalls = wallBoxes
    .filter(({ box }) => {
      const clamped = box.clampPoint(referencePoint.clone(), new THREE.Vector3());
      return clamped.distanceTo(referencePoint) < 8;
    });
  if (nearWalls.length < 4) return [];

  let left = -Infinity;
  let right = Infinity;
  let back = -Infinity;
  let front = Infinity;
  const y = referencePoint.y;

  for (const { box } of nearWalls) {
    if (y < box.min.y - 1 || y > box.max.y + 1) continue;
    const center = box.getCenter(new THREE.Vector3());
    if (center.x <= referencePoint.x && box.max.x > left) left = box.max.x;
    if (center.x >= referencePoint.x && box.min.x < right) right = box.min.x;
    if (center.z <= referencePoint.z && box.max.z > back) back = box.max.z;
    if (center.z >= referencePoint.z && box.min.z < front) front = box.min.z;
  }

  if (!Number.isFinite(left) || !Number.isFinite(right) || !Number.isFinite(back) || !Number.isFinite(front)) return [];
  if (right - left < 1.2 || front - back < 1.2) return [];

  let floorY = levelOneY;
  let ceilY = levelOneY + 3;
  for (const { box } of slabBoxes) {
    if (referencePoint.x < box.min.x || referencePoint.x > box.max.x || referencePoint.z < box.min.z || referencePoint.z > box.max.z) continue;
    if (box.max.y <= referencePoint.y + 0.5 && box.max.y >= floorY) floorY = box.max.y;
    if (box.min.y >= referencePoint.y - 0.5 && box.min.y <= ceilY) ceilY = box.min.y;
  }
  if (ceilY - floorY < 1.8) ceilY = floorY + 2.8;

  const bounds = new THREE.Box3(
    new THREE.Vector3(left, floorY, back),
    new THREE.Vector3(right, ceilY, front)
  );
  return [{
    id: "reconstructed-zone",
    source: "reconstructed geometry",
    roomName: "Reconstructed Room",
    longName: "",
    globalId: "",
    bounds,
    center: bounds.getCenter(new THREE.Vector3()),
    surfaces: {
      floorElementId: "",
      ceilingElementId: "",
      wallElementIds: nearWalls.map(({ mesh }) => mesh.uuid),
      doorElementIds: [],
      windowElementIds: []
    }
  }];
}

function clearRoomZoneVisuals() {
  for (const zone of roomZones) {
    if (zone.mesh && zone.mesh.parent) zone.mesh.parent.remove(zone.mesh);
    zone.mesh?.traverse((child) => {
      if (child.geometry) child.geometry.dispose?.();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((mat) => mat.dispose?.());
        else child.material.dispose?.();
      }
    });
  }
}

function disposeZoneMesh(zone) {
  if (!zone?.mesh) return;
  if (zone.mesh.parent) zone.mesh.parent.remove(zone.mesh);
  zone.mesh.traverse((child) => {
    child.geometry?.dispose?.();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach((mat) => mat.dispose?.());
      else child.material.dispose?.();
    }
  });
  zone.mesh = null;
}

function validateMainHallLockPayload(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.__schema !== "gmodel-main-hall-boundary-lock-v1") return null;
  const min = raw.min;
  const max = raw.max;
  if (!min || !max) return null;
  const bx = new THREE.Box3(
    new THREE.Vector3(Number(min.x), Number(min.y), Number(min.z)),
    new THREE.Vector3(Number(max.x), Number(max.y), Number(max.z)),
  );
  const sz = bx.getSize(new THREE.Vector3());
  if (!Number.isFinite(sz.x) || !Number.isFinite(sz.y) || !Number.isFinite(sz.z)) return null;
  if (sz.x < 0.32 || sz.z < 0.32 || sz.y < 1.45 || sz.y > ROOM_MAX_HEIGHT + 2) return null;
  return {
    zoneId: typeof raw.zoneId === "string" ? raw.zoneId : "",
    matchRoomNameIncludes: typeof raw.matchRoomNameIncludes === "string" ? raw.matchRoomNameIncludes : "",
    bounds: bx,
    savedAt: typeof raw.savedAt === "string" ? raw.savedAt : "",
  };
}

function loadMainHallBoundaryLockFromLocalStorage() {
  try {
    const raw = window.localStorage.getItem(MAIN_HALL_BOUNDARY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const v = validateMainHallLockPayload(parsed);
    if (!v) {
      console.warn(
        "[G-Model] Saved main-hall lock in this browser failed checks (e.g. box narrower/shallower than 0.32 m). "
          + "Using public/config/main-hall-boundary-lock.json instead. Lock again with a larger hall, or Clear Main Hall Lock.",
      );
      return null;
    }
    return v;
  } catch {
    return null;
  }
}

function getResolvedMainHallBoundaryLock() {
  const local = loadMainHallBoundaryLockFromLocalStorage();
  if (local) return local;
  return validateMainHallLockPayload(builtInMainHallLockRaw);
}

/**
 * Same rules as {@link validateMainHallLockPayload}: floor width & depth must each be ≥ 0.32 m.
 * Invalid boxes are not saved; previously, invalid JSON in localStorage was ignored on load (fallback to file).
 */
function buildMainHallBoundaryLockPayloadFromZone(zone) {
  if (!zone?.bounds) {
    return { error: "Choose a room under Room boundary (canvas click or dropdown), then Lock." };
  }
  const payload = {
    __schema: "gmodel-main-hall-boundary-lock-v1",
    savedAt: new Date().toISOString(),
    zoneId: LOCKED_MAIN_HALL_FALLBACK_ZONE_ID,
    copiedFromZoneId: zone.id,
    matchRoomNameIncludes: (zone.roomName || zone.name || "").slice(0, 120),
    min: { x: zone.bounds.min.x, y: zone.bounds.min.y, z: zone.bounds.min.z },
    max: { x: zone.bounds.max.x, y: zone.bounds.max.y, z: zone.bounds.max.z },
  };
  if (!validateMainHallLockPayload(payload)) {
    const sz = zone.bounds.getSize(new THREE.Vector3());
    return {
      error:
        `Main hall lock needs a wider/deeper box (min 0.32 m × 0.32 m on the floor). This selection is ~${sz.x.toFixed(2)} m × ${sz.z.toFixed(2)} m — try another boundary mode, detect again, or pick the full hall in the dropdown.`,
    };
  }
  return { payload };
}

function validateToiletBoundaryLockPayload(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.__schema !== "gmodel-toilet-boundary-lock-v1") return null;
  const min = raw.min;
  const max = raw.max;
  if (!min || !max) return null;
  const bx = new THREE.Box3(
    new THREE.Vector3(Number(min.x), Number(min.y), Number(min.z)),
    new THREE.Vector3(Number(max.x), Number(max.y), Number(max.z)),
  );
  const sz = bx.getSize(new THREE.Vector3());
  if (!Number.isFinite(sz.x) || !Number.isFinite(sz.y) || !Number.isFinite(sz.z)) return null;
  if (sz.x < 0.32 || sz.z < 0.32 || sz.y < 1.45 || sz.y > ROOM_MAX_HEIGHT + 2) return null;
  return {
    zoneId: typeof raw.zoneId === "string" ? raw.zoneId : "",
    matchRoomNameIncludes: typeof raw.matchRoomNameIncludes === "string" ? raw.matchRoomNameIncludes : "",
    bounds: bx,
    savedAt: typeof raw.savedAt === "string" ? raw.savedAt : "",
  };
}

function loadToiletBoundaryLockFromLocalStorage() {
  try {
    const raw = window.localStorage.getItem(TOILET_BOUNDARY_STORAGE_KEY);
    if (!raw) return null;
    return validateToiletBoundaryLockPayload(JSON.parse(raw));
  } catch {
    return null;
  }
}

function getResolvedToiletBoundaryLock() {
  const local = loadToiletBoundaryLockFromLocalStorage();
  if (local) return local;
  return validateToiletBoundaryLockPayload(builtInToiletLockRaw);
}

function validateToiletRoomBoundaryLockPayload(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.__schema !== "gmodel-toilet-room-boundary-lock-v1") return null;
  const min = raw.min;
  const max = raw.max;
  if (!min || !max) return null;
  const bx = new THREE.Box3(
    new THREE.Vector3(Number(min.x), Number(min.y), Number(min.z)),
    new THREE.Vector3(Number(max.x), Number(max.y), Number(max.z)),
  );
  const sz = bx.getSize(new THREE.Vector3());
  if (!Number.isFinite(sz.x) || !Number.isFinite(sz.y) || !Number.isFinite(sz.z)) return null;
  if (sz.x < 0.32 || sz.z < 0.32 || sz.y < 1.45 || sz.y > ROOM_MAX_HEIGHT + 2) return null;
  return {
    zoneId: typeof raw.zoneId === "string" ? raw.zoneId : "",
    matchRoomNameIncludes: typeof raw.matchRoomNameIncludes === "string" ? raw.matchRoomNameIncludes : "",
    bounds: bx,
    savedAt: typeof raw.savedAt === "string" ? raw.savedAt : "",
  };
}

function loadToiletRoomBoundaryLockFromLocalStorage() {
  try {
    const raw = window.localStorage.getItem(TOILET_ROOM_BOUNDARY_STORAGE_KEY);
    if (!raw) return null;
    return validateToiletRoomBoundaryLockPayload(JSON.parse(raw));
  } catch {
    return null;
  }
}

function getResolvedToiletRoomBoundaryLock() {
  const local = loadToiletRoomBoundaryLockFromLocalStorage();
  if (local) return local;
  return validateToiletRoomBoundaryLockPayload(builtInToiletRoomLockRaw);
}

function validateKitchenBoundaryLockPayload(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.__schema !== "gmodel-kitchen-boundary-lock-v1") return null;
  const min = raw.min;
  const max = raw.max;
  if (!min || !max) return null;
  const bx = new THREE.Box3(
    new THREE.Vector3(Number(min.x), Number(min.y), Number(min.z)),
    new THREE.Vector3(Number(max.x), Number(max.y), Number(max.z)),
  );
  const sz = bx.getSize(new THREE.Vector3());
  if (!Number.isFinite(sz.x) || !Number.isFinite(sz.y) || !Number.isFinite(sz.z)) return null;
  if (sz.x < 0.32 || sz.z < 0.32 || sz.y < 1.45 || sz.y > ROOM_MAX_HEIGHT + 2) return null;
  return {
    zoneId: typeof raw.zoneId === "string" ? raw.zoneId : "",
    matchRoomNameIncludes: typeof raw.matchRoomNameIncludes === "string" ? raw.matchRoomNameIncludes : "",
    bounds: bx,
    savedAt: typeof raw.savedAt === "string" ? raw.savedAt : "",
  };
}

function loadKitchenBoundaryLockFromLocalStorage() {
  try {
    const raw = window.localStorage.getItem(KITCHEN_BOUNDARY_STORAGE_KEY);
    if (!raw) return null;
    return validateKitchenBoundaryLockPayload(JSON.parse(raw));
  } catch {
    return null;
  }
}

function getResolvedKitchenBoundaryLock() {
  const local = loadKitchenBoundaryLockFromLocalStorage();
  if (local) return local;
  return validateKitchenBoundaryLockPayload(builtInKitchenLockRaw);
}

/** Green wireframe — always canonical kitchen slot (same pattern as blue main hall). */
function applyKitchenBoundaryLock(payloadOrRaw, opts = {}) {
  const skipSelectRepair = !!opts.skipSelectRepair;
  const data = payloadOrRaw?.bounds
    ? payloadOrRaw
    : validateKitchenBoundaryLockPayload(payloadOrRaw);
  if (!data || !loadedModel) return false;

  const bounds = data.bounds.clone();
  let zone = roomZones.find((z) => z.id === LOCKED_KITCHEN_FALLBACK_ZONE_ID);
  if (!zone) {
    zone = {
      id: LOCKED_KITCHEN_FALLBACK_ZONE_ID,
      source: LOCKED_KITCHEN_ZONE_SOURCE,
      roomName: LOCKED_KITCHEN_ZONE_NAME,
      longName: "",
      globalId: "",
      bounds: bounds.clone(),
      center: bounds.getCenter(new THREE.Vector3()),
      surfaces: {
        floorElementId: "locked-kitchen-floor",
        ceilingElementId: "locked-kitchen-ceiling",
        wallElementIds: [],
        doorElementIds: [],
        windowElementIds: [],
      },
      name: LOCKED_KITCHEN_ZONE_NAME,
      color: ROOM_ZONE_PALETTE[1],
      anchorY: bounds.getCenter(new THREE.Vector3()).y,
    };
    roomZones.push(zone);
  }

  zone.source = LOCKED_KITCHEN_ZONE_SOURCE;
  zone.roomName = LOCKED_KITCHEN_ZONE_NAME;
  zone.name = zone.roomName;
  zone.color = ROOM_ZONE_PALETTE[1];

  disposeZoneMesh(zone);
  zone.bounds.copy(bounds);
  zone.center = bounds.getCenter(new THREE.Vector3());
  zone.anchorY = zone.center.y;
  zone.mesh = buildZoneMesh(zone.bounds, zone.color ?? getZoneColor(zone), { prominent: true });
  scene.add(zone.mesh);

  refreshRoomSelectOptions();
  if (!skipSelectRepair) {
    const prevId = selectedRoomId;
    if (prevId && roomZones.some((z) => z.id === prevId)) setSelectedRoom(prevId, false);
    else setSelectedRoom(zone.id, false);
  }
  return true;
}

function applyMainHallBoundaryLock(payloadOrRaw, opts = {}) {
  const skipSelectRepair = !!opts.skipSelectRepair;
  const data = payloadOrRaw?.bounds
    ? payloadOrRaw
    : validateMainHallLockPayload(payloadOrRaw);
  if (!data || !loadedModel) return false;

  const bounds = data.bounds.clone();
  /** Always bind min/max to the canonical blue “Main hall” slot — never to an arbitrary IFC zone id from older saves. */
  let zone = roomZones.find((z) => z.id === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID);
  if (!zone) {
    zone = {
      id: LOCKED_MAIN_HALL_FALLBACK_ZONE_ID,
      source: "locked main hall boundary",
      roomName: "Main hall (locked boundary)",
      longName: "",
      globalId: "",
      bounds: bounds.clone(),
      center: bounds.getCenter(new THREE.Vector3()),
      surfaces: {
        floorElementId: "locked-floor",
        ceilingElementId: "locked-ceiling",
        wallElementIds: [],
        doorElementIds: [],
        windowElementIds: [],
      },
      name: "Main hall (locked boundary)",
      color: ROOM_ZONE_LINE_COLOR,
      anchorY: bounds.getCenter(new THREE.Vector3()).y,
    };
    roomZones.push(zone);
  }

  disposeZoneMesh(zone);
  zone.bounds.copy(bounds);
  zone.center = bounds.getCenter(new THREE.Vector3());
  zone.anchorY = zone.center.y;
  zone.mesh = buildZoneMesh(zone.bounds, zone.color ?? getZoneColor(zone), { prominent: true });
  scene.add(zone.mesh);

  refreshRoomSelectOptions();
  if (!skipSelectRepair) {
    const prevId = selectedRoomId;
    if (prevId && roomZones.some((z) => z.id === prevId)) setSelectedRoom(prevId, false);
    else setSelectedRoom(zone.id, false);
  }
  return true;
}

function applyToiletBoundaryLock(payloadOrRaw, opts = {}) {
  const skipSelectRepair = !!opts.skipSelectRepair;
  const data = payloadOrRaw?.bounds
    ? payloadOrRaw
    : validateToiletBoundaryLockPayload(payloadOrRaw);
  if (!data || !loadedModel) return false;

  const bounds = data.bounds.clone();
  let zone = null;

  if (data.zoneId) zone = roomZones.find((z) => z.id === data.zoneId);
  if (!zone && data.matchRoomNameIncludes) {
    const needle = data.matchRoomNameIncludes.trim().toLowerCase();
    if (needle.length > 0) {
      zone = roomZones.find((z) => `${z.roomName || ""} ${z.name || ""}`.toLowerCase().includes(needle));
    }
  }

  if (!zone) {
    const lockedIdx = roomZones.findIndex((z) => z.id === LOCKED_TOILET_FALLBACK_ZONE_ID);
    if (lockedIdx >= 0) {
      zone = roomZones[lockedIdx];
    } else {
      zone = {
        id: LOCKED_TOILET_FALLBACK_ZONE_ID,
        source: LOCKED_TOILET_ZONE_SOURCE,
        roomName: LOCKED_TOILET_ZONE_ROOM_NAME,
        longName: "",
        globalId: "",
        bounds: bounds.clone(),
        center: bounds.getCenter(new THREE.Vector3()),
        surfaces: {
          floorElementId: "locked-toilet-floor",
          ceilingElementId: "locked-toilet-ceiling",
          wallElementIds: [],
          doorElementIds: [],
          windowElementIds: [],
        },
        name: LOCKED_TOILET_ZONE_ROOM_NAME,
        color: ROOM_ZONE_PALETTE[4],
        anchorY: bounds.getCenter(new THREE.Vector3()).y,
      };
      roomZones.push(zone);
    }
  }

  if (zone?.id === LOCKED_TOILET_FALLBACK_ZONE_ID) {
    zone.source = LOCKED_TOILET_ZONE_SOURCE;
    zone.roomName = LOCKED_TOILET_ZONE_ROOM_NAME;
    zone.name = zone.roomName;
    zone.color = ROOM_ZONE_PALETTE[4];
  }

  disposeZoneMesh(zone);
  zone.bounds.copy(bounds);
  zone.center = bounds.getCenter(new THREE.Vector3());
  zone.anchorY = zone.center.y;
  zone.mesh = buildZoneMesh(zone.bounds, zone.color ?? getZoneColor(zone), { prominent: true });
  scene.add(zone.mesh);

  refreshRoomSelectOptions();
  if (!skipSelectRepair) {
    const prevId = selectedRoomId;
    if (prevId && roomZones.some((z) => z.id === prevId)) setSelectedRoom(prevId, false);
    else setSelectedRoom(zone.id, false);
  }
  return true;
}

function applyToiletRoomBoundaryLock(payloadOrRaw, opts = {}) {
  const skipSelectRepair = !!opts.skipSelectRepair;
  const data = payloadOrRaw?.bounds
    ? payloadOrRaw
    : validateToiletRoomBoundaryLockPayload(payloadOrRaw);
  if (!data || !loadedModel) return false;

  const bounds = data.bounds.clone();
  let zone = null;

  if (data.zoneId) zone = roomZones.find((z) => z.id === data.zoneId);
  if (!zone && data.matchRoomNameIncludes) {
    const needle = data.matchRoomNameIncludes.trim().toLowerCase();
    if (needle.length > 0) {
      zone = roomZones.find((z) => `${z.roomName || ""} ${z.name || ""}`.toLowerCase().includes(needle));
    }
  }

  if (!zone) {
    const lockedIdx = roomZones.findIndex((z) => z.id === LOCKED_TOILET_ROOM_FALLBACK_ZONE_ID);
    if (lockedIdx >= 0) {
      zone = roomZones[lockedIdx];
    } else {
      zone = {
        id: LOCKED_TOILET_ROOM_FALLBACK_ZONE_ID,
        source: LOCKED_TOILET_ROOM_ZONE_SOURCE,
        roomName: LOCKED_TOILET_ROOM_ZONE_NAME,
        longName: "",
        globalId: "",
        bounds: bounds.clone(),
        center: bounds.getCenter(new THREE.Vector3()),
        surfaces: {
          floorElementId: "locked-toilet-room-floor",
          ceilingElementId: "locked-toilet-room-ceiling",
          wallElementIds: [],
          doorElementIds: [],
          windowElementIds: [],
        },
        name: LOCKED_TOILET_ROOM_ZONE_NAME,
        color: ROOM_ZONE_PALETTE[3],
        anchorY: bounds.getCenter(new THREE.Vector3()).y,
      };
      roomZones.push(zone);
    }
  }

  if (zone?.id === LOCKED_TOILET_ROOM_FALLBACK_ZONE_ID) {
    zone.source = LOCKED_TOILET_ROOM_ZONE_SOURCE;
    zone.roomName = LOCKED_TOILET_ROOM_ZONE_NAME;
    zone.name = zone.roomName;
    zone.color = ROOM_ZONE_PALETTE[3];
  }

  disposeZoneMesh(zone);
  zone.bounds.copy(bounds);
  zone.center = bounds.getCenter(new THREE.Vector3());
  zone.anchorY = zone.center.y;
  zone.mesh = buildZoneMesh(zone.bounds, zone.color ?? getZoneColor(zone), { prominent: true });
  scene.add(zone.mesh);

  refreshRoomSelectOptions();
  if (!skipSelectRepair) {
    const prevId = selectedRoomId;
    if (prevId && roomZones.some((z) => z.id === prevId)) setSelectedRoom(prevId, false);
    else setSelectedRoom(zone.id, false);
  }
  return true;
}

function afterRoomZonesMutated() {
  applyMainHallBoundaryLock(getResolvedMainHallBoundaryLock(), { skipSelectRepair: true });
  applyToiletBoundaryLock(getResolvedToiletBoundaryLock(), { skipSelectRepair: true });
  applyToiletRoomBoundaryLock(getResolvedToiletRoomBoundaryLock(), { skipSelectRepair: true });
  applyKitchenBoundaryLock(getResolvedKitchenBoundaryLock(), { skipSelectRepair: true });
  hideAllRoomBoundaryMeshes();
  refreshRoomSelectOptions();
  const prevId = selectedRoomId;
  if (prevId && roomZones.some((z) => z.id === prevId)) setSelectedRoom(prevId, false);
  else if (roomZones.length) setSelectedRoom(roomZones[0].id, false);
  tryApplyRepoViewerDefaults();
  updateSelectionSummaryUI();
  syncTrainingScoreDisplays();
}

function downloadMainHallBoundaryLockJson(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "main-hall-boundary-lock.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

function fetchMainHallBoundaryLockConfig() {
  fetch(MAIN_HALL_BOUNDARY_CONFIG_URL, liteDevelopedMode ? {} : { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      builtInMainHallLockRaw = json;
      // Re-apply after JSON arrives (first sync pass often ran before this resolved).
      if (loadedModel) afterRoomZonesMutated();
    })
    .catch(() => {});
}

function downloadToiletBoundaryLockJson(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "bedroom-boundary-lock.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

function downloadToiletPropsPlacementJson(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "toilet-props-placement.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

function resolveToiletZoneForTools() {
  let zone = roomZones.find((z) => z.id === LOCKED_TOILET_ROOM_FALLBACK_ZONE_ID);
  if (!zone) zone = roomZones.find((z) => getHazardPresetKindForZone(z) === "toilet");
  if (!zone && selectedRoomId) {
    const sel = roomZones.find((z) => z.id === selectedRoomId);
    if (sel && getHazardPresetKindForZone(sel) === "toilet") zone = sel;
  }
  return zone || null;
}

function fetchToiletBoundaryLockConfig() {
  fetch(TOILET_BOUNDARY_CONFIG_URL, liteDevelopedMode ? {} : { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      builtInToiletLockRaw = json;
      if (loadedModel) afterRoomZonesMutated();
    })
    .catch(() => {});
}

function downloadToiletRoomBoundaryLockJson(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "toilet-room-boundary-lock.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

function fetchToiletRoomBoundaryLockConfig() {
  fetch(TOILET_ROOM_BOUNDARY_CONFIG_URL, liteDevelopedMode ? {} : { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      builtInToiletRoomLockRaw = json;
      if (loadedModel) afterRoomZonesMutated();
    })
    .catch(() => {});
}

function downloadKitchenBoundaryLockJson(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "kitchen-boundary-lock.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

function fetchKitchenBoundaryLockConfig() {
  fetch(KITCHEN_BOUNDARY_CONFIG_URL, liteDevelopedMode ? {} : { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      builtInKitchenLockRaw = json;
      if (loadedModel) afterRoomZonesMutated();
    })
    .catch(() => {});
}

function orderedRoomZonesForRoomSelect() {
  const order = [
    LOCKED_MAIN_HALL_FALLBACK_ZONE_ID,
    LOCKED_KITCHEN_FALLBACK_ZONE_ID,
    LOCKED_TOILET_FALLBACK_ZONE_ID,
    LOCKED_TOILET_ROOM_FALLBACK_ZONE_ID,
  ];
  const seen = new Set();
  const out = [];
  for (const id of order) {
    const z = roomZones.find((x) => x.id === id);
    if (z) {
      out.push(z);
      seen.add(z.id);
    }
  }
  for (const z of roomZones) {
    if (!seen.has(z.id)) out.push(z);
  }
  return out;
}

function lockedRoomSelectPrefix(zoneId) {
  if (zoneId === LOCKED_TOILET_FALLBACK_ZONE_ID) return "[Bedroom] ";
  if (zoneId === LOCKED_TOILET_ROOM_FALLBACK_ZONE_ID) return "[Toilet] ";
  if (zoneId === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID) return "[Main hall] ";
  if (zoneId === LOCKED_KITCHEN_FALLBACK_ZONE_ID) return "[Kitchen] ";
  return "";
}

function refreshRoomSelectOptions() {
  if (!roomSelectEl) return;
  roomSelectEl.innerHTML = "";
  const extOpt = document.createElement("option");
  extOpt.value = "";
  extOpt.textContent = "Exterior of building";
  roomSelectEl.appendChild(extOpt);
  for (const zone of orderedRoomZonesForRoomSelect()) {
    const opt = document.createElement("option");
    opt.value = zone.id;
    opt.textContent = `${lockedRoomSelectPrefix(zone.id)}${zone.name}`;
    roomSelectEl.appendChild(opt);
  }
  roomSelectEl.value = selectedRoomId || "";
}

function setSelectedRoom(zoneId, shouldTeleport = true) {
  const zone = roomZones.find((entry) => entry.id === zoneId);
  if (!zone) return;
  const prevRoomId = selectedRoomId;
  if (prevRoomId && prevRoomId !== zone.id) finalizeRoomTrainingForZone(prevRoomId);
  clearSelectedBedroomHazard();
  resetHazardTagsVisible();
  if (detectHazardsBtn) detectHazardsBtn.disabled = false;
  selectedRoomId = zone.id;

  hideAllRoomBoundaryMeshes();
  if (roomSelectEl) roomSelectEl.value = selectedRoomId;
  if (shouldTeleport) {
    const useMainHallStyleTeleport =
      zone.id === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID
      || getHazardPresetKindForZone(zone) === "main-hall";
    if (useMainHallStyleTeleport) {
      teleportPlayerToMainHallHazardView(zone);
    } else {
      teleportPlayerToRoom(zone);
    }
  }
  selectedRoomData = exportSelectedRoomJSON(zone);
  refreshLocalModelHazardFinding(zone, false);
  drawRoomDebugOverlay(zone);
  if (roomTagBadgeEl) roomTagBadgeEl.textContent = `Detected type: ${selectedRoomData.selectedRoom.detectedRoomType}`;
  syncRoomTagDropdownFromLockedZoneId(zone.id);
  if (
    shouldTeleport
    && (
      zone.id === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID
      || getHazardPresetKindForZone(zone) === "main-hall"
    )
  ) {
    const mhTarget = roomTagManualTargets["level1-main-hall"];
    const usedSaved = mhTarget?.isSet;
    setStatus(
      `Boundary selected: ${zone.name} — ${usedSaved ? `main hall viewpoint (${mhTarget.label})` : "main hall-style viewpoint (centre, facing hazards)"}`,
    );
  } else {
    setStatus(`Boundary selected: ${zone.name}`);
  }
  updateSelectionSummaryUI();
  updateTrainingWorkflowUi();
  trackTrainingEventNow("room_selected", {
    zoneId: zone.id,
    zoneName: zone.name,
    shouldTeleport,
  });
  saveWorkingSessionState();
  showRoomHazardListForZone(zone);
  syncTrainingScoreDisplays();
  void ensureAutoPresetHazardsForSelectedRoom();
}

function setExteriorSelection() {
  const prevRoomId = selectedRoomId;
  if (prevRoomId) finalizeRoomTrainingForZone(prevRoomId);
  clearSelectedBedroomHazard();
  resetHazardTagsVisible();
  if (detectHazardsBtn) detectHazardsBtn.disabled = !frontExteriorScene.built;
  selectedRoomId = null;
  selectedRoomData = exportExteriorSelectedRoomJSON();
  if (roomSelectEl) roomSelectEl.value = "";
  activeRoomTagId = "exterior";
  if (roomTagSelectEl) roomTagSelectEl.value = "exterior";
  if (roomTagBadgeEl) roomTagBadgeEl.textContent = `Detected type: ${selectedRoomData.selectedRoom.detectedRoomType}`;

  hideAllRoomBoundaryMeshes();
  if (debugOverlayGroup) scene.remove(debugOverlayGroup);
  setStatus("Boundary: Exterior — no room zone selected");
  if (frontExteriorScene.built) autoDetectExteriorHazards({ showTags: false });
  showExteriorHazardListPanel();
  updateSelectionSummaryUI();
  updateTrainingWorkflowUi();
  syncTrainingScoreDisplays();
  trackTrainingEventNow("room_selected", {
    zoneId: "",
    zoneName: "Exterior",
    shouldTeleport: false,
  });
  saveWorkingSessionState();
}

/** When Room tag jump picks a locked-boundary tag, mirror that into Detected room and brighten its wireframe (no teleport). */
function syncDetectedRoomFromRoomTagJump(tagId) {
  if (!loadedModel || !roomZones.length) return false;
  let zoneId = null;
  if (tagId === "level1-bedroom1-locked") zoneId = LOCKED_TOILET_FALLBACK_ZONE_ID;
  else if (tagId === "level1-toilet-locked") zoneId = LOCKED_TOILET_ROOM_FALLBACK_ZONE_ID;
  else if (tagId === "level1-kitchen-locked") zoneId = LOCKED_KITCHEN_FALLBACK_ZONE_ID;
  else if (tagId === "level1-kitchen") zoneId = roomZones.find((z) => getHazardPresetKindForZone(z) === "kitchen")?.id || null;
  else if (tagId === "level1-bedroom") zoneId = roomZones.find((z) => getHazardPresetKindForZone(z) === "bedroom")?.id || null;
  else if (tagId === "level1-toilet") zoneId = roomZones.find((z) => getHazardPresetKindForZone(z) === "toilet")?.id || null;
  /** Level 1 main hall: do not auto-switch boundary — hall may be an IFC space id from viewer-defaults.json (blue locked box is optional). */
  if (!zoneId || !roomZones.some((z) => z.id === zoneId)) return false;
  setSelectedRoom(zoneId, false);
  return true;
}

/** Locked zones ↔ viewpoint-tag dropdown only (IFC rooms leave tag unchanged). */
function syncRoomTagDropdownFromLockedZoneId(zoneId) {
  const locked = [
    LOCKED_TOILET_FALLBACK_ZONE_ID,
    LOCKED_TOILET_ROOM_FALLBACK_ZONE_ID,
    LOCKED_MAIN_HALL_FALLBACK_ZONE_ID,
    LOCKED_KITCHEN_FALLBACK_ZONE_ID,
  ];
  if (!locked.includes(zoneId) || !roomTagSelectEl) return;
  let tagId = null;
  if (zoneId === LOCKED_TOILET_FALLBACK_ZONE_ID) tagId = "level1-bedroom1-locked";
  else if (zoneId === LOCKED_TOILET_ROOM_FALLBACK_ZONE_ID) tagId = "level1-toilet-locked";
  else if (zoneId === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID) tagId = "level1-main-hall";
  else if (zoneId === LOCKED_KITCHEN_FALLBACK_ZONE_ID) tagId = "level1-kitchen-locked";
  if (!tagId || !roomTagManualTargets[tagId]) return;
  activeRoomTagId = tagId;
  roomTagSelectEl.value = tagId;
  setManualTargetInputs(tagId);
}

/** Deep-merge repo JSON with optional browser override (same shape as viewer-defaults.json). */
function mergeViewerDefaultsRaw(baseRaw, overrideRaw) {
  const base = baseRaw && typeof baseRaw === "object" ? { ...baseRaw } : {};
  const ovr = overrideRaw && typeof overrideRaw === "object" ? overrideRaw : {};
  const merged = { ...base };
  for (const k of Object.keys(ovr)) {
    if (k === "defaultRoomTagCoords") continue;
    merged[k] = ovr[k];
  }
  if (ovr.defaultRoomTagCoords && typeof ovr.defaultRoomTagCoords === "object") {
    merged.defaultRoomTagCoords = {
      ...(merged.defaultRoomTagCoords && typeof merged.defaultRoomTagCoords === "object"
        ? merged.defaultRoomTagCoords
        : {}),
      ...ovr.defaultRoomTagCoords,
    };
  }
  return merged;
}

function saveViewerDefaultsOverrideToLocalStorage(payload) {
  try {
    window.localStorage.setItem(VIEWER_DEFAULTS_OVERRIDE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch (err) {
    console.warn("Viewer defaults override save failed:", err);
    return false;
  }
}

function validateViewerDefaultsPayload(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.__schema !== "gmodel-viewer-defaults-v1") return null;
  let defaultRoomTagCoords = null;
  const rtc = raw.defaultRoomTagCoords;
  if (rtc && typeof rtc === "object") {
    const out = {};
    for (const tagId of Object.keys(rtc)) {
      if (!Object.prototype.hasOwnProperty.call(roomTagManualTargets, tagId)) continue;
      const c = rtc[tagId];
      const x = Number(c?.x);
      const y = Number(c?.y);
      const z = Number(c?.z);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      out[tagId] = { x, y, z, isSet: !!c?.isSet };
    }
    if (Object.keys(out).length > 0) defaultRoomTagCoords = out;
  }
  return {
    defaultDetectedRoomId: typeof raw.defaultDetectedRoomId === "string" ? raw.defaultDetectedRoomId.trim() : "",
    defaultRoomTagId: typeof raw.defaultRoomTagId === "string" ? raw.defaultRoomTagId.trim() : "",
    defaultRoomTagCoords,
    helpShort: typeof raw.helpShort === "string" ? raw.helpShort.trim() : "",
  };
}

/** Standing XYZ suggestion from zone bounds (centre XZ, floor snap when raycast works). */
function computeSuggestedStandingCoordsForZone(zone) {
  if (!zone?.bounds) return null;
  const b = zone.bounds;
  const cx = b.getCenter(new THREE.Vector3());
  const margin = 0.42;
  const tx = THREE.MathUtils.clamp(cx.x, b.min.x + margin, b.max.x - margin);
  const tz = THREE.MathUtils.clamp(cx.z, b.min.z + margin, b.max.z - margin);
  const floorRef = resolveHazardFloorY(b);
  let y = floorRef + 1.72;
  const sampledFloor = findBestFloorHeightAt(tx, tz, floorRef + 2);
  if (sampledFloor !== null) {
    const rootComp = playerObject ? playerRootToFeet : 0;
    y = sampledFloor + SPAWN_CLEARANCE_Y + FOOT_VISUAL_LIFT - rootComp;
  }
  return { x: tx, y, z: tz };
}

/** Fill Level 1 main hall viewpoint XYZ when repo/local coords absent (session-only until exported). */
function seedMainHallViewpointCoordsFromZone(zone) {
  const target = roomTagManualTargets["level1-main-hall"];
  if (!zone?.bounds || target.isSet) return;
  const sug = computeSuggestedStandingCoordsForZone(zone);
  if (!sug) return;
  target.x = sug.x;
  target.y = sug.y;
  target.z = sug.z;
  target.isSet = true;
  setManualTargetInputs("level1-main-hall");
}

/** Apply committed XYZ from viewer-defaults.json (team baseline). Returns whether anything was applied. */
function applyDefaultRoomTagCoordsFromRepo(coordsObj) {
  if (!coordsObj || typeof coordsObj !== "object") return false;
  let applied = false;
  for (const tagId of Object.keys(coordsObj)) {
    if (!roomTagManualTargets[tagId]) continue;
    const c = coordsObj[tagId];
    const x = Number(c?.x);
    const y = Number(c?.y);
    const z = Number(c?.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    roomTagManualTargets[tagId].x = x;
    roomTagManualTargets[tagId].y = y;
    roomTagManualTargets[tagId].z = z;
    roomTagManualTargets[tagId].isSet = true;
    applied = true;
  }
  setManualTargetInputs(activeRoomTagId);
  return applied;
}

function downloadViewerDefaultsJson(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "viewer-defaults.json";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function peekCoordInputsForTag(tagId) {
  if (!coordXEl || !coordYEl || !coordZEl) return null;
  if ((activeRoomTagId || roomTagSelectEl?.value || "") !== tagId) return null;
  const x = Number(coordXEl.value);
  const y = Number(coordYEl.value);
  const z = Number(coordZEl.value);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  return { x, y, z };
}

function buildViewerDefaultsPayloadFromSelection() {
  const zone = roomZones.find((z) => z.id === selectedRoomId);
  if (!zone) return null;
  const tagId = activeRoomTagId || roomTagSelectEl?.value || "level1-main-hall";
  const tgt = roomTagManualTargets[tagId];
  const fromInputs = peekCoordInputsForTag(tagId);
  const defaultRoomTagCoords = {};
  if (fromInputs) {
    defaultRoomTagCoords[tagId] = { ...fromInputs, isSet: true };
  } else if (
    tgt?.isSet
    && Number.isFinite(Number(tgt.x))
    && Number.isFinite(Number(tgt.y))
    && Number.isFinite(Number(tgt.z))
  ) {
    defaultRoomTagCoords[tagId] = {
      x: Number(tgt.x),
      y: Number(tgt.y),
      z: Number(tgt.z),
      isSet: true,
    };
  } else if (tagId === "level1-main-hall") {
    const sug = computeSuggestedStandingCoordsForZone(zone);
    if (sug) defaultRoomTagCoords[tagId] = { ...sug, isSet: true };
  }
  const helpShort =
    typeof builtInViewerDefaultsRaw === "object" && typeof builtInViewerDefaultsRaw.helpShort === "string"
      ? builtInViewerDefaultsRaw.helpShort.trim()
      : "Boundary + viewpoint tag defaults — replace public/config/viewer-defaults.json after review.";
  const payload = {
    __schema: "gmodel-viewer-defaults-v1",
    __comment: "Exported from construction viewer — copy over public/config/viewer-defaults.json",
    defaultDetectedRoomId: zone.id,
    defaultRoomTagId: tagId,
    helpShort,
  };
  if (Object.keys(defaultRoomTagCoords).length > 0) payload.defaultRoomTagCoords = defaultRoomTagCoords;
  return payload;
}

function updateSelectionSummaryUI() {
  if (!selectionSummaryEl) return;
  const zone = selectedRoomId ? roomZones.find((z) => z.id === selectedRoomId) : null;
  const boundaryLine = zone ? `${lockedRoomSelectPrefix(zone.id)}${zone.name}` : "Exterior (no boundary)";
  const tagLabel = roomTagManualTargets[activeRoomTagId]?.label || activeRoomTagId;
  const hint = viewerDefaultsHelpHint ? ` Note: ${viewerDefaultsHelpHint}` : "";
  selectionSummaryEl.textContent = `Selection — Boundary: ${boundaryLine} | Viewpoint tag: ${tagLabel}.${hint}`;
}

function tryApplyRepoViewerDefaults() {
  if (!loadedModel || repoViewerDefaultsApplied) return;
  if (builtInViewerDefaultsRaw === undefined) {
    updateSelectionSummaryUI();
    return;
  }
  const data = validateViewerDefaultsPayload(builtInViewerDefaultsRaw);
  if (!data) {
    repoViewerDefaultsApplied = true;
    updateSelectionSummaryUI();
    return;
  }
  if (data.helpShort) viewerDefaultsHelpHint = data.helpShort;

  const wantRoom = data.defaultDetectedRoomId;
  const wantTag = data.defaultRoomTagId;

  const roomResolved = wantRoom && roomZones.some((z) => z.id === wantRoom);

  if (roomResolved) setSelectedRoom(wantRoom, false);

  if (wantTag && roomTagManualTargets[wantTag]) {
    activeRoomTagId = wantTag;
    if (roomTagSelectEl) roomTagSelectEl.value = wantTag;
    setManualTargetInputs(wantTag);
    if (!roomResolved) syncDetectedRoomFromRoomTagJump(wantTag);
  } else if (roomResolved) {
    syncRoomTagDropdownFromLockedZoneId(wantRoom);
  }

  const appliedRepoCoords = applyDefaultRoomTagCoordsFromRepo(data.defaultRoomTagCoords);
  if (appliedRepoCoords) saveRoomTagTargets();

  const noRepoMainHallCoords = !data.defaultRoomTagCoords?.["level1-main-hall"];
  if (
    activeRoomTagId === "level1-main-hall"
    && !roomTagManualTargets["level1-main-hall"].isSet
    && selectedRoomId
    && noRepoMainHallCoords
  ) {
    const z = roomZones.find((r) => r.id === selectedRoomId);
    if (z) seedMainHallViewpointCoordsFromZone(z);
  }

  repoViewerDefaultsApplied = true;
  updateSelectionSummaryUI();
  tryApplyStartupViewpoint();
}

function tryApplyStartupViewpoint() {
  if (startupViewpointApplied || !loadedModel || (!playerObject && !useLiteCameraWithoutPlayer())) return false;
  const data = validateViewerDefaultsPayload(builtInViewerDefaultsRaw);
  const wantTag = data?.defaultRoomTagId;
  if (!wantTag || !roomTagManualTargets[wantTag]?.isSet) return false;
  startupViewpointApplied = true;
  applyRoomTagJump(wantTag);
  return true;
}

function fetchViewerDefaultsConfig() {
  fetch(VIEWER_DEFAULTS_CONFIG_URL, liteDevelopedMode ? {} : { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      const base = json ?? {};
      let merged = base;
      try {
        const rawOv = window.localStorage.getItem(VIEWER_DEFAULTS_OVERRIDE_STORAGE_KEY);
        if (rawOv) merged = mergeViewerDefaultsRaw(base, JSON.parse(rawOv));
      } catch {
        /* ignore bad override */
      }
      builtInViewerDefaultsRaw = merged;
      tryApplyRepoViewerDefaults();
    })
    .catch(() => {
      let merged = {};
      try {
        const rawOv = window.localStorage.getItem(VIEWER_DEFAULTS_OVERRIDE_STORAGE_KEY);
        if (rawOv) merged = mergeViewerDefaultsRaw({}, JSON.parse(rawOv));
      } catch {
        /* ignore */
      }
      builtInViewerDefaultsRaw = merged;
      repoViewerDefaultsApplied = false;
      if (loadedModel) tryApplyRepoViewerDefaults();
      else {
        repoViewerDefaultsApplied = true;
        updateSelectionSummaryUI();
      }
    });
}

function refreshHazardModeUI() {
  if (!hazardModeBtn) return;
  hazardModeBtn.textContent = hazardMode ? "Hazard Mode: ON" : "Hazard Mode: OFF";
  hazardModeBtn.classList.toggle("active", hazardMode);
}

/** Construction page only: presets stay off until Hazard mode is ON; turning OFF clears procedural meshes. */
function applyConstructionHazardModeSideEffects() {
  if (!lockMainHallBoundaryBtn) return;
  if (hazardMode) {
    void ensureAutoPresetHazardsForSelectedRoom();
  } else {
    clearHazards();
    lastAutoPresetZoneId = null;
    lastAutoPresetKind = null;
  }
}

function getSelectedRoomZone() {
  return roomZones.find((entry) => entry.id === selectedRoomId) || null;
}

function getBedroomHazardRoot() {
  return scene.getObjectByName(BEDROOM_HAZARD_ROOT_NAME) || null;
}

function clearSelectedBedroomHazard() {
  selectedBedroomHazard = null;
  if (!selectedBedroomHazardHelper) return;
  if (selectedBedroomHazardHelper.parent) selectedBedroomHazardHelper.parent.remove(selectedBedroomHazardHelper);
  selectedBedroomHazardHelper.geometry?.dispose?.();
  selectedBedroomHazardHelper.material?.dispose?.();
  selectedBedroomHazardHelper = null;
}

function refreshSelectedBedroomHazardHelper() {
  if (!selectedBedroomHazard || !selectedBedroomHazard.parent) {
    clearSelectedBedroomHazard();
    return;
  }
  if (!selectedBedroomHazardHelper) {
    selectedBedroomHazardHelper = new THREE.BoxHelper(selectedBedroomHazard, BEDROOM_HAZARD_SELECTION_COLOR);
    scene.add(selectedBedroomHazardHelper);
  }
  selectedBedroomHazardHelper.setFromObject(selectedBedroomHazard);
}

function selectBedroomHazard(object) {
  if (!object) {
    clearSelectedBedroomHazard();
    return;
  }
  selectedBedroomHazard = object;
  refreshSelectedBedroomHazardHelper();
}

function findTopLevelBedroomHazardObject(object) {
  const root = getBedroomHazardRoot();
  if (!root || !object) return null;
  let cursor = object;
  while (cursor && cursor.parent && cursor.parent !== root) cursor = cursor.parent;
  if (!cursor || cursor.parent !== root) return null;
  return cursor;
}

function pickBedroomHazardFromEvent(event) {
  const root = getBedroomHazardRoot();
  if (!root) return null;
  const ndc = getMouseNdc(event);
  interactionRaycaster.setFromCamera(ndc, camera);
  const hits = interactionRaycaster.intersectObject(root, true);
  for (const hit of hits) {
    const picked = findTopLevelBedroomHazardObject(hit.object);
    if (picked) return picked;
  }
  return null;
}

function tryHandleBedroomHazardInteraction(event) {
  const zone = getSelectedRoomZone();
  if (!zone || getHazardPresetKindForZone(zone) !== "bedroom") return false;
  const root = getBedroomHazardRoot();
  if (!root) return false;

  // Cast once and reuse hits for both passes — avoids duplicate raycasts.
  const ndc = getMouseNdc(event);
  interactionRaycaster.setFromCamera(ndc, camera);
  const allHits = interactionRaycaster.intersectObject(root, true);

  // Pass 1: scan ALL hits for a hazardMarker group. The large invisible trigger
  // cylinder ensures every hit near a marker is included even when the floor
  // plane registers first (geometrically closer hits appear first in the array,
  // but we intentionally check every entry so markers are never missed).
  for (const hit of allHits) {
    const top = findTopLevelBedroomHazardObject(hit.object);
    if (top?.userData?.type === "hazardMarker" && top.userData.hazardId) {
      if (openRegisteredHazardByHazardId(top.userData.hazardId)) return true;
    }
  }

  // Pass 2: no hazardMarker hit — fall back to the original select/move logic.
  let pickedHazard = null;
  for (const hit of allHits) {
    const picked = findTopLevelBedroomHazardObject(hit.object);
    if (picked) { pickedHazard = picked; break; }
  }

  if (pickedHazard) {
    selectBedroomHazard(pickedHazard);
    const label = pickedHazard.name || pickedHazard.type || "bedroom hazard";
    setStatus(`Bedroom hazard selected: ${label}. Click a new spot on the bedroom floor to move it.`);
    return true;
  }

  if (!selectedBedroomHazard) return false;

  const floorPoint = pickFloorPointFromEvent(event);
  if (!floorPoint) {
    setStatus("Selected bedroom hazard is waiting for a floor click.");
    return true;
  }
  if (!floorPointInsideRoomZone(zone, floorPoint)) {
    setStatus(`Move blocked: click the floor inside ${zone.name}.`);
    return true;
  }

  const sourceFloorY = resolveHazardFloorY(zone.bounds);
  selectedBedroomHazard.position.x = floorPoint.x;
  selectedBedroomHazard.position.z = floorPoint.z;
  selectedBedroomHazard.position.y += floorPoint.y - sourceFloorY;
  selectedBedroomHazard.updateMatrixWorld(true);
  refreshSelectedBedroomHazardHelper();
  const label = selectedBedroomHazard.name || selectedBedroomHazard.type || "Bedroom hazard";
  setStatus(`${label} moved in ${zone.name}. Click another hazard to switch selection, or click floor again to reposition it.`);
  return true;
}

function buildRoomZones(model, modelBox, clickPoint = null) {
  repoViewerDefaultsApplied = false;
  builtInViewerDefaultsRaw = undefined;
  viewerDefaultsHelpHint = "";
  clearRoomZoneVisuals();
  const spaces = extractIfcSpaces()
    .filter((space) => space.bounds)
    .filter((space) => {
      const size = space.bounds.getSize(new THREE.Vector3());
      const area = size.x * size.z;
      const hasFloor = !!space.surfaces?.floorElementId;
      const wallCount = space.surfaces?.wallElementIds?.length || 0;
      return size.y >= ROOM_MIN_HEIGHT && area >= 2.5 && area <= ROOM_MAX_AREA && hasFloor && wallCount >= 2;
    });
  const candidates = spaces.length > 0
    ? spaces.map((space) => ({
      id: space.id,
      source: "IfcSpace",
      roomName: space.roomName || "Unnamed Room",
      longName: space.longName || "",
      globalId: space.globalId || "",
      bounds: space.bounds.clone(),
      center: space.center.clone(),
      surfaces: space.surfaces
    }))
    : reconstructRoomsFromWalls(clickPoint || modelCenter.clone());

  roomZones = candidates.map((zone) => ({
    ...zone,
    name: zone.roomName,
    color: getZoneColor(zone),
    mesh: buildZoneMesh(zone.bounds, getZoneColor(zone)),
    anchorY: zone.center.y
  }));
  for (const zone of roomZones) scene.add(zone.mesh);
  hideAllRoomBoundaryMeshes();
  selectedRoomId = roomZones.length > 0 ? roomZones[0].id : null;
  refreshRoomSelectOptions();
  if (roomZones.length === 0) setStatus("No room zone found from IFC metadata/geometry at this location");
  afterRoomZonesMutated();
  fetchMainHallBoundaryLockConfig();
  fetchToiletBoundaryLockConfig();
  fetchToiletRoomBoundaryLockConfig();
  fetchKitchenBoundaryLockConfig();
  fetchViewerDefaultsConfig();
}

function teleportPlayerToRoom(zone) {
  if (!playerObject) return;
  const center = zone.bounds.getCenter(new THREE.Vector3());
  playerObject.position.x = center.x;
  playerObject.position.z = center.z;
  const sampledFloor = findBestFloorHeightAt(center.x, center.z, lastSafePlayerY + playerRootToFeet);
  if (sampledFloor !== null) {
    playerObject.position.y = sampledFloor + SPAWN_CLEARANCE_Y + FOOT_VISUAL_LIFT - playerRootToFeet;
    lastSafePlayerY = playerObject.position.y;
  }
  snapPlayerToGround();
  resolveHorizontalPenetration();
  snapPlayerToGround();
  updateFollowCamera();
  const typeInfo = classifyRoomType(zone, assignObjectsToRoom(zone, allIfcObjects));
  const roomTag = computeRoomTag(zone, typeInfo.detectedRoomType);
  setStatus(`Selected ${zone.name} (${roomTag}) | teleported`);
}

/** Stand at bedroom floor centre (same spot as the dropped safety cone) facing the electrical / conduit wall (min-X). */
function teleportPlayerToBedroomHazardView(zone) {
  if (!playerObject || !zone?.bounds) return;
  const b = zone.bounds;
  const center = b.getCenter(new THREE.Vector3());
  const margin = 0.42;
  const tx = THREE.MathUtils.clamp(center.x, b.min.x + margin, b.max.x - margin);
  const tz = THREE.MathUtils.clamp(center.z, b.min.z + margin, b.max.z - margin);
  playerObject.position.x = tx;
  playerObject.position.z = tz;
  const sampledFloor = findBestFloorHeightAt(tx, tz, lastSafePlayerY + playerRootToFeet);
  if (sampledFloor !== null) {
    playerObject.position.y = sampledFloor + SPAWN_CLEARANCE_Y + FOOT_VISUAL_LIFT - playerRootToFeet;
    lastSafePlayerY = playerObject.position.y;
  }
  snapPlayerToGround();
  resolveHorizontalPenetration();
  snapPlayerToGround();
  const wallLookAtX = b.min.x + 0.22;
  const wallLookAtZ = center.z;
  playerYaw = Math.atan2(wallLookAtX - tx, wallLookAtZ - tz);
  playerObject.rotation.y = playerYaw + PLAYER_FORWARD_OFFSET;
  updateFollowCamera();
  setStatus(
    `Dropped you on the safety cone spot (room centre) — look toward the min-X wall for the electrical box / PVC (X=${tx.toFixed(2)} Z=${tz.toFixed(2)}).`,
  );
}

/** Main hall: saved Level 1 main hall jump XYZ when set; otherwise room centre facing min-X (electrical / cable hazards). */
function teleportPlayerToMainHallHazardView(zone) {
  if (!playerObject || !zone?.bounds) return;
  const b = zone.bounds;
  const center = b.getCenter(new THREE.Vector3());
  const mhTarget = roomTagManualTargets["level1-main-hall"];
  const treatAsMainHallView =
    zone.id === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID
    || getHazardPresetKindForZone(zone) === "main-hall";
  const useSavedJump = mhTarget?.isSet && treatAsMainHallView;

  if (useSavedJump) {
    playerObject.position.set(mhTarget.x, mhTarget.y, mhTarget.z);
    const sampledFloor = findBestFloorHeightAt(mhTarget.x, mhTarget.z, mhTarget.y + playerRootToFeet);
    if (sampledFloor !== null) {
      playerObject.position.y = sampledFloor + SPAWN_CLEARANCE_Y + FOOT_VISUAL_LIFT - playerRootToFeet;
      lastSafePlayerY = playerObject.position.y;
    }
  } else {
    const margin = 0.42;
    const tx = THREE.MathUtils.clamp(center.x, b.min.x + margin, b.max.x - margin);
    const tz = THREE.MathUtils.clamp(center.z, b.min.z + margin, b.max.z - margin);
    playerObject.position.x = tx;
    playerObject.position.z = tz;
    const sampledFloor = findBestFloorHeightAt(tx, tz, lastSafePlayerY + playerRootToFeet);
    if (sampledFloor !== null) {
      playerObject.position.y = sampledFloor + SPAWN_CLEARANCE_Y + FOOT_VISUAL_LIFT - playerRootToFeet;
      lastSafePlayerY = playerObject.position.y;
    }
  }

  snapPlayerToGround();
  resolveHorizontalPenetration();
  snapPlayerToGround();

  const wallLookAtX = b.min.x + 0.22;
  const wallLookAtZ = center.z;
  const px = playerObject.position.x;
  const pz = playerObject.position.z;
  playerYaw = Math.atan2(wallLookAtX - px, wallLookAtZ - pz);
  playerObject.rotation.y = playerYaw + PLAYER_FORWARD_OFFSET;
  updateFollowCamera();
}

function getMouseNdc(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  return pointerNdc;
}

function inspectSceneObjectFromEvent(event) {
  const ndc = getMouseNdc(event);
  interactionRaycaster.setFromCamera(ndc, camera);
  const hits = interactionRaycaster.intersectObjects(scene.children, true);
  const picked = hits.find((hit) => hit.object?.isMesh)?.object || null;
  if (!picked) {
    setStatus("Inspector: no mesh found under cursor.");
    return false;
  }
  const materialList = []
    .concat(Array.isArray(picked.material) ? picked.material : [picked.material])
    .filter(Boolean)
    .map((mat) => mat.name || "(unnamed)");
  const info = {
    name: picked.name || "(unnamed)",
    parent: picked.parent?.name || "(none)",
    geometry: picked.geometry?.name || "(unnamed)",
    material: materialList.join(", ") || "(none)",
    color: []
      .concat(Array.isArray(picked.material) ? picked.material : [picked.material])
      .filter((mat) => mat?.color)
      .map((mat) => `#${mat.color.getHexString()}`)
      .join(", ") || "(none)",
    ifcType: picked.userData?.ifcType || "",
    objectType: picked.userData?.objectType || "",
    tag: picked.userData?.tag || "",
    sourceText: getArchitecturalMeshSourceText(picked),
    roomObjectId: picked.userData?.roomObjectId || "",
  };
  window.lastSceneInspectorPick = info;
  console.log("Scene inspector pick:", info);
  setStatus(`Inspector: ${info.name} | material ${info.material} | color ${info.color} | ifc ${info.ifcType || "-"}. See console: window.lastSceneInspectorPick`);
  return true;
}

function findZoneForRoomPickObject(hitObject) {
  let o = hitObject;
  while (o) {
    for (const z of roomZones) {
      if (z.mesh && o === z.mesh) return z;
    }
    o = o.parent;
  }
  return null;
}

function getPlayerStandingFootZone() {
  if (!playerObject || !roomZones?.length) return null;
  const foot = new THREE.Vector3(
    playerObject.position.x,
    playerObject.position.y + playerRootToFeet,
    playerObject.position.z,
  );
  for (const z of roomZones) {
    if (floorPointInsideRoomZone(z, foot)) {
      const name = z.name || z.roomName || z.longName || z.id;
      return { id: z.id, name };
    }
  }
  return null;
}

function getRoomZoneForHazardUi() {
  const foot = getPlayerStandingFootZone();
  if (foot?.id) {
    return foot;
  }
  if (selectedRoomId) {
    const sel = roomZones.find((r) => r.id === selectedRoomId);
    if (sel?.id) {
      return { id: sel.id, name: sel.name || sel.roomName || sel.longName || sel.id };
    }
  }
  if (isExteriorTrainingRouteActive() || isExteriorHazardUiActive()) {
    return getExteriorHazardZoneRef();
  }
  const z = getSelectedRoomZone();
  if (z?.id) {
    return { id: z.id, name: z.name || z.roomName || z.longName || z.id };
  }
  return null;
}

function syncLiveRoomHazardBadge() {
  if (!roomTagBadgeEl) return;
  const zone = getPlayerStandingFootZone() || getRoomZoneForHazardUi();
  if (!zone?.id) {
    if (selectedRoomData?.selectedRoom?.detectedRoomType) {
      roomTagBadgeEl.textContent = `Detected type: ${selectedRoomData.selectedRoom.detectedRoomType}`;
    } else {
      roomTagBadgeEl.textContent = "Detected type: Exterior of building";
    }
    return;
  }
  if (zone.id === EXTERIOR_HAZARD_ZONE_ID) {
    const summary = getRoomHazardSummary(zone.id);
    const score = getRoomTrainingScore(zone.id);
    if (summary.total > 0) {
      roomTagBadgeEl.textContent =
        `Exterior of building | Room score: ${score} | Hazards: ${summary.total} total, ${summary.open} open, ${summary.cleared} cleared`;
      return;
    }
    roomTagBadgeEl.textContent = `Exterior of building | Room score: ${score}`;
    return;
  }
  const summary = getRoomHazardSummary(zone.id);
  const score = getRoomTrainingScore(zone.id);
  const localModelSummary = LOCAL_MODEL_HAZARD_ANALYSIS.get(zone.id)?.summary || null;
  const externalSummary = RECREATE_GLOBAL.roomHazardAnalysisByZone.get(zone.id)?.summary || null;
  if (summary.total === 0 && externalSummary) {
    roomTagBadgeEl.textContent =
      `Inside room: ${zone.name} | Room score: ${score} | VLM hazards: ${externalSummary.total} total, `
      + `${externalSummary.immediate_danger} immediate, ${externalSummary.repair_needed} repair-needed`;
    return;
  }
  if (summary.total === 0 && localModelSummary) {
    roomTagBadgeEl.textContent =
      `Inside room: ${zone.name} | Room score: ${score} | Model findings: ${localModelSummary.total} total, `
      + `${localModelSummary.immediate_danger} immediate, ${localModelSummary.repair_needed} repair-needed`;
    return;
  }
  roomTagBadgeEl.textContent =
    `Inside room: ${zone.name} | Room score: ${score} | Hazards: ${summary.total} total, ${summary.open} open, ${summary.cleared} cleared`;
}

function floorPointInsideRoomZone(zone, floorPoint, marginXZ = 0.06, ySlack = 0.55) {
  if (!zone?.bounds || !floorPoint) return false;
  const b = zone.bounds;
  const sz = b.getSize(new THREE.Vector3());
  const m = Math.min(marginXZ, Math.max(0.018, Math.min(sz.x, sz.z) * 0.028));
  const floorRef = resolveHazardFloorY(b);
  const yLow = Math.min(b.min.y, floorRef) - ySlack;
  const yHigh = b.max.y + ySlack;
  if (floorPoint.y < yLow || floorPoint.y > yHigh) return false;
  const edgeSlack = Math.min(0.16, Math.max(0.055, Math.min(sz.x, sz.z) * 0.065));
  return floorPoint.x >= b.min.x + m - edgeSlack
    && floorPoint.x <= b.max.x - m + edgeSlack
    && floorPoint.z >= b.min.z + m - edgeSlack
    && floorPoint.z <= b.max.z - m + edgeSlack;
}

function pickRoomZoneFromEvent(event) {
  const ndc = getMouseNdc(event);
  floorPlacementRaycaster.setFromCamera(ndc, camera);
  const zoneMeshes = roomZones.map((z) => z.mesh).filter(Boolean);
  if (zoneMeshes.length > 0) {
    const zHits = floorPlacementRaycaster.intersectObjects(zoneMeshes, true);
    if (zHits.length > 0) {
      const picked = findZoneForRoomPickObject(zHits[0].object);
      if (picked) return picked;
    }
  }
  const floorPoint = pickFloorPointFromEvent(event);
  if (!floorPoint) return null;
  return getRoomZoneFromClick(floorPoint);
}

function pickFloorPointFromEvent(event) {
  const ndc = getMouseNdc(event);
  floorPlacementRaycaster.setFromCamera(ndc, camera);
  const hits = floorPlacementRaycaster.intersectObjects(collidableMeshes, true);
  for (const hit of hits) {
    if (!hit.face) return hit.point.clone();
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
    const worldNormal = hit.face.normal.clone().applyMatrix3(normalMatrix).normalize();
    if (worldNormal.y > 0.45) return hit.point.clone();
  }
  return null;
}

function createHazardAt(point, zoneHint = null) {
  const hazard = new THREE.Mesh(
    new THREE.BoxGeometry(HAZARD_BOX_SIZE.x, HAZARD_BOX_SIZE.y, HAZARD_BOX_SIZE.z),
    new THREE.MeshBasicMaterial({
      color: HAZARD_LINE_COLOR,
      transparent: true,
      opacity: HAZARD_OPACITY,
      depthWrite: false
    })
  );
  hazard.position.set(point.x, point.y + HAZARD_BOX_SIZE.y * 0.5, point.z);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(hazard.geometry),
    new THREE.LineBasicMaterial({ color: HAZARD_LINE_COLOR, transparent: true, opacity: 0.28 })
  );
  hazard.add(edges);
  scene.add(hazard);
  hazards.push(hazard);
  const z = zoneHint || getSelectedRoomZone();
  const zid = z?.id ?? "_none";
  const zname = z?.name || z?.roomName || z?.longName || "Room";
  registerInteractiveHazard(hazard, {
    zoneId: zid,
    zoneName: zname,
    title: "Floor / zone hazard",
    steps: [
      "Cord off or signal the area so others do not enter until the hazard is controlled.",
      "Remove or fix the source (spills, debris, damaged cover, trip items, etc.).",
      "If you cannot fix it immediately, escalate to your supervisor and log per site rules.",
      "Re-inspect before releasing the area.",
    ],
  });
}

function clearPickedPointMarkers() {
  while (pickedPointMarkers.length > 0) {
    const marker = pickedPointMarkers.pop();
    if (!marker) continue;
    if (marker.parent) marker.parent.remove(marker);
    marker.geometry?.dispose?.();
    if (Array.isArray(marker.material)) marker.material.forEach((mat) => mat.dispose?.());
    else marker.material?.dispose?.();
  }
}

function clearCollisionDebugVisuals() {
  if (!collisionDebugGroup) return;
  scene.remove(collisionDebugGroup);
  collisionDebugGroup.traverse((child) => {
    child.geometry?.dispose?.();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach((mat) => mat.dispose?.());
      else child.material.dispose?.();
    }
  });
  collisionDebugGroup = null;
}

function updateCollisionDebugVisuals() {
  if (!collisionDebugMode || !playerObject) {
    clearCollisionDebugVisuals();
    return;
  }
  clearCollisionDebugVisuals();

  collisionDebugGroup = new THREE.Group();
  const baseFootY = playerObject.position.y + playerRootToFeet;

  for (const h of PLAYER_COLLISION_SCAN_HEIGHTS) {
    const ring = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 24 }, (_, i) => {
          const t = (i / 24) * Math.PI * 2;
          return new THREE.Vector3(
            playerObject.position.x + Math.cos(t) * PLAYER_COLLISION_RADIUS,
            baseFootY + h,
            playerObject.position.z + Math.sin(t) * PLAYER_COLLISION_RADIUS
          );
        })
      ),
      new THREE.LineBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.95 })
    );
    collisionDebugGroup.add(ring);

    for (let i = 0; i < PLAYER_COLLISION_RAY_COUNT; i += 1) {
      const angle = (i / PLAYER_COLLISION_RAY_COUNT) * Math.PI * 2;
      const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const origin = new THREE.Vector3(playerObject.position.x, baseFootY + h, playerObject.position.z);
      const rayEnd = origin.clone().addScaledVector(dir, PLAYER_COLLISION_RADIUS + PLAYER_COLLISION_MARGIN);
      const rayLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([origin, rayEnd]),
        new THREE.LineBasicMaterial({ color: 0x16a34a, transparent: true, opacity: 0.8 })
      );
      collisionDebugGroup.add(rayLine);
    }
  }
  scene.add(collisionDebugGroup);
}

function addPickedPoint(point) {
  pickedBoundaryPoints.push(point.clone());
  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 12, 12),
    new THREE.MeshBasicMaterial({ color: HAZARD_LINE_COLOR, transparent: true, opacity: 0.95 })
  );
  marker.position.copy(point);
  scene.add(marker);
  pickedPointMarkers.push(marker);
}

function setPointPickMode(enabled) {
  pointPickMode = enabled;
  if (pointPickModeBtn) {
    pointPickModeBtn.textContent = enabled ? "Point Pick: ON" : "Point Pick: OFF";
    pointPickModeBtn.classList.toggle("active", enabled);
  }
  setStatus(enabled
    ? "Point pick mode ON: click floor/wall points, then Build Zone From Points"
    : "Point pick mode OFF");
}

function buildBoundaryZoneFromPickedPoints() {
  if (pickedBoundaryPoints.length < 2) {
    setStatus("Pick at least 2 points to build a boundary zone");
    return;
  }

  const bounds = new THREE.Box3();
  for (const point of pickedBoundaryPoints) bounds.expandByPoint(point);

  const width = bounds.max.x - bounds.min.x;
  const depth = bounds.max.z - bounds.min.z;
  if (width < 0.5 || depth < 0.5) {
    setStatus("Picked points are too close. Select wider room boundary points.");
    return;
  }

  if (bounds.max.y - bounds.min.y < 1.8) {
    const floorY = findWalkableHeightAt(
      (bounds.min.x + bounds.max.x) * 0.5,
      (bounds.min.z + bounds.max.z) * 0.5
    );
    const minY = floorY !== null ? floorY : bounds.min.y;
    bounds.min.y = minY;
    bounds.max.y = minY + 2.8;
  }

  const zoneData = {
    id: `picked-zone-${Date.now()}`,
    source: "manual picked points",
    roomName: "Manual Picked Zone",
    longName: "",
    globalId: "",
    bounds,
    center: bounds.getCenter(new THREE.Vector3()),
    surfaces: {
      floorElementId: "picked-floor",
      ceilingElementId: "picked-ceiling",
      wallElementIds: ["picked-wall-1", "picked-wall-2", "picked-wall-3", "picked-wall-4"],
      doorElementIds: [],
      windowElementIds: []
    }
  };

  const zone = {
    ...zoneData,
    name: zoneData.roomName,
    mesh: buildZoneMesh(zoneData.bounds),
    anchorY: zoneData.center.y
  };
  roomZones.push(zone);
  scene.add(zone.mesh);
  refreshRoomSelectOptions();
  setSelectedRoom(zone.id, false);
  setStatus(`Manual zone created from ${pickedBoundaryPoints.length} picked points`);
  afterRoomZonesMutated();
}

function clearHazards() {
  clearHazardBriefingRegistry();
  clearSelectedBedroomHazard();
  disposeLocalModelHazardMarkers();
  roomWorkerMixers.clear();
  roomHazardActorUpdaters.clear();
  for (const nm of ["construction_site_hazard_props", "construction_ceiling_damage_root", "bedroom_reference_hazard_root"]) {
    const extra = scene.getObjectByName(nm);
    if (!extra) continue;
    if (extra.parent) extra.parent.remove(extra);
    extra.traverse((child) => {
      if (child.geometry) child.geometry.dispose?.();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((mat) => mat.dispose?.());
        else child.material.dispose?.();
      }
    });
  }
  while (hazards.length > 0) {
    const hazard = hazards.pop();
    if (!hazard) continue;
    if (hazard.parent) hazard.parent.remove(hazard);
    hazard.traverse((child) => {
      if (child.geometry) child.geometry.dispose?.();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((mat) => mat.dispose?.());
        else child.material.dispose?.();
      }
    });
  }
  if (selectedRoomId) {
    const zone = roomZones.find((entry) => entry.id === selectedRoomId);
    if (zone?.id) LOCAL_MODEL_HAZARD_ANALYSIS.set(zone.id, { grouped: [], summary: summarizeGroupedHazards([]) });
  }
}

const HAZARD_UI_SKIP_OBJECT_NAMES = new Set([
  "kitchen_grey_floor_overlay",
  "bedroom_procedural_grey_floor_overlay",
  "main_hall_clean_floor_overlay",
]);

const MODEL_HAZARD_SCAN_PATTERN = /electrical|panel|switchboard|distribution|wire|wiring|cable|conduit|spill|wet|moisture|leak|crack|damaged|damage|slab|ceiling|lintel|opening|void|pit|shaft|ladder|scaffold|rubble|debris|bucket|material|stack|storage|paint|bag|tool|hammer|fastener|rope/i;

/**
 * Registers preset meshes/groups from `hazards[]` so auto-detect / room list are not stuck at 0.
 * Skips large floor overlays and room-filling slabs. Call after Generate Hazards finishes for this zone.
 */
function registerPresetHazardsForUiAfterGenerate(zone, { skipModelFinding = false } = {}) {
  if (!zone?.id || !zone.bounds) return;
  const zname = zone.name || zone.roomName || zone.longName || zone.id;
  const roomSz = zone.bounds.getSize(new THREE.Vector3());
  const roomFootprint = Math.max(roomSz.x * roomSz.z, 1e-6);
  const maxList = 32;
  const candidates = [];
  for (const obj of hazards) {
    if (!obj?.isObject3D) continue;
    if (obj.type !== "Mesh" && obj.type !== "Group") continue;
    if (HAZARD_UI_SKIP_OBJECT_NAMES.has(obj.name)) continue;
    // Skip objects that carry no hazard identity — no name and no metadata means furniture/structural pieces
    if (!obj.name && !obj.userData?.hazardLogic) continue;
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) continue;
    const c = box.getCenter(new THREE.Vector3());
    if (!floorPointInsideRoomZone(zone, c)) continue;
    const sz = box.getSize(new THREE.Vector3());
    const footprint = sz.x * sz.z;
    if (obj.type === "Mesh") {
      if (sz.y < 0.14 && footprint > roomFootprint * 0.42) continue;
      if (footprint > roomFootprint * 0.88 && sz.y > roomSz.y * 0.82) continue;
    }
    candidates.push(obj);
  }

  const grouped = clusterObjectsForRoomHazardRegistration(candidates).slice(0, maxList);
  for (const entry of grouped) {
    let listMarkerWorldPos = null;
    const explicitPos = entry.object?.userData?.hazardListMarkerWorldPos;
    if (explicitPos && Number.isFinite(explicitPos.x) && Number.isFinite(explicitPos.y) && Number.isFinite(explicitPos.z)) {
      listMarkerWorldPos = explicitPos.clone();
    } else if (entry.center?.clone) {
      listMarkerWorldPos = entry.center.clone();
      listMarkerWorldPos.y += 0.34;
    }
    registerInteractiveHazard(entry.object, {
      zoneId: zone.id,
      zoneName: zname,
      subtype: entry.subtype,
      category: entry.category,
      title: entry.label,
      listLabel: entry.label,
      listMarkerWorldPos,
    });
  }
  if (grouped.length > 0) {
    setStatus(
      `${grouped.length} logical hazard(s) listed for "${zname}" using room-only grouping (nearby rubble/debris counts as one).`,
    );
  }
  showRoomHazardListForZone(zone);
  if (!skipModelFinding) refreshLocalModelHazardFinding(zone, false);
}

function collectModelHazardCandidatesForZone(zone) {
  if (!zone?.bounds || !loadedModel) return [];
  const roomSz = zone.bounds.getSize(new THREE.Vector3());
  const roomFootprint = Math.max(roomSz.x * roomSz.z, 1e-6);
  const candidates = [];
  const seen = new Set();
  loadedModel.traverse((obj) => {
    if (!obj?.isObject3D || obj.type !== "Mesh") return;
    if (seen.has(obj.uuid)) return;
    if (HAZARD_UI_SKIP_OBJECT_NAMES.has(obj.name)) return;
    const rawText = `${obj.name || ""} ${obj.parent?.name || ""} ${obj.userData?.ifcType || ""} ${obj.userData?.objectType || ""}`.trim();
    if (!rawText || !MODEL_HAZARD_SCAN_PATTERN.test(rawText)) return;
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    if (!floorPointInsideRoomZone(zone, c, 0.08, 0.85)) return;
    const sz = box.getSize(new THREE.Vector3());
    const footprint = sz.x * sz.z;
    if (sz.y < 0.05 && footprint > roomFootprint * 0.46) return;
    if (footprint > roomFootprint * 0.92 && sz.y > roomSz.y * 0.9) return;
    seen.add(obj.uuid);
    candidates.push(obj);
  });
  return candidates;
}

function registerDetectedLogicalHazardsForZone(zone, analysis = null) {
  const result = analysis || findLogicalHazardsInZone(zone);
  const zname = zone?.name || zone?.roomName || zone?.longName || zone?.id || "Room";
  for (const entry of result.grouped || []) {
    let listMarkerWorldPos = null;
    const explicitPos = entry.object?.userData?.hazardListMarkerWorldPos;
    if (explicitPos && Number.isFinite(explicitPos.x) && Number.isFinite(explicitPos.y) && Number.isFinite(explicitPos.z)) {
      listMarkerWorldPos = explicitPos.clone();
    } else if (entry.center?.clone) {
      listMarkerWorldPos = entry.center.clone();
      listMarkerWorldPos.y += 0.34;
    }
    registerInteractiveHazard(entry.object, {
      zoneId: zone.id,
      zoneName: zname,
      subtype: entry.subtype,
      category: entry.category,
      title: entry.label,
      listLabel: entry.label,
      listMarkerWorldPos,
    });
  }
  return result;
}

function dedupeLogicalHazardEntries(entries = []) {
  const out = [];
  const seen = new Set();
  for (const entry of entries) {
    const typeKey = entry.subtype || entry.category || "general";
    const key = `${typeKey}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
  }
  return out;
}

function findLogicalHazardsInZone(zone) {
  if (!zone?.id || !zone.bounds) {
    return { grouped: [], summary: summarizeGroupedHazards([]) };
  }
  const roomSz = zone.bounds.getSize(new THREE.Vector3());
  const roomFootprint = Math.max(roomSz.x * roomSz.z, 1e-6);
  const candidates = [];
  for (const obj of hazards) {
    if (!obj?.isObject3D) continue;
    if (obj.type !== "Mesh" && obj.type !== "Group") continue;
    if (HAZARD_UI_SKIP_OBJECT_NAMES.has(obj.name)) continue;
    if (!obj.name && !obj.userData?.hazardLogic) continue;
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) continue;
    const c = box.getCenter(new THREE.Vector3());
    if (!floorPointInsideRoomZone(zone, c)) continue;
    const sz = box.getSize(new THREE.Vector3());
    const footprint = sz.x * sz.z;
    if (obj.type === "Mesh") {
      if (sz.y < 0.14 && footprint > roomFootprint * 0.42) continue;
      if (footprint > roomFootprint * 0.88 && sz.y > roomSz.y * 0.82) continue;
    }
    candidates.push(obj);
  }
  for (const obj of collectModelHazardCandidatesForZone(zone)) {
    if (!candidates.includes(obj)) candidates.push(obj);
  }
  const assignedIfcObjects = assignObjectsToRoom(zone, allIfcObjects);
  const roomType = selectedRoomData?.selectedRoom?.detectedRoomType || classifyRoomType(zone, assignedIfcObjects).detectedRoomType;
  const semanticRoom = buildIfcSemanticRoomModel({
    zone,
    roomType,
    objectsInsideRoom: assignedIfcObjects,
  });
  const semanticHazards = deriveIfcSemanticHazards(semanticRoom);
  const grouped = dedupeLogicalHazardEntries([
    ...clusterObjectsForRoomHazardRegistration(candidates),
    ...semanticHazards,
  ]).map((entry) => ({
    ...entry,
    severity: entry.severity || (entry.subtype === "floor_opening" ? "critical"
      : entry.category === "electrical" ? "high"
      : entry.subtype === "ladder" || entry.subtype === "scaffold" || entry.subtype === "unsafe_scaffold_plank" ? "high"
      : entry.category === "structural" ? "medium"
      : "medium"),
    immediate_danger: typeof entry.immediate_danger === "boolean" ? entry.immediate_danger : (entry.subtype === "floor_opening"
      || entry.category === "electrical"
      || entry.subtype === "ladder"
      || entry.subtype === "scaffold"
      || entry.subtype === "unsafe_scaffold_plank"),
    repair_needed: typeof entry.repair_needed === "boolean" ? entry.repair_needed : entry.category !== "general",
  }));
  return {
    grouped,
    summary: summarizeGroupedHazards(grouped),
  };
}

function refreshLocalModelHazardFinding(zone, announce = false) {
  if (!zone?.id) return null;
  const shouldHydrateIfc = !DISABLE_RUNTIME_IFC_METADATA
    && allIfcObjects.length === 0
    && (!DEFER_IFC_HAZARD_FINDING || announce);
  if (shouldHydrateIfc) {
    void ensureIfcSemanticInventory().then(() => {
      if (!selectedRoomId || selectedRoomId !== zone.id) return;
      selectedRoomData = exportSelectedRoomJSON(zone);
      refreshLocalModelHazardFinding(zone, false);
    }).catch((error) => {
      console.warn("[G-Model] IFC semantic inventory unavailable:", error);
    });
  }
  const analysis = findLogicalHazardsInZone(zone);
  LOCAL_MODEL_HAZARD_ANALYSIS.set(zone.id, analysis);
  syncLocalModelHazardMarkers(zone, analysis);
  if (announce) {
    const byCategory = Object.entries(analysis.summary.by_category || {})
      .map(([key, value]) => `${key}:${value}`)
      .join(", ");
    setStatus(
      `Model finding for ${zone.name || zone.id}: ${analysis.summary.total} grouped hazards`
      + `${byCategory ? ` — ${byCategory}` : ""}`,
    );
  }
  return analysis;
}

function disposeLocalModelHazardMarkers() {
  const group = scene.getObjectByName(LOCAL_MODEL_MARKER_GROUP_NAME);
  if (!group) return;
  if (group.parent) group.parent.remove(group);
  group.traverse((child) => {
    child.geometry?.dispose?.();
    const mat = child.material;
    if (Array.isArray(mat)) mat.forEach((m) => m?.dispose?.());
    else mat?.dispose?.();
    if (mat?.map) mat.map.dispose?.();
  });
}

function syncLocalModelHazardMarkers(zone, analysis) {
  disposeLocalModelHazardMarkers();
  // Gemini tags are drawn once by registerInteractiveHazard → attachListIndexMarker (hazardBriefingModal).
  // Adding floor sprites here duplicated every tag (same #, stacked). Analysis stays in LOCAL_MODEL_HAZARD_* for UI counts only.
  void zone;
  void analysis;
}

function addObjHazard(url, {
  position,
  rotationY = 0,
  targetMaxSize = 0.8,
  color = 0x8b5a2b,
  opacity = 0.92
} = {}) {
  if (!url || !position) return;
  objLoader.load(
    url,
    (root) => {
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 1e-6);
      const s = targetMaxSize / maxDim;
      root.scale.setScalar(s);
      root.rotation.y = rotationY;
      root.position.set(position.x, position.y, position.z);
      root.traverse((child) => {
        if (!child.isMesh) return;
        child.material = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.82,
          metalness: 0.08,
          transparent: opacity < 1,
          opacity
        });
      });
      scene.add(root);
      hazards.push(root);
    },
    undefined,
    (error) => {
      console.warn(`OBJ hazard load failed for ${url}:`, error);
    }
  );
}

function generateKitchenHazardScene(zone) {
  if (!zone) {
    setStatus("No room selected — select a room first.");
    return;
  }
  clearHazards();

  const bounds = zone.bounds;
  const floorY = resolveHazardFloorY(bounds);
  const size = bounds.getSize(new THREE.Vector3());
  const w = size.x;
  const d = size.z;
  function clampX(x, margin) { return THREE.MathUtils.clamp(x, bounds.min.x + margin, bounds.max.x - margin); }
  function clampZ(z, margin) { return THREE.MathUtils.clamp(z, bounds.min.z + margin, bounds.max.z - margin); }

  const kCenter = bounds.getCenter(new THREE.Vector3());
  const kitchenFloorMat = new THREE.MeshBasicMaterial({ color: 0xe3e3e3 });
  const kitchenFloor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), kitchenFloorMat);
  kitchenFloor.rotation.x = -Math.PI / 2;
  kitchenFloor.position.set(kCenter.x, floorY + 0.006, kCenter.z);
  kitchenFloor.receiveShadow = true;
  kitchenFloor.name = "kitchen_grey_floor_overlay";
  kitchenFloor.visible = false;
  scene.add(kitchenFloor);
  hazards.push(kitchenFloor);

  function addOutlineBox(cx, cy, cz, bw, bh, bd) {
    if (!SHOW_KITCHEN_HAZARD_OUTLINE_BOXES) return;
    const geo = new THREE.BoxGeometry(bw, bh, bd);
    const mat = new THREE.MeshBasicMaterial({ color: HAZARD_LINE_COLOR, transparent: true, opacity: HAZARD_OPACITY, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, cy, cz);
    mesh.userData.hazardLogic = { ignoreInRoomCount: true };
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: HAZARD_LINE_COLOR, transparent: true, opacity: 0.28 }));
    mesh.add(edges);
    scene.add(mesh);
    hazards.push(mesh);
  }

  // Reference image: pink/white L-shaped kitchen.
  // Camera enters from min-X looking toward max-X.
  // ARM 1 runs along min-Z wall (left wall in view), ARM 2 runs along max-X wall (back wall).

  // ── Shared cabinet dimensions & materials ──
  const baseCabH = 0.88;
  const baseCabD = 0.58;
  const ctrThick = 0.04;
  const ctrY = floorY + baseCabH + ctrThick / 2;
  const upperCabH = 0.64;
  const upperCabD = 0.36;
  const upperBotY = floorY + 1.80;

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xefefef, roughness: 0.70, metalness: 0.04 });
  const doorMat = whiteMat;
  const ctrMat = new THREE.MeshStandardMaterial({ color: 0xf3f2ee, roughness: 0.62, metalness: 0.05 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.42, metalness: 0.58 });

  // Arm 1 variables kept for floor-hazard position reference (no meshes added)
  const a1ZCtr = bounds.min.z + baseCabD / 2;
  const a1XStart = bounds.min.x + 0.05;
  const a1XEnd = bounds.max.x - baseCabD - 0.02;
  const a1Len = a1XEnd - a1XStart;
  const a1XCtr = a1XStart + a1Len / 2;
  const bayW1 = a1Len / 4;

  // ══════════════════════════════════════════
  // ARM 2 — base + upper cabinets along max-X wall (back wall)
  // ══════════════════════════════════════════
  const a2XCtr = bounds.max.x - baseCabD / 2;
  const a2ZStart = bounds.min.z + 0.05;
  const a2ZEnd = bounds.max.z - 0.05;
  const a2Len = a2ZEnd - a2ZStart;
  const a2ZCtr = a2ZStart + a2Len / 2;

  const a2Carcass = new THREE.Mesh(new THREE.BoxGeometry(baseCabD, baseCabH, a2Len), whiteMat);
  a2Carcass.position.set(a2XCtr, floorY + baseCabH / 2, a2ZCtr);
  scene.add(a2Carcass); hazards.push(a2Carcass);

  const a2Counter = new THREE.Mesh(new THREE.BoxGeometry(baseCabD + 0.06, ctrThick, a2Len + 0.04), ctrMat);
  a2Counter.position.set(a2XCtr, ctrY, a2ZCtr);
  scene.add(a2Counter); hazards.push(a2Counter);

  const nDoors2 = 4;
  const bayD2 = a2Len / nDoors2;
  // Bay 0: open door (swung out) — electrical hazard
  const a2OpenDoor = new THREE.Mesh(new THREE.BoxGeometry(0.018, baseCabH - 0.04, bayD2 - 0.04), doorMat);
  const a2Bay0Z = a2ZStart + bayD2 * 0.5;
  a2OpenDoor.position.set(a2XCtr - baseCabD / 2 - bayD2 * 0.3, floorY + baseCabH / 2, a2Bay0Z - bayD2 / 2);
  a2OpenDoor.rotation.y = Math.PI / 2 - 0.18;
  scene.add(a2OpenDoor); hazards.push(a2OpenDoor);
  markRoomObject(a2OpenDoor, "kitchen_open_distribution_panel_door", { subtype: "open_distribution_panel", category: "electrical", label: "Open electrical cabinet — exposed live parts", immediate_danger: true });
  // Remaining bays: closed pink doors
  for (let i = 1; i < nDoors2; i++) {
    const dz = a2ZStart + (i + 0.5) * bayD2;
    const door2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, baseCabH - 0.04, bayD2 - 0.04), doorMat);
    door2.position.set(a2XCtr - baseCabD / 2 - 0.009, floorY + baseCabH / 2, dz);
    scene.add(door2); hazards.push(door2);
    const knob2 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.10), handleMat);
    knob2.position.set(a2XCtr - baseCabD / 2 - 0.022, floorY + baseCabH / 2, dz);
    scene.add(knob2); hazards.push(knob2);
  }

  // Upper cabinets arm 2
  const a2UpperCarcass = new THREE.Mesh(
    new THREE.BoxGeometry(upperCabD, upperCabH, a2Len), whiteMat,
  );
  a2UpperCarcass.position.set(bounds.max.x - upperCabD / 2, upperBotY + upperCabH / 2, a2ZCtr);
  scene.add(a2UpperCarcass); hazards.push(a2UpperCarcass);
  const nUpper2 = 3;
  for (let i = 0; i < nUpper2; i++) {
    const dz = a2ZStart + (i + 0.5) * (a2Len / nUpper2);
    const udoor2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, upperCabH - 0.04, a2Len / nUpper2 - 0.04), doorMat,
    );
    udoor2.position.set(bounds.max.x - upperCabD - 0.008, upperBotY + upperCabH / 2, dz);
    scene.add(udoor2); hazards.push(udoor2);
  }

  // ══════════════════════════════════════════
  // HAZARD 1 — Open electrical cabinet (arm2 bay 0)
  //   Coloured cable bundles inside + loose wires spilling onto floor
  // ══════════════════════════════════════════
  // Electrical hazard anchored to arm 2 bay 0 (near min-Z corner of back wall)
  const elecZCtr = a2Bay0Z;
  const cablePalette = [0xd32f2f, 0x388e3c, 0x1565c0, 0x6d4c41, 0x546e7a, 0xff7043];
  for (let i = 0; i < 18; i += 1) {
    const bundle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.52 + Math.random() * 0.32, 6),
      new THREE.MeshStandardMaterial({ color: cablePalette[i % cablePalette.length], roughness: 0.55, metalness: 0.06 }),
    );
    bundle.position.set(
      a2XCtr + (Math.random() - 0.5) * 0.16,
      floorY + 0.20 + Math.random() * 0.34,
      clampZ(elecZCtr + (Math.random() - 0.5) * 0.28, 0.2),
    );
    bundle.rotation.z = (Math.random() - 0.5) * 0.55;
    bundle.rotation.x = (Math.random() - 0.5) * 0.45;
    scene.add(bundle); hazards.push(bundle);
  }
  addOutlineBox(a2XCtr - 0.28, floorY + 0.55, elecZCtr, 0.90, 1.12, 0.80);
  // Loose wires on floor in front of cabinet
  for (let i = 0; i < 10; i += 1) {
    const loose = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.55 + Math.random() * 0.35, 6),
      new THREE.MeshStandardMaterial({ color: cablePalette[i % cablePalette.length], roughness: 0.55, metalness: 0.06 }),
    );
    loose.position.set(
      clampX(a2XCtr - baseCabD / 2 - 0.12 - Math.random() * 0.55, 0.18),
      floorY + 0.005,
      clampZ(elecZCtr + (Math.random() - 0.5) * 0.65, 0.18),
    );
    loose.rotation.x = Math.PI / 2 + (Math.random() - 0.5) * 0.45;
    loose.rotation.z = Math.random() * Math.PI;
    scene.add(loose); hazards.push(loose);
    if (i === 0) markRoomObject(loose, "kitchen_loose_wire_bundle", { subtype: "loose_wire_bundle", category: "electrical", label: "Loose wires on floor — trip / electrical hazard", immediate_danger: true });
  }

  // ══════════════════════════════════════════
  // HAZARD 3 — Broken tiles / drywall debris on floor
  // ══════════════════════════════════════════
  const debrisX = clampX(a1XCtr - a1Len * 0.16, 0.55);
  const debrisZ = clampZ(a1ZCtr + baseCabD / 2 + 0.95, 0.42);
  const tileMat = new THREE.MeshStandardMaterial({ color: 0xf0eee6, roughness: 0.90, metalness: 0.0 });
  for (let i = 0; i < 16; i += 1) {
    const piece = new THREE.Mesh(
      new THREE.BoxGeometry(
        0.10 + Math.random() * 0.24,
        0.007 + Math.random() * 0.007,
        0.08 + Math.random() * 0.20,
      ),
      tileMat,
    );
    piece.position.set(
      clampX(debrisX + (Math.random() - 0.5) * 1.1, 0.2),
      floorY + 0.004 + Math.random() * 0.022,
      clampZ(debrisZ + (Math.random() - 0.5) * 0.68, 0.2),
    );
    piece.rotation.y = Math.random() * Math.PI;
    piece.rotation.x = (Math.random() - 0.5) * 0.28;
    scene.add(piece); hazards.push(piece);
  }
  addOutlineBox(debrisX, floorY + 0.06, debrisZ, 1.35, 0.12, 0.88);

  // ══════════════════════════════════════════
  // HAZARD 4 — Desk work lamp on arm2 counter
  // ══════════════════════════════════════════
  const lampX = a2XCtr;
  const lampZ = clampZ(a2ZCtr + a2Len * 0.10, 0.42);
  const lampBaseMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.068, 0.028, 12),
    new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.55, metalness: 0.50 }),
  );
  lampBaseMesh.position.set(lampX, ctrY + 0.016, lampZ);
  scene.add(lampBaseMesh); hazards.push(lampBaseMesh);
  const lampNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.20, 8),
    new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.50, metalness: 0.55 }),
  );
  lampNeck.position.set(lampX, ctrY + 0.12, lampZ);
  lampNeck.rotation.z = 0.28;
  scene.add(lampNeck); hazards.push(lampNeck);
  const lampHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 10, 7, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xf0d055, emissive: 0x604800, emissiveIntensity: 0.50, roughness: 0.36, metalness: 0.10 }),
  );
  lampHead.position.set(lampX + 0.055, ctrY + 0.25, lampZ - 0.015);
  lampHead.rotation.z = -0.52;
  scene.add(lampHead); hazards.push(lampHead);

  // ══════════════════════════════════════════
  // HAZARD 5 — Sagging beam / cable bending (reference: catenary droop between two wall supports)
  //   3 parallel cables span Z direction (parallel to arm 2 cabinet), mounted high, sag low
  // ══════════════════════════════════════════
  const bmZ0 = bounds.min.z + 0.10;        // left wall anchor
  const bmZ1 = bounds.max.z - 0.10;        // right wall anchor
  const bmSpan = bmZ1 - bmZ0;
  const bmMountY = bounds.max.y - 0.04;    // flush against slab soffit
  const bmSagY = floorY + 2.65;           // lowest sag point
  const bmSagAmt = bmMountY - bmSagY;
  const bmNSegs = 28;

  // X positions of 3 cables — in room space, parallel to arm2 cabinet face
  const cabFaceX = a2XCtr - baseCabD / 2;
  const bmXs = [
    clampX(cabFaceX - 0.45, 0.14),
    clampX(cabFaceX - 0.78, 0.14),
    clampX(cabFaceX - 1.12, 0.14),
  ];
  const bmColors = [0xff4400, 0xdd3300, 0xff6622];

  // Wall brackets at each end
  const bracketMat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.58, metalness: 0.55 });
  for (const bx of bmXs) {
    for (const bz of [bmZ0, bmZ1]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.05), bracketMat);
      bracket.position.set(bx, bmMountY, bz);
      scene.add(bracket); hazards.push(bracket);
      // Wall pin
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.10, 8), bracketMat);
      pin.rotation.z = Math.PI / 2;
      pin.position.set(bx + 0.05, bmMountY, bz);
      scene.add(pin); hazards.push(pin);
    }
  }

  // Build catenary segments for each cable
  for (let ci = 0; ci < bmXs.length; ci++) {
    const bx = bmXs[ci];
    const cableMat = new THREE.MeshStandardMaterial({ color: bmColors[ci], roughness: 0.62, metalness: 0.14 });
    const cableRadius = 0.030 - ci * 0.004;  // slight radius variation between cables

    for (let si = 0; si < bmNSegs; si++) {
      const t0 = si / bmNSegs;
      const t1 = (si + 1) / bmNSegs;
      // Parabolic sag:  y = mountY - sagAmt * 4t(1-t)
      const y0 = bmMountY - bmSagAmt * 4 * t0 * (1 - t0);
      const y1 = bmMountY - bmSagAmt * 4 * t1 * (1 - t1);
      const z0 = bmZ0 + t0 * bmSpan;
      const z1 = bmZ0 + t1 * bmSpan;

      const dz = z1 - z0;
      const dy = y1 - y0;
      const segLen = Math.sqrt(dz * dz + dy * dy);

      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(cableRadius, cableRadius, segLen, 8),
        cableMat,
      );
      seg.position.set(bx, (y0 + y1) / 2, (z0 + z1) / 2);
      // Rotate cylinder from default Y-axis to direction (0, dy, dz)
      seg.rotation.x = Math.atan2(dz, dy);
      scene.add(seg); hazards.push(seg);
    }
  }

  // Concrete channel encasing the sagging cables
  const conduitMat = new THREE.MeshStandardMaterial({ color: 0x888880, roughness: 0.90, metalness: 0.03, transparent: true, opacity: 0.78 });
  const conduitXCtr = (Math.min(...bmXs) + Math.max(...bmXs)) / 2;
  const conduitW = (Math.max(...bmXs) - Math.min(...bmXs)) + 0.20;  // spans all 3 cable X positions
  const conduitH = 0.13;  // concrete box height (slightly taller than cable bundle)
  for (let si = 0; si < bmNSegs; si++) {
    const t0 = si / bmNSegs;
    const t1 = (si + 1) / bmNSegs;
    const y0 = bmMountY - bmSagAmt * 4 * t0 * (1 - t0);
    const y1 = bmMountY - bmSagAmt * 4 * t1 * (1 - t1);
    const z0 = bmZ0 + t0 * bmSpan;
    const z1 = bmZ0 + t1 * bmSpan;
    const dz = z1 - z0;
    const dy = y1 - y0;
    const segLen = Math.sqrt(dz * dz + dy * dy);
    const cseg = new THREE.Mesh(
      new THREE.BoxGeometry(conduitW, conduitH, segLen + 0.012),
      conduitMat,
    );
    cseg.position.set(conduitXCtr, (y0 + y1) / 2, (z0 + z1) / 2);
    cseg.rotation.x = Math.atan2(dz, dy);
    scene.add(cseg); hazards.push(cseg);
  }

  // Concrete infill — fills gap between conduit top and slab ceiling along full span
  const slabFillMat = new THREE.MeshStandardMaterial({ color: 0x888880, roughness: 0.92, metalness: 0.03 });
  const segZWidth = bmSpan / bmNSegs;
  for (let si = 0; si < bmNSegs; si++) {
    const tMid = (si + 0.5) / bmNSegs;
    const sagYMid = bmMountY - bmSagAmt * 4 * tMid * (1 - tMid);
    const conduitTopY = sagYMid + conduitH / 2;
    const gapH = bounds.max.y - conduitTopY;
    if (gapH <= 0.002) continue;
    const zMid = bmZ0 + tMid * bmSpan;
    const fillSeg = new THREE.Mesh(
      new THREE.BoxGeometry(conduitW, gapH, segZWidth + 0.012),
      slabFillMat,
    );
    fillSeg.position.set(conduitXCtr, conduitTopY + gapH / 2, zMid);
    scene.add(fillSeg); hazards.push(fillSeg);
  }

  // Hazard outline around the sag zone (head-height danger area)
  addOutlineBox(
    clampX((bmXs[0] + bmXs[2]) / 2, 0.18),
    (bmMountY + bmSagY) / 2,
    (bmZ0 + bmZ1) / 2,
    0.85,
    bmMountY - bmSagY + 0.20,
    bmSpan + 0.08,
  );

  // ══════════════════════════════════════════
  // HAZARD 5b — Sagging beam visualisation + hazard registration
  // ══════════════════════════════════════════
  (function buildSagHazard() {
    const sagGroup = new THREE.Group();
    sagGroup.name = "kitchen_sagging_beam_hazard";
    const sagZMid   = (bmZ0 + bmZ1) / 2;
    const sagXMid   = conduitXCtr;

    // ── Crack / stress marks at the lowest sag point on the conduit ──
    const crackMat = new THREE.MeshBasicMaterial({ color: 0x1a0a00, side: THREE.DoubleSide });
    // 5 radiating crack lines from the bottom of the conduit midpoint
    const crackAngles = [-0.55, -0.25, 0.0, 0.25, 0.55];
    crackAngles.forEach((angle) => {
      const len = 0.18 + Math.abs(angle) * 0.12;
      const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.012, len), crackMat);
      crack.position.set(sagXMid + Math.sin(angle) * len * 0.4, bmSagY - conduitH * 0.52 - len * 0.45, sagZMid);
      crack.rotation.z = angle;
      sagGroup.add(crack);
    });

    // ── Amber downward-pointing chevron at lowest sag point ──
    const chevMat = new THREE.MeshStandardMaterial({ color: 0xff8c00, emissive: 0x7a3800, emissiveIntensity: 0.6, roughness: 0.55, metalness: 0.1 });
    const chevShape = new THREE.Shape();
    chevShape.moveTo(-0.14, 0.10);
    chevShape.lineTo( 0.14, 0.10);
    chevShape.lineTo( 0.00, -0.12);
    chevShape.closePath();
    const chevGeo = new THREE.ShapeGeometry(chevShape);
    for (let ci = 0; ci < 3; ci++) {
      const chev = new THREE.Mesh(chevGeo, chevMat);
      chev.rotation.x = -Math.PI / 2 + 0.15;
      chev.position.set(sagXMid, bmSagY - conduitH - 0.06 - ci * 0.20, sagZMid);
      sagGroup.add(chev);
    }

    // ── Floor caution zone — yellow/black diagonal stripes below sag ──
    const cautionCv = document.createElement("canvas");
    cautionCv.width  = 512;
    cautionCv.height = 128;
    const cCtx = cautionCv.getContext("2d");
    const stripeW = 36;
    for (let i = -4; i < 20; i++) {
      cCtx.fillStyle = i % 2 === 0 ? "#f5c400" : "#111111";
      cCtx.beginPath();
      cCtx.moveTo(i * stripeW,        0);
      cCtx.lineTo(i * stripeW + 128,  128);
      cCtx.lineTo(i * stripeW + 128 + stripeW, 128);
      cCtx.lineTo(i * stripeW + stripeW, 0);
      cCtx.closePath();
      cCtx.fill();
    }
    const cautionTex = new THREE.CanvasTexture(cautionCv);
    cautionTex.colorSpace = THREE.SRGBColorSpace;
    const cautionFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(conduitW + 0.30, bmSpan * 0.92),
      new THREE.MeshBasicMaterial({ map: cautionTex, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide }),
    );
    cautionFloor.rotation.x = -Math.PI / 2;
    cautionFloor.rotation.z =  Math.PI / 2;
    cautionFloor.position.set(sagXMid, floorY + 0.008, sagZMid);
    sagGroup.add(cautionFloor);

    // ── Semi-transparent amber danger volume at head height (debug only) ──
    if (SHOW_KITCHEN_HAZARD_OUTLINE_BOXES) {
      const dangerVol = new THREE.Mesh(
        new THREE.BoxGeometry(conduitW + 0.10, bmSagAmt * 0.55, bmSpan * 0.88),
        new THREE.MeshBasicMaterial({ color: 0xff6000, transparent: true, opacity: 0.07, depthWrite: false }),
      );
      dangerVol.position.set(sagXMid, bmSagY + bmSagAmt * 0.28, sagZMid);
      sagGroup.add(dangerVol);
    }

    scene.add(sagGroup);
    hazards.push(sagGroup);

    markRoomObject(sagGroup, "kitchen_sagging_beam_hazard", {
      subtype:          "ceiling_damage",
      category:         "structural",
      label:            "Sagging beam / conduit — structural failure risk",
      countMode:        "single",
      clusterRadius:    0,
      repair_needed:    true,
      immediate_danger: true,
    });
  })();

  // ══════════════════════════════════════════
  // HAZARD 6 — Electrical distribution box on max-Z wall, left/opposite end from window
  // ══════════════════════════════════════════
  const elboxW = 0.30, elboxH = 0.40, elboxD = 0.10;
  const elboxX = clampX(bounds.min.x + (bounds.max.x - bounds.min.x) * 0.22, 0.25);
  const elboxY = floorY + 1.25;
  const elboxZ = bounds.max.z - elboxD / 2 - 0.01;
  const elboxBodyMat = new THREE.MeshStandardMaterial({ color: 0xd4d4cc, roughness: 0.72, metalness: 0.08 });
  const elboxBody = new THREE.Mesh(new THREE.BoxGeometry(elboxW, elboxH, elboxD), elboxBodyMat);
  elboxBody.position.set(elboxX, elboxY, elboxZ);
  scene.add(elboxBody); hazards.push(elboxBody);
  markRoomObject(elboxBody, "kitchen_breaker_panel", { subtype: "open_distribution_panel", category: "electrical", label: "Open distribution panel on wall", immediate_danger: true });
  // Open door panel swung to the side
  const elboxDoor = new THREE.Mesh(new THREE.BoxGeometry(elboxW - 0.02, elboxH - 0.02, 0.012), elboxBodyMat);
  elboxDoor.position.set(elboxX + elboxW * 0.65, elboxY, elboxZ - elboxD / 2 + 0.006);
  elboxDoor.rotation.y = -(Math.PI / 2 - 0.25);
  scene.add(elboxDoor); hazards.push(elboxDoor);
  // Circuit breaker rows inside
  const breakerMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.60, metalness: 0.22 });
  for (let bi = 0; bi < 6; bi++) {
    const breaker = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.03), breakerMat);
    breaker.position.set(elboxX + (bi % 2 === 0 ? -0.055 : 0.055), elboxY + 0.12 - Math.floor(bi / 2) * 0.09, elboxZ - elboxD / 2 + 0.016);
    scene.add(breaker); hazards.push(breaker);
  }
  // Exposed wires hanging from bottom of box
  const elboxWirePalette = [0xd32f2f, 0x1565c0, 0x388e3c, 0x212121, 0xff7043, 0xffeb3b];
  for (let wi = 0; wi < 9; wi++) {
    const wlen = 0.22 + Math.random() * 0.28;
    const wire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, wlen, 6),
      new THREE.MeshStandardMaterial({ color: elboxWirePalette[wi % elboxWirePalette.length], roughness: 0.58, metalness: 0.08 }),
    );
    wire.position.set(
      clampX(elboxX + (Math.random() - 0.5) * (elboxW - 0.06), 0.1),
      elboxY - elboxH / 2 - wlen / 2 + 0.02,
      elboxZ - 0.02,
    );
    wire.rotation.z = (Math.random() - 0.5) * 0.55;
    wire.rotation.x = (Math.random() - 0.5) * 0.30;
    scene.add(wire); hazards.push(wire);
  }
  addOutlineBox(elboxX, elboxY, elboxZ, elboxW + 0.20, elboxH + 0.30, elboxD + 0.25);

  // ══════════════════════════════════════════
  // HAZARD 7 — Spilled paint on floor (tipped can + white splatter)
  // ══════════════════════════════════════════
  const paintX = clampX(bounds.min.x + (bounds.max.x - bounds.min.x) * 0.42, 0.50);
  const paintZ = clampZ(bounds.min.z + (bounds.max.z - bounds.min.z) * 0.58, 0.40);
  const paintMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f0, roughness: 0.28, metalness: 0.02, transparent: true, opacity: 0.94 });
  // Main splatter pool — flattened ellipse
  const paintPool = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.007, 22), paintMat);
  paintPool.scale.set(1.0, 1, 0.60);
  paintPool.position.set(paintX, floorY + 0.005, paintZ);
  scene.add(paintPool); hazards.push(paintPool);
  markRoomObject(paintPool, "kitchen_paint_spill", { subtype: "spill", category: "housekeeping", label: "Paint spill — slip hazard on floor", immediate_danger: false });
  // Irregular splatter blobs radiating outward
  for (let i = 0; i < 10; i++) {
    const r = 0.05 + Math.random() * 0.16;
    const blob = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.75, 0.005, 8), paintMat);
    blob.position.set(
      clampX(paintX + (Math.random() - 0.5) * 1.05, 0.12),
      floorY + 0.004,
      clampZ(paintZ + (Math.random() - 0.5) * 0.72, 0.12),
    );
    blob.rotation.y = Math.random() * Math.PI;
    scene.add(blob); hazards.push(blob);
  }
  // Tipped-over paint can on its side
  const canMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, roughness: 0.52, metalness: 0.58 });
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.28, 16), canMat);
  can.rotation.z = Math.PI / 2 + 0.12;
  can.position.set(clampX(paintX + 0.32, 0.22), floorY + 0.10, clampZ(paintZ - 0.20, 0.22));
  scene.add(can); hazards.push(can);
  // Paint draining from can opening
  const drainMat = new THREE.MeshStandardMaterial({ color: 0xeeeee8, roughness: 0.28, metalness: 0.02, transparent: true, opacity: 0.90 });
  const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.08, 0.09, 10), drainMat);
  drain.position.set(clampX(paintX + 0.19, 0.18), floorY + 0.018, clampZ(paintZ - 0.20, 0.18));
  scene.add(drain); hazards.push(drain);
  // Lid lying nearby
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.014, 16), canMat);
  lid.rotation.x = 0.28;
  lid.position.set(clampX(paintX + 0.52, 0.18), floorY + 0.007, clampZ(paintZ - 0.10, 0.18));
  scene.add(lid); hazards.push(lid);
  addOutlineBox(paintX, floorY + 0.14, paintZ, 1.15, 0.28, 0.90);

  // ══════════════════════════════════════════
  // HAZARD 8 — Fallen bricks on floor (3 clusters, ~45 bricks total)
  // ══════════════════════════════════════════
  const brickMat = new THREE.MeshStandardMaterial({ color: 0xa0522d, roughness: 0.90, metalness: 0.02 });
  const brickDarkMat = new THREE.MeshStandardMaterial({ color: 0x8b3a1e, roughness: 0.92, metalness: 0.02 });
  const brickLightMat = new THREE.MeshStandardMaterial({ color: 0xb5694a, roughness: 0.88, metalness: 0.02 });
  const brickMats = [brickMat, brickDarkMat, brickLightMat];
  const bkW = 0.215, bkH = 0.065, bkD = 0.102;
  const brickClusters = [
    { cx: clampX(bounds.min.x + (bounds.max.x - bounds.min.x) * 0.22, 0.45), cz: clampZ(bounds.min.z + (bounds.max.z - bounds.min.z) * 0.38, 0.35), count: 16, radius: 0.55 },
    { cx: clampX(bounds.min.x + (bounds.max.x - bounds.min.x) * 0.35, 0.45), cz: clampZ(bounds.min.z + (bounds.max.z - bounds.min.z) * 0.20, 0.35), count: 14, radius: 0.50 },
  ];
  let _kitchenRubbleMarked = false;
  for (const cl of brickClusters) {
    for (let bi = 0; bi < cl.count; bi++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * cl.radius;
      const bx = clampX(cl.cx + Math.cos(angle) * dist, 0.14);
      const bz = clampZ(cl.cz + Math.sin(angle) * dist, 0.12);
      const layer = Math.random() < 0.22 ? 1 : 0;
      const by = floorY + bkH / 2 + layer * (bkH + 0.004) + Math.random() * 0.008;
      const brick = new THREE.Mesh(new THREE.BoxGeometry(bkW, bkH, bkD), brickMats[bi % brickMats.length]);
      brick.position.set(bx, by, bz);
      brick.rotation.y = Math.random() * Math.PI;
      brick.rotation.x = (Math.random() - 0.5) * 0.30;
      brick.rotation.z = (Math.random() - 0.5) * 0.22;
      scene.add(brick); hazards.push(brick);
      if (!_kitchenRubbleMarked) {
        markRoomObject(brick, "kitchen_rubble_cluster", { subtype: "rubble_cluster", category: "housekeeping", label: "Fallen bricks / rubble on floor", immediate_danger: false });
        _kitchenRubbleMarked = true;
      }
    }
    addOutlineBox(cl.cx, floorY + 0.12, cl.cz, cl.radius * 2.2, 0.25, cl.radius * 2.0);
  }

  // ══════════════════════════════════════════
  // BRICK WALL TEXTURE — min-X wall (opposite to cupboard on max-X)
  // ══════════════════════════════════════════
  (function buildBrickWall() {
    const wallW = bounds.max.z - bounds.min.z;
    const wallH = bounds.max.y - floorY;
    const cvW = 1024;
    const cvH = Math.round(cvW * (wallH / wallW));
    const bc = document.createElement('canvas');
    bc.width = cvW; bc.height = cvH;
    const ctx = bc.getContext('2d');

    // Mortar — aged mortar, slightly lighter for readability
    ctx.fillStyle = '#6e6a5c';
    ctx.fillRect(0, 0, cvW, cvH);

    // Brick grid — 10 bricks wide, standard 215:65 ratio
    const bkW = Math.round(cvW / 10);
    const bkH = Math.round(bkW / 3.31);
    const mW = Math.max(4, Math.round(bkW * 0.05));
    const mH = Math.max(3, Math.round(bkH * 0.12));
    const nRows = Math.ceil(cvH / bkH) + 1;
    const nCols = Math.ceil(cvW / bkW) + 2;

    // Wide palette: deep reds, oranges, very dark browns, pale/bleached, sandy yellow
    const palette = [
      [162, 68, 34],  // mid red
      [140, 52, 24],  // dark red
      [190, 98, 55],  // orange-red
      [118, 42, 20],  // very dark brown-red
      [208, 118, 72], // light orange
      [92, 30, 14],   // deep dark
      [225, 195, 155],// pale bleached
      [195, 168, 128],// sandy weathered
      [172, 88, 48],  // warm orange-red
      [80, 28, 12],   // nearly black brick
      [218, 185, 140],// very pale stained
      [130, 48, 22],  // mid-dark red
      [200, 140, 88], // warm tan
      [105, 38, 18],  // dark rust
    ];

    for (let row = 0; row < nRows; row++) {
      const xOff = row % 2 === 0 ? 0 : bkW / 2;
      for (let col = 0; col < nCols; col++) {
        const bx = Math.round(col * bkW - xOff);
        const by = Math.round(row * bkH);
        const bw = bkW - mW;
        const bh = bkH - mH;

        const pi = (row * 7 + col * 11 + Math.round(Math.sin(row + col) * 3)) % palette.length;
        const [r0, g0, b0] = palette[pi];
        const jitter = Math.sin(row * 2.3 + col * 3.7) * 22;
        const r = Math.min(255, Math.max(0, Math.round(r0 + jitter)));
        const g = Math.min(255, Math.max(0, Math.round(g0 + jitter * 0.55)));
        const b = Math.min(255, Math.max(0, Math.round(b0 + jitter * 0.35)));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(bx + mW / 2, by + mH / 2, bw, bh);

        // Face shading — light top-left, dark bottom-right
        const grd = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
        grd.addColorStop(0, 'rgba(255,255,255,0.08)');
        grd.addColorStop(0.3, 'rgba(0,0,0,0.03)');
        grd.addColorStop(1, 'rgba(0,0,0,0.18)');
        ctx.fillStyle = grd;
        ctx.fillRect(bx + mW / 2, by + mH / 2, bw, bh);

        // Heavy white efflorescence/calcium streaks (like reference — many bricks have this)
        if ((row * 13 + col * 7) % 9 === 0) {
          const ef = ctx.createLinearGradient(bx + mW / 2, by, bx + mW / 2 + bw * 0.7, by + bh);
          ef.addColorStop(0, 'rgba(230,220,200,0.55)');
          ef.addColorStop(1, 'rgba(210,200,180,0.18)');
          ctx.fillStyle = ef;
          ctx.fillRect(bx + mW / 2, by + mH / 2, bw * 0.65, bh);
        }
        // Fully bleached/pale bricks
        if ((row * 5 + col * 9) % 13 === 0) {
          ctx.fillStyle = 'rgba(210,195,168,0.42)';
          ctx.fillRect(bx + mW / 2, by + mH / 2, bw, bh);
        }
        // Dark stained bricks
        if ((row * 11 + col * 5) % 15 === 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.fillRect(bx + mW / 2, by + mH / 2, bw, bh);
        }
      }
    }

    // Moss/lichen — dark olive, near-black green, concentrated in upper-centre
    function moss(cx, cy, rx, ry, alpha, dark) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
      const c1 = dark ? `rgba(28,52,10,${alpha})` : `rgba(45,80,18,${alpha})`;
      const c2 = dark ? `rgba(18,38,8,${alpha * 0.75})` : `rgba(58,95,22,${alpha * 0.65})`;
      g.addColorStop(0, c1);
      g.addColorStop(0.5, c2);
      g.addColorStop(0.85, `rgba(40,72,15,${alpha * 0.25})`);
      g.addColorStop(1, 'rgba(35,60,12,0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Large dark central moss mass (matches reference heavy centre coverage)
    moss(cvW * 0.46, cvH * 0.30, cvW * 0.26, cvH * 0.32, 0.90, true);
    moss(cvW * 0.52, cvH * 0.42, cvW * 0.20, cvH * 0.24, 0.82, true);
    moss(cvW * 0.36, cvH * 0.26, cvW * 0.18, cvH * 0.22, 0.75, true);
    moss(cvW * 0.60, cvH * 0.22, cvW * 0.15, cvH * 0.18, 0.70, false);
    moss(cvW * 0.42, cvH * 0.50, cvW * 0.14, cvH * 0.16, 0.68, true);
    // Streaks running down from moss (water staining)
    moss(cvW * 0.48, cvH * 0.62, cvW * 0.08, cvH * 0.22, 0.40, false);
    moss(cvW * 0.54, cvH * 0.68, cvW * 0.06, cvH * 0.18, 0.32, false);
    // Scattered smaller patches
    moss(cvW * 0.16, cvH * 0.72, cvW * 0.09, cvH * 0.11, 0.52, false);
    moss(cvW * 0.84, cvH * 0.60, cvW * 0.08, cvH * 0.10, 0.48, false);
    moss(cvW * 0.26, cvH * 0.16, cvW * 0.07, cvH * 0.09, 0.42, false);
    moss(cvW * 0.76, cvH * 0.82, cvW * 0.10, cvH * 0.12, 0.45, false);
    moss(cvW * 0.90, cvH * 0.30, cvW * 0.06, cvH * 0.08, 0.38, false);
    moss(cvW * 0.08, cvH * 0.45, cvW * 0.07, cvH * 0.09, 0.40, false);

    // Small weed sprigs (simple green strokes in mortar cracks)
    ctx.strokeStyle = 'rgba(55,100,25,0.75)';
    ctx.lineWidth = 2;
    const sprigPositions = [
      [cvW * 0.48, cvH * 0.28], [cvW * 0.62, cvH * 0.36],
      [cvW * 0.18, cvH * 0.80], [cvW * 0.82, cvH * 0.88],
      [cvW * 0.30, cvH * 0.92],
    ];
    for (const [sx, sy] of sprigPositions) {
      ctx.beginPath(); ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(sx - 12, sy - 20, sx + 8, sy - 35, sx + 5, sy - 45);
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx, sy - 15);
      ctx.bezierCurveTo(sx + 14, sy - 22, sx + 20, sy - 30, sx + 18, sy - 38);
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx, sy - 15);
      ctx.bezierCurveTo(sx - 14, sy - 22, sx - 18, sy - 32, sx - 16, sy - 40);
      ctx.stroke();
    }

    // Overall damp darkening — top slightly lighter, bottom darker
    const topLight = ctx.createLinearGradient(0, 0, 0, cvH);
    topLight.addColorStop(0, 'rgba(255,255,255,0.04)');
    topLight.addColorStop(0.5, 'rgba(0,0,0,0.0)');
    topLight.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = topLight;
    ctx.fillRect(0, 0, cvW, cvH);

    const brickTex = new THREE.CanvasTexture(bc);
    const wallMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(wallW, wallH),
      new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.92, metalness: 0.01 }),
    );
    wallMesh.rotation.y = Math.PI / 2;
    wallMesh.position.set(bounds.min.x - 0.005, floorY + wallH / 2, (bounds.min.z + bounds.max.z) / 2);
    scene.add(wallMesh);
    hazards.push(wallMesh);
  })();

  // ══════════════════════════════════════════
  // HAZARD — Water damp seeping through brick wall (min-X wall)
  // Visible as dark moisture stain + vertical drip streaks + floor puddle.
  // ══════════════════════════════════════════
  (function buildWallDamp() {
    const wallW  = bounds.max.z - bounds.min.z;
    const wallH  = bounds.max.y - floorY;
    const wallX  = bounds.min.x + 0.012;   // just in front of brick surface
    const wallZc = (bounds.min.z + bounds.max.z) / 2;

    // ── Damp stain patch (canvas texture, organic blob shape) ──
    const stainCv  = document.createElement("canvas");
    stainCv.width  = 512;
    stainCv.height = 512;
    const sCtx = stainCv.getContext("2d");

    // Base transparency
    sCtx.clearRect(0, 0, 512, 512);

    // Main moisture blob — centred slightly left of mid-wall, upper half
    const addBlob = (cx, cy, rx, ry, alpha) => {
      const g = sCtx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
      g.addColorStop(0,    `rgba(30,50,80,${alpha})`);
      g.addColorStop(0.45, `rgba(22,40,65,${alpha * 0.75})`);
      g.addColorStop(0.80, `rgba(18,32,55,${alpha * 0.35})`);
      g.addColorStop(1,    "rgba(10,20,40,0)");
      sCtx.fillStyle = g;
      sCtx.save();
      sCtx.beginPath();
      sCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      sCtx.fill();
      sCtx.restore();
    };
    addBlob(220, 180, 175, 155, 0.72);   // main saturated core
    addBlob(260, 240, 130, 105, 0.55);   // secondary spread
    addBlob(160, 260,  90,  75, 0.42);   // left bleed
    addBlob(310, 160,  80,  70, 0.38);   // upper-right bleed

    // Efflorescence salt crust — white patches at damp edge
    sCtx.fillStyle = "rgba(210,220,230,0.22)";
    [[185, 90, 55, 18], [280, 120, 40, 12], [130, 210, 35, 10]].forEach(([ex, ey, ew, eh]) => {
      sCtx.fillRect(ex, ey, ew, eh);
    });

    // Downward drip gradient (damp seeps lower)
    const drip = sCtx.createLinearGradient(0, 200, 0, 512);
    drip.addColorStop(0,   "rgba(20,40,70,0.0)");
    drip.addColorStop(0.3, "rgba(20,40,70,0.28)");
    drip.addColorStop(1,   "rgba(10,20,45,0.55)");
    sCtx.fillStyle = drip;
    sCtx.fillRect(100, 200, 300, 312);

    const stainTex = new THREE.CanvasTexture(stainCv);
    stainTex.colorSpace = THREE.SRGBColorSpace;

    // Span ~ 55 % of wall width, vertically the upper 65 %
    const stainSpanZ = wallW * 0.55;
    const stainH     = wallH * 0.65;
    const stainMesh  = new THREE.Mesh(
      new THREE.PlaneGeometry(stainSpanZ, stainH),
      new THREE.MeshBasicMaterial({
        map: stainTex, transparent: true, opacity: 0.88,
        depthWrite: false, side: THREE.FrontSide,
      }),
    );
    stainMesh.rotation.y = Math.PI / 2;
    stainMesh.position.set(wallX, floorY + wallH * 0.32 + stainH * 0.5, wallZc - wallW * 0.04);
    scene.add(stainMesh);
    hazards.push(stainMesh);
    markRoomObject(stainMesh, "kitchen_wall_damp_stain", {
      subtype: "wall_damage",
      category: "structural",
      label: "Water damp seeping through brick wall",
      countMode: "single",
      clusterRadius: 0,
      repair_needed: true,
      immediate_danger: false,
    });

    // ── Vertical drip streaks running down the wall ──
    const dripMat = new THREE.MeshBasicMaterial({
      color: 0x253a5a, transparent: true, opacity: 0.55, depthWrite: false,
    });
    const dripOffsets = [-0.22, -0.04, 0.14, 0.30];   // Z offsets from stain centre
    dripOffsets.forEach((dz, i) => {
      const dripH = wallH * (0.38 + i * 0.06);
      const dripMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.028 + i * 0.008, dripH),
        dripMat,
      );
      dripMesh.rotation.y = Math.PI / 2;
      dripMesh.position.set(wallX, floorY + dripH * 0.5 + 0.02, wallZc - wallW * 0.04 + dz);
      scene.add(dripMesh);
      hazards.push(dripMesh);
    });

    // ── Floor puddle at base of damp wall ──
    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x1a2e50, roughness: 0.08, metalness: 0.18,
      transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide,
    });
    const puddle = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.006, 28), puddleMat);
    puddle.scale.set(1, 1, 0.55);
    puddle.position.set(wallX + 0.18, floorY + 0.004, wallZc - wallW * 0.04);
    scene.add(puddle);
    hazards.push(puddle);
    markRoomObject(puddle, "kitchen_wall_damp_floor_puddle", {
      subtype: "spill",
      category: "housekeeping",
      label: "Wall damp — water pooling on floor",
      countMode: "single",
      clusterRadius: 0,
      repair_needed: true,
      immediate_danger: false,
    });
  })();

  // Worker repairing damp min-X wall: upright beside puddle, chest facing wall (Y-rotation only).
  const kitchenLeakWallW = bounds.max.z - bounds.min.z;
  const kitchenLeakWallZ = (bounds.min.z + bounds.max.z) / 2 - kitchenLeakWallW * 0.04;
  const kitchenRepairWorkerX = clampX(bounds.min.x + 2 * 0.3048, 0.38);
  const kitchenRepairWorkerZ = clampZ(kitchenLeakWallZ + 0.14, 0.38);
  const kitchenRepairWorkerAnchor = new THREE.Group();
  kitchenRepairWorkerAnchor.position.set(kitchenRepairWorkerX, floorY, kitchenRepairWorkerZ);
  kitchenRepairWorkerAnchor.rotation.y = Math.atan2(
    (bounds.min.x + 0.05) - kitchenRepairWorkerX,
    kitchenLeakWallZ - kitchenRepairWorkerZ,
  ) + Math.PI + THREE.MathUtils.degToRad(-90);
  markRoomObject(kitchenRepairWorkerAnchor, "kitchen_wall_repair_worker", { ignoreInRoomCount: true });
  scene.add(kitchenRepairWorkerAnchor);
  hazards.push(kitchenRepairWorkerAnchor);
  attachRoomWorkerGlb(
    kitchenRepairWorkerAnchor,
    "/props/low-poly_construction_workers_animated.glb",
    {
      targetHeight: 1.75,
      fallbackColor: 0xf97316,
      playAnimation: true,
      animationTime: 1.8,
      animationSpeed: 0.42,
    },
  );

  setStatus(`Kitchen hazard scene generated in "${zone.name}" — ${hazards.length} objects placed`);
}

async function generateToiletHazardScene(zone) {
  if (!zone) {
    setStatus("No room selected — select a room first.");
    return;
  }
  clearHazards();
  await runToiletRoomRebuild(zone);
  _markToiletHazardObjects();
}

function _markToiletHazardObjects() {
  // The toilet rebuild pushes one top-level Group to `hazards`.
  // Individual hazard props are children of that group, so we must
  // traverse the scene to find them, mark them, and promote them into
  // `hazards` so registerPresetHazardsForUiAfterGenerate can see them.
  const TOILET_MARKS = {
    "Toilet_Leak_Junction_Box":        { subtype: "open_distribution_panel", category: "electrical",    label: "Junction box — exposed electrical near water leak", immediate_danger: true  },
    "Toilet_Water_MainStream":         { subtype: "room_hazard",             category: "general",       label: "Water streaming to floor — supply / flush fitting leak", immediate_danger: true  },
    "Toilet_Water_Puddle":             { subtype: "spill",                   category: "housekeeping",  label: "Active water leak — wet floor, immediate slip risk", immediate_danger: true  },
    "ToiletFallenTile":                { subtype: "material_clutter",       category: "housekeeping",  label: "Fallen / broken ceramic tiles on floor — trip and cut risk", immediate_danger: false },
    "Basin_Puddle":                    { subtype: "floor_moisture",          category: "housekeeping",  label: "Basin water puddle — wet floor",                     immediate_danger: false },
    "Toilet_Construction_Debris_Group":{ subtype: "rubble_cluster",          category: "housekeeping",  label: "Construction debris on toilet floor",                immediate_danger: false },
    "Toilet_Debris_Brick":             { subtype: "rubble_cluster",          category: "housekeeping",  label: "Fallen bricks — trip / injury hazard",               immediate_danger: false },
    "Toilet_Debris_Plank":             { subtype: "scattered_tools",         category: "housekeeping",  label: "Scattered planks on floor — trip hazard",            immediate_danger: false },
    "Toilet_Debris_HammerHandle":      { subtype: "scattered_tools",         category: "housekeeping",  label: "Loose tools on floor",                               immediate_danger: false },
    "Toilet_Debris_Wrench":            { subtype: "scattered_tools",         category: "housekeeping",  label: "Scattered tools — wrench on floor",                  immediate_danger: false },
    "Toilet_Debris_CopperCoil":        { subtype: "loose_wire_bundle",       category: "electrical",    label: "Loose copper coil on floor",                         immediate_danger: false },
    "Toilet_Leak_CopperPipe":          { subtype: "wall_damage",             category: "structural",    label: "Leaking copper pipe — water damage to wall",         immediate_danger: false },
  };

  // Suppress the top-level toilet group from appearing as a generic "Room hazard"
  for (const obj of hazards) {
    if (obj?.name === "CorrectedToiletRoomGroup" || obj?.name === "ToiletRoomRebuildGroup") {
      obj.userData = obj.userData || {};
      obj.userData.hazardLogic = { ignoreInRoomCount: true };
    }
  }

  // Traverse the full scene to find named hazard children and promote them
  const seen = new Set();
  scene.traverse((obj) => {
    if (!obj?.isObject3D) return;
    const logic = TOILET_MARKS[obj.name];
    if (!logic) return;
    // One representative per subtype (e.g. many Toilet_Debris_Brick meshes → one rubble_cluster)
    if (seen.has(logic.subtype)) return;
    markRoomObject(obj, obj.name, { ...logic, repair_needed: true });
    seen.add(logic.subtype);
    // Promote into the top-level hazards array if not already present
    if (!hazards.includes(obj)) hazards.push(obj);
  });
}

async function runToiletRoomRebuild(zone) {
  try {
    const result = await buildToiletRoomRebuild({
      THREE,
      scene,
      loader,
      bounds: zone.bounds,
      zoneId: zone.id,
      allIfcObjects,
      collidableMeshes,
      raycaster: floorPlacementRaycaster,
      rayDown,
      debugMode,
      setStatus,
      levelOneY,
      floorGuess: resolveHazardFloorY(zone.bounds),
      hazardsArray: hazards,
      interactionRaycaster,
      camera,
      canvas,
    });
    if (result?.placement) {
      window.__lastToiletPlacement = result.placement;
    }
  } catch (err) {
    console.warn("Toilet room rebuild:", err);
    setStatus(`Toilet rebuild failed: ${err?.message || err}`);
  }
}


// ═══════════════════════════════════════════════════════════════════════
// BEDROOM HAZARD SCENE — reconstruction from reference image
// Exposed brick walls • workbench • hard hat • tools • debris • hose coil
// ═══════════════════════════════════════════════════════════════════════
function generateBedroomHazardSceneProcedural(zone) {
  if (!zone) { setStatus("No room selected — select a room first."); return; }
  clearHazards();

  const bounds = zone.bounds;
  const floorY = resolveHazardFloorY(bounds);
  const ceilY  = bounds.max.y;
  const center = bounds.getCenter(new THREE.Vector3());
  const size   = bounds.getSize(new THREE.Vector3());
  const w = size.x, d = size.z, roomH = ceilY - floorY;

  function clampX(x, m) { return THREE.MathUtils.clamp(x, bounds.min.x + m, bounds.max.x - m); }
  function clampZ(z, m) { return THREE.MathUtils.clamp(z, bounds.min.z + m, bounds.max.z - m); }

  const bedroomProcFloorMat = new THREE.MeshBasicMaterial({ color: 0xe3e3e3 });
  const bedroomProcFloor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), bedroomProcFloorMat);
  bedroomProcFloor.rotation.x = -Math.PI / 2;
  bedroomProcFloor.position.set(center.x, floorY + 0.006, center.z);
  bedroomProcFloor.receiveShadow = true;
  bedroomProcFloor.name = "bedroom_procedural_grey_floor_overlay";
  bedroomProcFloor.visible = false;
  scene.add(bedroomProcFloor);
  hazards.push(bedroomProcFloor);

  const addBedroomFloatingLabel = () => {};

  // GLB loader (reuses global `loader` GLTFLoader instance)
  function addGlbProp(url, { position, rotationY = 0, targetMaxSize = 1.0 } = {}) {
    loader.load(url, (gltf) => {
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const b3 = new THREE.Box3().setFromObject(root);
      const s3 = b3.getSize(new THREE.Vector3());
      root.scale.setScalar(targetMaxSize / Math.max(s3.x, s3.y, s3.z, 1e-6));
      root.rotation.y = rotationY;
      root.updateMatrixWorld(true);
      const b3b = new THREE.Box3().setFromObject(root);
      root.position.set(position.x, position.y - b3b.min.y, position.z);
      root.traverse(ch => { if (ch.isMesh) { ch.castShadow = true; ch.receiveShadow = true; } });
      scene.add(root); hazards.push(root);
    }, undefined, err => console.warn(`GLB fail: ${url}`, err));
  }

  // ── Shared materials ──────────────────────────────────────────────────
  const mPlaster   = new THREE.MeshStandardMaterial({ color: 0xc2b8a8, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
  const mBrick     = new THREE.MeshStandardMaterial({ color: 0x8a3e2f, roughness: 0.94, metalness: 0.02 });
  const mCrack     = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9,  metalness: 0,    side: THREE.DoubleSide });
  const mDamp      = new THREE.MeshStandardMaterial({ color: 0x2a3028, roughness: 0.88, metalness: 0.02, transparent: true, opacity: 0.58, side: THREE.DoubleSide });
  const mWoodBench = new THREE.MeshStandardMaterial({ color: 0x7a5a28, roughness: 0.95, metalness: 0.02 });
  const mLeg       = new THREE.MeshStandardMaterial({ color: 0x6a4e20, roughness: 0.94, metalness: 0.02 });
  const mMetal     = new THREE.MeshStandardMaterial({ color: 0x8a9098, roughness: 0.46, metalness: 0.82 });
  const mBrickFloor = new THREE.MeshStandardMaterial({ color: 0xb22222, roughness: 0.93, metalness: 0 });
  const mRubble    = new THREE.MeshStandardMaterial({ color: 0x9a8870, roughness: 0.96, metalness: 0.01 });
  const mPlasterChip = new THREE.MeshStandardMaterial({ color: 0xc5bbb0, roughness: 0.97, metalness: 0 });
  const mWood      = new THREE.MeshStandardMaterial({ color: 0x6b4a1f, roughness: 0.90, metalness: 0 });

  // ══════════════════════════════════════════════════════════════════════
  // 1. WALL DAMAGE — exposed brick patches on all 4 walls + damp staining
  // ══════════════════════════════════════════════════════════════════════
  function wallDamagePatch(wxc, wzc, nx, nz, pw, ph, cy, bRows, bCols) {
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1), new THREE.Vector3(nx,0,nz).normalize());
    // Plaster background
    const pp = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mPlaster.clone());
    pp.quaternion.copy(quat);
    pp.position.set(wxc + nx*0.018, cy, wzc + nz*0.018);
    scene.add(pp); hazards.push(pp);
    // Exposed brick rows
    for (let r = 0; r < bRows; r++) {
      for (let c = 0; c < bCols; c++) {
        const bk = new THREE.Mesh(new THREE.BoxGeometry(
          Math.abs(nz) > 0.5 ? 0.188 : 0.036,
          0.068,
          Math.abs(nx) > 0.5 ? 0.188 : 0.036
        ), mBrick.clone());
        const offLat = (Math.abs(nz) > 0.5 ? 1 : 0);
        bk.position.set(
          wxc + nx*0.023 + offLat*((-pw*0.38) + c*(pw*0.76/Math.max(bCols-1,1)) + (r%2)*0.044),
          cy - ph*0.28 + r*0.092,
          wzc + nz*0.023 + (1-offLat)*((-pw*0.38) + c*(pw*0.76/Math.max(bCols-1,1)) + (r%2)*0.044)
        );
        scene.add(bk); hazards.push(bk);
      }
    }
    // Diagonal crack
    const cLen = ph*0.65;
    const ck = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(nz)>0.5 ? cLen : 0.007, Math.abs(nx)>0.5 ? cLen : 0.007, 0.011), mCrack.clone());
    ck.position.set(wxc+nx*0.019, cy+ph*0.08, wzc+nz*0.019);
    if (Math.abs(nx) > 0.5) ck.rotation.z = 0.32; else ck.rotation.z = 0.28;
    scene.add(ck); hazards.push(ck);
  }

  // Back wall (minZ, facing +Z) — large damage like reference image
  wallDamagePatch(clampX(center.x+w*0.09, 0.28), bounds.min.z, 0, 1, Math.min(w*0.50,1.45), Math.min(roomH*0.55,1.35), floorY+roomH*0.52, 3, 5);
  wallDamagePatch(clampX(center.x-w*0.24, 0.28), bounds.min.z, 0, 1, Math.min(w*0.34,0.98), Math.min(roomH*0.40,0.98), floorY+roomH*0.64, 2, 4);

  // Right wall (maxX, facing -X)
  wallDamagePatch(bounds.max.x, clampZ(center.z+d*0.14,0.28), -1, 0, Math.min(d*0.46,1.25), Math.min(roomH*0.50,1.22), floorY+roomH*0.50, 3, 4);

  // Left wall (minX, facing +X)
  wallDamagePatch(bounds.min.x, clampZ(center.z-d*0.12,0.28), 1, 0, Math.min(d*0.40,1.05), Math.min(roomH*0.44,1.05), floorY+roomH*0.56, 2, 3);

  // Front wall (maxZ, facing -Z) — smaller near door
  wallDamagePatch(clampX(center.x-w*0.18,0.38), bounds.max.z, 0, -1, Math.min(w*0.32,0.92), Math.min(roomH*0.36,0.90), floorY+roomH*0.59, 2, 3);

  // Damp staining — bottom of back wall (water seepage look)
  const damp1 = new THREE.Mesh(new THREE.PlaneGeometry(w*0.58, roomH*0.30), mDamp.clone());
  damp1.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1), new THREE.Vector3(0,0,1));
  damp1.position.set(clampX(center.x,0.18), floorY+roomH*0.15, bounds.min.z+0.013);
  scene.add(damp1); hazards.push(damp1);

  // Horizontal plaster separation crack across back wall
  const hCrk = new THREE.Mesh(new THREE.BoxGeometry(w*0.52, 0.006, 0.011), mCrack.clone());
  hCrk.position.set(clampX(center.x,0.18), floorY+roomH*0.45, bounds.min.z+0.012);
  scene.add(hCrk); hazards.push(hCrk);

  addBedroomFloatingLabel("Wall Hazard – Exposed Brick & Cracked Plaster", clampX(center.x,0.18), floorY+roomH*0.84, bounds.min.z+0.32);

  // ══════════════════════════════════════════════════════════════════════
  // 2. CENTRAL WORKBENCH — dominant element matching reference image
  // ══════════════════════════════════════════════════════════════════════
  const bTW = Math.min(w*0.44, 1.90), bTD = Math.min(d*0.28, 0.78), bTH = 0.86;
  const bCX = clampX(center.x + w * 0.22, 0.38);
  // Seat the bench directly against the back wall.
  const bCZ = bounds.min.z + bTD * 0.5;

  const benchG = new THREE.Group();
  // Top surface
  benchG.add(setChildPosition(new THREE.Mesh(new THREE.BoxGeometry(bTW,0.062,bTD), mWoodBench.clone()), 0, bTH, 0));
  // 4 legs
  [[-bTW/2+0.068,-bTD/2+0.058],[bTW/2-0.068,-bTD/2+0.058],[-bTW/2+0.068,bTD/2-0.058],[bTW/2-0.068,bTD/2-0.058]].forEach(([lx,lz])=>{
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.065,bTH,0.065), mLeg.clone());
    leg.position.set(lx, bTH*0.5, lz);
    benchG.add(leg);
  });
  // Lower shelf
  benchG.add(setChildPosition(new THREE.Mesh(new THREE.BoxGeometry(bTW-0.16,0.040,bTD-0.12), mWoodBench.clone()), 0, bTH*0.36, 0));
  // Cross-brace
  benchG.add(setChildPosition(new THREE.Mesh(new THREE.BoxGeometry(bTW-0.18,0.034,0.050), mLeg.clone()), 0, bTH*0.56, 0));
  // Side panel (for rigidity visual)
  benchG.add(setChildPosition(new THREE.Mesh(new THREE.BoxGeometry(0.028,bTH*0.55,bTD-0.12), mLeg.clone()), -bTW/2+0.068, bTH*0.44, 0));

  benchG.position.set(bCX, floorY, bCZ);
  benchG.rotation.y = 0.04;
  markRoomObject(benchG, "bedroom_workbench", { ignoreInRoomCount: true });
  scene.add(benchG); hazards.push(benchG);

  // Window lintel / concrete header over the back-wall opening area.
  const lintel = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(w * 0.56, 1.6), 0.18, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x8f8880, roughness: 0.92, metalness: 0.06 }),
  );
  lintel.position.set(clampX(center.x + w * 0.1, 0.25), floorY + roomH * 0.82, bounds.min.z + 0.09);
  markRoomObject(lintel, "bedroom_lintel_defect", {
    subtype: "lintel_defect",
    category: "structural",
    label: "Structural defect - lintel over window",
    countMode: "single",
  });
  scene.add(lintel); hazards.push(lintel);

  // Plywood sheet leaning against bench back
  const ply = new THREE.Mesh(new THREE.BoxGeometry(bTW*0.62,0.026,bTD*0.82), new THREE.MeshStandardMaterial({color:0xb8942a, roughness:0.92, metalness:0.01, side:THREE.DoubleSide}));
  ply.position.set(clampX(bCX+bTW*0.08,0.28), floorY+roomH*0.26, clampZ(bCZ+bTD*0.62,0.22));
  ply.rotation.x = -0.30; ply.rotation.y = 0.04;
  markRoomObject(ply, "bedroom_plywood_sheet", { ignoreInRoomCount: true });
  scene.add(ply); hazards.push(ply);

  // ── Objects ON the bench top ──────────────────────────────────────────
  const topY = floorY + bTH + 0.032;

  // Yellow hard hat (dominant landmark from reference image)
  const hardHatG = new THREE.Group();
  const hhMat = new THREE.MeshStandardMaterial({color:0xf0b800, roughness:0.46, metalness:0.09});
  hardHatG.add(setChildPosition(new THREE.Mesh(new THREE.SphereGeometry(0.118,14,10,0,Math.PI*2,0,Math.PI*0.58), hhMat), 0, 0.062, 0));
  hardHatG.add(setChildPosition(new THREE.Mesh(new THREE.CylinderGeometry(0.158,0.152,0.026,16,1,true), hhMat.clone()), 0, 0.014, 0));
  hardHatG.add(setChildPosition(new THREE.Mesh(new THREE.CylinderGeometry(0.142,0.142,0.020,14), new THREE.MeshStandardMaterial({color:0xd4a200,roughness:0.54,metalness:0.06})), 0, 0.010, 0));
  hardHatG.position.set(clampX(bCX+bTW*0.30,0.2), topY, clampZ(bCZ-bTD*0.16,0.2));
  hardHatG.rotation.y = 0.62;
  markRoomObject(hardHatG, "bedroom_hardhat_on_bench", { ignoreInRoomCount: true });
  scene.add(hardHatG); hazards.push(hardHatG);

  // Trowel + handle
  const trowelTop = new THREE.Mesh(new THREE.BoxGeometry(0.082,0.013,0.24), mMetal.clone());
  trowelTop.rotation.y = 0.38;
  trowelTop.position.set(clampX(bCX-bTW*0.20,0.2), topY, clampZ(bCZ+bTD*0.09,0.2));
  markRoomObject(trowelTop, "bedroom_trowel_top", { ignoreInRoomCount: true });
  scene.add(trowelTop); hazards.push(trowelTop);
  const trowelHnd = new THREE.Mesh(new THREE.CylinderGeometry(0.014,0.018,0.19,7), new THREE.MeshStandardMaterial({color:0x7a5022,roughness:0.88,metalness:0.04}));
  trowelHnd.rotation.z = Math.PI/2; trowelHnd.rotation.y = 0.38;
  trowelHnd.position.set(clampX(bCX-bTW*0.20-0.145,0.18), topY+0.012, clampZ(bCZ+bTD*0.09+0.022,0.2));
  markRoomObject(trowelHnd, "bedroom_trowel_handle", { ignoreInRoomCount: true });
  scene.add(trowelHnd); hazards.push(trowelHnd);

  // Paint brush on bench
  const pbG = new THREE.Group();
  pbG.add(setChildPosition(new THREE.Mesh(new THREE.CylinderGeometry(0.013,0.013,0.30,7), new THREE.MeshStandardMaterial({color:0x8b6020,roughness:0.88,metalness:0.04})), 0, 0, 0));
  pbG.add(setChildPosition(new THREE.Mesh(new THREE.BoxGeometry(0.030,0.058,0.036), new THREE.MeshStandardMaterial({color:0x888880,roughness:0.5,metalness:0.55})), 0, 0.170, 0));
  pbG.add(setChildPosition(new THREE.Mesh(new THREE.CylinderGeometry(0.018,0.024,0.062,8), new THREE.MeshStandardMaterial({color:0xeecc88,roughness:0.88,metalness:0.02})), 0, 0.215, 0));
  pbG.rotation.z = Math.PI/2; pbG.rotation.y = -0.42;
  pbG.position.set(clampX(bCX+bTW*0.06,0.2), topY+0.014, clampZ(bCZ-bTD*0.30,0.18));
  markRoomObject(pbG, "bedroom_paint_brush", { ignoreInRoomCount: true });
  scene.add(pbG); hazards.push(pbG);

  // Red paint can on bench (half-open lid)
  const pcG = new THREE.Group();
  const pcMat = new THREE.MeshStandardMaterial({color:0xcc3322,roughness:0.52,metalness:0.44});
  pcG.add(setChildPosition(new THREE.Mesh(new THREE.CylinderGeometry(0.092,0.080,0.24,14), pcMat), 0, 0.12, 0));
  pcG.add(setChildPosition(new THREE.Mesh(new THREE.CylinderGeometry(0.094,0.094,0.017,14), new THREE.MeshStandardMaterial({color:0xaa2810,roughness:0.48,metalness:0.48})), 0, 0.248, 0));
  pcG.position.set(clampX(bCX-bTW*0.36,0.2), topY, clampZ(bCZ-bTD*0.24,0.18));
  scene.add(pcG); hazards.push(pcG);

  // Sandpaper / abrasive sheet
  const sand = new THREE.Mesh(new THREE.BoxGeometry(0.28,0.006,0.20), new THREE.MeshStandardMaterial({color:0xc8a060,roughness:0.97,metalness:0}));
  sand.rotation.y = -0.20;
  sand.position.set(clampX(bCX+bTW*0.10,0.2), topY, clampZ(bCZ+bTD*0.25,0.18));
  scene.add(sand); hazards.push(sand);

  // Nails scattered on bench top
  const nailTopMat = new THREE.MeshStandardMaterial({color:0xbbbbbb,metalness:0.86,roughness:0.18});
  [[0.08,0.12],[-0.14,0.05],[0.18,-0.08],[-0.04,-0.14],[0.22,0.18]].forEach(([nx,nz])=>{
    const nt = new THREE.Mesh(new THREE.CylinderGeometry(0.005,0.003,0.055,5), nailTopMat.clone());
    nt.rotation.z = (nx*3+0.2);
    nt.position.set(clampX(bCX+nx*bTW*0.5,0.18), topY+0.008, clampZ(bCZ+nz*bTD*0.5,0.18));
    scene.add(nt); hazards.push(nt);
  });

  addBedroomFloatingLabel("Work Area – Renovation Bench", bCX, floorY+bTH+0.68, bCZ);

  // ══════════════════════════════════════════════════════════════════════
  // 3. FLOOR DEBRIS — heavy rubble, brick, plaster chips (whole floor)
  // ══════════════════════════════════════════════════════════════════════
  const brickPts = [
    [0.28,0.18],[-0.44,0.32],[0.60,-0.24],[-0.22,-0.52],[0.78,0.28],[-0.66,-0.16],
    [0.38,0.60],[-0.30,0.68],[0.90,-0.44],[-0.58,0.56],[0.18,-0.70],[0.70,0.58],
    [-0.82,-0.46],[0.50,-0.74],[0.14,0.88],[-0.90,0.22],[0.96,0.08],[-0.16,0.92]
  ];
  for (const [dx,dz] of brickPts) {
    const bx=clampX(center.x+dx*w*0.44,0.13), bz=clampZ(center.z+dz*d*0.44,0.13);
    const bk=new THREE.Mesh(new THREE.BoxGeometry(0.20,0.070,0.104), mBrickFloor.clone());
    bk.position.set(bx, floorY+0.035, bz);
    bk.rotation.y = dx*2.8;
    scene.add(bk); hazards.push(bk);
  }

  const rubblePts = [
    [0.16,0.09,0.065],[-0.36,0.28,0.048],[0.56,-0.20,0.072],[-0.18,-0.44,0.044],
    [0.70,0.24,0.038],[-0.48,0.46,0.062],[0.34,-0.58,0.055],[-0.62,-0.30,0.041],[0.46,0.66,0.070]
  ];
  for (const [rx,rz,rh] of rubblePts) {
    const ru=new THREE.Mesh(new THREE.BoxGeometry(0.080+rh,rh,0.065+rh*0.5), mRubble.clone());
    ru.position.set(clampX(center.x+rx*w*0.44,0.10), floorY+rh*0.5, clampZ(center.z+rz*d*0.44,0.10));
    ru.rotation.set(rx*0.8, rx*2.2, rz*1.5);
    scene.add(ru); hazards.push(ru);
  }

  for (let pc=0; pc<9; pc++) {
    const ang = pc*1.38+0.22, rad = 0.18+(pc%3)*0.12;
    const ch=new THREE.Mesh(new THREE.BoxGeometry(0.11+pc*0.020,0.018,0.09+pc*0.016), mPlasterChip.clone());
    ch.position.set(clampX(center.x+Math.cos(ang)*w*rad,0.11), floorY+0.009, clampZ(center.z+Math.sin(ang)*d*rad,0.11));
    ch.rotation.y = ang; ch.rotation.x = (pc%2)*0.09;
    scene.add(ch); hazards.push(ch);
  }

  // Dust patch darkening the floor
  const dustM = new THREE.MeshStandardMaterial({color:0x6a5e4e,roughness:0.99,metalness:0,transparent:true,opacity:0.60,side:THREE.DoubleSide});
  const dustP = new THREE.Mesh(new THREE.CircleGeometry(Math.min(w,d)*0.34,18), dustM);
  dustP.rotation.x = -Math.PI/2;
  dustP.position.set(clampX(center.x-w*0.1,0.24), floorY+0.003, clampZ(center.z+d*0.10,0.24));
  scene.add(dustP); hazards.push(dustP);

  addBedroomFloatingLabel("Floor Hazard – Debris & Trip Hazard", clampX(center.x-w*0.22,0.15), floorY+0.54, clampZ(center.z+d*0.12,0.15));

  // Carpentry clutter under and around the bench: wooden chips + hand tools.
  const woodChipMat = new THREE.MeshStandardMaterial({ color: 0x8a6338, roughness: 0.96, metalness: 0.02 });
  [
    [-0.46, 0.02, 0.28, 0.04, 0.16],
    [-0.26, -0.08, -0.32, 0.03, 0.12],
    [-0.06, 0.14, 0.42, 0.035, 0.14],
    [0.16, -0.06, -0.24, 0.04, 0.18],
    [0.38, 0.08, 0.22, 0.03, 0.11],
  ].forEach(([ox, oz, ry, th, len]) => {
    const chip = new THREE.Mesh(new THREE.BoxGeometry(len, th, 0.034), woodChipMat.clone());
    chip.position.set(clampX(bCX + ox, 0.12), floorY + th * 0.5, clampZ(bCZ + oz, 0.12));
    chip.rotation.y = ry;
    chip.rotation.z = (ox + oz) * 0.1;
    scene.add(chip); hazards.push(chip);
  });

  const underSawHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015,0.018,0.18,8), new THREE.MeshStandardMaterial({color:0x7b5329,roughness:0.9,metalness:0.03}));
  underSawHandle.rotation.z = Math.PI/2; underSawHandle.rotation.y = 0.52;
  underSawHandle.position.set(clampX(bCX+0.12,0.12), floorY+0.02, clampZ(bCZ+0.14,0.12));
  scene.add(underSawHandle); hazards.push(underSawHandle);
  const underSawBlade = new THREE.Mesh(new THREE.BoxGeometry(0.2,0.022,0.05), mMetal.clone());
  underSawBlade.rotation.y = 0.52;
  underSawBlade.position.set(clampX(bCX+0.24,0.12), floorY+0.022, clampZ(bCZ+0.19,0.12));
  scene.add(underSawBlade); hazards.push(underSawBlade);

  const underHammerHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.016,0.02,0.28,8), new THREE.MeshStandardMaterial({color:0x7b5329,roughness:0.9,metalness:0.03}));
  underHammerHandle.rotation.z = Math.PI/2; underHammerHandle.rotation.y = -0.82;
  underHammerHandle.position.set(clampX(bCX-0.2,0.12), floorY+0.018, clampZ(bCZ-0.02,0.12));
  scene.add(underHammerHandle); hazards.push(underHammerHandle);
  const underHammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.08,0.05,0.042), mMetal.clone());
  underHammerHead.position.set(clampX(bCX-0.1,0.12), floorY+0.028, clampZ(bCZ-0.12,0.12));
  scene.add(underHammerHead); hazards.push(underHammerHead);

  // ══════════════════════════════════════════════════════════════════════
  // 4. GLB PROPS — tools + construction equipment
  // ══════════════════════════════════════════════════════════════════════
  addGlbProp("/props/construction_tools__equipment.glb", {
    position: new THREE.Vector3(clampX(center.x-w*0.20,0.28), floorY, clampZ(center.z-d*0.16,0.28)),
    rotationY: 0.48, targetMaxSize: Math.min(w,d)*0.20
  });
  addGlbProp("/props/tools-pack/source/Retro Tools Pack.glb", {
    position: new THREE.Vector3(clampX(center.x+w*0.14,0.28), floorY, clampZ(center.z-d*0.24,0.28)),
    rotationY: -0.35, targetMaxSize: Math.min(w,d)*0.17
  });
  addGlbProp("/props/construction_cone.glb", {
    position: new THREE.Vector3(clampX(bounds.min.x+w*0.20,0.28), floorY, clampZ(bounds.max.z-d*0.20,0.28)),
    rotationY: 0.5, targetMaxSize: 0.54
  });
  addGlbProp("/props/construction_cone.glb", {
    position: new THREE.Vector3(clampX(center.x+w*0.26,0.28), floorY, clampZ(bounds.max.z-d*0.26,0.28)),
    rotationY: -0.28, targetMaxSize: 0.54
  });

  addBedroomFloatingLabel("Tool Hazard – Scattered Tools", clampX(center.x-w*0.20,0.18), floorY+0.56, clampZ(center.z-d*0.16,0.18));

  // ══════════════════════════════════════════════════════════════════════
  // 5. WALL-HANGING CABLE BUNDLE (min-X wall, matches reference bedroom layout)
  // ══════════════════════════════════════════════════════════════════════
  const wallCableZProc = THREE.MathUtils.clamp(
    center.z - w * 0.12,
    bounds.min.z + 0.38,
    bounds.max.z - 0.38,
  );
  for (const m of createWallHangingCableBundleMeshes(THREE, bounds, floorY, wallCableZProc)) {
    scene.add(m);
    hazards.push(m);
  }
  addBedroomFloatingLabel(
    "Trip Hazard – Loose cable on wall",
    bounds.min.x + 0.12,
    floorY + 0.95,
    wallCableZProc,
  );

  // ══════════════════════════════════════════════════════════════════════
  // 6. PAINT BUCKETS + CEMENT BAGS
  // ══════════════════════════════════════════════════════════════════════
  const bktMat = new THREE.MeshStandardMaterial({color:0xcc3322,roughness:0.52,metalness:0.44});
  // Upright bucket
  const b1=new THREE.Group();
  b1.add(setChildPosition(new THREE.Mesh(new THREE.CylinderGeometry(0.097,0.083,0.24,14), bktMat), 0, 0.12, 0));
  b1.add(setChildPosition(new THREE.Mesh(new THREE.CylinderGeometry(0.099,0.099,0.017,14), new THREE.MeshStandardMaterial({color:0xaa2810,roughness:0.48,metalness:0.48})), 0, 0.248, 0));
  b1.position.set(clampX(bounds.min.x+w*0.20,0.28), floorY, clampZ(center.z+d*0.30,0.28));
  scene.add(b1); hazards.push(b1);
  // Tipped bucket + spill
  const b2=new THREE.Group();
  b2.add(setChildPosition(new THREE.Mesh(new THREE.CylinderGeometry(0.090,0.080,0.22,14), bktMat.clone()), 0, 0.11, 0));
  b2.rotation.z = Math.PI*0.52; b2.rotation.y = 0.78;
  b2.position.set(clampX(bounds.min.x+w*0.26,0.22), floorY+0.090, clampZ(center.z+d*0.36,0.22));
  scene.add(b2); hazards.push(b2);
  const spill3 = new THREE.Mesh(new THREE.CircleGeometry(0.26,16), new THREE.MeshStandardMaterial({color:0xcc3322,roughness:0.18,metalness:0.06,transparent:true,opacity:0.88,side:THREE.DoubleSide}));
  spill3.rotation.x = -Math.PI/2;
  spill3.position.set(clampX(bounds.min.x+w*0.32,0.2), floorY+0.003, clampZ(center.z+d*0.36,0.2));
  scene.add(spill3); hazards.push(spill3);
  // Cement/plaster bags (stacked near wall)
  const bagMat = new THREE.MeshStandardMaterial({color:0xb8b0a0,roughness:0.97,metalness:0.01});
  [[0,0,0],[0.042,0.12,0.058],[-0.022,0.24,-0.040]].forEach(([ox,oy,oz])=>{
    const bag=new THREE.Mesh(new THREE.BoxGeometry(0.44,0.11,0.28), bagMat.clone());
    bag.position.set(clampX(bounds.max.x-w*0.16+ox,0.28), floorY+0.055+oy, clampZ(bounds.max.z-d*0.20+oz,0.28));
    bag.rotation.y = ox*8+0.1;
    scene.add(bag); hazards.push(bag);
  });

  // ══════════════════════════════════════════════════════════════════════
  // 7. FLOOR TOOLS — hammer, roller, trowel, gloves
  // ══════════════════════════════════════════════════════════════════════
  // Hammer lying on floor
  const hammG = new THREE.Group();
  hammG.add(setChildPosition(new THREE.Mesh(new THREE.CylinderGeometry(0.017,0.022,0.38,7), new THREE.MeshStandardMaterial({color:0x7a5022,roughness:0.90,metalness:0.04})), 0, 0.017, 0));
  hammG.add(setChildPosition(new THREE.Mesh(new THREE.BoxGeometry(0.068,0.054,0.044), new THREE.MeshStandardMaterial({color:0x3a3a3a,roughness:0.52,metalness:0.80})), 0, 0.169, 0));
  hammG.rotation.z = Math.PI/2; hammG.rotation.y = -0.80;
  hammG.position.set(clampX(center.x+w*0.06,0.14), floorY+0.017, clampZ(center.z-d*0.30,0.14));
  scene.add(hammG); hazards.push(hammG);

  // Paint roller on floor
  const rlG = new THREE.Group();
  rlG.add(setChildPosition(new THREE.Mesh(new THREE.CylinderGeometry(0.044,0.044,0.30,12), new THREE.MeshStandardMaterial({color:0x8a7a68,roughness:0.72,metalness:0.12})), 0, 0, 0));
  rlG.add(setChildPosition(new THREE.Mesh(new THREE.CylinderGeometry(0.009,0.009,0.48,7), new THREE.MeshStandardMaterial({color:0x555555,roughness:0.5,metalness:0.6})), -0.25, 0, 0));
  rlG.rotation.z = Math.PI/2; rlG.rotation.y = 0.74;
  rlG.position.set(clampX(center.x+w*0.20,0.14), floorY+0.044, clampZ(center.z+d*0.04,0.14));
  scene.add(rlG); hazards.push(rlG);

  // Floor trowel
  const trF = new THREE.Mesh(new THREE.BoxGeometry(0.085,0.014,0.25), mMetal.clone());
  trF.rotation.y = -0.64;
  trF.position.set(clampX(center.x-w*0.30,0.14), floorY+0.007, clampZ(center.z+d*0.06,0.14));
  scene.add(trF); hazards.push(trF);

  // Worker gloves (flat paired boxes)
  [0,0.16].forEach((go,gi)=>{
    const glv=new THREE.Mesh(new THREE.BoxGeometry(0.092,0.020,0.24), new THREE.MeshStandardMaterial({color:0x4a7a3a,roughness:0.92,metalness:0.02}));
    glv.position.set(clampX(center.x-w*0.06+go,0.13), floorY+0.010, clampZ(center.z+d*0.32,0.13));
    glv.rotation.y = 0.16+gi*0.28; glv.rotation.x = 0.06;
    scene.add(glv); hazards.push(glv);
  });

  // Wood planks on floor
  [[bounds.min.x+w*0.30,center.z-d*0.34,0.20,0.11,1.10],
   [center.x-w*0.10,bounds.max.z-d*0.16,-0.34,0.11,0.96],
   [center.x+w*0.16,center.z+d*0.30,0.56,0.11,0.84]
  ].forEach(([px,pz,ry,ph,pw])=>{
    const plk=new THREE.Mesh(new THREE.BoxGeometry(pw,ph,0.12), mWood.clone());
    plk.position.set(clampX(px,0.13), floorY+ph*0.5, clampZ(pz,0.13));
    plk.rotation.y = ry;
    scene.add(plk); hazards.push(plk);
  });

  // Extra hazard spread so the whole bedroom boundary feels active, not just the bench corner.
  [
    [bounds.min.x + 0.42, bounds.min.z + 0.55, 0.08],
    [center.x - 0.45, center.z + 0.15, 0.06],
    [center.x + 0.48, center.z - 0.28, 0.07],
    [bounds.max.x - 0.5, bounds.max.z - 0.52, 0.065],
  ].forEach(([sx, sz, sh]) => {
    const pile = new THREE.Mesh(new THREE.BoxGeometry(0.18 + sh, sh, 0.16 + sh), mRubble.clone());
    pile.position.set(clampX(sx,0.14), floorY + sh * 0.5, clampZ(sz,0.14));
    pile.rotation.y = sx * 0.3 + sz * 0.2;
    scene.add(pile); hazards.push(pile);
    for (let i = 0; i < 6; i++) {
      const nail = new THREE.Mesh(new THREE.CylinderGeometry(0.004,0.003,0.045,5), new THREE.MeshStandardMaterial({color:0xb0b0b8,metalness:0.82,roughness:0.22}));
      nail.rotation.z = Math.PI/2 + i * 0.14;
      nail.rotation.y = i * 0.35;
      nail.position.set(clampX(sx + (i - 2.5) * 0.05,0.12), floorY + 0.012, clampZ(sz + ((i % 3) - 1) * 0.06,0.12));
      scene.add(nail); hazards.push(nail);
    }
  });

  [
    [bounds.min.x + 0.58, bounds.max.z - 0.42],
    [bounds.max.x - 0.62, bounds.min.z + 0.62],
  ].forEach(([hx, hz]) => {
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.12,0.05,14), new THREE.MeshStandardMaterial({color:0xe2b308,roughness:0.5,metalness:0.08}));
    hat.position.set(clampX(hx,0.16), floorY + 0.03, clampZ(hz,0.16));
    scene.add(hat); hazards.push(hat);
  });

  addBedroomFloatingLabel("Floor Hazard – Loose Tools", clampX(center.x-w*0.12,0.15), floorY+0.54, clampZ(center.z-d*0.22,0.15));

  // ══════════════════════════════════════════════════════════════════════
  // 8. CEILING SLAB DAMAGE — long slab cracks, wet staining, spalled break
  // ══════════════════════════════════════════════════════════════════════
  const ceilCX = center.x, ceilCZ = center.z;
  const slabInset = 0.12;
  const slabW2 = Math.max(w - slabInset * 2, 0.8);
  const slabD2 = Math.max(d - slabInset * 2, 0.8);
  const ceilBaseMat = new THREE.MeshStandardMaterial({color:0xb5aea5,roughness:0.98,metalness:0,transparent:true,opacity:0.92,side:THREE.DoubleSide});
  const ceilStainMat = new THREE.MeshStandardMaterial({color:0x6a5848,roughness:0.98,metalness:0.01,transparent:true,opacity:0.74,side:THREE.DoubleSide});
  const ceilCrackMat = new THREE.MeshStandardMaterial({color:0x1a1715,roughness:0.94,metalness:0,side:THREE.DoubleSide});
  const ceilEdgeMat = new THREE.MeshStandardMaterial({color:0x8d857b,roughness:0.92,metalness:0.03});

  const ceilBase = new THREE.Mesh(new THREE.PlaneGeometry(slabW2, slabD2), ceilBaseMat);
  ceilBase.rotation.x = Math.PI/2;
  ceilBase.position.set(ceilCX, ceilY-0.003, ceilCZ);
  markRoomObject(ceilBase, "bedroom_ceiling_slab_base", { ignoreInRoomCount: true });
  scene.add(ceilBase); hazards.push(ceilBase);

  const falseCeilShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(slabW2 - 0.16, 0.6), Math.max(slabD2 - 0.16, 0.6)),
    new THREE.MeshStandardMaterial({color:0x7a756d,roughness:0.98,metalness:0,transparent:true,opacity:0.26,side:THREE.DoubleSide}),
  );
  falseCeilShadow.rotation.x = Math.PI/2;
  falseCeilShadow.position.set(ceilCX, ceilY-0.002, ceilCZ);
  markRoomObject(falseCeilShadow, "bedroom_ceiling_shadow", { ignoreInRoomCount: true });
  scene.add(falseCeilShadow); hazards.push(falseCeilShadow);

  const ceilStain1 = new THREE.Mesh(new THREE.PlaneGeometry(slabW2*0.78, slabD2*0.22), ceilStainMat);
  ceilStain1.rotation.x = Math.PI/2; ceilStain1.rotation.z = -0.28;
  ceilStain1.position.set(ceilCX-slabW2*0.08, ceilY-0.002, ceilCZ-slabD2*0.02);
  markRoomObject(ceilStain1, "bedroom_ceiling_stain_main", {
    subtype: "slab_crack",
    category: "structural",
    label: "Structural defect - slab / ceiling cracks",
    countMode: "cluster",
    clusterRadius: 1.85,
  });
  scene.add(ceilStain1); hazards.push(ceilStain1);

  const ceilStain2 = new THREE.Mesh(new THREE.PlaneGeometry(slabW2*0.38, slabD2*0.16), ceilStainMat.clone());
  ceilStain2.rotation.x = Math.PI/2; ceilStain2.rotation.z = 0.4;
  ceilStain2.position.set(ceilCX+slabW2*0.18, ceilY-0.0015, ceilCZ-slabD2*0.18);
  markRoomObject(ceilStain2, "bedroom_ceiling_stain_secondary", {
    subtype: "slab_crack",
    category: "structural",
    label: "Structural defect - slab / ceiling cracks",
    countMode: "cluster",
    clusterRadius: 1.85,
  });
  scene.add(ceilStain2); hazards.push(ceilStain2);

  [
    {x:ceilCX-slabW2*0.08,z:ceilCZ-slabD2*0.02,len:slabW2*0.78,yaw:-0.24,wid:0.02},
    {x:ceilCX+slabW2*0.12,z:ceilCZ-slabD2*0.16,len:slabW2*0.34,yaw:0.56,wid:0.015},
    {x:ceilCX-slabW2*0.34,z:ceilCZ-slabD2*0.2,len:slabW2*0.2,yaw:-0.48,wid:0.012},
    {x:ceilCX+slabW2*0.22,z:ceilCZ+slabD2*0.14,len:slabW2*0.28,yaw:0.08,wid:0.014},
  ].forEach(({x,z,len,yaw,wid}) => {
    const crack = new THREE.Mesh(new THREE.BoxGeometry(len,0.006,wid), ceilCrackMat.clone());
    crack.position.set(clampX(x,0.14), ceilY-0.01, clampZ(z,0.14));
    crack.rotation.y = yaw;
    markRoomObject(crack, "bedroom_slab_crack_segment", {
      subtype: "slab_crack",
      category: "structural",
      label: "Structural defect - slab / ceiling cracks",
      countMode: "cluster",
      clusterRadius: 1.85,
    });
    scene.add(crack); hazards.push(crack);
  });

  const voidPatch = new THREE.Mesh(new THREE.BoxGeometry(slabW2*0.24,0.04,slabD2*0.1), ceilCrackMat.clone());
  voidPatch.position.set(clampX(ceilCX-slabW2*0.12,0.18), ceilY-0.018, clampZ(ceilCZ-slabD2*0.06,0.18));
  voidPatch.rotation.y = -0.3;
  markRoomObject(voidPatch, "bedroom_slab_void_patch", {
    subtype: "slab_crack",
    category: "structural",
    label: "Structural defect - slab / ceiling cracks",
    countMode: "cluster",
    clusterRadius: 1.85,
  });
  scene.add(voidPatch); hazards.push(voidPatch);

  const brokenLip = new THREE.Mesh(new THREE.BoxGeometry(slabW2*0.3,0.03,slabD2*0.07), ceilEdgeMat);
  brokenLip.position.set(clampX(ceilCX-slabW2*0.02,0.18), ceilY-0.028, clampZ(ceilCZ+slabD2*0.08,0.18));
  brokenLip.rotation.x = 0.18; brokenLip.rotation.y = -0.22; brokenLip.rotation.z = 0.08;
  markRoomObject(brokenLip, "bedroom_spalled_slab_edge", {
    subtype: "slab_crack",
    category: "structural",
    label: "Structural defect - slab / ceiling cracks",
    countMode: "cluster",
    clusterRadius: 1.85,
  });
  scene.add(brokenLip); hazards.push(brokenLip);

  addBedroomFloatingLabel("Ceiling Hazard – Damaged Slab", ceilCX, ceilY-0.14, ceilCZ);

  // Tall marker + billboard so the “reference image” bedroom reconstruction is easy to find
  const beaconH = Math.min(roomH * 0.72, 2.85);
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0x22ff88,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, beaconH, 14), beaconMat);
  beacon.position.set(bCX, floorY + beaconH * 0.5 + 0.03, bCZ);
  scene.add(beacon);
  hazards.push(beacon);
  const beaconCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff022, transparent: true, opacity: 0.9 }),
  );
  beaconCap.position.set(bCX, floorY + beaconH + 0.14, bCZ);
  scene.add(beaconCap);
  hazards.push(beaconCap);

  addBedroomFloatingLabel(
    "REFERENCE SCENE — yellow hard hat on bench (follow green pillar)",
    bCX,
    floorY + beaconH + 0.62,
    bCZ,
    1.45,
  );

  teleportPlayerToBedroomHazardView(zone);
  void placeSafetyConeGlbBedroomMiddle(THREE, scene, hazards, bounds, floorY).catch(() => {});
  setStatus(
    `Bedroom reconstruction placed in "${zone.name}" — moved you toward hazards (green pillar / bench area).`,
  );
}

/** BEDROOM.png-style set: lintels over IFC windows (or defaults), `/props` catalog GLBs + procedural fallbacks. */
function deferRoomHazardModelScan(zone) {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (!zone?.id || selectedRoomId !== zone.id) return;
      const analysis = refreshLocalModelHazardFinding(zone, false);
      registerDetectedLogicalHazardsForZone(zone, analysis);
    });
  });
}

async function generateBedroomHazardScene(zone) {
  if (!zone) {
    setStatus("No room selected — select a room first.");
    return;
  }
  if (!loadedModel) {
    setStatus("Load the building model first.");
    return;
  }
  clearHazards();
  const floorY = resolveHazardFloorY(zone.bounds);
  const cachePromise = ensureConstructionHazardPropCache().catch(() => new Map());
  try {
    const cache = await Promise.race([
      cachePromise,
      new Promise((resolve) => window.setTimeout(() => resolve(null), 650)),
    ]);
    await buildBedroomReferenceHazardScene({
      scene,
      THREE,
      zone,
      floorY,
      hazards,
      hazardCache: cache || new Map(),
      allIfcObjects,
    });
    initBedroomHazardInteraction(scene, { legacyUi: false });
    registerPresetHazardsForUiAfterGenerate(zone, { skipModelFinding: true });
    teleportPlayerToBedroomHazardView(zone);
    deferRoomHazardModelScan(zone);
    setStatus(
      `Bedroom "${zone.name}": hazards ready — open any hazard from the right list, or walk closer to highlight.`,
    );
  } catch (err) {
    console.warn("Bedroom reference hazard scene failed, using procedural fallback:", err);
    clearHazards();
    setStatus(`Bedroom hazard build failed (${err?.message || err}) — using procedural bedroom scene.`);
    generateBedroomHazardSceneProcedural(zone);
    initBedroomHazardInteraction(scene, { legacyUi: false });
    registerPresetHazardsForUiAfterGenerate(zone, { skipModelFinding: true });
    teleportPlayerToBedroomHazardView(zone);
    deferRoomHazardModelScan(zone);
  }
}

function createTextLabel(_text, _x, _y, _z, _scaleMul = 1) {}

function markRoomObject(object, name, logic = {}) {
  if (!object) return object;
  if (name) object.name = name;
  object.userData = object.userData || {};
  object.userData.hazardLogic = {
    ...(object.userData.hazardLogic || {}),
    ...logic,
  };
  return object;
}

function generateMainHallHazardScene(zone) {
  if (!zone) {
    setStatus("No room selected — select a room first.");
    return;
  }
  clearHazards();

  const bounds = zone.bounds;
  const floorY = resolveHazardFloorY(bounds);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const w = size.x;
  const d = size.z;

  function clampX(x, margin) { return THREE.MathUtils.clamp(x, bounds.min.x + margin, bounds.max.x - margin); }
  function clampZ(z, margin) { return THREE.MathUtils.clamp(z, bounds.min.z + margin, bounds.max.z - margin); }

  // ── 2. EXPOSED ELECTRICAL BOX ON LEFT WALL (working height ~1.3m) ──
  const elecBoxX = bounds.min.x + 0.055;
  const elecBoxZ = clampZ(center.z - d * 0.1, 0.4);
  const elecBoxY = floorY + 1.3;
  
  // Metal box body
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x686868, roughness: 0.5, metalness: 0.6 });
  const boxBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.24), boxMat);
  boxBody.position.set(elecBoxX, elecBoxY, elecBoxZ);
  markRoomObject(boxBody, "bedroom_open_distribution_panel_body", {
    subtype: "open_distribution_panel",
    category: "electrical",
    label: "Electrical hazard - open distribution panel",
    countMode: "single",
  });
  scene.add(boxBody);
  hazards.push(boxBody);
  
  // Inner panel — exposed wiring area with yellow/gold tint
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xd4aa00, roughness: 0.5, metalness: 0.3 });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.24, 0.18), panelMat);
  panel.position.set(elecBoxX + 0.042, elecBoxY, elecBoxZ - 0.01);
  markRoomObject(panel, "bedroom_open_distribution_panel_inner", {
    subtype: "open_distribution_panel",
    category: "electrical",
    label: "Electrical hazard - open distribution panel",
    countMode: "single",
  });
  scene.add(panel);
  hazards.push(panel);
  
  // Hanging loose wires from bottom of box
  const wireDropMat = new THREE.MeshStandardMaterial({ color: 0xcc0000, roughness: 0.6, metalness: 0.2 });
  const wireDrop1 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.35, 5), wireDropMat);
  wireDrop1.position.set(elecBoxX + 0.01, elecBoxY - 0.25, elecBoxZ - 0.04);
  markRoomObject(wireDrop1, "bedroom_wire_drop", {
    subtype: "improper_wiring",
    category: "electrical",
    label: "Electrical hazard - loose / improper wiring",
    countMode: "cluster",
    clusterRadius: 1.7,
  });
  scene.add(wireDrop1);
  hazards.push(wireDrop1);
  
  const wireDropMat2 = new THREE.MeshStandardMaterial({ color: 0xffff00, roughness: 0.6, metalness: 0.2 });
  const wireDrop2 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 5), wireDropMat2);
  wireDrop2.position.set(elecBoxX - 0.02, elecBoxY - 0.28, elecBoxZ + 0.05);
  markRoomObject(wireDrop2, "bedroom_wire_drop", {
    subtype: "improper_wiring",
    category: "electrical",
    label: "Electrical hazard - loose / improper wiring",
    countMode: "cluster",
    clusterRadius: 1.7,
  });
  scene.add(wireDrop2);
  hazards.push(wireDrop2);
  
  const wireDropMat3 = new THREE.MeshStandardMaterial({ color: 0x00ff00, roughness: 0.6, metalness: 0.2 });
  const wireDrop3 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.38, 5), wireDropMat3);
  wireDrop3.position.set(elecBoxX + 0.005, elecBoxY - 0.26, elecBoxZ - 0.08);
  markRoomObject(wireDrop3, "bedroom_wire_drop", {
    subtype: "improper_wiring",
    category: "electrical",
    label: "Electrical hazard - loose / improper wiring",
    countMode: "cluster",
    clusterRadius: 1.7,
  });
  scene.add(wireDrop3);
  hazards.push(wireDrop3);
  
  // Label for electrical box
  createTextLabel("Electrical Hazard – Exposed Box", elecBoxX + 0.25, elecBoxY + 0.25, elecBoxZ);

  // ── Pointing worker flagging exposed electrical box on left wall ──
  const mainHallPointingWorkerX = clampX(bounds.min.x + 2 * 0.3048, 0.55);
  const mainHallPointingWorkerZ = clampZ(elecBoxZ + 0.35, 0.55);
  const mainHallPointingWorkerAnchor = new THREE.Group();
  mainHallPointingWorkerAnchor.position.set(mainHallPointingWorkerX, floorY, mainHallPointingWorkerZ);
  mainHallPointingWorkerAnchor.rotation.y = Math.atan2(
    elecBoxX - mainHallPointingWorkerX,
    elecBoxZ - mainHallPointingWorkerZ,
  ) + Math.PI;
  markRoomObject(mainHallPointingWorkerAnchor, "main_hall_pointing_worker", { ignoreInRoomCount: true });
  scene.add(mainHallPointingWorkerAnchor);
  hazards.push(mainHallPointingWorkerAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    mainHallPointingWorkerAnchor,
    liteDevelopedMode ? [] : ["/props/pointing_construction_worker.glb"],
    () => createSimpleWorker({ color: 0xf97316 }),
    { targetHeight: 1.75, yOffset: 0 },
  );

  // ── Second worker beside pointer — facing them as if in conversation ──
  const mainHallPartnerWorkerX = clampX(mainHallPointingWorkerX + 0.12, 0.55);
  const mainHallPartnerWorkerZ = clampZ(mainHallPointingWorkerZ - 0.85 + 6 * 0.3048, 0.55);
  const mainHallPartnerWorkerAnchor = new THREE.Group();
  mainHallPartnerWorkerAnchor.position.set(mainHallPartnerWorkerX, floorY, mainHallPartnerWorkerZ);
  mainHallPartnerWorkerAnchor.rotation.y = Math.atan2(
    mainHallPointingWorkerX - mainHallPartnerWorkerX,
    mainHallPointingWorkerZ - mainHallPartnerWorkerZ,
  ) + Math.PI + THREE.MathUtils.degToRad(180);
  markRoomObject(mainHallPartnerWorkerAnchor, "main_hall_conversation_worker", { ignoreInRoomCount: true });
  scene.add(mainHallPartnerWorkerAnchor);
  hazards.push(mainHallPartnerWorkerAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    mainHallPartnerWorkerAnchor,
    liteDevelopedMode ? [] : [
      "/props/construction_worker_in_training.glb",
      "/props/construction_worker_in_high-visibility_vest.glb",
    ],
    () => createSimpleWorker({ color: 0xfacc15 }),
    { targetHeight: 1.75, yOffset: 0 },
  );

  // Ladder + drilling worker lives on the exterior site only (buildFrontExteriorScene).

  // ── 3. DAMAGED WALL PLASTER PATCH ON RIGHT WALL ──
  const damageX = bounds.max.x - 0.055;
  const damageZ = clampZ(center.z + d * 0.12, 0.45);
  const damageY = floorY + 1.5;
  
  // Main damage patch — light plaster color with irregular edges
  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xd4c5b9, roughness: 0.9, metalness: 0 });
  const damagePatch = new THREE.Mesh(
    new THREE.PlaneGeometry(0.55, 0.45),
    plasterMat
  );
  damagePatch.rotation.y = -Math.PI / 2;
  damagePatch.position.set(damageX, damageY, damageZ);
  markRoomObject(damagePatch, "bedroom_wall_damage_patch", {
    subtype: "wall_damage",
    category: "structural",
    label: "Structural defect - wall damage / cracking",
    countMode: "cluster",
    clusterRadius: 1.4,
  });
  scene.add(damagePatch);
  hazards.push(damagePatch);
  
  // Exposed brick area — darker, irregular shape inside damage
  const brickMat = new THREE.MeshStandardMaterial({ color: 0xa84028, roughness: 0.95, metalness: 0 });
  const brickPatch = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.32),
    brickMat
  );
  brickPatch.rotation.y = -Math.PI / 2 + 0.01;
  brickPatch.position.set(damageX - 0.008, damageY + 0.02, damageZ - 0.06);
  markRoomObject(brickPatch, "bedroom_exposed_brick_patch", {
    subtype: "wall_damage",
    category: "structural",
    label: "Structural defect - wall damage / cracking",
    countMode: "cluster",
    clusterRadius: 1.4,
  });
  scene.add(brickPatch);
  hazards.push(brickPatch);
  
  // Crack line texture — dark lines showing fracture pattern
  const crackMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.8, metalness: 0 });
  const crack1 = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.04),
    crackMat
  );
  crack1.rotation.y = -Math.PI / 2 + 0.02;
  crack1.rotation.z = 0.3;
  crack1.position.set(damageX - 0.012, damageY - 0.08, damageZ - 0.03);
  markRoomObject(crack1, "bedroom_wall_crack", {
    subtype: "wall_damage",
    category: "structural",
    label: "Structural defect - wall damage / cracking",
    countMode: "cluster",
    clusterRadius: 1.4,
  });
  scene.add(crack1);
  hazards.push(crack1);
  
  const crack2 = new THREE.Mesh(
    new THREE.PlaneGeometry(0.35, 0.035),
    crackMat.clone()
  );
  crack2.rotation.y = -Math.PI / 2 + 0.01;
  crack2.rotation.z = -0.25;
  crack2.position.set(damageX - 0.010, damageY + 0.12, damageZ + 0.02);
  markRoomObject(crack2, "bedroom_wall_crack", {
    subtype: "wall_damage",
    category: "structural",
    label: "Structural defect - wall damage / cracking",
    countMode: "cluster",
    clusterRadius: 1.4,
  });
  scene.add(crack2);
  hazards.push(crack2);
  
  // Small debris/rubble pieces at base of damage
  const debrisMat = new THREE.MeshStandardMaterial({ color: 0x8b7355, roughness: 0.92, metalness: 0 });
  const debrisOffsets = [
    [0.12, -0.18, 0], [-0.14, -0.20, 0.03], [0.08, -0.16, -0.02], [-0.08, -0.22, 0.01]
  ];
  for (const [dx, dy, dz] of debrisOffsets) {
    const debris = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.06), debrisMat.clone());
    debris.position.set(damageX - 0.002 + dx * 0.02, damageY + dy * 0.03, damageZ + dz * 0.01);
    debris.rotation.set(Math.random() * 0.3, Math.random() * 0.3, Math.random() * 0.3);
    markRoomObject(debris, "bedroom_broken_material_debris", {
      subtype: "rubble_cluster",
      category: "housekeeping",
      label: "Housekeeping hazard - rubble / broken material",
      countMode: "cluster",
      clusterRadius: 1.35,
    });
    scene.add(debris);
    hazards.push(debris);
  }
  
  // Label for damaged wall
  createTextLabel("Wall Damage – Exposed Brick", damageX - 0.45, damageY + 0.35, damageZ);

  // ── 5. METAL SCAFFOLD FRAME (off-center) ──
  const mainHallScaffoldShiftZ = -7 * 0.3048;
  const scaffX = clampX(center.x - w * 0.12, 0.6);
  const scaffZ = clampZ(center.z - d * 0.1 + mainHallScaffoldShiftZ, 0.6);
  const scaffH = 2.1;
  const scaffW = 1.1;
  const scaffD = 0.65;
  const scaffMat = new THREE.MeshStandardMaterial({ color: 0x8fa0a8, roughness: 0.55, metalness: 0.72 });
  const scaffGroup = new THREE.Group();
  // 4 vertical posts
  const postPositions = [[-scaffW/2, -scaffD/2], [scaffW/2, -scaffD/2], [-scaffW/2, scaffD/2], [scaffW/2, scaffD/2]];
  for (const [px, pz] of postPositions) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, scaffH, 8), scaffMat.clone());
    post.position.set(px, scaffH / 2, pz);
    scaffGroup.add(post);
  }
  // Horizontal crossbars (3 levels)
  const barMat = new THREE.MeshStandardMaterial({ color: 0x7a8f98, roughness: 0.58, metalness: 0.68 });
  for (let lv = 0; lv < 3; lv++) {
    const bY = 0.6 + lv * 0.75;
    // Front and back
    for (const bZ of [-scaffD/2, scaffD/2]) {
      const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, scaffW, 7), barMat.clone());
      hBar.rotation.z = Math.PI / 2;
      hBar.position.set(0, bY, bZ);
      scaffGroup.add(hBar);
    }
    // Side bars
    for (const bX of [-scaffW/2, scaffW/2]) {
      const sBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, scaffD, 7), barMat.clone());
      sBar.rotation.x = Math.PI / 2;
      sBar.position.set(bX, bY, 0);
      scaffGroup.add(sBar);
    }
  }
  // Diagonal brace
  const diagMat = new THREE.MeshStandardMaterial({ color: 0x6a7f88, roughness: 0.62, metalness: 0.62 });
  const diagBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, scaffH * 0.78, 6), diagMat);
  diagBrace.rotation.z = Math.atan2(scaffH * 0.78, scaffW);
  diagBrace.position.set(0, scaffH * 0.44, -scaffD/2);
  scaffGroup.add(diagBrace);
  scaffGroup.position.set(scaffX, floorY, scaffZ);
  markRoomObject(scaffGroup, "bedroom_scaffold_frame", {
    subtype: "scaffold",
    category: "fall",
    label: "Work-at-height hazard - scaffold",
    countMode: "single",
  });
  scene.add(scaffGroup);
  hazards.push(scaffGroup);
  createTextLabel("Structural Hazard – Scaffold", scaffX, floorY + scaffH + 0.55, scaffZ);

  // ── 5b. WELDER NEAR SCAFFOLD (human-scale GLB beside the metal scaffold) ──
  const wallWorkerX = clampX(scaffX + scaffW * 0.48 - 2 * 0.3048, 0.6);
  const wallWorkerZ = clampZ(scaffZ + scaffD * 0.95 + 2 * 0.3048, 0.6);
  const wallWorkerAnchor = new THREE.Group();
  wallWorkerAnchor.position.set(wallWorkerX, floorY, wallWorkerZ);
  wallWorkerAnchor.rotation.y = Math.atan2(scaffX - wallWorkerX, scaffZ - wallWorkerZ);
  markRoomObject(wallWorkerAnchor, "main_hall_welder_near_scaffold", { ignoreInRoomCount: true });
  scene.add(wallWorkerAnchor);
  hazards.push(wallWorkerAnchor);
  attachRoomWorkerGlb(wallWorkerAnchor, "/props/009_male_worker_welder_02.glb", { targetHeight: 1.75 });

  // ── 6. UNSAFE SCAFFOLD PLANK (across top of scaffold) ──
  const plankMat = new THREE.MeshStandardMaterial({ color: 0x8b6340, roughness: 0.97, metalness: 0.02 });
  const plank = new THREE.Mesh(new THREE.BoxGeometry(scaffW + 0.35, 0.042, 0.22), plankMat);
  plank.position.set(scaffX, floorY + 1.37, scaffZ - scaffD * 0.05);
  plank.rotation.y = 0.08;
  markRoomObject(plank, "bedroom_scaffold_plank_primary", {
    subtype: "unsafe_scaffold_plank",
    category: "fall",
    label: "Work-at-height hazard - unsafe scaffold plank",
    countMode: "single",
  });
  scene.add(plank);
  hazards.push(plank);
  // Second narrower plank slightly misaligned
  const plank2 = new THREE.Mesh(new THREE.BoxGeometry(scaffW * 0.7, 0.035, 0.18), plankMat.clone());
  plank2.position.set(scaffX + 0.1, floorY + 1.37, scaffZ + scaffD * 0.3);
  plank2.rotation.y = -0.12;
  markRoomObject(plank2, "bedroom_scaffold_plank_secondary", {
    subtype: "unsafe_scaffold_plank",
    category: "fall",
    label: "Work-at-height hazard - unsafe scaffold plank",
    countMode: "single",
  });
  scene.add(plank2);
  hazards.push(plank2);
  createTextLabel("Structural Hazard – Scaffold Plank", scaffX, floorY + 1.37 + 0.55, scaffZ);

  // ── 7. CONSTRUCTION RUBBLE (near damaged wall and floor edges) ──
  const rubbleMat = new THREE.MeshStandardMaterial({ color: 0x9b8c7a, roughness: 0.97, metalness: 0.01 });
  const brickFrag = new THREE.MeshStandardMaterial({ color: 0x8a3e2f, roughness: 0.95, metalness: 0.02 });
  const rubblePiles = [
    { x: clampX(damageX - 0.22, 0.3), z: clampZ(damageZ + 0.35, 0.3), scale: 1.0 },
    { x: clampX(damageX - 0.4, 0.3), z: clampZ(damageZ - 0.28, 0.3), scale: 0.75 },
    { x: clampX(bounds.max.x - w * 0.35, 0.3), z: clampZ(bounds.min.z + d * 0.22, 0.3), scale: 0.85 },
    { x: clampX(bounds.min.x + w * 0.35, 0.3), z: clampZ(bounds.max.z - d * 0.2, 0.3), scale: 0.7 }
  ];
  rubblePiles.forEach(({ x, z, scale }, ri) => {
    const rubbleGroup = new THREE.Group();
    // Irregular chunks
    const chunkOffsets = [[0,0,0],[0.14,0.02,0.09],[-0.11,0.015,0.1],[0.05,0.025,-0.13],[-0.08,0.01,-0.08],[0.17,0.01,-0.05]];
    chunkOffsets.forEach(([ox, oy, oz], ci) => {
      const mat = (ci % 2 === 0) ? rubbleMat.clone() : brickFrag.clone();
      const w2 = 0.07 + (ri*3+ci)*0.011 % 0.09;
      const h2 = 0.04 + (ri*2+ci)*0.007 % 0.04;
      const d2 = 0.06 + (ri+ci)*0.009 % 0.07;
      const chunk = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2), mat);
      chunk.position.set(ox * scale, oy + h2/2, oz * scale);
      chunk.rotation.set((ri+ci)*0.4, (ri+ci)*0.65, ci*0.3);
      rubbleGroup.add(chunk);
    });
    rubbleGroup.position.set(x, floorY, z);
    markRoomObject(rubbleGroup, "bedroom_rubble_cluster", {
      subtype: "rubble_cluster",
      category: "housekeeping",
      label: "Housekeeping hazard - rubble / broken material",
      countMode: "cluster",
      clusterRadius: 1.35,
    });
    scene.add(rubbleGroup);
    hazards.push(rubbleGroup);
  });
  createTextLabel("Housekeeping Hazard – Rubble", rubblePiles[0].x, floorY + 0.55, rubblePiles[0].z);

  // ── 8. SCATTERED TOOLS (near scaffold / work area) ──
  const toolZoneX = clampX(scaffX + w * 0.08, 0.35);
  const toolZoneZ = clampZ(scaffZ + d * 0.25, 0.35);
  // Hammer
  const hammerMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.55, metalness: 0.75 });
  const hammerHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.38, 7), new THREE.MeshStandardMaterial({ color: 0x7a5022, roughness: 0.88, metalness: 0.04 }));
  hammerHandle.rotation.z = 1.2;
  hammerHandle.position.set(toolZoneX, floorY + 0.018, toolZoneZ);
  markRoomObject(hammerHandle, "bedroom_scattered_tool_hammer", {
    subtype: "scattered_tools",
    category: "housekeeping",
    label: "Housekeeping hazard - scattered tools / fasteners",
    countMode: "cluster",
    clusterRadius: 1.15,
  });
  scene.add(hammerHandle);
  hazards.push(hammerHandle);
  const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.058, 0.048), hammerMat);
  hammerHead.position.set(toolZoneX + 0.14, floorY + 0.028, toolZoneZ);
  markRoomObject(hammerHead, "bedroom_scattered_tool_hammer", {
    subtype: "scattered_tools",
    category: "housekeeping",
    label: "Housekeeping hazard - scattered tools / fasteners",
    countMode: "cluster",
    clusterRadius: 1.15,
  });
  scene.add(hammerHead);
  hazards.push(hammerHead);
  // Wrench
  const wrenchMat = new THREE.MeshStandardMaterial({ color: 0x7a8090, roughness: 0.45, metalness: 0.88 });
  const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.024, 0.058), wrenchMat);
  wrench.rotation.y = 0.65;
  wrench.position.set(toolZoneX - 0.2, floorY + 0.012, toolZoneZ + 0.18);
  markRoomObject(wrench, "bedroom_scattered_tool_wrench", {
    subtype: "scattered_tools",
    category: "housekeeping",
    label: "Housekeeping hazard - scattered tools / fasteners",
    countMode: "cluster",
    clusterRadius: 1.15,
  });
  scene.add(wrench);
  hazards.push(wrench);
  // Screwdriver lying flat
  const screwMat = new THREE.MeshStandardMaterial({ color: 0xd03020, roughness: 0.6, metalness: 0.18 });
  const screwHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 7), screwMat);
  screwHandle.rotation.z = Math.PI / 2;
  screwHandle.position.set(toolZoneX + 0.1, floorY + 0.016, toolZoneZ + 0.25);
  markRoomObject(screwHandle, "bedroom_scattered_tool_screwdriver", {
    subtype: "scattered_tools",
    category: "housekeeping",
    label: "Housekeeping hazard - scattered tools / fasteners",
    countMode: "cluster",
    clusterRadius: 1.15,
  });
  scene.add(screwHandle);
  hazards.push(screwHandle);
  // Drill body (rough box)
  const drillMat = new THREE.MeshStandardMaterial({ color: 0xf0a800, roughness: 0.52, metalness: 0.35 });
  const drillBody = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.09), drillMat);
  drillBody.rotation.y = -0.45;
  drillBody.position.set(toolZoneX - 0.08, floorY + 0.05, toolZoneZ - 0.15);
  markRoomObject(drillBody, "bedroom_scattered_tool_drill", {
    subtype: "scattered_tools",
    category: "housekeeping",
    label: "Housekeeping hazard - scattered tools / fasteners",
    countMode: "cluster",
    clusterRadius: 1.15,
  });
  scene.add(drillBody);
  hazards.push(drillBody);
  createTextLabel("Tool Hazard – Scattered Tools", toolZoneX, floorY + 0.55, toolZoneZ);

  // Workbench anchor (used by paint buckets and spill placement below).
  const benchX = clampX(center.x + w * 0.2, 0.55);
  const benchZ = clampZ(bounds.min.z + 0.55, 0.3);
  const benchW2 = Math.min(w * 0.38, 1.7);
  const paintBucketX = clampX(benchX + benchW2 * 0.42, 0.3);
  const paintBucketZ = clampZ(benchZ + 0.7, 0.3);

  // ── 9. CHEMICAL / OIL SPILL (flat on floor beside paint buckets) ──
  const oilX = clampX(paintBucketX + 0.14, 0.35);
  const oilZ = clampZ(paintBucketZ - 0.1, 0.35);
  const oilMat = new THREE.MeshStandardMaterial({
    color: 0x0e0c08, roughness: 0.08, metalness: 0.32,
    transparent: true, opacity: 0.92, side: THREE.DoubleSide
  });
  const oilShape = new THREE.Shape();
  const oilPts = [[-0.5,-0.12],[-0.32,0.28],[0.04,0.38],[0.44,0.22],[0.54,-0.1],[0.28,-0.36],[-0.14,-0.34],[-0.42,-0.2]];
  oilShape.moveTo(oilPts[0][0], oilPts[0][1]);
  oilPts.slice(1).forEach(([sx,sz]) => oilShape.lineTo(sx,sz));
  oilShape.closePath();
  const oilDecal = new THREE.Mesh(new THREE.ShapeGeometry(oilShape), oilMat);
  oilDecal.rotation.x = -Math.PI / 2;
  oilDecal.rotation.z = 0.7;
  oilDecal.position.set(oilX, floorY + 0.003, oilZ);
  markRoomObject(oilDecal, "bedroom_oil_spill", {
    subtype: "spill",
    category: "housekeeping",
    label: "Slip hazard - spill / wet surface",
    countMode: "cluster",
    clusterRadius: 1.05,
  });
  scene.add(oilDecal);
  hazards.push(oilDecal);
  // Iridescent sheen patch
  const sheenMat = new THREE.MeshStandardMaterial({ color: 0x264a40, roughness: 0.04, metalness: 0.45, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const sheen = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), sheenMat);
  sheen.rotation.x = -Math.PI / 2;
  sheen.position.set(oilX + 0.06, floorY + 0.004, oilZ - 0.04);
  markRoomObject(sheen, "bedroom_oil_spill_sheen", {
    subtype: "spill",
    category: "housekeeping",
    label: "Slip hazard - spill / wet surface",
    countMode: "cluster",
    clusterRadius: 1.05,
  });
  scene.add(sheen);
  hazards.push(sheen);
  createTextLabel("Slip Hazard – Chemical Spill", oilX, floorY + 0.55, oilZ);

  // ── 10. WOOD PLANKS PILE near rear/side wall ──
  const palletAnchor = new THREE.Group();
  palletAnchor.position.set(bounds.max.x + 4 * 0.3048, floorY, clampZ(center.z, 0.3));
  markRoomObject(palletAnchor, "main_hall_paving_stone_pallet", {
    subtype: "material_clutter",
    category: "housekeeping",
    label: "Housekeeping hazard - stacked wood planks",
    countMode: "cluster",
    clusterRadius: 1.2,
  });
  scene.add(palletAnchor);
  hazards.push(palletAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    palletAnchor,
    ["/props/wood_planks_pile_game_ready_asset.glb"],
    null,
    { targetHeight: 0.345, yOffset: 0, centerXZ: true },
  );
  createTextLabel("Work Area – Wood Planks", benchX, floorY + 1.18, benchZ);

  const pavingPileAnchor = new THREE.Group();
  pavingPileAnchor.position.set(clampX(bounds.max.x - 0.45, 0.3), floorY, clampZ(bounds.max.z - 0.32, 0.3));
  markRoomObject(pavingPileAnchor, "main_hall_paving_stones_pile", {
    subtype: "material_clutter",
    category: "housekeeping",
    label: "Housekeeping hazard - stacked paving stones on pallet",
    countMode: "cluster",
    clusterRadius: 1.2,
  });
  scene.add(pavingPileAnchor);
  hazards.push(pavingPileAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    pavingPileAnchor,
    ["/props/pile_of_paving_stones_on_a_wooden_pallet.glb"],
    null,
    { targetHeight: 0.69, yOffset: 0, centerXZ: true },
  );
  createTextLabel("Work Area – Paving Stones", benchX - 0.85, floorY + 1.08, benchZ);

  // ── 12. PAINT BUCKETS / MATERIAL CLUTTER near workbench ──
  const bucketMat = new THREE.MeshStandardMaterial({ color: 0xcc2222, roughness: 0.52, metalness: 0.42 });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0xa01818, roughness: 0.48, metalness: 0.48 });
  const mainHallBucketColors = [0xef4444, 0x2563eb, 0xf59e0b];
  const bucketPositions = [
    { x: clampX(benchX - benchW2 * 0.35, 0.3), z: clampZ(benchZ + 0.55, 0.3), tipped: false },
    { x: clampX(benchX + benchW2 * 0.3, 0.3), z: clampZ(benchZ + 0.52, 0.3), tipped: false },
    { x: clampX(benchX + benchW2 * 0.42, 0.3), z: clampZ(benchZ + 0.7, 0.3), tipped: true }
  ];
  bucketPositions.forEach(({ x, z, tipped }, bi) => {
    const bucketGroup = new THREE.Group();
    if (tipped) {
      bucketGroup.rotation.z = Math.PI * 0.52;
      bucketGroup.position.set(x, floorY + 0.092, z);
      // Spilled paint puddle
      const spillMat = new THREE.MeshStandardMaterial({ color: 0xcc2222, roughness: 0.22, metalness: 0.08, transparent: true, opacity: 0.88, side: THREE.DoubleSide });
      const spillMesh = new THREE.Mesh(new THREE.CircleGeometry(0.18, 14), spillMat);
      spillMesh.rotation.x = -Math.PI / 2;
      spillMesh.position.set(x + 0.12, floorY + 0.003, z);
      markRoomObject(spillMesh, "bedroom_paint_spill", {
        subtype: "spill",
        category: "housekeeping",
        label: "Slip hazard - spill / wet surface",
        countMode: "cluster",
        clusterRadius: 1.05,
      });
      scene.add(spillMesh);
      hazards.push(spillMesh);
    } else {
      bucketGroup.position.set(x, floorY, z);
    }
    markRoomObject(bucketGroup, "bedroom_bucket_clutter", {
      subtype: "material_clutter",
      category: "housekeeping",
      label: "Housekeeping hazard - scattered material storage",
      countMode: "cluster",
      clusterRadius: 1.15,
    });
    scene.add(bucketGroup);
    hazards.push(bucketGroup);
    attachFbxAssetOrFallback(
      bucketGroup,
      "/props/paint-bucket-game-ready-3d-prop/source/Paint Bucket.fbx",
      null,
      {
        targetHeight: 0.52,
        yOffset: 0,
        onLoaded: (root) => {
          const bucketColor = mainHallBucketColors[bi % mainHallBucketColors.length];
          root.traverse((node) => {
            if (!node.isMesh) return;
            const name = String(node.name || "").toLowerCase();
            const sourceMaterials = Array.isArray(node.material) ? node.material : [node.material];
            const recolored = sourceMaterials.map((mat) => {
              if (!mat) return mat;
              const next = mat.clone();
              const materialName = String(mat.name || "").toLowerCase();
              const isMetal = name.includes("metal")
                || name.includes("handle")
                || materialName.includes("metal")
                || materialName.includes("handle");
              const isLid = name.includes("lid")
                || name.includes("top")
                || materialName.includes("lid")
                || materialName.includes("top");

              if (isMetal) {
                next.color = new THREE.Color(0xcbd5e1);
                next.metalness = 0.65;
                next.roughness = 0.35;
                next.map = null;
                next.emissive?.set?.(0x000000);
              } else if (isLid) {
                next.color = new THREE.Color(bucketColor).offsetHSL(0, 0, -0.12);
                next.map = null;
                next.metalness = 0.08;
                next.roughness = 0.42;
                next.emissive = new THREE.Color(bucketColor).multiplyScalar(0.08);
              } else {
                next.color = new THREE.Color(bucketColor);
                next.map = null;
                next.metalness = 0.04;
                next.roughness = 0.48;
                next.emissive = new THREE.Color(bucketColor).multiplyScalar(0.12);
              }
              return next;
            });
            node.material = Array.isArray(node.material) ? recolored : recolored[0];
          });
        },
      },
    );
  });

  const painterAnchor = new THREE.Group();
  const paintWallX = bounds.max.x - 0.18;
  const painterX = clampX(paintWallX - 0.62, 0.5);
  const painterZ = clampZ(bucketPositions[1].z - 0.18, 0.4);
  painterAnchor.position.set(painterX, floorY, painterZ);
  painterAnchor.rotation.y = THREE.MathUtils.degToRad(-180);
  markRoomObject(painterAnchor, "main_hall_paint_worker", { ignoreInRoomCount: true });
  scene.add(painterAnchor);
  hazards.push(painterAnchor);
  attachRoomWorkerGlb(painterAnchor, "/props/construction_worker_in_training.glb", {
    targetHeight: 1.76,
    yOffset: 0,
    playAnimation: false,
    onLoaded: ({ root, anchor }) => {
      const painterBones = posePaintingWorker(root);

      const baseUpperArmX = painterBones?.upperArmR?.rotation.x ?? 0;
      const baseForearmX = painterBones?.forearmR?.rotation.x ?? 0;
      const baseHandX = painterBones?.handR?.rotation.x ?? 0;
      const baseSpineY = painterBones?.spine?.rotation.y ?? 0;
      let paintStrokeTime = 0;
      roomHazardActorUpdaters.add((delta) => {
        if (!anchor.parent || !root.parent) return;
        paintStrokeTime += delta * 1.65;
        const stroke = Math.sin(paintStrokeTime) * 0.22;
        if (painterBones?.upperArmR) painterBones.upperArmR.rotation.x = baseUpperArmX + stroke;
        if (painterBones?.forearmR) painterBones.forearmR.rotation.x = baseForearmX - stroke * 0.72;
        if (painterBones?.handR) painterBones.handR.rotation.x = baseHandX + stroke * 0.35;
        if (painterBones?.spine) painterBones.spine.rotation.y = baseSpineY + stroke * 0.18;
      });
    },
  });
  createTextLabel("Painter at Wall", painterX - 0.2, floorY + 1.4, painterZ);

  // Extra clutter: cement bag shapes
  const bagMat = new THREE.MeshStandardMaterial({ color: 0xb8b0a0, roughness: 0.97, metalness: 0.01 });
  for (let bi = 0; bi < 2; bi++) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.22), bagMat.clone());
    bag.rotation.y = bi * 0.6 + 0.15;
    bag.position.set(clampX(benchX + (bi - 0.5) * 0.38, 0.35), floorY + 0.06, clampZ(benchZ + 0.85 + bi * 0.15, 0.3));
    markRoomObject(bag, "bedroom_material_bag", {
      subtype: "material_clutter",
      category: "housekeeping",
      label: "Housekeeping hazard - scattered material storage",
      countMode: "cluster",
      clusterRadius: 1.15,
    });
    scene.add(bag);
    hazards.push(bag);
  }
  createTextLabel("Work Area – Bench and Materials", benchX + 0.4, floorY + 0.62, benchZ + 0.65);

  // ── 13. FLOOR HOLE / SLAB OPENING (slightly off-center) ──
  const holeX = clampX(center.x - w * 0.14, 0.5);
  const holeZ = clampZ(center.z + d * 0.12, 0.5);
  const holeR = THREE.MathUtils.clamp(Math.min(w, d) * 0.06, 0.22, 0.38);
  const holeMat = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.97, metalness: 0.02, side: THREE.DoubleSide });
  const holePit = new THREE.Mesh(new THREE.CylinderGeometry(holeR * 0.88, holeR, 0.22, 24, 1, true), holeMat);
  holePit.position.set(holeX, floorY - 0.1, holeZ);
  markRoomObject(holePit, "bedroom_floor_opening_pit", {
    subtype: "floor_opening",
    category: "fall",
    label: "Fall hazard - floor opening",
    countMode: "single",
  });
  scene.add(holePit);
  hazards.push(holePit);
  // Cracked rim
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xababab, roughness: 0.92, metalness: 0.05 });
  const holeRim = new THREE.Mesh(new THREE.TorusGeometry(holeR, 0.038, 8, 32), rimMat);
  holeRim.rotation.x = Math.PI / 2;
  holeRim.position.set(holeX, floorY + 0.012, holeZ);
  markRoomObject(holeRim, "bedroom_floor_opening_rim", {
    subtype: "floor_opening",
    category: "fall",
    label: "Fall hazard - floor opening",
    countMode: "single",
  });
  scene.add(holeRim);
  hazards.push(holeRim);
  // Chipped concrete patches around rim
  const chipMat = new THREE.MeshStandardMaterial({ color: 0x8c8880, roughness: 0.95, metalness: 0.02 });
  for (let ci = 0; ci < 5; ci++) {
    const angle = (ci / 5) * Math.PI * 2 + 0.3;
    const chipR = holeR + 0.055 + (ci % 2) * 0.04;
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.1 + ci * 0.018, 0.028, 0.075), chipMat.clone());
    chip.position.set(holeX + Math.cos(angle) * chipR, floorY + 0.014, holeZ + Math.sin(angle) * chipR);
    chip.rotation.y = angle + 0.15;
    markRoomObject(chip, "bedroom_floor_opening_chip", {
      subtype: "floor_opening",
      category: "fall",
      label: "Fall hazard - floor opening",
      countMode: "single",
    });
    scene.add(chip);
    hazards.push(chip);
  }
  createTextLabel("Fall Hazard – Floor Opening", holeX, floorY + 0.58, holeZ);

  // ── 14. OPEN DISTRIBUTION PANEL (DP) — rusty abandoned panel only ──
  const dpWallX = bounds.min.x + 0.055;
  const dpWallZ = clampZ(center.z + d * 0.25 - 3.5, 0.45);
  const dpCenterY = floorY + 1.58;
  const dpAnchor = new THREE.Group();
  dpAnchor.position.set(dpWallX + 0.08, floorY + 1.04, dpWallZ);
  dpAnchor.rotation.y = Math.PI / 2;
  markRoomObject(dpAnchor, "main_hall_rusty_distribution_panel", {
    subtype: "open_distribution_panel",
    category: "electrical",
    label: "Electrical hazard - open distribution panel",
    countMode: "single",
  });
  scene.add(dpAnchor);
  hazards.push(dpAnchor);
  attachGlbAssetByHeightAlternatesOrFallback(
    dpAnchor,
    ["/props/rusty_abandoned_electrical_panel_game_readyue5.glb"],
    null,
    {
      targetHeight: 0.74,
      yOffset: 0,
      centerXZ: true,
      onLoaded: (root) => {
        root.rotation.y = -Math.PI / 2;
      },
    },
  );

  createTextLabel("Electrical Hazard – Open DP Panel", dpWallX + 0.72, dpCenterY + 0.58, dpWallZ);

  // ── 15. CONSTRUCTION TRAFFIC CONES — ~half previous count (~23), ~60% lying ──
  const coneBodyMat = new THREE.MeshStandardMaterial({ color: 0xe05510, roughness: 0.58, metalness: 0.08 });
  const coneBase2Mat = new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.74, metalness: 0.14 });
  const coneStripeMat2 = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.62, metalness: 0.05 });

  // Cone clusters spread across main hall
  const coneDensity = 0.5; // remove 50%
  const coneClusters2 = [
    { cx: clampX(center.x - w * 0.06, 0.5), cz: clampZ(center.z + d * 0.2, 0.5), count: Math.max(1, Math.round(6 * coneDensity)) },
    { cx: clampX(center.x + w * 0.24, 0.4), cz: clampZ(center.z - d * 0.2, 0.4), count: Math.max(1, Math.round(5 * coneDensity)) },
    { cx: clampX(bounds.min.x + w * 0.32, 0.4), cz: clampZ(bounds.min.z + d * 0.32, 0.4), count: Math.max(1, Math.round(5 * coneDensity)) },
    { cx: clampX(bounds.max.x - w * 0.3, 0.4), cz: clampZ(bounds.max.z - d * 0.3, 0.4), count: Math.max(1, Math.round(4 * coneDensity)) },
    { cx: clampX(center.x + w * 0.08, 0.4), cz: clampZ(center.z - d * 0.08, 0.4), count: Math.max(1, Math.round(4 * coneDensity)) }
  ].filter((clust) => {
    const dx = clust.cx - painterX;
    const dz = clust.cz - painterZ;
    const distToPainter = Math.hypot(dx, dz);
    const distToBuckets = Math.hypot(clust.cx - bucketPositions[1].x, clust.cz - bucketPositions[1].z);
    return distToPainter > 1.1 && distToBuckets > 1.0;
  });

  let totalCones = 0;
  const coneBudget = Math.max(1, Math.round(23 * coneDensity));
  for (const clust of coneClusters2) {
    for (let ci = 0; ci < clust.count && totalCones < coneBudget; ci++) {
      const cAngle = (ci / clust.count) * Math.PI * 2 + ci * 0.41;
      const cSpread = 0.14 + (ci % 4) * 0.17;
      const coneX = clampX(clust.cx + Math.cos(cAngle) * cSpread, 0.22);
      const coneZ = clampZ(clust.cz + Math.sin(cAngle) * cSpread, 0.22);

      const cg = new THREE.Group();
      // ~62% cones lying on their side (matching reference image)
      const isLying = (totalCones % 8) < 5;
      if (isLying) {
        cg.rotation.z = Math.PI / 2 + (totalCones % 3 - 1) * 0.28;
        cg.rotation.y = cAngle + totalCones * 0.15;
        cg.position.set(coneX, floorY + 0.135, coneZ);
      } else {
        cg.rotation.y = cAngle * 0.4;
        cg.position.set(coneX, floorY, coneZ);
      }
      markRoomObject(cg, "bedroom_traffic_cone_cluster", {
        subtype: "material_clutter",
        category: "housekeeping",
        label: "Housekeeping hazard - scattered material storage",
        countMode: "cluster",
        clusterRadius: 1.15,
      });
      scene.add(cg);
      hazards.push(cg);
      attachGlbAssetByHeightAlternatesOrFallback(
        cg,
        ["/props/construction_cone.glb"],
        null,
        { targetHeight: 0.42, yOffset: 0, centerXZ: true },
      );
      totalCones++;
    }
  }
  createTextLabel("Housekeeping Hazard – Cones", coneClusters2[0].cx, floorY + 0.72, coneClusters2[0].cz);

  // ── 16. FALSE / DROP CEILING — metal T-bar grid + tiles ──
  const ceilStructY = bounds.max.y;
  const dropCeilY = ceilStructY - 0.48;
  const tGridMat = new THREE.MeshStandardMaterial({ color: 0x828890, roughness: 0.65, metalness: 0.65 });
  const tTileMat = new THREE.MeshStandardMaterial({ color: 0xdadcd8, roughness: 0.88, metalness: 0.03, side: THREE.DoubleSide });
  const tDamagedMat = new THREE.MeshStandardMaterial({ color: 0xb0aa9e, roughness: 0.93, metalness: 0.02, side: THREE.DoubleSide });

  const SIX_INCH_M = 0.1524;
  // Was +12 in above anchor; lowered 6 in per hall layout feedback.
  const falseCeilLiftY = 1.5 * 0.3048;
  const falseCeilGroup = new THREE.Group();
  falseCeilGroup.position.y += falseCeilLiftY;
  const tileW = 0.6;
  const gMinX = bounds.min.x + 0.28;
  const gMinZ = bounds.min.z + 0.28;
  const gCols = Math.max(1, Math.floor((w - 0.56) / tileW));
  const gRows = Math.max(1, Math.floor((d - 0.56) / tileW));

  // Main runners (long bars running along X axis)
  for (let rr = 0; rr <= gRows; rr++) {
    const rz = gMinZ + rr * tileW;
    const mainRunner = new THREE.Mesh(new THREE.BoxGeometry(w - 0.56, 0.024, 0.026), tGridMat.clone());
    mainRunner.position.set(bounds.min.x + 0.28 + (w - 0.56) * 0.5, dropCeilY, rz);
    falseCeilGroup.add(mainRunner);
  }
  // Cross tees (running along Z axis)
  for (let cc = 0; cc <= gCols; cc++) {
    const cx3 = gMinX + cc * tileW;
    const crossTee = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, d - 0.56), tGridMat.clone());
    crossTee.position.set(cx3, dropCeilY, bounds.min.z + 0.28 + (d - 0.56) * 0.5);
    falseCeilGroup.add(crossTee);
  }

  // Suspension hanger wires from structural ceiling to grid
  for (let sh = 0; sh < 9; sh++) {
    const shx = gMinX + (sh % 3) * Math.max(tileW, (w - 0.56) / 2) * 0.95;
    const shz = gMinZ + Math.floor(sh / 3) * Math.max(tileW, (d - 0.56) / 2) * 0.95;
    const susWire = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.48, 5), tGridMat.clone());
    susWire.position.set(clampX(shx, 0.25), ceilStructY - 0.24, clampZ(shz, 0.25));
    falseCeilGroup.add(susWire);
    // Z clip at grid
    const susClip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.032), tGridMat.clone());
    susClip.position.set(clampX(shx, 0.25), dropCeilY + 0.014, clampZ(shz, 0.25));
    falseCeilGroup.add(susClip);
  }

  // Ceiling tiles (some missing to show structural ceiling, some hanging)
  for (let tr = 0; tr < gRows; tr++) {
    for (let tc = 0; tc < gCols; tc++) {
      const tIdx = tr * gCols + tc;
      // Leave gaps — missing tiles
      if (tIdx % 7 === 2 || tIdx % 11 === 5 || tIdx % 13 === 7) continue;

      const tx = gMinX + tc * tileW + tileW * 0.5;
      const tz2 = gMinZ + tr * tileW + tileW * 0.5;

      const isDmg = tIdx % 5 === 1;
      const isHang = tIdx % 9 === 4;

      const tMesh = new THREE.Mesh(
        new THREE.BoxGeometry(tileW - 0.022, 0.02, tileW - 0.022),
        isDmg ? tDamagedMat.clone() : tTileMat.clone()
      );
      if (isHang) {
        tMesh.rotation.x = 0.32 + (tIdx % 3) * 0.08;
        tMesh.rotation.z = (tIdx % 5 - 2) * 0.06;
        tMesh.position.set(tx, dropCeilY - 0.14, tz2);
      } else {
        tMesh.position.set(tx, dropCeilY, tz2);
      }
      falseCeilGroup.add(tMesh);
    }
  }
  markRoomObject(falseCeilGroup, "bedroom_false_ceiling_damage", {
    subtype: "false_ceiling_damage",
    category: "structural",
    label: "Damage - false ceiling / fallen tiles",
    countMode: "single",
  });
  scene.add(falseCeilGroup);
  hazards.push(falseCeilGroup);

  // Fallen ceiling tiles on floor
  for (let ft2 = 0; ft2 < 5; ft2++) {
    const ftSign = ft2 % 2 === 0 ? 1 : -1;
    const ftMesh = new THREE.Mesh(
      new THREE.BoxGeometry(tileW - 0.02, 0.02, tileW - 0.02),
      tDamagedMat.clone()
    );
    ftMesh.position.set(
      clampX(center.x + ftSign * w * (0.1 + ft2 * 0.055), 0.38),
      floorY + 0.01,
      clampZ(center.z + (ft2 < 3 ? 1 : -1) * d * 0.12, 0.38)
    );
    ftMesh.rotation.y = ft2 * 0.52;
    ftMesh.rotation.x = (ft2 % 2) * 0.09;
    markRoomObject(ftMesh, "bedroom_ceiling_tile_fallen", {
      subtype: "false_ceiling_damage",
      category: "structural",
      label: "Damage - false ceiling / fallen tiles",
      countMode: "single",
    });
    scene.add(ftMesh);
    hazards.push(ftMesh);
  }
  createTextLabel("Fall Hazard – Damaged False Ceiling", center.x, dropCeilY + falseCeilLiftY - 0.32, center.z);

  // ── 17. CORNER METAL LADDER — tall, leaning in far corner ──
  const roomHeight = bounds.max.y - bounds.min.y;
  const cldrH = THREE.MathUtils.clamp(roomHeight * 0.86, 2.2, 3.6);
  const cldrX = clampX(bounds.min.x + 0.25, 0.28);
  const cldrZ = clampZ(bounds.min.z + 0.25, 0.28);
  const cldrRailMat = new THREE.MeshStandardMaterial({ color: 0x7a8892, roughness: 0.56, metalness: 0.8 });
  const cldrRungMat = new THREE.MeshStandardMaterial({ color: 0x6b7c88, roughness: 0.52, metalness: 0.84 });

  const cornerLadder = new THREE.Group();
  const clrL = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, cldrH, 8), cldrRailMat);
  clrL.position.set(-0.21, cldrH * 0.5, 0);
  cornerLadder.add(clrL);
  const clrR = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, cldrH, 8), cldrRailMat.clone());
  clrR.position.set(0.21, cldrH * 0.5, 0);
  cornerLadder.add(clrR);
  const clRungCount = Math.round(cldrH / 0.28);
  for (let rg = 0; rg < clRungCount; rg++) {
    const clRung = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.42, 7), cldrRungMat.clone());
    clRung.rotation.z = Math.PI / 2;
    clRung.position.set(0, 0.18 + rg * 0.28, 0);
    cornerLadder.add(clRung);
  }
  cornerLadder.rotation.y = Math.PI * 0.25;
  cornerLadder.rotation.x = THREE.MathUtils.degToRad(9);
  cornerLadder.position.set(cldrX, floorY, cldrZ);
  cornerLadder.traverse((ch) => {
    if (!ch.isMesh || !ch.material) return;
    const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
    mats.forEach((m) => {
      if (m.metalness !== undefined) {
        m.metalness = Math.min(m.metalness + 0.18, 1);
        m.roughness = Math.max(m.roughness - 0.06, 0.06);
      }
    });
  });
  scene.add(cornerLadder);
  hazards.push(cornerLadder);
  createTextLabel("Fall Hazard – Corner Ladder", cldrX, floorY + cldrH + 0.55, cldrZ);

  // ── 18. FLOOR OVERLAY — hall + passage strip (−X); clip so other room zones are not tiled; 4×8 ft tiles; grout = 20% of prior 2px
  {
    const ONE_FT_M = 0.3048;
    const TILE_X_M = 2 * ONE_FT_M;
    const TILE_Z_M = 4 * ONE_FT_M;
    const PASSAGE_EXTEND_M = 12 * ONE_FT_M;
    const groutPx = 2 * 0.2;

    const hx0 = bounds.min.x;
    const hx1 = bounds.max.x;
    const hz0 = bounds.min.z;
    const hz1 = bounds.max.z;
    let fx0 = hx0 - PASSAGE_EXTEND_M;
    const fx1 = hx1;
    const fz0 = hz0;
    const fz1 = hz1;

    for (const other of roomZones) {
      if (!other?.bounds || other.id === zone.id) continue;
      const ob = other.bounds;
      const stripXOverlap = Math.min(ob.max.x, hx0) > Math.max(ob.min.x, fx0);
      const stripZOverlap = ob.max.z > fz0 && ob.min.z < fz1;
      if (stripXOverlap && stripZOverlap && ob.max.x <= hx0 + 0.02) {
        fx0 = Math.max(fx0, ob.max.x + 0.04);
      }
    }
    if (fx0 > hx0 - 0.08) fx0 = hx0 - 0.08;

    const FLOOR_W = Math.max(0.5, fx1 - fx0);
    const FLOOR_D = Math.max(0.5, fz1 - fz0);
    const floorCx = (fx0 + fx1) * 0.5;
    const floorCz = (fz0 + fz1) * 0.5;

    const cw = 256;
    const ch = 512;

    const tc = document.createElement("canvas");
    tc.width = cw;
    tc.height = ch;
    const tctx = tc.getContext("2d");
    tctx.fillStyle = "#bfc4c9";
    tctx.fillRect(0, 0, cw, ch);
    const g2 = tctx.createLinearGradient(groutPx, groutPx, cw - groutPx, ch - groutPx);
    g2.addColorStop(0,   "#eef1f3");
    g2.addColorStop(0.5, "#dde2e6");
    g2.addColorStop(1,   "#f5f7f8");
    tctx.fillStyle = g2;
    tctx.fillRect(groutPx, groutPx, cw - 2 * groutPx, ch - 2 * groutPx);
    tctx.strokeStyle = "rgba(255,255,255,0.22)";
    tctx.lineWidth = 0.35;
    tctx.strokeRect(groutPx + 0.2, groutPx + 0.2, cw - 2 * groutPx - 0.4, ch - 2 * groutPx - 0.4);

    const tileTex = new THREE.CanvasTexture(tc);
    if ("colorSpace" in tileTex) tileTex.colorSpace = THREE.SRGBColorSpace;
    tileTex.wrapS = THREE.RepeatWrapping;
    tileTex.wrapT = THREE.RepeatWrapping;
    tileTex.repeat.set(FLOOR_W / TILE_X_M, FLOOR_D / TILE_Z_M);

    const basePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(FLOOR_W, FLOOR_D),
      new THREE.MeshBasicMaterial({
        map: tileTex,
        color: 0xe3e3e3,
      }),
    );
    basePlane.name = "main_hall_clean_floor_overlay";
    basePlane.rotation.x = -Math.PI / 2;
    basePlane.position.set(floorCx, floorY + 0.002, floorCz);
    basePlane.receiveShadow = true;
    basePlane.visible = false;
    scene.add(basePlane);
    hazards.push(basePlane);
  }

  teleportPlayerToMainHallHazardView(zone);
  setStatus(`Main Hall hazard scene generated in "${zone.name}" — ${hazards.length} objects placed`);
}

function assignObjectsToRoom(roomZone, objects) {
  const assigned = [];
  const roomHint = `${roomZone.roomName || roomZone.name || ""}`.toLowerCase();
  for (const obj of objects) {
    const bbox = obj.bbox;
    if (!bbox) {
      const objText = `${obj.name || ""} ${obj.objectType || ""} ${obj.tag || ""}`.toLowerCase();
      if (roomHint && objText.includes(roomHint)) {
        assigned.push({
          ...obj,
          reasonAssignedToRoom: "metadata only (name match)"
        });
      }
      continue;
    }
    const center = bbox.getCenter(new THREE.Vector3());
    const inside = roomZone.bounds.containsPoint(center);
    const nearWall = Math.abs(center.x - roomZone.bounds.min.x) < 0.3
      || Math.abs(center.x - roomZone.bounds.max.x) < 0.3
      || Math.abs(center.z - roomZone.bounds.min.z) < 0.3
      || Math.abs(center.z - roomZone.bounds.max.z) < 0.3;
    if (inside || nearWall) {
      tagMeshWithIfcMetadata(obj.mesh, obj, roomZone.id);
      assigned.push({
        ...obj,
        reasonAssignedToRoom: inside ? "bbox center inside boundary" : "wall-mounted inner side"
      });
    }
  }
  return assigned;
}

function classifyRoomType(room, objectsInsideRoom) {
  const textCorpus = `${room.roomName || ""} ${room.longName || ""} ${objectsInsideRoom.map((obj) => `${obj.name || ""} ${obj.objectType || ""} ${obj.ifcType || ""}`).join(" ")}`.toLowerCase();
  const score = (keywords) => keywords.reduce((acc, term) => acc + (textCorpus.includes(term) ? 1 : 0), 0);

  const roomScores = [
    { type: "bedroom", value: score(["bed", "wardrobe", "dresser", "sleep"]) },
    { type: "kitchen", value: score(["kitchen", "cabinet", "stove", "chimney", "counter", "sink"]) },
    { type: "toilet/bathroom", value: score(["wc", "toilet", "wash basin", "shower", "sanitary"]) },
    { type: "living room/hall", value: score(["sofa", "tv", "living", "hall", "lounge"]) },
    { type: "corridor/passage", value: score(["corridor", "passage"]) },
    { type: "dining area", value: score(["dining", "table", "chair"]) },
    { type: "utility area", value: score(["utility", "laundry", "store"]) }
  ].sort((a, b) => b.value - a.value);

  const best = roomScores[0];
  const detectedRoomType = best.value > 0 ? best.type : "unknown room";
  const confidence = best.value > 0 ? Math.min(0.5 + best.value * 0.1, 0.95) : 0.3;
  return { detectedRoomType, confidence, roomScores };
}

function computeRoomTag(roomZone, detectedRoomType) {
  if (!roomZone) return "Exterior of building";
  const floorMinY = roomZone.bounds?.min?.y ?? 0;
  const isLevel1 = floorMinY <= levelOneY + 0.8 && floorMinY >= levelOneY - 0.6;

  if (detectedRoomType === "living room/hall" && isLevel1) return "Level 1 - main hall";
  if (detectedRoomType === "kitchen" && isLevel1) return "Level 1 kitchen";
  if (detectedRoomType === "bedroom" && isLevel1) return "Level 1 bedroom";
  if (detectedRoomType === "toilet/bathroom" && isLevel1) return "Level 1 toilet";

  return "unknown room";
}

function getHazardPresetKindForZone(zone) {
  if (!zone) return null;
  if (zone.id === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID) return "main-hall";
  if (zone.id === LOCKED_KITCHEN_FALLBACK_ZONE_ID) return "kitchen";
  if (zone.id === LOCKED_TOILET_ROOM_FALLBACK_ZONE_ID) return "toilet";
  if (zone.id === LOCKED_TOILET_FALLBACK_ZONE_ID) return "bedroom";
  const objectsInsideRoom = assignObjectsToRoom(zone, allIfcObjects);
  const typeInfo = classifyRoomType(zone, objectsInsideRoom);
  const detectedRoomType = typeInfo.detectedRoomType;
  const roomTag = (computeRoomTag(zone, typeInfo.detectedRoomType) || "").toLowerCase();
  const selectedTagId = `${activeRoomTagId || roomTagSelectEl?.value || ""}`.toLowerCase();
  const zoneName = (zone.roomName || zone.name || "").toLowerCase();

  const isMainHall = roomTag.includes("main hall")
    || roomTag.includes("main-hall")
    || zoneName.includes("main hall")
    || zoneName.includes("main-hall")
    || zoneName.includes("hall")
    || selectedTagId.includes("main-hall")
    || selectedTagId.includes("main hall");

  const isToilet = roomTag.includes("toilet")
    || roomTag.includes("bathroom")
    || zoneName.includes("toilet")
    || zoneName.includes("bath")
    || zoneName.includes("wc")
    || selectedTagId.includes("toilet")
    || selectedTagId.includes("bath")
    || selectedTagId.includes("wc");

  const isBedroom = roomTag.includes("bedroom")
    || roomTag.includes("bed room")
    || zoneName.includes("bedroom")
    || zoneName.includes("bed room")
    || selectedTagId.includes("bedroom")
    || selectedTagId.includes("level1-bedroom")
    || selectedTagId.includes("level1-bedroom1-locked");

  if (isMainHall && !isToilet) return "main-hall";
  if (isToilet) return "toilet";
  if (isBedroom) return "bedroom";
  if (detectedRoomType === "kitchen") return "kitchen";
  if (detectedRoomType === "toilet/bathroom") return "toilet";
  if (detectedRoomType === "bedroom") return "bedroom";
  if (
    detectedRoomType === "living room/hall"
    || detectedRoomType === "corridor/passage"
    || detectedRoomType === "dining area"
  ) {
    return "main-hall";
  }
  return null;
}

let lastAutoPresetZoneId = null;
let lastAutoPresetKind = null;

async function ensureAutoPresetHazardsForSelectedRoom() {
  if (DISABLE_BUILTIN_HAZARDS) {
    if (hazards.length > 0) clearHazards();
    lastAutoPresetZoneId = selectedRoomId;
    lastAutoPresetKind = null;
    return;
  }
  if (!modelLoaded || !selectedRoomId) return;
  const zone = roomZones.find((z) => z.id === selectedRoomId);
  if (!zone) return;
  const kind = getHazardPresetKindForZone(zone);
  if (SINGLE_ROOM_HAZARD_KIND && kind !== SINGLE_ROOM_HAZARD_KIND) {
    if (hazards.length > 0) clearHazards();
    lastAutoPresetZoneId = selectedRoomId;
    lastAutoPresetKind = kind;
    if (roomHazardPanelEl) roomHazardPanelEl.hidden = true;
    if (hazardPanelToggleBtn) hazardPanelToggleBtn.disabled = true;
    return;
  }
  const constructionHud = !!lockMainHallBoundaryBtn;
  if (constructionHud && !hazardMode) return;
  if (constructionHud) {
    if (kind !== "main-hall" && kind !== "toilet" && kind !== "bedroom" && kind !== "kitchen") {
      lastAutoPresetZoneId = selectedRoomId;
      lastAutoPresetKind = kind;
      return;
    }
  } else if (kind !== "bedroom") {
    // viewer.html: auto-run bedroom preset when the locked Bedroom1 zone (or other bedroom) is selected
    lastAutoPresetZoneId = selectedRoomId;
    lastAutoPresetKind = kind;
    return;
  }
  const needsApply = hazards.length === 0
    || lastAutoPresetZoneId !== selectedRoomId
    || lastAutoPresetKind !== kind
    || getRoomHazardSummary(zone.id).totalCount === 0;
  if (!needsApply) return;
  if (kind === "main-hall") {
    generateMainHallHazardScene(zone);
  } else if (kind === "toilet") {
    await generateToiletHazardScene(zone);
  } else if (kind === "bedroom") {
    await generateBedroomHazardScene(zone);
    resetHazardTagsVisible();
    lastAutoPresetZoneId = selectedRoomId;
    lastAutoPresetKind = kind;
    if (DISABLE_ROOM_VLM_ANALYSIS) return;
    const _vlmZone = zone;
    requestAnimationFrame(() => {
      runVlmAnalysisForRoom({
        roomId: _vlmZone.id,
        zone: _vlmZone,
        renderer,
        resultStore: RECREATE_GLOBAL.roomHazardAnalysisByZone,
        onStatus: setStatus,
      }).then((analysis) => {
        if (analysis) syncLiveRoomHazardBadge();
      }).catch((err) => {
        console.warn("[VLM] Analysis error for", _vlmZone.id, err);
      });
    });
    return;
  } else if (kind === "kitchen") {
    generateKitchenHazardScene(zone);
  }
  registerPresetHazardsForUiAfterGenerate(zone);
  const analysis = refreshLocalModelHazardFinding(zone, false);
  registerDetectedLogicalHazardsForZone(zone, analysis);
  resetHazardTagsVisible();
  showRoomHazardListForZone(zone);
  lastAutoPresetZoneId = selectedRoomId;
  lastAutoPresetKind = kind;

  if (DISABLE_ROOM_VLM_ANALYSIS) {
    return;
  }

  // Non-blocking VLM analysis: wait one frame for the scene to render, then capture + analyze.
  const _vlmZone = zone;
  requestAnimationFrame(() => {
    runVlmAnalysisForRoom({
      roomId: _vlmZone.id,
      zone: _vlmZone,
      renderer,
      resultStore: RECREATE_GLOBAL.roomHazardAnalysisByZone,
      onStatus: setStatus,
    }).then((analysis) => {
      if (analysis) syncLiveRoomHazardBadge();
    }).catch((err) => {
      console.warn("[VLM] Analysis error for", _vlmZone.id, err);
    });
  });
}

function setManualTargetInputs(tagId) {
  const target = roomTagManualTargets[tagId];
  if (!target || !coordXEl || !coordYEl || !coordZEl) return;
  if (!target.isSet) {
    coordXEl.value = "";
    coordYEl.value = "";
    coordZEl.value = "";
    return;
  }
  coordXEl.value = String(target.x);
  coordYEl.value = String(target.y);
  coordZEl.value = String(target.z);
}

function updateManualTargetFromInputs(tagId) {
  const target = roomTagManualTargets[tagId];
  if (!target || !coordXEl || !coordYEl || !coordZEl) return null;
  const x = Number(coordXEl.value);
  const y = Number(coordYEl.value);
  const z = Number(coordZEl.value);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  target.x = x;
  target.y = y;
  target.z = z;
  target.isSet = true;
  saveRoomTagTargets();
  return target;
}

function captureStandingPositionToInputs() {
  if (!playerObject || !coordXEl || !coordYEl || !coordZEl) {
    setStatus("Player not ready to capture standing position");
    return;
  }
  const x = Number(playerObject.position.x.toFixed(3));
  const y = Number(playerObject.position.y.toFixed(3));
  const z = Number(playerObject.position.z.toFixed(3));
  coordXEl.value = String(x);
  coordYEl.value = String(y);
  coordZEl.value = String(z);

  const tagId = roomTagSelectEl?.value || "exterior";
  if (roomTagManualTargets[tagId]) {
    roomTagManualTargets[tagId].x = x;
    roomTagManualTargets[tagId].y = y;
    roomTagManualTargets[tagId].z = z;
    roomTagManualTargets[tagId].isSet = true;
    saveRoomTagTargets();
    setStatus(`Captured standing position to ${roomTagManualTargets[tagId].label}: (${x}, ${y}, ${z})`);
  } else {
    setStatus(`Captured standing position: (${x}, ${y}, ${z})`);
  }
  updateSelectionSummaryUI();
}

function teleportPlayerToManualPosition(x, y, z, label = "Manual coordinate") {
  if (!playerObject) return;
  playerObject.position.set(x, y, z);
  const sampledFloor = findBestFloorHeightAt(x, z, y + playerRootToFeet);
  if (sampledFloor !== null) {
    playerObject.position.y = sampledFloor + SPAWN_CLEARANCE_Y + FOOT_VISUAL_LIFT - playerRootToFeet;
  }
  lastSafePlayerY = playerObject.position.y;
  snapPlayerToGround();
  resolveHorizontalPenetration();
  snapPlayerToGround();
  updateFollowCamera();
  setStatus(`Viewpoint jump: ${label} (${playerObject.position.x.toFixed(2)}, ${playerObject.position.y.toFixed(2)}, ${playerObject.position.z.toFixed(2)})`);
}

function applyLiteCameraViewpoint(x, y, z, label = "Viewpoint") {
  const eyeY = Math.max(levelOneY + LITE_CAMERA_EYE_OFFSET, y + LITE_CAMERA_EYE_OFFSET);
  const eye = new THREE.Vector3(x, eyeY, z);
  const horizontalLen = Math.cos(cameraPitch);
  const forward = new THREE.Vector3(
    Math.sin(playerYaw) * horizontalLen,
    Math.sin(cameraPitch),
    Math.cos(playerYaw) * horizontalLen,
  ).normalize();
  const target = eye.clone().add(forward.multiplyScalar(LOOK_AHEAD_DISTANCE));
  camera.position.copy(eye);
  orbitControls.target.copy(target);
  orbitControls.update();
  camera.lookAt(target);
  setStatus(`Viewpoint jump: ${label} (${x.toFixed(2)}, ${eyeY.toFixed(2)}, ${z.toFixed(2)})`);
}

function applyRoomTagJump(tagId) {
  if (tagId === "level1-bedroom1-locked") {
    const zone = roomZones.find((z) => z.id === LOCKED_TOILET_FALLBACK_ZONE_ID);
    if (zone && loadedModel) {
      activeRoomTagId = tagId;
      saveRoomTagTargets();
      setSelectedRoom(zone.id, true);
      setStatus(`Jumped to ${LOCKED_TOILET_ZONE_ROOM_NAME} (active boundary matches viewpoint tag)`);
      return;
    }
    setStatus(
      "Bedroom1 locked boundary is not available yet — serve the app so /config/bedroom-boundary-lock.json loads, open the model, then try again.",
    );
    return;
  }
  if (tagId === "level1-toilet-locked") {
    const zone = roomZones.find((z) => z.id === LOCKED_TOILET_ROOM_FALLBACK_ZONE_ID);
    if (zone && loadedModel) {
      activeRoomTagId = tagId;
      saveRoomTagTargets();
      setSelectedRoom(zone.id, true);
      setStatus(`Jumped to ${LOCKED_TOILET_ROOM_ZONE_NAME} (purple box)`);
      return;
    }
    setStatus(
      "Toilet locked boundary is not available yet — serve /config/toilet-room-boundary-lock.json, open the model, then try again.",
    );
    return;
  }
  if (tagId === "level1-kitchen-locked") {
    const zone = roomZones.find((z) => z.id === LOCKED_KITCHEN_FALLBACK_ZONE_ID);
    if (zone && loadedModel) {
      activeRoomTagId = tagId;
      saveRoomTagTargets();
      setSelectedRoom(zone.id, true);
      setStatus(`Jumped to ${LOCKED_KITCHEN_ZONE_NAME} (green box)`);
      return;
    }
    setStatus(
      "Kitchen locked boundary is not available yet — serve /config/kitchen-boundary-lock.json, detect a kitchen zone and Lock, or open the model after adding the JSON.",
    );
    return;
  }
  if (tagId === "level1-kitchen" || tagId === "level1-bedroom" || tagId === "level1-toilet") {
    const expectedKind =
      tagId === "level1-kitchen" ? "kitchen"
      : tagId === "level1-bedroom" ? "bedroom"
      : "toilet";
    const zone = roomZones.find((z) => getHazardPresetKindForZone(z) === expectedKind);
    if (zone && loadedModel) {
      activeRoomTagId = tagId;
      if (roomTagSelectEl) roomTagSelectEl.value = tagId;
      saveRoomTagTargets();
      setSelectedRoom(zone.id, true);
      setStatus(`Jumped to ${zone.name} (${expectedKind})`);
      return;
    }
  }
  if (tagId === "level1-main-hall") {
    activeRoomTagId = tagId;
    if (roomTagSelectEl) roomTagSelectEl.value = tagId;
    saveRoomTagTargets();
    const peek = peekCoordInputsForTag(tagId);
    const mt = roomTagManualTargets[tagId];
    const tx = peek?.x ?? mt?.x;
    const ty = peek?.y ?? mt?.y;
    const tz = peek?.z ?? mt?.z;
    if (Number.isFinite(tx) && Number.isFinite(ty) && Number.isFinite(tz)) {
      if (!peek && coordXEl && coordYEl && coordZEl) setManualTargetInputs(tagId);
      if (useLiteCameraWithoutPlayer()) applyLiteCameraViewpoint(tx, ty, tz, mt.label);
      else teleportPlayerToManualPosition(tx, ty, tz, mt.label);
      const pt = new THREE.Vector3(tx, ty, tz);
      const containing = roomZones.find((z) => z.bounds && floorPointInsideRoomZone(z, pt));
      if (containing) setSelectedRoom(containing.id, false);
      updateSelectionSummaryUI();
      setStatus(`Jumped to Level 1 main hall viewpoint (${mt.label})`);
      return;
    }

    const locked = roomZones.find((z) => z.id === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID);
    if (locked && loadedModel) {
      setSelectedRoom(locked.id, true);
      setStatus("Jumped to main hall locked boundary (set XYZ for IFC-only default halls)");
      return;
    }

    setStatus(
      "Level 1 main hall: enter XYZ / Use Standing Position for this tag, or lock Main hall boundary.",
    );
    return;
  }
  const targetFromInputs = updateManualTargetFromInputs(tagId);
  const target = targetFromInputs || roomTagManualTargets[tagId];
  if (!target) return;
  if (!target.isSet) {
    captureStandingPositionToInputs();
    setStatus(`Saved current standing position as default for ${target.label}`);
    return;
  }
  if (targetFromInputs === null && coordXEl && coordYEl && coordZEl) {
    setManualTargetInputs(tagId);
  }
  activeRoomTagId = tagId;
  if (!target) {
    setStatus("Invalid XYZ values. Enter valid numbers first.");
    return;
  }
  if (useLiteCameraWithoutPlayer()) applyLiteCameraViewpoint(target.x, target.y, target.z, target.label);
  else teleportPlayerToManualPosition(target.x, target.y, target.z, target.label);
  updateSelectionSummaryUI();
}

function exportExteriorSelectedRoomJSON() {
  return {
    selectedRoom: {
      roomId: "",
      roomName: "Exterior of building",
      detectedRoomType: "Exterior of building",
      confidence: 0.1,
      storey: "unknown",
      source: "click outside room zones",
      boundary: null,
      surfaces: {
        floorElementId: "",
        ceilingElementId: "",
        wallElementIds: [],
        doorElementIds: [],
        windowElementIds: []
      },
      objectsInsideRoom: [],
      reasoning: ["No room zone found containing the click point; using exterior fallback tag."]
    }
  };
}

function drawRoomDebugOverlay(roomZone) {
  if (HIDE_ROOM_BOUNDARY_MESHES) {
    if (debugOverlayGroup) scene.remove(debugOverlayGroup);
    return;
  }
  if (!debugMode) {
    if (debugOverlayGroup) scene.remove(debugOverlayGroup);
    return;
  }
  if (debugOverlayGroup) {
    scene.remove(debugOverlayGroup);
    debugOverlayGroup.traverse((child) => {
      child.geometry?.dispose?.();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose?.());
        else child.material.dispose?.();
      }
    });
  }
  debugOverlayGroup = new THREE.Group();

  const floorSize = new THREE.Vector3();
  roomZone.bounds.getSize(floorSize);
  const floorCenter = roomZone.bounds.getCenter(new THREE.Vector3());
  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(floorSize.x, floorSize.z),
    new THREE.MeshBasicMaterial({ color: ROOM_DEBUG_FLOOR_COLOR, transparent: true, opacity: 0.2, side: THREE.DoubleSide })
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(floorCenter.x, roomZone.bounds.min.y + 0.01, floorCenter.z);
  debugOverlayGroup.add(floorMesh);

  const wallEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(floorSize.x, floorSize.y, floorSize.z)),
    new THREE.LineBasicMaterial({ color: ROOM_DEBUG_WALL_COLOR })
  );
  wallEdges.position.copy(floorCenter);
  debugOverlayGroup.add(wallEdges);

  const roomObjects = assignObjectsToRoom(roomZone, allIfcObjects);
  for (const obj of roomObjects) {
    if (!obj.bbox) continue;
    const size = obj.bbox.getSize(new THREE.Vector3());
    const center = obj.bbox.getCenter(new THREE.Vector3());
    const marker = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(size.x, 0.08), Math.max(size.y, 0.08), Math.max(size.z, 0.08)),
      new THREE.MeshBasicMaterial({
        color: obj.hidden ? ROOM_DEBUG_METADATA_COLOR : ROOM_DEBUG_FURNITURE_COLOR,
        transparent: true,
        opacity: 0.2,
        depthWrite: false
      })
    );
    marker.position.copy(center);
    debugOverlayGroup.add(marker);
  }

  scene.add(debugOverlayGroup);
}

function exportSelectedRoomJSON(roomZone) {
  const objectsInsideRoom = assignObjectsToRoom(roomZone, allIfcObjects);
  const typeInfo = classifyRoomType(roomZone, objectsInsideRoom);
  const roomTag = computeRoomTag(roomZone, typeInfo.detectedRoomType);
  return {
    selectedRoom: {
      roomId: roomZone.id,
      roomName: roomZone.roomName || roomZone.name || "",
      detectedRoomType: roomTag,
      confidence: Number(typeInfo.confidence.toFixed(2)),
      storey: "unknown",
      source: roomZone.source || "metadata inference",
      boundary: {
        type: "box",
        min: { x: roomZone.bounds.min.x, y: roomZone.bounds.min.y, z: roomZone.bounds.min.z },
        max: { x: roomZone.bounds.max.x, y: roomZone.bounds.max.y, z: roomZone.bounds.max.z },
        polygon2D: [
          [roomZone.bounds.min.x, roomZone.bounds.min.z],
          [roomZone.bounds.max.x, roomZone.bounds.min.z],
          [roomZone.bounds.max.x, roomZone.bounds.max.z],
          [roomZone.bounds.min.x, roomZone.bounds.max.z]
        ]
      },
      surfaces: roomZone.surfaces || {
        floorElementId: "",
        ceilingElementId: "",
        wallElementIds: [],
        doorElementIds: [],
        windowElementIds: []
      },
      objectsInsideRoom: objectsInsideRoom.map((obj) => ({
        globalId: obj.globalId || "",
        ifcType: obj.ifcType || "",
        name: obj.name || "",
        tag: obj.tag || "",
        objectType: obj.objectType || "",
        visible: !!obj.visible,
        hidden: !!obj.hidden,
        hasGeometry: !!obj.hasGeometry,
        bbox: obj.bbox ? {
          min: { x: obj.bbox.min.x, y: obj.bbox.min.y, z: obj.bbox.min.z },
          max: { x: obj.bbox.max.x, y: obj.bbox.max.y, z: obj.bbox.max.z }
        } : { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
        reasonAssignedToRoom: obj.reasonAssignedToRoom || "metadata only"
      })),
      reasoning: [
        `Room source: ${roomZone.source || "metadata inference"}`,
        `Type selected from IFC names/tags/object types with confidence ${Number(typeInfo.confidence.toFixed(2))}.`,
        `Room tag mapping output: ${roomTag}`,
        `Objects assigned by bbox-in-boundary and wall-mounted proximity checks.`
      ]
    }
  };
}

function getRoomZoneFromClick(point) {
  if (boundaryDetectMode !== "obstacle" && roomZones.length > 0) {
    const strictContains = (zone) => {
      const margin = 0.06;
      return point.x >= zone.bounds.min.x + margin
        && point.x <= zone.bounds.max.x - margin
        && point.y >= zone.bounds.min.y - 0.12
        && point.y <= zone.bounds.max.y + 0.12
        && point.z >= zone.bounds.min.z + margin
        && point.z <= zone.bounds.max.z - margin;
    };
    const containing = roomZones
      .filter((zone) => strictContains(zone))
      .sort((a, b) => a.bounds.getSize(new THREE.Vector3()).lengthSq() - b.bounds.getSize(new THREE.Vector3()).lengthSq());
    if (containing.length > 0) return containing[0];
  }
  if (boundaryDetectMode === "ifc") return null;
  const rebuilt = detectRoomBoundaryFromObstacles(point);
  if (rebuilt.length === 0) return null;
  if (modelBounds) {
    const rebuiltSize = rebuilt[0].bounds.getSize(new THREE.Vector3());
    const modelSize = modelBounds.getSize(new THREE.Vector3());
    if (rebuiltSize.x > modelSize.x * 0.85 || rebuiltSize.z > modelSize.z * 0.85) return null;
  }
  const zone = {
    ...rebuilt[0],
    name: rebuilt[0].roomName,
    color: getZoneColor(rebuilt[0]),
    mesh: buildZoneMesh(rebuilt[0].bounds, getZoneColor(rebuilt[0])),
    anchorY: rebuilt[0].center.y
  };
  roomZones.push(zone);
  scene.add(zone.mesh);
  refreshRoomSelectOptions();
  afterRoomZonesMutated();
  return zone;
}

function raycastBoundaryDistance(origin, direction, maxDistance = 12) {
  boundaryRaycaster.set(origin, direction);
  boundaryRaycaster.far = maxDistance;
  const hits = boundaryRaycaster.intersectObjects(collidableMeshes, true);
  for (const hit of hits) {
    if (hit.distance < 0.08) continue;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
    const worldNormal = hit.face
      ? hit.face.normal.clone().applyMatrix3(normalMatrix).normalize()
      : direction.clone().multiplyScalar(-1);
    if (Math.abs(direction.y) < 1e-5) {
      if (Math.abs(worldNormal.y) > 0.65) continue;
      return hit.distance;
    }
    if (direction.y > 0 && worldNormal.y < -0.3) return hit.distance;
    if (direction.y < 0 && worldNormal.y > 0.3) return hit.distance;
  }
  return null;
}

function getMedianDistance(values) {
  if (!values || values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) * 0.5;
}

function getPercentileDistance(values, p) {
  if (!values || values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const t = THREE.MathUtils.clamp(p, 0, 1);
  const idx = (sorted.length - 1) * t;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function aggregateWallRayDistances(distances) {
  if (!distances || distances.length === 0) return null;
  if (distances.length < 6) return getMedianDistance(distances);
  return getPercentileDistance(distances, BOUNDARY_DISTANCE_PERCENTILE);
}

function clampBoundsToContainingIfcSpace(bounds, referencePoint, epsilon = 0.12) {
  const candidates = roomZones.filter((z) => z.bounds && z.source === "IfcSpace");
  const xzInside = [];
  for (const z of candidates) {
    const b = z.bounds;
    if (
      referencePoint.x >= b.min.x - epsilon
      && referencePoint.x <= b.max.x + epsilon
      && referencePoint.z >= b.min.z - epsilon
      && referencePoint.z <= b.max.z + epsilon
      && referencePoint.y >= b.min.y - 0.45
      && referencePoint.y <= b.max.y + 0.45
    ) {
      xzInside.push(b);
    }
  }
  if (xzInside.length === 0) return bounds.clone();
  xzInside.sort((a, b) => {
    const aa = (a.max.x - a.min.x) * (a.max.z - a.min.z);
    const bb = (b.max.x - b.min.x) * (b.max.z - b.min.z);
    return aa - bb;
  });
  const tight = xzInside[0].clone();
  const out = bounds.clone();
  out.intersect(tight);
  if (out.isEmpty()) return bounds.clone();
  const sz = out.getSize(new THREE.Vector3());
  if (!Number.isFinite(sz.x) || sz.x < ROOM_MIN_WIDTH || sz.z < ROOM_MIN_DEPTH || sz.y < ROOM_MIN_HEIGHT) {
    return bounds.clone();
  }
  return out;
}

function insetBoundsXZY(bounds, insetXZ, insetY) {
  const out = bounds.clone();
  out.min.x += insetXZ;
  out.min.z += insetXZ;
  out.max.x -= insetXZ;
  out.max.z -= insetXZ;
  out.min.y += insetY;
  out.max.y -= insetY;
  const sz = out.getSize(new THREE.Vector3());
  if (!Number.isFinite(sz.x) || sz.x < ROOM_MIN_WIDTH || sz.z < ROOM_MIN_DEPTH || sz.y < ROOM_MIN_HEIGHT || sz.y > ROOM_MAX_HEIGHT) {
    return null;
  }
  return out;
}

function collectWallDistancesAtHeights(referencePoint) {
  const horizontalDirs = {
    left: new THREE.Vector3(-1, 0, 0),
    right: new THREE.Vector3(1, 0, 0),
    back: new THREE.Vector3(0, 0, -1),
    front: new THREE.Vector3(0, 0, 1)
  };
  const distanceSets = {
    left: [],
    right: [],
    back: [],
    front: []
  };

  for (const [ox, oz] of BOUNDARY_RAY_ORIGIN_OFFSETS_XZ) {
    const base = referencePoint.clone();
    base.x += ox;
    base.z += oz;
    for (const offsetY of BOUNDARY_WALL_SCAN_HEIGHTS) {
      const scanOrigin = base.clone();
      scanOrigin.y = Math.max(base.y + offsetY, levelOneY + 0.7);
      for (const key of Object.keys(horizontalDirs)) {
        const distance = raycastBoundaryDistance(scanOrigin, horizontalDirs[key], BOUNDARY_MAX_SCAN_DISTANCE);
        if (distance !== null) distanceSets[key].push(distance);
      }
    }
  }

  return {
    left: aggregateWallRayDistances(distanceSets.left),
    right: aggregateWallRayDistances(distanceSets.right),
    back: aggregateWallRayDistances(distanceSets.back),
    front: aggregateWallRayDistances(distanceSets.front),
    sampleCount: {
      left: distanceSets.left.length,
      right: distanceSets.right.length,
      back: distanceSets.back.length,
      front: distanceSets.front.length
    }
  };
}

function scoreBoundaryCandidate(bounds, sampleCount) {
  const size = bounds.getSize(new THREE.Vector3());
  const width = size.x;
  const depth = size.z;
  const height = size.y;
  const area = width * depth;
  const perimeter = 2 * (width + depth);
  const totalSamples = sampleCount.left + sampleCount.right + sampleCount.back + sampleCount.front;
  const imbalance = Math.abs(width - depth);

  let score = 0;
  if (width >= ROOM_MIN_WIDTH) score += 15;
  if (depth >= ROOM_MIN_DEPTH) score += 15;
  if (height >= ROOM_MIN_HEIGHT && height <= ROOM_MAX_HEIGHT) score += 20;
  if (area >= 3 && area <= ROOM_MAX_AREA) score += 20;
  if (perimeter >= 8 && perimeter <= 80) score += 10;
  if (imbalance <= Math.max(width, depth) * 0.7) score += 10;
  if (totalSamples >= 8) score += 10;

  return Math.max(0, Math.min(100, score));
}

function detectRoomBoundaryFromObstacles(referencePoint) {
  if (!referencePoint) return [];

  const origin = referencePoint.clone();
  origin.y = Math.max(origin.y, levelOneY + 0.2);
  const wallDistances = collectWallDistancesAtHeights(origin);
  const leftDist = wallDistances.left;
  const rightDist = wallDistances.right;
  const backDist = wallDistances.back;
  const frontDist = wallDistances.front;
  const floorScanOrigin = new THREE.Vector3(origin.x, origin.y + 1.0, origin.z);
  const floorDist = raycastBoundaryDistance(floorScanOrigin, new THREE.Vector3(0, -1, 0), 10);
  const ceilingDist = raycastBoundaryDistance(floorScanOrigin, new THREE.Vector3(0, 1, 0), 10);

  if (
    leftDist === null
    || rightDist === null
    || backDist === null
    || frontDist === null
    || floorDist === null
    || ceilingDist === null
  ) return [];

  const minX = origin.x - leftDist;
  const maxX = origin.x + rightDist;
  const minZ = origin.z - backDist;
  const maxZ = origin.z + frontDist;
  const minY = floorScanOrigin.y - floorDist;
  const maxY = floorScanOrigin.y + ceilingDist;

  const width = maxX - minX;
  const depth = maxZ - minZ;
  const height = maxY - minY;
  if (width < ROOM_MIN_WIDTH || depth < ROOM_MIN_DEPTH || height < ROOM_MIN_HEIGHT || height > ROOM_MAX_HEIGHT) return [];

  let bounds = new THREE.Box3(
    new THREE.Vector3(minX, minY, minZ),
    new THREE.Vector3(maxX, maxY, maxZ)
  );

  const boundsIfcClamped = clampBoundsToContainingIfcSpace(bounds, referencePoint);
  bounds = boundsIfcClamped;

  const boundsInset = insetBoundsXZY(bounds, BOUNDARY_BOX_INSET_XZ, BOUNDARY_BOX_INSET_Y);
  if (boundsInset) bounds = boundsInset;

  const candidateScore = scoreBoundaryCandidate(bounds, wallDistances.sampleCount);
  if (candidateScore < 55) return [];

  return [{
    id: `obstacle-zone-${Date.now()}`,
    source: `obstacle ray boundary (score ${candidateScore})`,
    roomName: "Detected Room",
    longName: "",
    globalId: "",
    bounds,
    center: bounds.getCenter(new THREE.Vector3()),
    surfaces: {
      floorElementId: "detected-floor",
      ceilingElementId: "detected-ceiling",
      wallElementIds: ["left-wall", "right-wall", "back-wall", "front-wall"],
      doorElementIds: [],
      windowElementIds: []
    }
  }];
}

function detectAndSelectBoundaryAtPlayer() {
  if (!playerObject) {
    setStatus("Player not ready for boundary detection");
    return;
  }
  const playerRefPoint = new THREE.Vector3(
    playerObject.position.x,
    playerObject.position.y + playerRootToFeet,
    playerObject.position.z
  );
  interactionRaycaster.set(camera.position.clone(), lookDirection.clone().normalize());
  interactionRaycaster.far = 8;
  const cameraHits = interactionRaycaster.intersectObjects(collidableMeshes, true);
  const blockedHit = cameraHits.find((hit) => hit.distance > 0.05);
  if (blockedHit) lastBoundaryProbePoint = blockedHit.point.clone();

  if (boundaryDetectMode !== "obstacle") {
    const containingZones = roomZones
      .filter((zone) => zone.bounds.containsPoint(playerRefPoint))
      .sort((a, b) => {
        const aSize = a.bounds.getSize(new THREE.Vector3());
        const bSize = b.bounds.getSize(new THREE.Vector3());
        return (aSize.x * aSize.z) - (bSize.x * bSize.z);
      });
    if (containingZones.length > 0) {
      const bestZone = containingZones[0];
      setSelectedRoom(bestZone.id, false);
      setStatus(`Boundary selected from ${bestZone.source}`);
      return;
    }
  }

  const detectOrigin = lastBoundaryProbePoint
    ? new THREE.Vector3(lastBoundaryProbePoint.x, playerRefPoint.y, lastBoundaryProbePoint.z)
    : playerRefPoint;
  const rebuilt = detectRoomBoundaryFromObstacles(detectOrigin);
  if (rebuilt.length === 0) {
    setStatus("Boundary detection failed: move closer to room center and retry");
    return;
  }
  const zone = {
    ...rebuilt[0],
    name: rebuilt[0].roomName,
    color: getZoneColor(rebuilt[0]),
    mesh: buildZoneMesh(rebuilt[0].bounds, getZoneColor(rebuilt[0])),
    anchorY: rebuilt[0].center.y
  };
  roomZones.push(zone);
  scene.add(zone.mesh);
  refreshRoomSelectOptions();
  setSelectedRoom(zone.id, false);
  setStatus(`Boundary detected (${boundaryDetectMode}) and selected`);
  afterRoomZonesMutated();
}

function syncSelectedRoomToPlayerPosition(allowSwitch = true) {
  if (!allowSwitch || !playerObject || !roomZones.length || isRightMouseLooking) return;
  const now = performance.now();
  if (now - lastPlayerRoomSyncAt < 120) return;
  lastPlayerRoomSyncAt = now;
  const footPoint = new THREE.Vector3(
    playerObject.position.x,
    playerObject.position.y + playerRootToFeet,
    playerObject.position.z,
  );
  const containingZones = roomZones
    .filter((zone) => zone.bounds && floorPointInsideRoomZone(zone, footPoint, 0.04, 0.7))
    .sort((a, b) => {
      const aSize = a.bounds.getSize(new THREE.Vector3());
      const bSize = b.bounds.getSize(new THREE.Vector3());
      return (aSize.x * aSize.z) - (bSize.x * bSize.z);
    });
  const bestZone = containingZones[0] || null;
  if (!bestZone) {
    // In advanced room training, keep the selected room list until the user explicitly picks exterior.
    if (selectedRoomId !== null && currentGameMode === "advanced") return;
    if (selectedRoomId !== null) setExteriorSelection();
    return;
  }
  if (bestZone.id === selectedRoomId) return;
  setSelectedRoom(bestZone.id, false);
}

function placePlayerOnLevelOne() {
  if (!playerObject) return;

  const box = new THREE.Box3().setFromObject(playerObject);
  const size = box.getSize(new THREE.Vector3());
  const scale = size.y > 0 ? PLAYER_HEIGHT / size.y : 1;
  playerObject.scale.setScalar(scale);
  updatePlayerFeetOffset();
  const spawnFloorY = findWalkableHeightAt(modelCenter.x, modelCenter.z);
  const preferredFloorY = spawnFloorY !== null
    && spawnFloorY >= levelOneY + LEVEL_ONE_MIN_Y_OFFSET
    && spawnFloorY <= levelOneY + LEVEL_ONE_MAX_Y_OFFSET
      ? spawnFloorY
      : levelOneY + PLAYER_GROUND_OFFSET;
  playerObject.position.set(modelCenter.x, preferredFloorY - playerRootToFeet, modelCenter.z);
  playerObject.rotation.y = playerYaw + PLAYER_FORWARD_OFFSET;
  snapPlayerToGround();
  resolveHorizontalPenetration();
  snapPlayerToGround();
  if (!roomTagManualTargets.exterior.isSet) {
    roomTagManualTargets.exterior.x = Number(playerObject.position.x.toFixed(3));
    roomTagManualTargets.exterior.y = Number(playerObject.position.y.toFixed(3));
    roomTagManualTargets.exterior.z = Number(playerObject.position.z.toFixed(3));
    roomTagManualTargets.exterior.isSet = true;
    saveRoomTagTargets();
    if (activeRoomTagId === "exterior") setManualTargetInputs("exterior");
  }
  updateFollowCamera();
}

function placeCameraForLevelOne(modelBox) {
  const size = modelBox.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.z, 8);
  followDistance = THREE.MathUtils.clamp(radius * 0.18, 3, 8);

  orbitControls.target.set(modelCenter.x, levelOneY + PLAYER_HEIGHT * 0.5, modelCenter.z);
  orbitControls.minDistance = 1;
  orbitControls.maxDistance = Math.max(radius * 1.2, 20);
  orbitControls.update();
  updateFollowCamera();
}

function snapPlayerToGround() {
  if (!playerObject) return;

  const currentFootY = playerObject.position.y + playerRootToFeet;
  const floorY = findBestFloorHeightAt(playerObject.position.x, playerObject.position.z, currentFootY);
  if (floorY === null) {
    playerObject.position.y = Math.max(playerObject.position.y, lastSafePlayerY);
    return;
  }

  const targetY = floorY + SPAWN_CLEARANCE_Y + FOOT_VISUAL_LIFT - playerRootToFeet;
  const deltaY = targetY - playerObject.position.y;
  if (Math.abs(deltaY) <= GROUND_SNAP_TOLERANCE) return;

  if (deltaY > 0) {
    // Prevent large upward teleports between floors; only allow stair-sized steps.
    if (deltaY <= MAX_GROUND_STEP) {
      playerObject.position.y = targetY;
      lastSafePlayerY = playerObject.position.y;
    }
    return;
  }

  // Hard snap down to floor to avoid visible hovering above slabs/stairs.
  playerObject.position.y = targetY;
  lastSafePlayerY = playerObject.position.y;
}

function isWallHit(hit) {
  if (!hit || !hit.face || !hit.object) return false;
  if (isPassThroughArchitecturalHit(hit)) return false;
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
  const worldNormal = hit.face.normal.clone().applyMatrix3(normalMatrix).normalize();
  return Math.abs(worldNormal.y) < 0.55;
}

function hasBodyCollisionAt(x, z, baseFootY) {
  if (ALLOW_WALL_PASS_THROUGH) return false;
  const origin = new THREE.Vector3(x, 0, z);
  const maxDistance = PLAYER_COLLISION_RADIUS + PLAYER_COLLISION_MARGIN;

  for (const h of PLAYER_COLLISION_SCAN_HEIGHTS) {
    origin.y = baseFootY + h;
    for (let i = 0; i < PLAYER_COLLISION_RAY_COUNT; i += 1) {
      const angle = (i / PLAYER_COLLISION_RAY_COUNT) * Math.PI * 2;
      const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      wallCollisionRaycaster.set(origin, dir);
      wallCollisionRaycaster.far = maxDistance;
      const hits = wallCollisionRaycaster.intersectObjects(collidableMeshes, true);
      const blocked = hits.find((hit) => {
        if (hit.distance <= 0.02 || !isWallHit(hit)) return false;
        // Allow stepping over low risers/thresholds up to stair step height.
        if (hit.point.y <= baseFootY + MAX_GROUND_STEP + 0.04) return false;
        return true;
      });
      if (blocked) return true;
    }
  }
  return false;
}

function resolveHorizontalPenetration() {
  if (ALLOW_WALL_PASS_THROUGH) return;
  if (!playerObject) return;
  const baseFootY = playerObject.position.y + playerRootToFeet;
  const maxDistance = PLAYER_COLLISION_RADIUS + PLAYER_COLLISION_MARGIN;
  const correction = new THREE.Vector3();

  for (const h of PLAYER_COLLISION_SCAN_HEIGHTS) {
    const origin = new THREE.Vector3(playerObject.position.x, baseFootY + h, playerObject.position.z);
    for (let i = 0; i < PLAYER_COLLISION_RAY_COUNT; i += 1) {
      const angle = (i / PLAYER_COLLISION_RAY_COUNT) * Math.PI * 2;
      const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      wallCollisionRaycaster.set(origin, dir);
      wallCollisionRaycaster.far = maxDistance;
      const hits = wallCollisionRaycaster.intersectObjects(collidableMeshes, true);
      const blocked = hits.find((hit) => {
        if (hit.distance <= 0.02 || !isWallHit(hit)) return false;
        if (hit.point.y <= baseFootY + MAX_GROUND_STEP + 0.04) return false;
        return true;
      });
      if (!blocked) continue;
      const penetration = maxDistance - blocked.distance;
      if (penetration > 0) correction.addScaledVector(dir, -penetration);
    }
  }

  if (correction.lengthSq() > 1e-6) {
    playerObject.position.x += correction.x;
    playerObject.position.z += correction.z;
  }
}

function canMovePlayerTo(x, z, currentFootY) {
  const nextFloorY = findBestFloorHeightAt(x, z, currentFootY);
  const footY = nextFloorY !== null ? nextFloorY : currentFootY;
  if (hasBodyCollisionAt(x, z, footY)) return false;
  if (nextFloorY !== null) {
    const stepUp = nextFloorY - currentFootY;
    const drop = currentFootY - nextFloorY;
    if (stepUp > MAX_GROUND_STEP || drop > MAX_DROP_HEIGHT) return false;
  }
  return true;
}

function applyPlayerHorizontalMove(nextX, nextZ) {
  if (!playerObject) return;
  const currentFootY = playerObject.position.y + playerRootToFeet;
  const curX = playerObject.position.x;
  const curZ = playerObject.position.z;
  if (canMovePlayerTo(nextX, nextZ, currentFootY)) {
    playerObject.position.x = nextX;
    playerObject.position.z = nextZ;
    return;
  }
  if (canMovePlayerTo(nextX, curZ, currentFootY)) {
    playerObject.position.x = nextX;
    return;
  }
  if (canMovePlayerTo(curX, nextZ, currentFootY)) {
    playerObject.position.z = nextZ;
  }
}

function updateFollowCamera() {
  if (!playerObject || useOrbit) return;

  const eye = playerObject.position.clone().add(new THREE.Vector3(0, EYE_HEIGHT, 0));
  camera.position.copy(eye);

  const horizontalLen = Math.cos(cameraPitch);
  lookDirection.set(
    Math.sin(playerYaw) * horizontalLen,
    Math.sin(cameraPitch),
    Math.cos(playerYaw) * horizontalLen
  ).normalize();
  const target = eye.clone().add(lookDirection.clone().multiplyScalar(LOOK_AHEAD_DISTANCE));
  orbitControls.target.copy(target);
  camera.lookAt(target);
}

loader.load(
  MODEL_PATH,
  (gltf) => {
    const model = gltf.scene;
    loadedModel = model;
    collidableMeshes.length = 0;
    model.traverse((object) => {
      if (!object.isMesh || !object.geometry) return;
      if (shouldHideArchitecturalDoorMesh(object)) {
        hideOrFadeArchitecturalDoorMesh(object);
        return;
      }
      if (shouldTransparentArchitecturalMesh(object)) {
        makeArchitecturalMeshTransparent(object);
        return;
      }
      if (shouldHideArchitecturalMesh(object)) {
        object.visible = false;
        return;
      }
      if (!shouldExcludeFromWallCollision(object)) {
        collidableMeshes.push(object);
      }
    });
    collidableMeshes.push(ground);
    scene.add(model);
    disableDoorTextures(model);
    hideTargetedIfcDoorObjects(model, {
      entityIds: IFC_HIDDEN_DOOR_ENTITY_IDS,
      tokens: IFC_HIDDEN_DOOR_MATCH_TOKENS,
      mode: "hide",
      opacity: 0,
    });
    for (let i = collidableMeshes.length - 1; i >= 0; i -= 1) {
      const mesh = collidableMeshes[i];
      if (mesh === ground) continue;
      if (shouldExcludeFromWallCollision(mesh) || shouldHideArchitecturalDoorMesh(mesh)) {
        collidableMeshes.splice(i, 1);
      }
    }
    if (!DISABLE_RUNTIME_IFC_METADATA) {
      hideIfcDoorsByEntityIds(model, IFC_HIDDEN_DOOR_ENTITY_IDS).catch((error) => {
        console.warn("Failed to hide requested IFC doors:", error);
      });
    }
    applyIfcFloorColor(model);
    applyIfcCeilingBaseColor(model);
    ifcHiddenCeilingCoveringIdsPromise.then((ids) => hideIfcCeilingAndCoveringMeshes(model, ids));

    const modelBox = new THREE.Box3().setFromObject(model);
    modelBounds = modelBox.clone();

    if (!liteDevelopedMode) {
      getOptimizedIfcWallTexture().then((texture) => {
        applyIfcWallTexture(model, texture);
        refreshRealisticRenderForModel(model, modelBox);
      });
    } else {
      refreshRealisticRenderForModel(model, modelBox);
    }
    modelCenter = modelBox.getCenter(new THREE.Vector3());
    levelOneY = modelBox.min.y;
    lastSafePlayerY = levelOneY + PLAYER_GROUND_OFFSET;
    hideUpperFloorRailings(model, levelOneY);
    // Room/hazard overlays in frontend now rely on GLB geometry only.
    allIfcObjects = [];
    ifcSemanticInventoryReady = false;
    ifcHydrationPromise = null;
    buildRoomZones(model, modelBox);
    placeCameraForLevelOne(modelBox);
    if (playerBootRequested) placePlayerOnLevelOne();
    if (!MAIN_HALL_ONLY_MODE && exteriorBootRequested) buildFrontExteriorScene(modelBox);

    modelLoaded = true;
    if (IS_CONSTRUCTION_PAGE) void ensureConstructionHazardPropCache();
    applySavedWorkingSessionState();
    saveWorkingSessionState();
    if (!playerLoaded) ensurePlayerCharacterLoaded();
    ensureDeferredBootPanel();
    if (DEFER_PLAYER_BOOT || DEFER_EXTERIOR_BOOT) {
      setStatus(`Model loaded (${MODEL_PATH}). Use the lite boot buttons to start player / site systems.`);
    } else {
      setStatus(`Model loaded (${MODEL_PATH})`);
    }
    tryApplyStartupViewpoint();
    if (currentGameMode === "advanced") {
      if (isVoicePpeGateOpen()) {
        setStatus("Building model ready. Finish the PPE gate to enter the hazard site.");
      } else if (hasVoicePpeGateCleared() || MAIN_HALL_ONLY_MODE) {
        if (IS_HOSTED_STUDENT_SITE && IS_CONSTRUCTION_PAGE && !USE_WEB_LINK_TRAINING_SITE) {
          void applyHostedStudentInteriorRoute({ announce: hazards.length === 0 });
        } else if (!selectedRoomId && !hazardMode) {
          void finishAdvancedTrainingBoot({ announce: false });
        }
      }
    } else if (currentGameMode === "basic" && !isBasicPpeGuideVisible()) {
      ensurePlayerCharacterLoaded();
      ensureExteriorSceneLoaded();
    }
    updateDeferredBootPanelState();
  },
  (progress) => {
    if (!progress.total) return;
    const pct = Math.round((progress.loaded / progress.total) * 100);
    setStatus(`Loading model... ${pct}%`);
  },
  (error) => {
    console.error("GLB load error:", error);
    setStatus(`Failed to load model: ${MODEL_PATH} (check file name/path in MODEL_PATH)`);
  }
);

function finishPlayerLoad(gltf, sourceLabel) {
  playerObject = gltf.scene;
  playerObject.traverse((object) => {
    object.frustumCulled = true;
  });
  scene.add(playerObject);
  registerShadowCaster(playerObject);
  playerLoaded = true;
  const hasWalk = setupPlayerLocomotion(gltf);
  placePlayerOnLevelOne();
  setStatus(
    `Model${modelLoaded ? "" : " loading"} + player loaded on level 1 (${sourceLabel}${hasWalk ? ", walk animation" : ""})`,
  );
  setMode(false);
  tryApplyStartupViewpoint();
  updateDeferredBootPanelState();
}

function loadPlayerCharacter() {
  const candidates = [PLAYER_PATH, PLAYER_WALK_FALLBACK_PATH];
  const tryAt = (idx) => {
    if (idx >= candidates.length) {
      playerBootRequested = false;
      updateDeferredBootPanelState();
      setStatus("Player failed to load — check player_worker_orange_vest.glb or /props/worker_taking_a_walk.glb");
      return;
    }
    const path = candidates[idx];
    const url = path.startsWith("/") ? absoluteAssetUrl(path) : path;
    playerBootRequested = true;
    updateDeferredBootPanelState();
    loader.load(
      url,
      (gltf) => {
        finishPlayerLoad(gltf, path);
        if (!playerLocomotion.walk && idx === 0) {
          setStatus(
            `Model${modelLoaded ? "" : " loading"} + player loaded on level 1 (${path}, original look restored, no walk animation clip)`,
          );
        }
      },
      undefined,
      (error) => {
        console.warn(`[G-Model] Player GLB failed (${url}):`, error);
        tryAt(idx + 1);
      },
    );
  };
  tryAt(0);
}

function ensurePlayerCharacterLoaded() {
  if (playerLoaded || playerBootRequested) return;
  loadPlayerCharacter();
}

async function ensureExteriorSceneLoaded() {
  if (MAIN_HALL_ONLY_MODE) {
    setStatus(`Exterior site scene is disabled on this page. ${SINGLE_ROOM_HAZARD_LABEL} only.`);
    return false;
  }
  if (frontExteriorScene.built || exteriorBootRequested) {
    if (frontExteriorScene.built && USE_WEB_LINK_TRAINING_SITE) {
      await applyWebLinkTrainingSiteToExteriorScene();
    }
    return frontExteriorScene.built;
  }
  if (!modelBounds) {
    setStatus("Load the model first, then start the site NPC scene.");
    return false;
  }
  exteriorBootRequested = true;
  buildFrontExteriorScene(modelBounds.clone());
  if (USE_WEB_LINK_TRAINING_SITE) {
    await applyWebLinkTrainingSiteToExteriorScene();
  }
  autoDetectExteriorHazards({ showTags: isExteriorHazardUiActive() });
  updateDeferredBootPanelState();
  const warning = frontExteriorScene.webLinkWarnings[0];
  setStatus(warning ? `${warning} Exterior site/NPC scene loaded.` : "Exterior site/NPC scene loaded.");
  return true;
}

if (!DEFER_PLAYER_BOOT) loadPlayerCharacter();

function setMode(orbitMode) {
  useOrbit = orbitMode;
  orbitControls.enabled = true;
  orbitControls.enableZoom = orbitMode;
  orbitControls.enablePan = orbitMode;
  orbitControls.minPolarAngle = orbitMode ? 0 : Math.PI / 2;
  orbitControls.maxPolarAngle = orbitMode ? Math.PI : Math.PI / 2;
  lockBtn.style.display = "block";
  lockBtn.textContent = orbitMode ? "Player Follow" : "Orbit Review";
  setStatus(
    orbitMode
      ? `Orbit review: drag mouse, scroll zoom, O/button returns to player${modelLoaded ? "" : " | waiting for model"}`
      : `Player follow: drag mouse to look, WASD moves worker, click zone to teleport${modelLoaded ? "" : " | waiting for model"}`
  );
  updateFollowCamera();
  updateOrbitInfo();
}

function setHudEditPanelOpen(open) {
  if (!hudEditPanel || !hudEditToggleBtn) return;
  hudEditPanel.hidden = !open;
  hudEditToggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
  hudEditToggleBtn.classList.toggle("active", open);
}

lockBtn.addEventListener("click", () => {
  setMode(!useOrbit);
});

hudEditToggleBtn?.addEventListener("click", () => {
  if (!hudEditPanel) return;
  setHudEditPanelOpen(!!hudEditPanel.hidden);
});

canvas.addEventListener("click", () => {
  canvas.focus();
});

canvas.addEventListener("click", (event) => {
  if (Date.now() < suppressCanvasClickUntil) return;
  if (useOrbit) return;
  if (event.shiftKey) {
    inspectSceneObjectFromEvent(event);
    return;
  }
  if (!playerObject) return;

  if (tryOpenExteriorWorkerPpeFromClick(event)) return;
  if (tryHandlePhysicalMitigationClick(event)) return;
  if (currentGameMode !== "advanced" && tryOpenLadderDrillHazardFromClick(event)) return;
  if (currentGameMode === "basic") {
    setStatus("Basic PPE training: go to the outside worker markers and click a worker to match the PPE kit.");
    return;
  }

  const toiletGrp =
    scene.getObjectByName(TOILET_GROUP_NAME)
    || scene.getObjectByName(LEGACY_TOILET_GROUP_NAME);
  if (toiletGrp) {
    const tm = pickToiletMarker(event.clientX, event.clientY, canvas, camera, toiletGrp);
    if (tm?.help) {
      setStatus(`${tm.help.title} — ${tm.help.summary} Corrective action: ${tm.help.actions}`);
      return;
    }
  }

  if (pointPickMode) {
    const floorPoint = pickFloorPointFromEvent(event);
    if (!floorPoint) {
      setStatus("Point pick failed: click on floor or model surface");
      return;
    }
    addPickedPoint(floorPoint);
    setStatus(`Picked point ${pickedBoundaryPoints.length} at (${floorPoint.x.toFixed(2)}, ${floorPoint.y.toFixed(2)}, ${floorPoint.z.toFixed(2)})`);
    return;
  }

  if (roomZones.length === 0) return;

  if (tryHandleBedroomHazardInteraction(event)) return;
  if (currentGameMode !== "advanced" && tryOpenSceneHazardFromClick(event)) return;

  if (hazardMode) {
    const zone = getSelectedRoomZone();
    if (!zone) return;
    const floorPoint = pickFloorPointFromEvent(event);
    if (!floorPoint) {
      setStatus("No floor under cursor — click the walkable floor mesh (not the HUD), or use Generate Hazards for the full preset.");
      return;
    }
    if (!floorPointInsideRoomZone(zone, floorPoint)) {
      setStatus(`Hazard placement blocked: click floor inside ${zone.name}, or press Generate Hazards for the full toilet / hall preset.`);
      return;
    }
    createHazardAt(floorPoint, zone);
    setStatus(`Hazard placed in ${zone.name} — stand in the room and use the hazard list (right) to solve.`);
    return;
  }

  const clickedZone = pickRoomZoneFromEvent(event);
  if (!clickedZone) {
    setExteriorSelection();
    return;
  }
  setSelectedRoom(clickedZone.id, true);
});

canvas.addEventListener("wheel", (event) => {
  if (useOrbit) return;
  event.preventDefault();
  followDistance = THREE.MathUtils.clamp(
    followDistance + event.deltaY * wheelMoveSpeed,
    1.8,
    12
  );
  updateFollowCamera();
}, { passive: false });

canvas.addEventListener("mousedown", (event) => {
  activeMouseButton = event.button;
  mouseDragDistance = 0;
  if (event.button === 2 && !useOrbit) {
    isRightMouseLooking = true;
    canvas.focus();
  }
});

canvas.addEventListener("mouseup", (event) => {
  if (mouseDragDistance >= DRAG_CLICK_THRESHOLD_PX) {
    suppressCanvasClickUntil = Date.now() + CLICK_SUPPRESSION_AFTER_DRAG_MS;
  }
  if (activeMouseButton === event.button) {
    activeMouseButton = null;
    mouseDragDistance = 0;
  }
  if (event.button === 2) isRightMouseLooking = false;
});

canvas.addEventListener("mouseleave", () => {
  activeMouseButton = null;
  mouseDragDistance = 0;
  isRightMouseLooking = false;
});

canvas.addEventListener("mousemove", (event) => {
  if (activeMouseButton !== null) {
    mouseDragDistance += Math.hypot(event.movementX || 0, event.movementY || 0);
  }
  if (useOrbit || !isRightMouseLooking) return;
  playerYaw -= event.movementX * LOOK_SENSITIVITY_X;
  cameraPitch = THREE.MathUtils.clamp(
    cameraPitch - event.movementY * LOOK_SENSITIVITY_Y,
    MIN_CAMERA_PITCH,
    MAX_CAMERA_PITCH
  );
  updateFollowCamera();
});

canvas.addEventListener("contextmenu", (event) => {
  event.preventDefault();
});

function isTypingIntoInputTarget(target) {
  if (!target || typeof target !== "object") return false;
  const tagName = String(target.tagName || "").toUpperCase();
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") return true;
  return !!target.isContentEditable;
}

document.addEventListener("keydown", (event) => {
  if (isTypingIntoInputTarget(event.target)) {
    return;
  }
  if (event.code === "KeyR") {
    window.location.reload();
    return;
  }
  if (event.code === "KeyO") {
    setMode(!useOrbit);
    return;
  }
  if (event.code === "KeyM") {
    autoMove = !autoMove;
    setStatus(`${autoMove ? "Auto movement on" : "Auto movement off"} | M toggles auto movement`);
    return;
  }
  if (event.code === "KeyH") {
    if (currentGameMode === "basic") {
      setStatus("Basic PPE training does not use hazard mode. Choose Advanced for room hazards.");
      return;
    }
    hazardMode = !hazardMode;
    refreshHazardModeUI();
    applyConstructionHazardModeSideEffects();
    saveWorkingSessionState();
    setStatus(
      lockMainHallBoundaryBtn
        ? (hazardMode
          ? "Hazard mode ON — full presets apply when a hall / toilet / bedroom boundary is selected"
          : "Hazard mode OFF — cleared preset hazard meshes")
        : (hazardMode ? "Hazard mode enabled (click floor in selected room)" : "Hazard mode disabled"),
    );
    return;
  }
  if (event.code === "KeyF") {
    toggleFreeMove();
    return;
  }
  if (event.code in keys) {
    if (useOrbit) setMode(false);
    if (["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"].includes(event.code)) event.preventDefault();
    keys[event.code] = true;
    updateFollowCamera();
  }
});

roomSelectEl?.addEventListener("change", (event) => {
  const zoneId = event.target.value;
  if (!zoneId) {
    setExteriorSelection();
    return;
  }
  setSelectedRoom(zoneId, true);
});

identifyHazardModeBtn?.addEventListener("click", () => {
  setHazardTrainingMode("identify");
  syncHazardTrainingModeUi();
  updateTrainingWorkflowUi();
  trackTrainingEventNow("hazard_mode_changed", { mode: "identify", source: "hud_button" });
  setStatus("Identify Hazard mode: recognize the hazard category and likely risk first.");
});

controlHazardModeBtn?.addEventListener("click", () => {
  const zone = getRoomZoneForHazardUi();
  if (!zone) {
    setHazardTrainingMode("identify");
    syncHazardTrainingModeUi();
    updateTrainingWorkflowUi();
    setStatus("Select a room or exterior route and detect hazards before switching to control mode.");
    return;
  }
  const hazardSummary = getRoomHazardSummary(zone.id);
  const total = Number(hazardSummary?.totalCount || 0);
  const identified = Number(hazardSummary?.identifiedCount || 0);
  if (total <= 0) {
    setHazardTrainingMode("identify");
    syncHazardTrainingModeUi();
    updateTrainingWorkflowUi();
    setStatus(`Detect hazards in ${zone.name} first, then switch to control mode.`);
    return;
  }
  setHazardTrainingMode("control");
  syncHazardTrainingModeUi();
  updateTrainingWorkflowUi();
  trackTrainingEventNow("hazard_mode_changed", { mode: "control", source: "hud_button" });
  setStatus("Control Hazard mode: solve any highlighted hazard from the list in any order.");
});

resetHazardTrainingBtn?.addEventListener("click", () => {
  const zone = getRoomZoneForHazardUi();
  resetHazardTrainingProgress(zone?.id || null);
  resetHazardCoachLoop();
  resetPostSessionSurveyState();
  refreshPhysicalMitigationTasks();
  setHazardTrainingMode("identify");
  syncHazardTrainingModeUi();
  updateTrainingWorkflowUi();
  syncTrainingScoreDisplays();
  if (detectHazardsBtn) detectHazardsBtn.disabled = false;
  setStatus(
    zone?.id
      ? `Training progress reset for ${zone.name}. Click Identify Hazard, then click a hazard in the 3D scene.`
      : "Training progress reset. Select a room or exterior route, then click Identify Hazard to start again.",
  );
});

roomTagSelectEl?.addEventListener("change", (event) => {
  const tagId = event.target.value;
  activeRoomTagId = tagId || "exterior";
  setManualTargetInputs(tagId);
  saveRoomTagTargets();
  saveWorkingSessionState();
  const synced = syncDetectedRoomFromRoomTagJump(activeRoomTagId);
  setStatus(
    synced
      ? `Boundary synced to viewpoint tag (${roomTagManualTargets[activeRoomTagId]?.label || activeRoomTagId}). Use Jump viewpoint to teleport.`
      : `Viewpoint tag: ${roomTagManualTargets[activeRoomTagId]?.label || activeRoomTagId} — Boundary unchanged unless tag maps to a locked box.`,
  );
  updateSelectionSummaryUI();
  void ensureAutoPresetHazardsForSelectedRoom();
});

jumpRoomTagBtn?.addEventListener("click", () => {
  const tagId = activeRoomTagId || roomTagSelectEl?.value || "exterior";
  applyRoomTagJump(tagId);
});

saveBackupBtn?.addEventListener("click", () => {
  downloadRoomTagBackup();
});

loadBackupBtn?.addEventListener("click", () => {
  backupFileInputEl?.click();
});

backupFileInputEl?.addEventListener("change", async (event) => {
  const inputEl = event.target;
  const file = inputEl?.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const restored = applyRoomTagBackupPayload(parsed);
    setStatus(restored ? "Backup restored successfully" : "Backup loaded but no valid room tag coordinates found");
  } catch (error) {
    console.warn("Backup import failed:", error);
    setStatus("Backup import failed: invalid JSON");
  } finally {
    if (inputEl) inputEl.value = "";
  }
});

jumpCoordsBtn?.addEventListener("click", () => {
  const tagId = activeRoomTagId || roomTagSelectEl?.value || "exterior";
  const manual = updateManualTargetFromInputs(tagId);
  if (!manual) {
    setStatus("Invalid XYZ values. Enter valid numbers first.");
    return;
  }
  teleportPlayerToManualPosition(manual.x, manual.y, manual.z, "Manual XYZ");
  updateSelectionSummaryUI();
});

capturePlayerCoordsBtn?.addEventListener("click", () => {
  captureStandingPositionToInputs();
});

function toggleFreeMove() {
  freeMoveMode = !freeMoveMode;
  if (freeMoveBtn) freeMoveBtn.textContent = `Free Move: ${freeMoveMode ? "ON" : "OFF"}`;
  setStatus(freeMoveMode
    ? "Free Move ON — WASD moves freely, Q rises, E descends. No collision or floor snap."
    : "Free Move OFF — normal collision + floor snap restored.");
}
freeMoveBtn?.addEventListener("click", toggleFreeMove);

boundaryModeSelectEl?.addEventListener("change", (event) => {
  boundaryDetectMode = event.target.value || "hybrid";
  setStatus(`Boundary mode set to ${boundaryDetectMode}`);
});

detectBoundaryBtn?.addEventListener("click", () => {
  detectAndSelectBoundaryAtPlayer();
});

lockMainHallBoundaryBtn?.addEventListener("click", () => {
  const zone = roomZones.find((z) => z.id === selectedRoomId);
  const built = buildMainHallBoundaryLockPayloadFromZone(zone);
  if (built.error) {
    setStatus(built.error);
    return;
  }
  const { payload } = built;
  try {
    window.localStorage.setItem(MAIN_HALL_BOUNDARY_STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.warn(error);
    setStatus("Could not save lock (browser storage unavailable)");
    return;
  }
  downloadMainHallBoundaryLockJson(payload);
  afterRoomZonesMutated();
  setSelectedRoom(LOCKED_MAIN_HALL_FALLBACK_ZONE_ID, false);
  setStatus(
    "Main hall locked — blue box selected. Put the download in public/config/main-hall-boundary-lock.json for everyone. "
      + "If your file edits never show: click Clear Main Hall Lock (this browser still wins over the file until you clear).",
  );
});

lockLivingRoomToBlueBtn?.addEventListener("click", () => {
  const zone = roomZones.find((z) => z.id === selectedRoomId);
  const built = buildMainHallBoundaryLockPayloadFromZone(zone);
  if (built.error) {
    setStatus(built.error);
    return;
  }
  const { payload } = built;
  // Keep the canonical blue slot (same storage key + same zone id).
  try {
    window.localStorage.setItem(MAIN_HALL_BOUNDARY_STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.warn(error);
    setStatus("Could not save lock (browser storage unavailable)");
    return;
  }
  downloadMainHallBoundaryLockJson(payload);
  afterRoomZonesMutated();
  setSelectedRoom(LOCKED_MAIN_HALL_FALLBACK_ZONE_ID, false);
  setStatus(
    "Living room locked into the blue box. Put the download in public/config/main-hall-boundary-lock.json for everyone. "
      + "If you want NO default blue boundary in the repo, keep that file deleted (lock will still work per-browser).",
  );
});

clearMainHallBoundaryBtn?.addEventListener("click", () => {
  try {
    window.localStorage.removeItem(MAIN_HALL_BOUNDARY_STORAGE_KEY);
  } catch (_) {
    /* ignore */
  }
  setStatus("Main hall lock removed from this browser. Reloading…");
  window.location.reload();
});

downloadViewerDefaultsBtn?.addEventListener("click", () => {
  const payload = buildViewerDefaultsPayloadFromSelection();
  if (!payload) {
    setStatus(
      "Save failed: pick a room under Room boundary (not Exterior), then try again. Or run saveViewerDefaults() from the console after selecting.",
    );
    return;
  }
  const saved = saveViewerDefaultsOverrideToLocalStorage(payload);
  downloadViewerDefaultsJson(payload);
  const idShort = String(payload.defaultDetectedRoomId).slice(0, 28);
  setStatus(
    saved
      ? `Saved defaults in this browser + started download (${idShort}…). Reload to apply from file; override already active for next load.`
      : `Download started (${idShort}…). Browser storage full or blocked — save the file to public/config/viewer-defaults.json manually.`,
  );
});

/**
 * One-click full snapshot. Re-saves every locked boundary + viewer defaults
 * from the CURRENT browser state (or current selection for viewer defaults),
 * and downloads each as a JSON file. Drop those into `public/config/` to
 * make them defaults on every machine.
 */
function saveAllSiteDefaults() {
  const downloads = [];
  const skipped = [];

  // Boundary locks already in localStorage — keep their saved min/max.
  const lockSpecs = [
    { key: MAIN_HALL_BOUNDARY_STORAGE_KEY, file: "main-hall-boundary-lock.json", label: "Main hall" },
    { key: TOILET_BOUNDARY_STORAGE_KEY, file: "bedroom-boundary-lock.json", label: "Bedroom1 (yellow)" },
    { key: TOILET_ROOM_BOUNDARY_STORAGE_KEY, file: "toilet-room-boundary-lock.json", label: "Toilet WC" },
    { key: KITCHEN_BOUNDARY_STORAGE_KEY, file: "kitchen-boundary-lock.json", label: "Kitchen" },
  ];
  for (const spec of lockSpecs) {
    let raw = null;
    try { raw = window.localStorage.getItem(spec.key); } catch { raw = null; }
    if (!raw) { skipped.push(`${spec.label} (no saved lock)`); continue; }
    try {
      const parsed = JSON.parse(raw);
      const blob = new Blob([JSON.stringify(parsed, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = spec.file; a.style.display = "none";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2500);
      downloads.push(spec.file);
    } catch {
      skipped.push(`${spec.label} (corrupt lock)`);
    }
  }

  // Viewer defaults from current selection (or override already in localStorage).
  let viewerPayload = buildViewerDefaultsPayloadFromSelection();
  if (!viewerPayload) {
    try {
      const ov = window.localStorage.getItem(VIEWER_DEFAULTS_OVERRIDE_STORAGE_KEY);
      if (ov) viewerPayload = JSON.parse(ov);
    } catch { /* ignore */ }
  }
  if (viewerPayload) {
    saveViewerDefaultsOverrideToLocalStorage(viewerPayload);
    downloadViewerDefaultsJson(viewerPayload);
    downloads.push("viewer-defaults.json");
  } else {
    skipped.push("viewer-defaults (select a room first)");
  }

  const okMsg = downloads.length
    ? `Saved + downloaded ${downloads.length} file(s): ${downloads.join(", ")}. Drop them into public/config/ so every reload uses these defaults.`
    : "Nothing to save — lock at least one boundary or pick a default room first.";
  const skipMsg = skipped.length ? ` Skipped: ${skipped.join("; ")}.` : "";
  setStatus(okMsg + skipMsg);
  return { downloads, skipped };
}

window.saveAllSiteDefaults = saveAllSiteDefaults;
saveAllSiteDefaultsBtn?.addEventListener("click", () => { saveAllSiteDefaults(); });

clearViewerDefaultsOverrideBtn?.addEventListener("click", () => {
  try {
    window.localStorage.removeItem(VIEWER_DEFAULTS_OVERRIDE_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  setStatus("Cleared saved viewer defaults for this browser. Reload to use only repo viewer-defaults.json.");
});

lockToiletBoundaryBtn?.addEventListener("click", () => {
  const zone = roomZones.find((z) => z.id === selectedRoomId);
  if (!zone) {
    setStatus(`Select ${LOCKED_TOILET_ZONE_ROOM_NAME} (yellow box) or another room, then Lock Level 1 Bedroom1 Boundary.`);
    return;
  }
  const payload = {
    __schema: "gmodel-toilet-boundary-lock-v1",
    savedAt: new Date().toISOString(),
    zoneId: zone.id,
    matchRoomNameIncludes: (zone.roomName || zone.name || "").slice(0, 120),
    min: { x: zone.bounds.min.x, y: zone.bounds.min.y, z: zone.bounds.min.z },
    max: { x: zone.bounds.max.x, y: zone.bounds.max.y, z: zone.bounds.max.z },
  };
  try {
    window.localStorage.setItem(TOILET_BOUNDARY_STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.warn(error);
    setStatus("Could not save bedroom boundary lock (browser storage unavailable)");
    return;
  }
  downloadToiletBoundaryLockJson(payload);
  afterRoomZonesMutated();
  setStatus(
    "Level 1 Bedroom1 boundary locked (yellow box). Save the downloaded JSON as public/config/bedroom-boundary-lock.json so everyone gets this default box.",
  );
});

clearToiletBoundaryBtn?.addEventListener("click", () => {
  try {
    window.localStorage.removeItem(TOILET_BOUNDARY_STORAGE_KEY);
  } catch (_) {
    /* ignore */
  }
  setStatus("Bedroom1 boundary lock removed from this browser. Reloading…");
  window.location.reload();
});

lockToiletRoomBoundaryBtn?.addEventListener("click", () => {
  const zone = roomZones.find((z) => z.id === selectedRoomId);
  if (!zone) {
    setStatus(`Stand in the WC / toilet room (or select its zone), then Lock Level 1 Toilet Boundary.`);
    return;
  }
  const payload = {
    __schema: "gmodel-toilet-room-boundary-lock-v1",
    savedAt: new Date().toISOString(),
    zoneId: zone.id,
    matchRoomNameIncludes: (zone.roomName || zone.name || "").slice(0, 120),
    min: { x: zone.bounds.min.x, y: zone.bounds.min.y, z: zone.bounds.min.z },
    max: { x: zone.bounds.max.x, y: zone.bounds.max.y, z: zone.bounds.max.z },
  };
  try {
    window.localStorage.setItem(TOILET_ROOM_BOUNDARY_STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.warn(error);
    setStatus("Could not save toilet boundary lock (browser storage unavailable)");
    return;
  }
  downloadToiletRoomBoundaryLockJson(payload);
  afterRoomZonesMutated();
  setStatus(
    "Toilet boundary locked (purple box). Save JSON as public/config/toilet-room-boundary-lock.json for shared defaults.",
  );
});

clearToiletRoomBoundaryBtn?.addEventListener("click", () => {
  try {
    window.localStorage.removeItem(TOILET_ROOM_BOUNDARY_STORAGE_KEY);
  } catch (_) {
    /* ignore */
  }
  setStatus("Toilet boundary lock removed from this browser. Reloading…");
  window.location.reload();
});

lockKitchenBoundaryBtn?.addEventListener("click", () => {
  const zone = roomZones.find((z) => z.id === selectedRoomId);
  if (!zone) {
    setStatus("Select the kitchen (or any room) under Room boundary, then Lock Level 1 Kitchen Boundary.");
    return;
  }
  const payload = {
    __schema: "gmodel-kitchen-boundary-lock-v1",
    savedAt: new Date().toISOString(),
    zoneId: LOCKED_KITCHEN_FALLBACK_ZONE_ID,
    copiedFromZoneId: zone.id,
    matchRoomNameIncludes: (zone.roomName || zone.name || "").slice(0, 120),
    min: { x: zone.bounds.min.x, y: zone.bounds.min.y, z: zone.bounds.min.z },
    max: { x: zone.bounds.max.x, y: zone.bounds.max.y, z: zone.bounds.max.z },
  };
  try {
    window.localStorage.setItem(KITCHEN_BOUNDARY_STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.warn(error);
    setStatus("Could not save kitchen boundary lock (browser storage unavailable)");
    return;
  }
  downloadKitchenBoundaryLockJson(payload);
  afterRoomZonesMutated();
  setStatus(
    "Kitchen boundary locked (green box). Save the downloaded JSON as public/config/kitchen-boundary-lock.json so every PC gets the same box.",
  );
});

clearKitchenBoundaryBtn?.addEventListener("click", () => {
  try {
    window.localStorage.removeItem(KITCHEN_BOUNDARY_STORAGE_KEY);
  } catch (_) {
    /* ignore */
  }
  setStatus("Kitchen boundary lock removed from this browser. Reloading…");
  window.location.reload();
});

pointPickModeBtn?.addEventListener("click", () => {
  setPointPickMode(!pointPickMode);
});

buildZoneFromPointsBtn?.addEventListener("click", () => {
  buildBoundaryZoneFromPickedPoints();
});

clearPickedPointsBtn?.addEventListener("click", () => {
  pickedBoundaryPoints.length = 0;
  clearPickedPointMarkers();
  setStatus("Picked points cleared");
});

hazardModeBtn?.addEventListener("click", () => {
  hazardMode = !hazardMode;
  refreshHazardModeUI();
  applyConstructionHazardModeSideEffects();
  saveWorkingSessionState();
  updateTrainingWorkflowUi();
  const zone = roomZones.find((entry) => entry.id === selectedRoomId);
  setStatus(hazardMode
    ? `Hazard mode ON${zone ? ` — ${zone.name}` : ""}${lockMainHallBoundaryBtn ? " (Generate Hazards / presets active)" : ""}`
    : (lockMainHallBoundaryBtn ? "Hazard mode OFF — cleared preset meshes" : "Hazard mode disabled"));
});

clearHazardsBtn?.addEventListener("click", () => {
  clearHazards();
  lastAutoPresetZoneId = null;
  lastAutoPresetKind = null;
  updateTrainingWorkflowUi();
  setStatus("Cleared all hazard blocks — on construction, preset restores only while Hazard mode is ON");
  void ensureAutoPresetHazardsForSelectedRoom();
});

generateHazardsBtn?.addEventListener("click", async () => {
  if (DISABLE_BUILTIN_HAZARDS) {
    clearHazards();
    lastAutoPresetZoneId = null;
    lastAutoPresetKind = null;
    setStatus("All built-in hazards are disabled/cleared. Add your new hazards now.");
    return;
  }
  // Auto-detect room if not already detected
  if (!selectedRoomId && roomZones.length === 0 && playerObject) {
    detectAndSelectBoundaryAtPlayer();
  }
  
  const zone = roomZones.find((entry) => entry.id === selectedRoomId);
  if (!zone) {
    setStatus("No room selected — select a room first, or try Detect Boundary @ Player, then Generate Hazards.");
    return;
  }
  if (lockMainHallBoundaryBtn && !hazardMode) {
    setStatus("Turn Hazard mode ON on this screen to generate or restore preset hazards.");
    return;
  }
  const kind = getHazardPresetKindForZone(zone);
  if (SINGLE_ROOM_HAZARD_KIND && kind !== SINGLE_ROOM_HAZARD_KIND) {
    clearHazards();
    lastAutoPresetZoneId = selectedRoomId;
    lastAutoPresetKind = kind;
    setStatus(`Only ${SINGLE_ROOM_HAZARD_LABEL} hazards are enabled on this page.`);
    return;
  }
  if (kind === "main-hall") generateMainHallHazardScene(zone);
  else if (kind === "toilet") await generateToiletHazardScene(zone);
  else if (kind === "bedroom") await generateBedroomHazardScene(zone);
  else if (kind === "kitchen") generateKitchenHazardScene(zone);
  else {
    clearHazards();
    lastAutoPresetZoneId = selectedRoomId;
    lastAutoPresetKind = kind;
    setStatus(`Could not classify "${zone.name}" into main hall, bedroom, toilet, or kitchen yet.`);
    return;
  }
  registerPresetHazardsForUiAfterGenerate(zone);
  const analysis = refreshLocalModelHazardFinding(zone, true);
  registerDetectedLogicalHazardsForZone(zone, analysis);
  showRoomHazardListForZone(zone);
  lastAutoPresetZoneId = selectedRoomId;
  lastAutoPresetKind = kind;
  updateTrainingWorkflowUi();
});

detectHazardsBtn?.addEventListener("click", () => {
  const zone = getSelectedRoomZone();
  if (SINGLE_ROOM_HAZARD_KIND && getHazardPresetKindForZone(zone) !== SINGLE_ROOM_HAZARD_KIND) {
    if (roomHazardPanelEl) roomHazardPanelEl.hidden = true;
    if (hazardPanelToggleBtn) hazardPanelToggleBtn.disabled = true;
    setStatus(`Hazard prompts are enabled only for the ${SINGLE_ROOM_HAZARD_LABEL} on this page.`);
    return;
  }
  if (zone) {
    const analysis = refreshLocalModelHazardFinding(zone, true);
    registerDetectedLogicalHazardsForZone(zone, analysis);
    showRoomHazardListForZone(zone);
    trackTrainingEventNow("hazards_detected", {
      zoneId: zone.id,
      zoneName: zone.name,
      detectedCount: Array.isArray(analysis?.hazards) ? analysis.hazards.length : 0,
    });
  } else if (isExteriorHazardUiActive()) {
    const total = registerExteriorSceneHazards();
    const summary = getRoomHazardSummary(EXTERIOR_HAZARD_ZONE_ID);
    trackTrainingEventNow("hazards_detected", {
      zoneId: EXTERIOR_HAZARD_ZONE_ID,
      zoneName: EXTERIOR_HAZARD_ZONE_NAME,
      detectedCount: total,
    });
    setStatus(
      total > 0
        ? `Exterior hazard finding: ${summary.totalCount} hazards listed for identify and control training.`
        : "Exterior hazard finding is not ready yet. Load the exterior scene first.",
    );
  }
  setHazardTagsVisible(true);
  if (detectHazardsBtn) detectHazardsBtn.disabled = true;
  updateTrainingWorkflowUi();
});

debugModeBtn?.addEventListener("click", () => {
  debugMode = !debugMode;
  debugModeBtn.textContent = debugMode ? "Debug: ON" : "Debug: OFF";
  debugModeBtn.classList.toggle("active", debugMode);
  syncToiletRebuildDebugVisibility(scene, debugMode);
  if (selectedRoomData && selectedRoomId) {
    const zone = roomZones.find((entry) => entry.id === selectedRoomId);
    if (zone) drawRoomDebugOverlay(zone);
  } else if (!debugMode && debugOverlayGroup) {
    scene.remove(debugOverlayGroup);
  }
});

realisticRenderBtn?.addEventListener("click", () => {
  const on = toggleRealisticRender();
  realisticRenderBtn.textContent = on ? "Realistic: ON" : "Realistic view";
  realisticRenderBtn.classList.toggle("active", on);
  realisticRenderBtn.setAttribute("aria-pressed", on ? "true" : "false");
  if (loadedModel && modelBounds) refreshRealisticRenderForModel(loadedModel, modelBounds);
});

collisionDebugBtn?.addEventListener("click", () => {
  collisionDebugMode = !collisionDebugMode;
  collisionDebugBtn.textContent = collisionDebugMode ? "Collision Debug: ON" : "Collision Debug: OFF";
  collisionDebugBtn.classList.toggle("active", collisionDebugMode);
  if (!collisionDebugMode) clearCollisionDebugVisuals();
  setStatus(collisionDebugMode ? "Collision debug enabled" : "Collision debug disabled");
});

document.addEventListener("keyup", (event) => {
  if (isTypingIntoInputTarget(event.target)) {
    return;
  }
  if (event.code in keys) {
    keys[event.code] = false;
    updateFollowCamera();
  }
});

startBasicModeBtn?.addEventListener("click", () => {
  if (MAIN_HALL_ONLY_MODE) {
    applyGameModeSelection("advanced");
    setStatus(`Basic/exterior training is disabled on this page. ${SINGLE_ROOM_HAZARD_LABEL} hazard mode only.`);
    return;
  }
  applyGameModeSelection("basic");
});

startAdvancedModeBtn?.addEventListener("click", () => {
  const launchingFromStartMenu = isStartMenuGameMode();
  if (MAIN_HALL_ONLY_MODE) {
    applyGameModeSelection("advanced", { bootstrapAdvanced: launchingFromStartMenu });
    return;
  }
  applyGameModeSelection("advanced", { bootstrapAdvanced: launchingFromStartMenu });
});

document.getElementById("basicPpeGuideBtn")?.addEventListener("click", () => {
  if (MAIN_HALL_ONLY_MODE) {
    setStatus(`PPE/basic training is disabled on this page. ${SINGLE_ROOM_HAZARD_LABEL} hazard mode only.`);
    return;
  }
  if (currentGameMode === "advanced") {
    void showBasicPpeGuide({
      startLabel: "Return to site ->",
      introFeedback: "Review worker PPE kits, then return to hazard training.",
    });
    return;
  }
  if (currentGameMode !== "basic") return;
  pendingPpeGuideAction = "basic";
  void showBasicPpeGuide({ startLabel: "Practice on 3D site ->" });
  setStatus("PPE poster open — click panel graphics to dress the worker.");
});

document.getElementById("basicBackToMenuBtn")?.addEventListener("click", () => {
  if (MAIN_HALL_ONLY_MODE) {
    setStatus(`PPE/basic training is disabled on this page. ${SINGLE_ROOM_HAZARD_LABEL} hazard mode only.`);
    return;
  }
  if (currentGameMode !== "basic") return;
  returnToStartMenu();
});

if (SKIP_START_OVERLAY && DEFAULT_GAME_MODE) {
  if (DEFAULT_GAME_MODE === "advanced" && !MAIN_HALL_ONLY_MODE) {
    applyGameModeSelection("advanced", { bootstrapAdvanced: isStartMenuGameMode() });
  } else {
    applyGameModeSelection(DEFAULT_GAME_MODE);
  }
} else if (MAIN_HALL_ONLY_MODE && IS_CONSTRUCTION_PAGE) {
  applyGameModeSelection("advanced");
} else {
  document.body.dataset.gameMode = "start";
  setStartGameOverlayVisible(true);
  if (window.__GMODEL_PENDING_START_MODE) {
    const pendingMode = window.__GMODEL_PENDING_START_MODE;
    window.__GMODEL_PENDING_START_MODE = null;
    applyGameModeSelection(pendingMode, {
      bootstrapAdvanced: pendingMode === "advanced" && isStartMenuGameMode(),
    });
  }
}

function updateFPS(delta) {
  if (useOrbit || !playerObject) return;
  if (hazardTrainingSceneActors.active) {
    updateFollowCamera();
    return;
  }
  if (isHazardBriefingModalBlocking() || isBasicPpeGuideVisible() || isVoicePpeGateOpen()) return;

  direction.set(
    Number(keys.KeyD) - Number(keys.KeyA),
    0,
    Number(keys.KeyW) - Number(keys.KeyS)
  );

  if (direction.lengthSq() > 0) direction.normalize();
  const isActivelyMoving = direction.lengthSq() > 0 || (freeMoveMode && (keys.KeyQ || keys.KeyE));

  const forward = lookDirection.clone().setY(0);
  if (forward.lengthSq() < 1e-6) forward.set(Math.sin(playerYaw), 0, Math.cos(playerYaw));
  forward.normalize();
  const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();

  const move = new THREE.Vector3();
  move.addScaledVector(forward, direction.z);
  move.addScaledVector(right, direction.x);
  if (move.lengthSq() > 0) move.normalize();

  velocity.x = move.x * moveSpeed;
  velocity.z = move.z * moveSpeed;
  const nextX = playerObject.position.x + velocity.x * delta;
  const nextZ = playerObject.position.z + velocity.z * delta;

  if (freeMoveMode) {
    // Noclip: bypass all collision + floor snap, allow vertical movement with Q/E.
    playerObject.position.x = nextX;
    playerObject.position.z = nextZ;
    const vertDir = Number(keys.KeyQ) - Number(keys.KeyE);
    if (vertDir !== 0) playerObject.position.y += vertDir * moveSpeed * delta;
  } else {
    if (isActivelyMoving) {
      applyPlayerHorizontalMove(nextX, nextZ);
      snapPlayerToGround();
      resolveHorizontalPenetration();
      snapPlayerToGround();
    } else {
      snapPlayerToGround();
    }
  }
  syncSelectedRoomToPlayerPosition(true);
  if (currentGameMode === "advanced" && !useOrbit && playerObject && isActivelyMoving) {
    const zone = getRoomZoneForHazardUi();
    if (zone?.id) {
      updateHazardProximityHighlights(playerObject.position, zone.id);
      const detected = updateProximityHazardDetection(playerObject.position, zone.id);
      if (detected > 0) syncGameplayHudThrottled(true);
    }
  }

  const desiredYaw = Math.atan2(forward.x, forward.z);
  const yawStep = THREE.MathUtils.clamp(delta * PLAYER_TURN_SMOOTH, 0, 1);
  if (!isRightMouseLooking) {
    let dy = desiredYaw - playerYaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    playerYaw += dy * yawStep;
  }
  playerObject.rotation.y = playerYaw + PLAYER_FORWARD_OFFSET;
  playerIsWalking = direction.lengthSq() > 0;
  playerWalkSpeedRatio = playerIsWalking
    ? THREE.MathUtils.clamp(Math.hypot(velocity.x, velocity.z) / moveSpeed, 0.35, 1.45)
    : 0;
  updateFollowCamera();
}

function updateAutoMove(delta) {
  if (!useOrbit || !autoMove) return;

  const target = orbitControls.target;
  const offset = camera.position.clone().sub(target);
  offset.applyAxisAngle(camera.up, autoOrbitSpeed * delta);
  camera.position.copy(target).add(offset);
  camera.lookAt(target);
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  onRealisticRendererResize(window.innerWidth, window.innerHeight);
}

window.addEventListener("resize", onResize);
loadSavedRoomTagTargets();
loadSavedWorkingSessionState();
setMode(false);
setManualTargetInputs(activeRoomTagId);
if (roomTagSelectEl) roomTagSelectEl.value = activeRoomTagId;
setPointPickMode(false);
window.addEventListener("beforeunload", saveWorkingSessionState);

/** Call from console if you cleared hazards but want to snap back to the bedroom hazard viewpoint. */
window.jumpToBedroomHazards = () => {
  const zone = roomZones.find((z) => z.id === selectedRoomId) || roomZones.find((z) => getHazardPresetKindForZone(z) === "bedroom");
  if (!zone) {
    setStatus("Select the bedroom / Bedroom1 locked zone under Room boundary first.");
    return;
  }
  teleportPlayerToBedroomHazardView(zone);
};

window.jumpToMainHallHazards = () => {
  const zone = roomZones.find((z) => z.id === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID)
    || roomZones.find((z) => getHazardPresetKindForZone(z) === "main-hall");
  if (!zone) {
    setStatus("Select the main hall locked boundary under Room boundary first.");
    return;
  }
  teleportPlayerToMainHallHazardView(zone);
  const mhTarget = roomTagManualTargets["level1-main-hall"];
  setStatus(
    mhTarget?.isSet && zone.id === LOCKED_MAIN_HALL_FALLBACK_ZONE_ID
      ? `Main hall — saved jump (${mhTarget.label}), facing hazard wall`
      : "Main hall — viewpoint snap (centre, facing hazard wall)",
  );
};

/** Same as Construction → Save defaults (browser + download). */
window.saveViewerDefaults = () => {
  const payload = buildViewerDefaultsPayloadFromSelection();
  if (!payload) {
    setStatus("saveViewerDefaults: select a room boundary first (not Exterior).");
    return null;
  }
  const ok = saveViewerDefaultsOverrideToLocalStorage(payload);
  downloadViewerDefaultsJson(payload);
  setStatus(
    ok
      ? "saveViewerDefaults: stored in browser + download started — reload to re-apply merged defaults."
      : "saveViewerDefaults: download started; browser storage blocked — keep the JSON file.",
  );
  return payload;
};

window.clearSavedViewerDefaults = () => {
  try {
    window.localStorage.removeItem(VIEWER_DEFAULTS_OVERRIDE_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  setStatus("clearSavedViewerDefaults: done — reload to drop browser override.");
};

window.getCurrentRoomModelFinding = () => {
  const zone = roomZones.find((entry) => entry.id === selectedRoomId) || null;
  if (!zone) return null;
  const analysis = refreshLocalModelHazardFinding(zone, true);
  return analysis;
};

window.clearToiletRoomRebuild = () => {
  clearToiletRoomRebuild(scene, hazards);
  lastAutoPresetZoneId = null;
  lastAutoPresetKind = null;
};
window.clearWrongToiletObjects = () => {
  const zone = resolveToiletZoneForTools();
  if (!zone) {
    setStatus("No locked boundary zone found. Load the model and public/config/bedroom-boundary-lock.json, or select the yellow Bedroom1 locked boundary.");
    return;
  }
  clearWrongToiletObjects(scene, hazards, zone.bounds, THREE);
  lastAutoPresetZoneId = null;
  lastAutoPresetKind = null;
  setStatus("Cleared toilet fixture groups and hazard meshes inside the locked yellow boundary.");
};
window.correctToiletFromReference = async () => {
  const zone = resolveToiletZoneForTools();
  if (!zone) {
    setStatus("No locked boundary zone found. Ensure public/config/bedroom-boundary-lock.json is loaded, then try again.");
    return;
  }
  clearWrongToiletObjects(scene, hazards, zone.bounds, THREE);
  await runToiletRoomRebuild(zone);
  if (window.__lastToiletPlacement) {
    downloadToiletPropsPlacementJson(window.__lastToiletPlacement);
    setStatus(
      "Toilet WC + basin corrected from saved boundary. Downloaded toilet-props-placement.json — copy to public/config/ to keep in repo.",
    );
  } else {
    setStatus("Toilet correction finished (placement JSON unavailable — check console for load errors).");
  }
};
window.rebuildToiletRoom = async () => {
  const zone = roomZones.find((z) => z.id === selectedRoomId);
  if (!zone) {
    setStatus("Select the yellow locked boundary or toilet room under Room boundary, then run again.");
    return;
  }
  await generateToiletHazardScene(zone);
};
window.toggleToiletHazardDebug = () => {
  const on = toggleToiletHazardDebug();
  syncToiletRebuildDebugVisibility(scene, debugMode);
  setStatus(`Toilet rebuild debug overlays (boundary + leak zone): ${on ? "ON" : "OFF"}`);
  return on;
};
window.toggleToiletDebug = () => {
  const on = toggleToiletDebug();
  syncToiletRebuildDebugVisibility(scene, debugMode);
  setStatus(`Toilet debug (boundary, wall normals, fixture boxes): ${on ? "ON" : "OFF"}`);
  return on;
};

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  orbitControls.update();
  if (!useOrbit && playerObject) {
    const orbitLook = orbitControls.target.clone().sub(camera.position);
    if (orbitLook.lengthSq() > 1e-6) {
      lookDirection.copy(orbitLook.setY(0).normalize());
    }
  }
  updateFPS(delta);
  updateAutoMove(delta);
  if (frontExteriorScene.built) updateFrontExteriorScene(delta);
  if (roomWorkerMixers.size > 0) {
    for (const mixer of roomWorkerMixers) mixer.update(delta);
  }
  if (roomHazardActorUpdaters.size > 0) {
    for (const updateActor of roomHazardActorUpdaters) updateActor(delta);
  }
  if (playerObject && playerMixer) updatePlayerLocomotion(delta);
  if (hazardTrainingSceneActors.active) updateHazardTrainingSceneAction(delta);
  updateHazardStepModelAnimations();
  updateISafeInstructor(delta);
  if (!liteDevelopedMode) {
    if (collisionDebugMode) updateCollisionDebugVisuals();
    else clearCollisionDebugVisuals();
    if (selectedBedroomHazard) refreshSelectedBedroomHazardHelper();
  }
  updateOrbitInfo();
  if (playerObject) {
    syncGameplayHudThrottled();
    updateToiletLeakProximity(playerObject, setStatus);
  }
  updateHazardBlinkEffects();
  renderer.render(scene, camera);
}

initSkyDome();

animate();

// ---------------------------------------------------------------------------
// Reference Recreate integration (Phase 4 of the hybrid hazard pipeline)
// ---------------------------------------------------------------------------

const RECREATE_GLOBAL = {
  panel: null,
  ghostLayer: null,
  hazardTypes: [],
  lastPushedRoomId: null,
  roomHazardAnalysisByZone: new Map(),
  loader: new GLTFLoader(),
  glbCache: new Map()
};

function gatherRecreateContext() {
  const zone = roomZones.find((entry) => entry.id === selectedRoomId);
  const roomPayload = selectedRoomData ? selectedRoomData : (zone ? exportSelectedRoomJSON(zone) : null);
  if (!roomPayload) return null;
  const roomMeta = roomPayload.selectedRoom || {};
  const roomId = roomMeta.roomId || selectedRoomId || activeRoomTagId || "exterior";
  const roomLabel = roomMeta.detectedRoomType || roomMeta.roomName || roomId;
  const cameraPose = {
    position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
    yaw: playerYaw,
    pitch: cameraPitch,
    fov_deg: camera.fov,
    aspect: camera.aspect,
    look_dir: { x: lookDirection.x, y: lookDirection.y, z: lookDirection.z }
  };
  return {
    roomId,
    zoneId: zone?.id || roomId,
    roomLabel,
    roomPayload,
    roomBounds: zone?.bounds || null,
    cameraPose,
    intrinsics: null
  };
}

function focusCameraOnPosition(position) {
  if (!position) return;
  if (!useOrbit) {
    const target = new THREE.Vector3(position.x, position.y + 0.5, position.z);
    orbitControls.target.copy(target);
    camera.lookAt(target);
  }
  setStatus(`Focused on proposal at (${position.x.toFixed(2)}, ${position.y.toFixed(2)}, ${position.z.toFixed(2)})`);
}

function focusCameraOnHazardEntry(entry) {
  if (!entry?.object) return;
  if (!useOrbit) setMode(true);
  entry.object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(entry.object);
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z, 0.8) * 1.35 + 1.1;
  camera.position.set(
    center.x - radius * 0.92,
    center.y + radius * 0.48,
    center.z + radius * 0.88,
  );
  orbitControls.target.copy(center);
  orbitControls.update();
  const label = entry.listLabel || entry.oshaRecord?.title || "hazard";
  setStatus(`3D view: ${label} — panel is on the right; hover or select a step to preview the action.`);
}

function colorFromHexString(hex, fallback = HAZARD_LINE_COLOR) {
  if (!hex || typeof hex !== "string") return fallback;
  const cleaned = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return fallback;
  return parseInt(cleaned, 16);
}

function spawnConfirmedPlaceholder(hazard) {
  const typeEntry = RECREATE_GLOBAL.hazardTypes.find((entry) => entry.id === hazard.hazard_type);
  const color = colorFromHexString(typeEntry?.color || "#ec4899");
  const geom = new THREE.BoxGeometry(HAZARD_BOX_SIZE.x, HAZARD_BOX_SIZE.y, HAZARD_BOX_SIZE.z);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: HAZARD_OPACITY, depthWrite: false });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(
    hazard.position.x,
    hazard.position.y + HAZARD_BOX_SIZE.y * 0.5,
    hazard.position.z
  );
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geom),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.28 })
  );
  mesh.add(edges);
  scene.add(mesh);
  hazards.push(mesh);
  return mesh;
}

async function spawnConfirmedHazardMesh(hazard) {
  if (!hazard.asset_path) {
    return spawnConfirmedPlaceholder(hazard);
  }
  const url = absoluteAssetUrl(hazard.asset_path);
  if (!url) return spawnConfirmedPlaceholder(hazard);
  let cached = RECREATE_GLOBAL.glbCache.get(url);
  if (!cached) {
    cached = new Promise((resolve, reject) => {
      RECREATE_GLOBAL.loader.load(
        url,
        (gltf) => {
          const root = gltf.scene || gltf.scenes?.[0];
          if (!root) reject(new Error("Empty GLB"));
          else resolve(root);
        },
        undefined,
        (error) => reject(error)
      );
    });
    RECREATE_GLOBAL.glbCache.set(url, cached);
  }
  try {
    const source = await cached;
    const root = source.clone(true);
    root.position.set(hazard.position.x, hazard.position.y, hazard.position.z);
    if (hazard.rotation) root.rotation.y = hazard.rotation.y || 0;
    scene.add(root);
    hazards.push(root);
    return root;
  } catch (error) {
    console.warn("Confirmed asset GLB failed, using placeholder:", error);
    return spawnConfirmedPlaceholder(hazard);
  }
}

const recreatePanelRoot = document.getElementById("recreatePanelRoot");
if (recreatePanelRoot) {
  RECREATE_GLOBAL.ghostLayer = new GhostMarkerLayer({ scene });
  RECREATE_GLOBAL.panel = new ProposalsPanel({
    root: recreatePanelRoot,
    callbacks: {
      gatherContext: gatherRecreateContext,
      onHazardTypes: (types) => {
        RECREATE_GLOBAL.hazardTypes = types;
        RECREATE_GLOBAL.ghostLayer?.setHazardTypes(types);
      },
      onProposalsUpdated: (proposals) => {
        if (!RECREATE_GLOBAL.ghostLayer) return;
        RECREATE_GLOBAL.ghostLayer.clear();
        for (const proposal of proposals) {
          RECREATE_GLOBAL.ghostLayer.upsert(proposal).catch((error) => {
            console.warn("Ghost upsert failed:", error);
          });
        }
      },
      onProposalConfirmed: async (hazard) => {
        RECREATE_GLOBAL.ghostLayer?.remove(hazard.proposal_id || hazard.proposalId || hazard.id);
        await spawnConfirmedHazardMesh(hazard);
      },
      onProposalRejected: (proposalId) => {
        RECREATE_GLOBAL.ghostLayer?.remove(proposalId);
      },
      onRoomHazardAnalysis: ({ zoneId, analysis, source, roomLabel }) => {
        if (!zoneId || !analysis?.summary) return;
        RECREATE_GLOBAL.roomHazardAnalysisByZone.set(zoneId, analysis);
        syncLiveRoomHazardBadge();
        const cats = Object.entries(analysis.summary.by_category || {})
          .map(([key, value]) => `${key}:${value}`)
          .join(", ");
        setStatus(
          `Room hazard analysis (${source}) for ${roomLabel || zoneId}: `
          + `${analysis.summary.total} grouped hazards`
          + `${cats ? ` — ${cats}` : ""}`,
        );
      },
      onFocus: (proposal) => focusCameraOnPosition(proposal.position)
    }
  });

  RECREATE_GLOBAL.panel.checkHealth();
  RECREATE_GLOBAL.panel.refreshHazardTypes();
}

async function pushSelectedRoomIfChanged() {
  if (!selectedRoomData) return;
  const roomMeta = selectedRoomData.selectedRoom || {};
  const roomId = roomMeta.roomId || selectedRoomId || activeRoomTagId || "exterior";
  if (!roomId) return;
  if (RECREATE_GLOBAL.lastPushedRoomId === roomId) return;
  try {
    await pushRoomPayload(roomId, selectedRoomData);
    RECREATE_GLOBAL.lastPushedRoomId = roomId;
    RECREATE_GLOBAL.panel?.loadExistingProposals(roomId);
    const existingHazards = await RECREATE_GLOBAL.panel?.loadExistingHazards(roomId);
    if (existingHazards && existingHazards.length > 0) {
      for (const hazard of existingHazards) await spawnConfirmedHazardMesh(hazard);
    }
  } catch (error) {
    console.warn("Backend room push skipped:", error);
  }
}

roomSelectEl?.addEventListener("change", () => {
  setTimeout(pushSelectedRoomIfChanged, 0);
});
detectBoundaryBtn?.addEventListener("click", () => {
  setTimeout(pushSelectedRoomIfChanged, 0);
});
buildZoneFromPointsBtn?.addEventListener("click", () => {
  setTimeout(pushSelectedRoomIfChanged, 0);
});

canvas.addEventListener(
  "click",
  (event) => {
    if (!RECREATE_GLOBAL.ghostLayer) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    const ghostRaycaster = new THREE.Raycaster();
    ghostRaycaster.setFromCamera(ndc, camera);
    const pick = RECREATE_GLOBAL.ghostLayer.pickFromRaycast(ghostRaycaster);
    if (pick) {
      event.stopPropagation();
      RECREATE_GLOBAL.panel?.confirm(pick.proposalId);
    }
  },
  true
);

refreshHazardModeUI();
applyConstructionHazardModeSideEffects();
