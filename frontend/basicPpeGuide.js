/**
 * Basic mode — interactive PPE poster (reference layout).
 * Six category panels with graphical items around a central worker; click to dress.
 */

import {
  fetchWorkerPpeTrainingConfig,
  formatPpeKey,
  formatWorkZone,
  helmetColorHex,
} from "./workerPpeTrainingConfig.js";

let overlayEl = null;
let onBackToMenu = () => {};
let onStartTraining = () => {};
let visible = false;
let configCache = null;
let selectedWorkerId = "";
let lockedWorkerId = "";
let startTrainingLabel = "Practice on 3D site ->";
/** @type {Set<string>} */
let selectedPpe = new Set();
let hintIndex = 0;
let kitChecked = false;

/** Product-photo spritesheet (4×3 catalog grid). */
const PPE_PHOTO_SHEET = "./assets/ppe-catalog-spritesheet.png";

/** Product photos — one real image per helmet colour. */
const HELMET_PHOTOS = {
  white: "./assets/helmet-white.png",
  blue: "./assets/helmet-blue.png",
  red: "./assets/helmet-red.png",
  yellow: "./assets/helmet-yellow.png",
};

const HELMET_PHOTO_VARIANTS = new Set(Object.keys(HELMET_PHOTOS));

const WORKER_BASE_PHOTO = "./assets/ppe-worker-base.png";

/** Work-glove product photos (electrician GLOVES panel). */
const GLOVE_PHOTOS = {
  "insulated_gloves__nitrile": "./assets/glove-nitrile.png",
  "heat_resistant_gloves__welder": "./assets/glove-welder.png",
  "gloves__leather": "./assets/glove-leather.png",
  "gloves__split": "./assets/glove-split.png",
};

/** Eye protection illustrations (electrician EYE PROTECTION panel). */
const EYE_PHOTOS = {
  "goggles__tinted": "./assets/eye-goggles-tinted.png",
  "goggles__clear": "./assets/eye-goggles-clear.png",
  "safety_glasses__clear": "./assets/eye-glasses-clear.png",
  "face_shield__arc": "./assets/eye-face-shield.png",
};

/** Hi-vis vest photos (electrician CLOTHING panel). */
const CLOTHING_PHOTOS = {
  "high_visibility_vest__yellow": "./assets/vest-yellow.png",
  "high_visibility_vest__orange": "./assets/vest-orange.png",
  "high_visibility_vest__blue": "./assets/vest-blue.png",
  "high_visibility_vest__black": "./assets/vest-black.png",
};

/** Footwear photos (electrician FOOTWEAR panel). */
const FOOTWEAR_PHOTOS = {
  "safety_boots__black": "./assets/boots-black-rubber.png",
  "safety_boots__green": "./assets/boots-green.png",
  "safety_boots__brown": "./assets/boots-brown.png",
  "safety_boots__yellow": "./assets/boots-yellow.png",
};

function findSelectedPhotoUrl(photoMap) {
  for (const [id, url] of Object.entries(photoMap)) {
    if (selectedPpe.has(id)) return url;
  }
  return null;
}

function findSelectedHelmetUrl() {
  for (const sid of selectedPpe) {
    if (!sid.startsWith("hard_hat__")) continue;
    const variant = sid.slice("hard_hat__".length);
    if (HELMET_PHOTOS[variant]) return HELMET_PHOTOS[variant];
  }
  return null;
}

function figureLayer(slot, url, alt) {
  if (!url) return "";
  return `<img class="ppe-poster-figure__layer ppe-poster-figure__layer--${slot}" src="${url}" alt="${escapeHtml(alt)}" />`;
}

function isWorkerKitReady(worker) {
  return (
    !getMissingItems(worker).length &&
    !getWrongItems(worker).length &&
    !getHelmetColorMismatch(worker)
  );
}

/** Layered worker — base silhouette + PPE photos on matching body regions. */
function buildDressedPosterFigure(worker) {
  const label = escapeHtml(worker?.name || "Worker");
  const ready = isWorkerKitReady(worker);
  const helmetUrl = findSelectedHelmetUrl();
  const eyeUrl = findSelectedPhotoUrl(EYE_PHOTOS);
  const vestUrl = findSelectedPhotoUrl(CLOTHING_PHOTOS);
  const gloveUrl = findSelectedPhotoUrl(GLOVE_PHOTOS);
  const bootUrl = findSelectedPhotoUrl(FOOTWEAR_PHOTOS);

  return `
    <div class="ppe-poster-figure-stage${ready ? " is-site-ready" : ""}" aria-label="${label} with selected PPE">
      <img class="ppe-poster-figure-base" src="${WORKER_BASE_PHOTO}" alt="" />
      ${figureLayer("vest", vestUrl, "High-visibility vest")}
      ${figureLayer("boots", bootUrl, "Safety boots")}
      ${figureLayer("glove-left", gloveUrl, "Work gloves")}
      ${figureLayer("glove-right", gloveUrl, "Work gloves")}
      ${figureLayer("eyes", eyeUrl, "Eye protection")}
      ${figureLayer("helmet", helmetUrl, "Hard hat")}
      ${ready ? '<span class="ppe-poster-figure__ready-badge">Ready for site</span>' : ""}
    </div>
  `;
}

/**
 * Maps item key + variant → CSS modifier for background crop.
 * Grid: 4 columns × 3 rows on the catalog image.
 */
const PPE_PHOTO_SPRITE = {
  "safety_glasses__tinted": "glasses-tinted",
  "safety_glasses__clear": "goggles-clear",
  "goggles__clear": "goggles-clear",
  "goggles__goggle": "goggles-clear",
  "ear_protection__muffs": "ear-muffs",
  "ear_plugs__plugs": "ear-muffs",
  "coverall__blue": "coverall-blue",
  "coverall__arc": "coverall-blue",
  "rain_gear__yellow": "poncho-yellow",
  "high_visibility_vest__vest": "vest-orange",
  "high_visibility_vest__orange": "vest-orange",
  "welding_apron__apron": "shirt-orange",
  "hard_hat__orange": "hard-hat",
  "hard_hat__yellow": "hard-hat",
  "hair_net__net": "hard-hat",
  "gloves__leather": "gloves-work",
  "gloves__fabric": "gloves-work",
  "gloves__anti_static": "gloves-work",
  "insulated_gloves__rubber": "gloves-rubber",
  "heat_resistant_gloves__heat": "gloves-work",
  "safety_boots__black": "boots-black",
  "safety_boots__blue": "boots-black",
  "safety_boots__yellow": "boots-black",
  "safety_boots__brown": "boots-black",
};


/** Poster categories — keys must match worker-ppe-training.json where possible. */
const PPE_CATEGORIES = [
  {
    id: "eye-ear",
    side: "left",
    title: "EYE AND EAR",
    color: "#c62828",
    anchor: "eyes",
    items: [
      { key: "safety_glasses", variant: "tinted" },
      { key: "goggles", variant: "clear" },
      { key: "ear_protection", variant: "muffs" },
      { key: "ear_plugs", variant: "plugs" },
    ],
  },
  {
    id: "respiratory",
    side: "left",
    title: "RESPIRATORY",
    color: "#f9a825",
    anchor: "mouth",
    items: [
      { key: "dust_mask", variant: "dust" },
      { key: "mask", variant: "half" },
      { key: "respirator", variant: "full" },
      { key: "surgical_mask", variant: "surgical" },
    ],
  },
  {
    id: "clothing",
    side: "left",
    title: "CLOTHING",
    color: "#7b1fa2",
    anchor: "body",
    items: [
      { key: "coverall", variant: "blue" },
      { key: "rain_gear", variant: "yellow" },
      { key: "high_visibility_vest", variant: "vest" },
      { key: "welding_apron", variant: "apron" },
    ],
  },
  {
    id: "head-face",
    side: "right",
    title: "HEAD AND FACE",
    color: "#2e7d32",
    anchor: "head",
    items: [
      { key: "hard_hat", variant: "orange" },
      { key: "hair_net", variant: "net" },
      { key: "goggles", variant: "goggle" },
      { key: "welding_helmet", variant: "weld" },
    ],
  },
  {
    id: "gloves",
    side: "right",
    title: "GLOVES",
    color: "#1565c0",
    anchor: "hands",
    items: [
      { key: "gloves", variant: "leather" },
      { key: "insulated_gloves", variant: "rubber" },
      { key: "heat_resistant_gloves", variant: "heat" },
      { key: "gloves", variant: "fabric" },
    ],
  },
  {
    id: "footwear",
    side: "right",
    title: "FOOTWEAR",
    color: "#ef6c00",
    anchor: "feet",
    items: [
      { key: "safety_boots", variant: "black" },
      { key: "safety_boots", variant: "blue" },
      { key: "safety_boots", variant: "yellow" },
      { key: "safety_boots", variant: "brown" },
    ],
  },
];

/** Per-trade panel overrides — electrician gets all 6 panels with 4 items each. */
function getCategoriesForWorker(worker) {
  if (worker?.id !== "electrician") {
    return PPE_CATEGORIES;
  }

  return PPE_CATEGORIES.map((cat) => {
    // HEAD AND FACE → four hard hat colours used on site
    if (cat.id === "head-face") {
      return {
        ...cat,
        id: "helmet",
        title: "HELMET",
        anchor: "head",
        items: [
          { key: "hard_hat", variant: "white" },
          { key: "hard_hat", variant: "blue" },
          { key: "hard_hat", variant: "red" },
          { key: "hard_hat", variant: "yellow" },
        ],
      };
    }
    // EYE AND EAR → glasses, tinted, impact goggles, arc face shield
    if (cat.id === "eye-ear") {
      return {
        ...cat,
        title: "EYE PROTECTION",
        anchor: "eyes",
        items: [
          { key: "goggles", variant: "tinted" },
          { key: "goggles", variant: "clear" },
          { key: "safety_glasses", variant: "clear" },
          { key: "face_shield", variant: "arc" },
        ],
      };
    }
    // RESPIRATORY → shown but not highlighted (not in requiredPPE for electrician)
    if (cat.id === "respiratory") {
      return cat;
    }
    // CLOTHING → four hi-vis vest colours
    if (cat.id === "clothing") {
      return {
        ...cat,
        items: [
          { key: "high_visibility_vest", variant: "yellow" },
          { key: "high_visibility_vest", variant: "orange" },
          { key: "high_visibility_vest", variant: "blue" },
          { key: "high_visibility_vest", variant: "black" },
        ],
      };
    }
    // GLOVES → four glove types from site training chart
    if (cat.id === "gloves") {
      return {
        ...cat,
        items: [
          { key: "insulated_gloves", variant: "nitrile" },
          { key: "heat_resistant_gloves", variant: "welder" },
          { key: "gloves", variant: "leather" },
          { key: "gloves", variant: "split" },
        ],
      };
    }
    // FOOTWEAR → four boot types
    if (cat.id === "footwear") {
      return {
        ...cat,
        items: [
          { key: "safety_boots", variant: "black" },
          { key: "safety_boots", variant: "green" },
          { key: "safety_boots", variant: "brown" },
          { key: "safety_boots", variant: "yellow" },
        ],
      };
    }
    return cat;
  });
}

const BODY_ANCHORS = {
  head: { x: 50, y: 10 },
  eyes: { x: 50, y: 15 },
  ears: { x: 34, y: 16 },
  mouth: { x: 50, y: 19 },
  body: { x: 50, y: 40 },
  hands: { x: 50, y: 44 },
  feet: { x: 50, y: 92 },
};

/** Keys used only on poster; map to required-kit keys for check. */
const PPE_KEY_ALIASES = {
  ear_plugs: "ear_protection",
  mask: "dust_mask",
  surgical_mask: "dust_mask",
  respirator: "dust_mask",
  rain_gear: "coverall",
  hair_net: "hard_hat",
  face_shield: "safety_glasses",
  goggles: "safety_glasses",
};

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function kitKey(key) {
  return PPE_KEY_ALIASES[key] || key;
}

function selectId(item) {
  return item.variant ? `${item.key}__${item.variant}` : item.key;
}

function ppeKeyFromSelectId(id) {
  return String(id).split("__")[0];
}

function isSelected(selectIdValue) {
  return selectedPpe.has(selectIdValue);
}

function hasKitKeyOnWorker(key) {
  return Array.from(selectedPpe).some((sid) => {
    const k = ppeKeyFromSelectId(sid);
    return kitKey(k) === key || k === key;
  });
}

function togglePpeSelect(item, worker) {
  const sid = selectId(item);
  const categories = getCategoriesForWorker(worker);
  const cat = categories.find((c) => c.items?.some((it) => selectId(it) === sid));
  if (cat && selectedPpe.has(sid)) {
    selectedPpe.delete(sid);
    return;
  }
  if (cat) {
    for (const it of cat.items) {
      const other = selectId(it);
      if (other === sid) continue;
      if (kitKey(it.key) === kitKey(item.key)) selectedPpe.delete(other);
    }
  }
  selectedPpe.add(sid);
}

function getSelectedWorker(config) {
  const workers = config?.workers || [];
  return workers.find((w) => w.id === selectedWorkerId) || workers[0] || null;
}

function getMissingItems(worker) {
  return (worker?.requiredPPE || []).filter((k) => !hasKitKeyOnWorker(k));
}

function getWrongItems(worker) {
  const required = new Set(worker?.requiredPPE || []);
  return Array.from(selectedPpe)
    .map(ppeKeyFromSelectId)
    .filter((k) => {
      const mapped = kitKey(k);
      return !required.has(mapped) && !required.has(k);
    });
}

function getHelmetColorMismatch(worker) {
  const color = String(worker?.helmetColor || "").toLowerCase();
  if (!color || !(worker?.requiredPPE || []).includes("hard_hat")) return null;
  if (!hasKitKeyOnWorker("hard_hat")) return null;
  if (selectedPpe.has(`hard_hat__${color}`)) return null;
  return color;
}

function formatPosterItemLabel(item, worker) {
  if (worker?.id !== "electrician") return formatPpeKey(item.key);
  if (item.key === "hard_hat") {
    if (item.variant === "white") return "White helmet";
    if (item.variant === "blue") return "Blue helmet";
    if (item.variant === "red") return "Red helmet";
    if (item.variant === "yellow") return "Yellow helmet";
  }
  if (item.key === "safety_glasses" && item.variant === "clear") return "Safety glasses";
  if (item.key === "goggles") {
    if (item.variant === "tinted") return "Tinted goggles";
    if (item.variant === "clear") return "Safety goggles";
  }
  if (item.key === "face_shield") return "Face shield";
  if (item.key === "high_visibility_vest") {
    if (item.variant === "yellow") return "Hi-vis vest (lime)";
    if (item.variant === "orange") return "Hi-vis vest (orange)";
    if (item.variant === "blue") return "Hi-vis vest (blue)";
    if (item.variant === "black") return "Hi-vis vest (black)";
  }
  if (item.key === "insulated_gloves" && item.variant === "nitrile") return "Nitrile glove";
  if (item.key === "heat_resistant_gloves" && item.variant === "welder") return "Welder's glove";
  if (item.key === "gloves") {
    if (item.variant === "leather") return "All leather glove";
    if (item.variant === "split") return "Split leather/cotton glove";
  }
  if (item.key === "safety_boots") {
    if (item.variant === "black") return "Rubber boots";
    if (item.variant === "green") return "Safety work boots";
    if (item.variant === "brown") return "Deck boots";
    if (item.variant === "yellow") return "Wellington boots";
  }
  return formatPpeKey(item.key);
}

function buildHintText(worker) {
  const missing = getMissingItems(worker);
  if (!missing.length) return "All required items selected — tap Check kit.";
  const key = missing[hintIndex % missing.length];
  hintIndex += 1;
  if (key === "hard_hat") {
    return worker.id === "electrician"
      ? "Select the red helmet from the Helmet panel."
      : `Select a ${worker.helmetColor} hard hat (Head & Face panel).`;
  }
  return `Still needed: ${formatPpeKey(key)} — find it on the poster panels.`;
}

function photoSpriteSlug(key, variant) {
  const id = variant ? `${key}__${variant}` : key;
  return PPE_PHOTO_SPRITE[id] || PPE_PHOTO_SPRITE[key] || null;
}

function buildHelmetPhotoIcon(variant) {
  const url = HELMET_PHOTOS[variant];
  if (!url) return "";
  return `<span class="ppe-poster-photo ppe-poster-photo--helmet-photo" style="background-image:url('${url}')" role="img" aria-hidden="true"></span>`;
}

function buildGlovePhotoIcon(key, variant) {
  const id = variant ? `${key}__${variant}` : key;
  const url = GLOVE_PHOTOS[id];
  if (!url) return "";
  return `<span class="ppe-poster-photo ppe-poster-photo--glove-photo" style="background-image:url('${url}')" role="img" aria-hidden="true"></span>`;
}

function buildEyePhotoIcon(key, variant) {
  const id = variant ? `${key}__${variant}` : key;
  const url = EYE_PHOTOS[id];
  if (!url) return "";
  return `<span class="ppe-poster-photo ppe-poster-photo--eye-photo" style="background-image:url('${url}')" role="img" aria-hidden="true"></span>`;
}

function buildClothingPhotoIcon(key, variant) {
  const id = variant ? `${key}__${variant}` : key;
  const url = CLOTHING_PHOTOS[id];
  if (!url) return "";
  return `<span class="ppe-poster-photo ppe-poster-photo--clothing-photo" style="background-image:url('${url}')" role="img" aria-hidden="true"></span>`;
}

function buildFootwearPhotoIcon(key, variant) {
  const id = variant ? `${key}__${variant}` : key;
  const url = FOOTWEAR_PHOTOS[id];
  if (!url) return "";
  return `<span class="ppe-poster-photo ppe-poster-photo--footwear-photo" style="background-image:url('${url}')" role="img" aria-hidden="true"></span>`;
}

/**
 * Detailed SVG icons for PPE items that have no photo sprite.
 * Keyed by "key__variant" then "key" as fallback.
 * Each SVG uses a 64×52 viewBox matching the photo tile proportions.
 */
const PPE_SVG_DETAIL = {
  // N95 flat-fold dust mask — white body, metal nose clip, ear loops, pleat lines
  "dust_mask": `<svg viewBox="0 0 64 52" xmlns="http://www.w3.org/2000/svg" class="ppe-poster-item__svg"><defs><linearGradient id="dmg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f5f5f5"/><stop offset="100%" stop-color="#dcdcdc"/></linearGradient></defs><path d="M7 15 Q7 7 32 7 Q57 7 57 15 L57 37 Q57 45 32 45 Q7 45 7 37 Z" fill="url(#dmg)" stroke="#c0c0c0" stroke-width="1.2"/><rect x="19" y="9" width="26" height="3.5" rx="1.8" fill="#b0b0b0" stroke="#909090" stroke-width="0.7"/><line x1="9" y1="22" x2="55" y2="22" stroke="#c8c8c8" stroke-width="1.1"/><line x1="9" y1="30" x2="55" y2="30" stroke="#c8c8c8" stroke-width="1.1"/><path d="M7 23 Q1 23 1 17 Q1 11 7 11" fill="none" stroke="#c0c0c0" stroke-width="2.4" stroke-linecap="round"/><path d="M7 31 Q1 31 1 37 Q1 43 7 43" fill="none" stroke="#c0c0c0" stroke-width="2.4" stroke-linecap="round"/><path d="M57 23 Q63 23 63 17 Q63 11 57 11" fill="none" stroke="#c0c0c0" stroke-width="2.4" stroke-linecap="round"/><path d="M57 31 Q63 31 63 37 Q63 43 57 43" fill="none" stroke="#c0c0c0" stroke-width="2.4" stroke-linecap="round"/><text x="32" y="38" font-size="6.5" text-anchor="middle" fill="#999" font-family="Arial,sans-serif" font-weight="bold">N95</text></svg>`,

  // Surgical / disposable mask — blue pleated body, white top fold, ear loops
  "surgical_mask": `<svg viewBox="0 0 64 52" xmlns="http://www.w3.org/2000/svg" class="ppe-poster-item__svg"><rect x="9" y="13" width="46" height="5" rx="0" fill="#e0f2fe" stroke="#7dd3fc" stroke-width="1"/><path d="M9 18 L55 18 L55 39 Q55 45 32 45 Q9 45 9 39 Z" fill="#38bdf8" stroke="#0ea5e9" stroke-width="1"/><line x1="9" y1="24" x2="55" y2="24" stroke="#7dd3fc" stroke-width="1.1"/><line x1="9" y1="30" x2="55" y2="30" stroke="#7dd3fc" stroke-width="1.1"/><line x1="9" y1="36" x2="55" y2="36" stroke="#7dd3fc" stroke-width="1.1"/><path d="M9 20 Q2 20 2 14 Q2 9 9 10" fill="none" stroke="#bae6fd" stroke-width="2.2" stroke-linecap="round"/><path d="M55 20 Q62 20 62 14 Q62 9 55 10" fill="none" stroke="#bae6fd" stroke-width="2.2" stroke-linecap="round"/></svg>`,

  // Half-face respirator — moulded rubber body, dual round filter cartridges, exhalation valve
  "mask": `<svg viewBox="0 0 64 52" xmlns="http://www.w3.org/2000/svg" class="ppe-poster-item__svg"><defs><linearGradient id="hfg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3f3f3f"/><stop offset="100%" stop-color="#1a1a1a"/></linearGradient></defs><path d="M13 19 Q13 9 32 8 Q51 9 51 19 L51 37 Q51 45 32 45 Q13 45 13 37 Z" fill="url(#hfg)" stroke="#111" stroke-width="1.1"/><circle cx="20" cy="33" r="7" fill="#2a2a2a" stroke="#111" stroke-width="1"/><circle cx="20" cy="33" r="5" fill="#404040" stroke="#333" stroke-width="0.7"/><circle cx="20" cy="33" r="2.5" fill="#585858"/><circle cx="44" cy="33" r="7" fill="#2a2a2a" stroke="#111" stroke-width="1"/><circle cx="44" cy="33" r="5" fill="#404040" stroke="#333" stroke-width="0.7"/><circle cx="44" cy="33" r="2.5" fill="#585858"/><circle cx="32" cy="40" r="3.5" fill="#505050" stroke="#333" stroke-width="0.7"/><circle cx="32" cy="40" r="1.8" fill="#686868"/><path d="M7 24 Q3 21 3 17 L13 18" fill="none" stroke="#555" stroke-width="2" stroke-linecap="round"/><path d="M57 24 Q61 21 61 17 L51 18" fill="none" stroke="#555" stroke-width="2" stroke-linecap="round"/><line x1="13" y1="20" x2="51" y2="20" stroke="#4a4a4a" stroke-width="0.9"/></svg>`,

  // Full-face respirator — large tinted visor, dual side filters, head harness
  "respirator": `<svg viewBox="0 0 64 52" xmlns="http://www.w3.org/2000/svg" class="ppe-poster-item__svg"><defs><linearGradient id="ffg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#252525"/><stop offset="100%" stop-color="#0f0f0f"/></linearGradient></defs><path d="M7 15 Q7 4 32 4 Q57 4 57 15 L57 41 Q57 49 32 49 Q7 49 7 41 Z" fill="url(#ffg)" stroke="#000" stroke-width="1.2"/><rect x="13" y="9" width="38" height="22" rx="7" fill="#0c2340" stroke="#091a2e" stroke-width="1"/><rect x="15" y="11" width="34" height="18" rx="6" fill="#1a4a80" opacity="0.9"/><path d="M17 13 Q32 9 47 13" fill="none" stroke="#5b9bd5" stroke-width="1" opacity="0.5"/><circle cx="19" cy="39" r="5.5" fill="#2a2a2a" stroke="#111" stroke-width="1"/><circle cx="19" cy="39" r="3.5" fill="#444"/><circle cx="19" cy="39" r="1.8" fill="#5a5a5a"/><circle cx="45" cy="39" r="5.5" fill="#2a2a2a" stroke="#111" stroke-width="1"/><circle cx="45" cy="39" r="3.5" fill="#444"/><circle cx="45" cy="39" r="1.8" fill="#5a5a5a"/><path d="M7 18 Q2 18 2 12" fill="none" stroke="#444" stroke-width="2.2" stroke-linecap="round"/><path d="M57 18 Q62 18 62 12" fill="none" stroke="#444" stroke-width="2.2" stroke-linecap="round"/></svg>`,

  // Welding helmet — dark shell, wide brim, amber auto-darkening lens window, flip hinge
  "welding_helmet": `<svg viewBox="0 0 64 52" xmlns="http://www.w3.org/2000/svg" class="ppe-poster-item__svg"><defs><linearGradient id="whg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e2937"/><stop offset="100%" stop-color="#0d1117"/></linearGradient></defs><path d="M5 22 Q5 4 32 4 Q59 4 59 22 L60 40 Q60 50 32 50 Q4 50 4 40 Z" fill="url(#whg)" stroke="#0d1117" stroke-width="1.3"/><path d="M5 22 Q4 14 6 11 Q32 5 58 11 Q60 14 59 22" fill="#2d3748" stroke="#1a202c" stroke-width="0.9"/><path d="M3 30 Q2 22 4 18 L5 30 Z" fill="#374151"/><path d="M61 30 Q62 22 60 18 L59 30 Z" fill="#374151"/><rect x="15" y="27" width="34" height="15" rx="3.5" fill="#1c1007" stroke="#111" stroke-width="1.1"/><rect x="17" y="29" width="30" height="11" rx="2.5" fill="#5c3a00" opacity="0.8"/><rect x="17" y="29" width="30" height="4" rx="2" fill="#7a4f00" opacity="0.5"/><rect x="15" y="25" width="34" height="4.5" rx="1.5" fill="#3d4a5c" stroke="#2d3748" stroke-width="0.7"/><circle cx="32" cy="6" r="2" fill="#2d3748" stroke="#1a202c" stroke-width="0.5"/></svg>`,

  // Arc flash face shield — clear polycarbonate visor, amber-rated trim, pivot arms
  "face_shield": `<svg viewBox="0 0 64 52" xmlns="http://www.w3.org/2000/svg" class="ppe-poster-item__svg"><defs><linearGradient id="fsv" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#dff3ff" stop-opacity="0.92"/><stop offset="100%" stop-color="#a8d8f0" stop-opacity="0.85"/></linearGradient></defs><path d="M15 7 Q32 3 49 7 L49 12 Q32 8 15 12 Z" fill="#b45309" stroke="#78350f" stroke-width="0.8"/><circle cx="14" cy="12" r="3" fill="#78350f" stroke="#451a03" stroke-width="0.7"/><circle cx="50" cy="12" r="3" fill="#78350f" stroke="#451a03" stroke-width="0.7"/><rect x="9" y="12" width="46" height="35" rx="3.5" fill="url(#fsv)" stroke="#7dd3fc" stroke-width="1.3"/><rect x="11" y="12" width="42" height="5" rx="2" fill="#fef3c7" opacity="0.6"/><path d="M13 17 Q28 13 42 15" fill="none" stroke="#fff" stroke-width="2" opacity="0.7" stroke-linecap="round"/><path d="M13 22 Q22 20 32 21" fill="none" stroke="#fff" stroke-width="1.1" opacity="0.4" stroke-linecap="round"/><text x="32" y="39" font-size="5.5" text-anchor="middle" fill="#0369a1" font-family="Arial,sans-serif" font-weight="bold" opacity="0.8">ARC RATED</text></svg>`,
};

/** Catalog photo sprite, helmet product photo, or detailed SVG icon. */
function buildMiniIcon(key, variant, accent, worker) {
  if (key === "hard_hat" && worker?.id === "electrician" && HELMET_PHOTO_VARIANTS.has(variant)) {
    const helmetIcon = buildHelmetPhotoIcon(variant);
    if (helmetIcon) return helmetIcon;
  }

  if (worker?.id === "electrician") {
    const eyeIcon = buildEyePhotoIcon(key, variant);
    if (eyeIcon) return eyeIcon;
    const clothingIcon = buildClothingPhotoIcon(key, variant);
    if (clothingIcon) return clothingIcon;
    const footwearIcon = buildFootwearPhotoIcon(key, variant);
    if (footwearIcon) return footwearIcon;
    const gloveIcon = buildGlovePhotoIcon(key, variant);
    if (gloveIcon) return gloveIcon;
  }

  const slug = photoSpriteSlug(key, variant);
  if (slug) {
    return `<span class="ppe-poster-photo ppe-poster-photo--${slug}" style="background-image:url('${PPE_PHOTO_SHEET}')" role="img" aria-hidden="true"></span>`;
  }

  const svgKey = variant ? `${key}__${variant}` : key;
  const detailSvg = PPE_SVG_DETAIL[svgKey] || PPE_SVG_DETAIL[key];
  if (detailSvg) return detailSvg;

  return `<svg viewBox="0 0 64 52" class="ppe-poster-item__svg"><rect x="12" y="12" width="40" height="30" rx="6" fill="${accent || "#64748b"}" stroke="#0f172a" stroke-width="1.5"/></svg>`;
}

function buildCategoryPanel(cat, worker) {
  if (cat.optional && (!cat.items || cat.items.length === 0)) {
    return `
      <article class="ppe-poster-cat ppe-poster-cat--${cat.side} ppe-poster-cat--na" data-cat="${cat.id}" style="--cat-color:${cat.color}">
        <header class="ppe-poster-cat__head">
          <h3 class="ppe-poster-cat__title">${cat.title}</h3>
        </header>
        <p class="ppe-poster-cat__na">Not required for electrician work</p>
      </article>
    `;
  }

  const cells = cat.items
    .map((item) => {
      const sid = selectId(item);
      const selected = isSelected(sid);
      const needed =
        item.key === "hard_hat" && worker?.helmetColor
          ? item.variant === worker.helmetColor &&
            ((worker?.requiredPPE || []).includes("hard_hat") || (worker?.requiredPPE || []).includes(kitKey(item.key)))
          : (worker?.requiredPPE || []).includes(kitKey(item.key)) || (worker?.requiredPPE || []).includes(item.key);
      const accent = item.key === "hard_hat" ? helmetColorHex(worker?.helmetColor) : cat.color;

      // Post-check colouring: correct = selected + required, wrong = selected + not required
      let stateClass = selected ? " is-selected" : "";
      if (kitChecked && selected) {
        stateClass = needed ? " is-correct" : " is-wrong";
      }

      return `
        <button
          type="button"
          class="ppe-poster-item${stateClass}${needed ? " is-needed" : ""}"
          data-ppe-select-id="${escapeHtml(sid)}"
          data-ppe-key="${escapeHtml(item.key)}"
          title="${escapeHtml(formatPpeKey(item.key))}"
        >
          ${buildMiniIcon(item.key, item.variant, accent, worker)}
          <span class="ppe-poster-item__label">${escapeHtml(formatPosterItemLabel(item, worker))}</span>
        </button>
      `;
    })
    .join("");

  return `
    <article class="ppe-poster-cat ppe-poster-cat--${cat.side}" data-cat="${cat.id}" style="--cat-color:${cat.color}">
      <header class="ppe-poster-cat__head">
        <span class="ppe-poster-cat__icon" aria-hidden="true"></span>
        <h3 class="ppe-poster-cat__title">${cat.title}</h3>
      </header>
      <div class="ppe-poster-cat__grid${cat.id === "helmet" ? " ppe-poster-cat__grid--helmet-only" : ""}">${cells}</div>
    </article>
  `;
}

function buildConnectorLines(categories = PPE_CATEGORIES) {
  const lines = [];
  for (const cat of categories) {
    if (!cat.items?.length) continue;
    const hasSelection = cat.items.some((it) => isSelected(selectId(it)));
    if (!hasSelection) continue;
    const anchor = BODY_ANCHORS[cat.anchor] || BODY_ANCHORS.body;
    const fromX = cat.side === "left" ? 8 : 92;
    const fromY =
      cat.id === "eye-ear" || cat.id === "helmet" || cat.id === "head-face"
        ? 18
        : cat.id === "respiratory" || cat.id === "gloves"
          ? 50
          : 82;
    const midX = cat.side === "left" ? fromX + (anchor.x - fromX) * 0.55 : fromX - (fromX - anchor.x) * 0.55;
    lines.push(
      `<path d="M ${fromX} ${fromY} Q ${midX} ${(fromY + anchor.y) / 2} ${anchor.x} ${anchor.y}" fill="none" stroke="${cat.color}" stroke-width="1.2" class="ppe-poster-line"/>`,
    );
  }
  return lines.join("");
}

function buildSilhouette(worker) {
  const isElectrician = worker?.id === "electrician";

  if (isElectrician) {
    return buildDressedPosterFigure(worker);
  }

  const helmetOn = hasKitKeyOnWorker("hard_hat");
  const helmetFill = helmetOn
    ? isElectrician && selectedPpe.has("hard_hat__white")
      ? "#f8fafc"
      : isElectrician && selectedPpe.has("hard_hat__blue")
        ? helmetColorHex("blue")
        : isElectrician && selectedPpe.has("hard_hat__yellow")
          ? helmetColorHex("yellow")
          : isElectrician && selectedPpe.has("hard_hat__red")
            ? helmetColorHex("red")
            : helmetColorHex(worker?.helmetColor)
    : "#475569";
  const vestOn =
    hasKitKeyOnWorker("high_visibility_vest") || hasKitKeyOnWorker("coverall") || hasKitKeyOnWorker("welding_apron");
  const vestFill = hasKitKeyOnWorker("high_visibility_vest")
    ? "#facc15"
    : hasKitKeyOnWorker("coverall")
      ? "#2563eb"
      : "#1e40af";
  const bootsOn = hasKitKeyOnWorker("safety_boots");
  const hasGlasses = hasKitKeyOnWorker("safety_glasses") || hasKitKeyOnWorker("goggles");
  const hasMask = hasKitKeyOnWorker("dust_mask");
  const hasWeldHelmet = hasKitKeyOnWorker("welding_helmet");
  const hasGloves =
    hasKitKeyOnWorker("gloves") || hasKitKeyOnWorker("insulated_gloves") || hasKitKeyOnWorker("heat_resistant_gloves");
  const hasEars = hasKitKeyOnWorker("ear_protection");

  return `
    <svg class="ppe-poster-figure" viewBox="0 0 100 100" aria-label="${escapeHtml(worker?.name || "Worker")} with selected PPE">
      ${!isElectrician ? '<ellipse cx="50" cy="14" rx="11" ry="12" fill="#1f2937"/>' : ""}
      ${helmetOn ? `<path d="M36 14 Q38 4 50 3 Q62 4 64 14 L64 17 L36 17 Z" fill="${helmetFill}" stroke="#0f172a" stroke-width="0.8"/><rect x="35" y="16" width="30" height="3" rx="1" fill="#334155"/>` : ""}
      ${isElectrician && !helmetOn ? '<path d="M44 18 L56 18 L54 22 L46 22 Z" fill="#94a3b8"/>' : ""}
      ${!isElectrician && hasWeldHelmet ? '<path d="M38 8 L62 8 L64 22 L36 22 Z" fill="#1f2937" opacity="0.9"/>' : ""}
      ${hasGlasses ? '<rect x="42" y="11" width="16" height="4" rx="2" fill="#bae6fd" stroke="#0f172a" stroke-width="0.5"/>' : ""}
      ${hasMask ? '<rect x="43" y="15" width="14" height="8" rx="3" fill="#e2e8f0" stroke="#0f172a" stroke-width="0.5"/>' : ""}
      ${hasEars ? '<rect x="33" y="12" width="5" height="10" rx="2" fill="#1e3a8a"/><rect x="62" y="12" width="5" height="10" rx="2" fill="#1e3a8a"/>' : ""}
      <path d="M38 28 L62 28 L58 52 L42 52 Z" fill="${vestOn ? vestFill : "#334155"}" stroke="#0f172a" stroke-width="0.8"/>
      <path d="M38 30 L50 52 L62 30" fill="none" stroke="#fefce8" stroke-width="1.2" opacity="0.6"/>
      <path d="M38 30 L28 48 L32 52 L40 38 Z" fill="#334155"/>
      <path d="M62 30 L72 48 L68 52 L60 38 Z" fill="#334155"/>
      <circle cx="30" cy="50" r="4" fill="${hasGloves ? (isElectrician ? "#facc15" : "#2563eb") : "#334155"}"/>
      <circle cx="70" cy="50" r="4" fill="${hasGloves ? (isElectrician ? "#facc15" : "#2563eb") : "#334155"}"/>
      <path d="M42 52 L38 78 L46 78 L48 58 Z" fill="#1e293b"/>
      <path d="M58 52 L62 78 L54 78 L52 58 Z" fill="#1e293b"/>
      <rect x="36" y="76" width="12" height="6" rx="2" fill="${bootsOn ? "#111827" : "#64748b"}"/>
      <rect x="52" y="76" width="12" height="6" rx="2" fill="${bootsOn ? "#111827" : "#64748b"}"/>
    </svg>
  `;
}

function buildWorkerStrip(workers, activeId) {
  const availableWorkers = lockedWorkerId
    ? workers.filter((worker) => worker.id === lockedWorkerId)
    : workers;
  return availableWorkers
    .map((w) => {
      const active = w.id === activeId ? " is-active" : "";
      return `
        <button type="button" class="ppe-poster-worker${active}" data-worker-id="${escapeHtml(w.id)}">
          <span class="ppe-poster-worker__hat" style="background:${helmetColorHex(w.helmetColor)}"></span>
          ${escapeHtml(w.name)}
        </button>
      `;
    })
    .join("");
}

function renderPoster(config, feedback = "") {
  const workers = config?.workers || [];
  if (!selectedWorkerId && workers[0]) selectedWorkerId = workers[0].id;
  const worker = getSelectedWorker(config);
  if (!worker) return;

  const root = overlayEl?.querySelector("#basicPpeGameRoot");
  if (!root) return;

  const required = worker.requiredPPE || [];
  const done = required.filter((k) => hasKitKeyOnWorker(k)).length;
  const categories = getCategoriesForWorker(worker);
  const leftCats = categories.filter((c) => c.side === "left");
  const rightCats = categories.filter((c) => c.side === "right");

  root.innerHTML = `
    <div class="ppe-poster">
      <header class="ppe-poster__banner">
        <span class="ppe-poster__rivet" aria-hidden="true"></span>
        <h2 class="ppe-poster__banner-title">Required Personal Protective Equipment</h2>
        <span class="ppe-poster__rivet ppe-poster__rivet--right" aria-hidden="true"></span>
      </header>

      <div class="ppe-poster__subbar">
        <p class="ppe-poster__worker-label">Dress worker for site:</p>
        <div class="ppe-poster__worker-strip">${buildWorkerStrip(workers, worker.id)}</div>
        <span class="ppe-poster__score">${done}/${required.length}</span>
      </div>

      <div class="ppe-poster__board">
        <div class="ppe-poster__col ppe-poster__col--left">
          ${leftCats.map((c) => buildCategoryPanel(c, worker)).join("")}
        </div>
        <div class="ppe-poster__center">
          <svg class="ppe-poster__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            ${buildConnectorLines(categories)}
          </svg>
          <div class="ppe-poster__figure-wrap">
            ${buildSilhouette(worker)}
            <p class="ppe-poster__figure-name">${escapeHtml(worker.name)}</p>
            <p class="ppe-poster__figure-zone">${escapeHtml(formatWorkZone(worker.workZone))}</p>
          </div>
        </div>
        <div class="ppe-poster__col ppe-poster__col--right">
          ${rightCats.map((c) => buildCategoryPanel(c, worker)).join("")}
        </div>
      </div>

      <p class="ppe-poster__hint">Click graphical PPE items on the panels — selected gear appears on the worker. Lines show which body area each category protects.</p>
      <p class="ppe-poster__feedback" id="basicPpeFeedback">${escapeHtml(feedback || "Select items from the six panels to build the kit.")}</p>
      <div class="ppe-poster__actions">
        <button type="button" id="basicPpeHintBtn" class="ppe-poster__btn ppe-poster__btn--hint">Help hint</button>
        <button type="button" id="basicPpeCheckBtn" class="ppe-poster__btn ppe-poster__btn--check">Check kit — ready for site?</button>
      </div>
      <footer class="ppe-poster__banner ppe-poster__banner--footer">
        <span class="ppe-poster__rivet" aria-hidden="true"></span>
        <p class="ppe-poster__banner-title">On the job safety begins with you!</p>
        <span class="ppe-poster__rivet ppe-poster__rivet--right" aria-hidden="true"></span>
      </footer>
    </div>
  `;

  bindPosterEvents(config);
}

function bindPosterEvents(config) {
  overlayEl?.querySelectorAll(".ppe-poster-worker").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedWorkerId = btn.dataset.workerId || "";
      selectedPpe = new Set();
      hintIndex = 0;
      kitChecked = false;
      renderPoster(config, `Now dress the ${getSelectedWorker(config)?.name || "worker"} — tap items on the poster panels.`);
    });
  });

  overlayEl?.querySelectorAll(".ppe-poster-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.ppeKey;
      const sid = btn.dataset.ppeSelectId;
      if (!key || !sid) return;
      const categories = getCategoriesForWorker(getSelectedWorker(config));
      const cat = categories.find((c) => c.items?.some((it) => selectId(it) === sid));
      const item = cat?.items.find((it) => selectId(it) === sid);
      if (!item) return;
      const wasOn = isSelected(sid);
      kitChecked = false;
      togglePpeSelect(item, getSelectedWorker(config));
      renderPoster(config, `${formatPpeKey(key)} ${wasOn ? "removed from worker" : "applied to worker"}.`);
    });
  });

  overlayEl?.querySelector("#basicPpeHintBtn")?.addEventListener("click", () => {
    renderPoster(config, buildHintText(getSelectedWorker(config)));
  });

  overlayEl?.querySelector("#basicPpeCheckBtn")?.addEventListener("click", () => {
    const worker = getSelectedWorker(config);
    const missing = getMissingItems(worker);
    const wrong = getWrongItems(worker);
    const helmetMismatch = getHelmetColorMismatch(worker);
    kitChecked = true;
    if (helmetMismatch) {
      renderPoster(config, `Wrong helmet colour — select the ${helmetMismatch} helmet.`);
      return;
    }
    if (!missing.length && !wrong.length) {
      renderPoster(config, `${worker.name} is dressed correctly — cleared for ${formatWorkZone(worker.workZone)}.`);
      return;
    }
    if (missing.length) {
      renderPoster(config, `Still missing: ${missing.map(formatPpeKey).join(", ")}.`);
      return;
    }
    renderPoster(config, `Remove extra item: ${wrong.map(formatPpeKey).join(", ")}.`);
  });
}

async function ensureConfig() {
  if (!configCache) configCache = await fetchWorkerPpeTrainingConfig();
  return configCache;
}

function setStartTrainingButtonLabel(label) {
  startTrainingLabel = typeof label === "string" && label.trim() ? label.trim() : "Practice on 3D site ->";
  const button = document.getElementById("basicPpeStartTrainingBtn");
  if (button) button.textContent = startTrainingLabel;
}

function resetPosterState() {
  selectedPpe = new Set();
  hintIndex = 0;
  kitChecked = false;
}

function setFocusedWorker(workerId, { lockSelection = false, resetSelection = true } = {}) {
  if (typeof workerId === "string" && workerId.trim()) {
    selectedWorkerId = workerId.trim();
  }
  lockedWorkerId = lockSelection ? selectedWorkerId : "";
  if (resetSelection) resetPosterState();
}

function buildStartBlockedFeedback(worker) {
  const missing = getMissingItems(worker);
  const wrong = getWrongItems(worker);
  const helmetMismatch = getHelmetColorMismatch(worker);
  if (helmetMismatch) {
    return `Wrong helmet colour - select the ${helmetMismatch} helmet before entering the site.`;
  }
  if (missing.length) {
    return `Training is locked. Still missing: ${missing.map(formatPpeKey).join(", ")}.`;
  }
  if (wrong.length) {
    return `Training is locked. Remove extra item: ${wrong.map(formatPpeKey).join(", ")}.`;
  }
  return "Complete the correct PPE kit before continuing.";
}

function buildStartPayload(worker) {
  return {
    workerId: worker?.id || "",
    workerName: worker?.name || "Worker",
    workZone: worker?.workZone || "",
    requiredPPE: Array.isArray(worker?.requiredPPE) ? [...worker.requiredPPE] : [],
    workerProfile: worker || null,
  };
}

function buildShellMarkup() {
  return `
    <div class="basic-ppe-guide" role="document" aria-label="Interactive PPE poster">
      <div class="basic-ppe-guide__toolbar basic-ppe-guide__toolbar--inset">
        <button type="button" id="basicPpeBackToMenuBtn" class="basic-ppe-guide__btn basic-ppe-guide__btn--menu">← Back to Menu</button>
        <button type="button" id="basicPpeStartTrainingBtn" class="basic-ppe-guide__btn basic-ppe-guide__btn--start">Practice on 3D site →</button>
      </div>
      <div id="basicPpeGameRoot" class="ppe-poster-root">
        <p class="basic-ppe-guide__loading">Loading PPE poster…</p>
      </div>
    </div>
  `;
}

async function renderRoster() {
  const root = overlayEl?.querySelector("#basicPpeGameRoot");
  if (!root) return;
  root.innerHTML = `<p class="basic-ppe-guide__loading">Loading PPE poster…</p>`;
  try {
    const config = await ensureConfig();
    if (!config.workers?.length) {
      root.innerHTML = `<p class="basic-ppe-guide__error">No workers in config.</p>`;
      return;
    }
    if (!selectedWorkerId) selectedWorkerId = config.workers[0].id;
    renderPoster(config, "Pick a worker above, then click PPE graphics on the six panels to dress them.");
  } catch (err) {
    root.innerHTML = `<p class="basic-ppe-guide__error">${escapeHtml(err?.message || "Load failed")}</p>`;
  }
}

function bindEvents() {
  document.getElementById("basicPpeBackToMenuBtn")?.addEventListener("click", () => {
    hideBasicPpeGuide();
    onBackToMenu();
  });
  document.getElementById("basicPpeStartTrainingBtn")?.addEventListener("click", () => {
    const worker = getSelectedWorker(configCache);
    if (!worker || !isWorkerKitReady(worker)) {
      kitChecked = true;
      renderPoster(configCache, buildStartBlockedFeedback(worker));
      return;
    }
    hideBasicPpeGuide();
    onStartTraining(buildStartPayload(worker));
  });
  document.addEventListener("keydown", (ev) => {
    if (!visible || ev.code !== "Escape") return;
    ev.preventDefault();
    hideBasicPpeGuide();
    onBackToMenu();
  });
}

export function initBasicPpeGuide(opts = {}) {
  overlayEl = document.getElementById("basicPpeGuideOverlay");
  if (!overlayEl) {
    console.warn("basicPpeGuide: #basicPpeGuideOverlay missing");
    return;
  }
  onBackToMenu = typeof opts.onBackToMenu === "function" ? opts.onBackToMenu : onBackToMenu;
  onStartTraining = typeof opts.onStartTraining === "function" ? opts.onStartTraining : onStartTraining;
  if (!overlayEl.dataset.built) {
    overlayEl.innerHTML = buildShellMarkup();
    overlayEl.dataset.built = "1";
    bindEvents();
  }
  setStartTrainingButtonLabel(startTrainingLabel);
}

export async function showBasicPpeGuide(options = {}) {
  if (!overlayEl) overlayEl = document.getElementById("basicPpeGuideOverlay");
  if (!overlayEl) return;
  const {
    workerId = "",
    lockWorkerSelection = false,
    resetSelection = !workerId,
    startLabel = "Practice on 3D site ->",
    introFeedback = "",
  } = options || {};
  if (workerId) {
    setFocusedWorker(workerId, {
      lockSelection: lockWorkerSelection,
      resetSelection,
    });
  } else {
    lockedWorkerId = "";
    if (resetSelection) resetPosterState();
  }
  setStartTrainingButtonLabel(startLabel);
  overlayEl.hidden = false;
  overlayEl.setAttribute("aria-hidden", "false");
  visible = true;
  await renderRoster();
  if (introFeedback && configCache) {
    renderPoster(configCache, introFeedback);
  }
}

export function hideBasicPpeGuide() {
  if (!overlayEl) return;
  overlayEl.hidden = true;
  overlayEl.setAttribute("aria-hidden", "true");
  visible = false;
  lockedWorkerId = "";
}

export function isBasicPpeGuideVisible() {
  return visible;
}
