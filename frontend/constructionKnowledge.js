/** Offline construction Q&A — broad building / civil / site coverage. */

export const CONSTRUCTION_DEFINITIONS = {
  wall:
    "A wall is a vertical building element that divides or encloses spaces and may carry structural load from slabs or roofs to the foundation. Walls can be load-bearing or partition, built from brick, block, concrete, or framed studs with finishes. On site, check plumb, line, level, bond pattern, joint thickness, and curing for masonry.",
  beam:
    "A beam is a horizontal structural member that carries load across a span to columns or walls. Beams may be concrete, steel, or timber. Follow the drawing for size, reinforcement, supports, and curing.",
  column:
    "A column is a vertical structural member that transfers load from beams or slabs down to the foundation. Check plumb, reinforcement cover, formwork, compaction, and approved formwork removal time.",
  foundation:
    "A foundation spreads building loads safely into the ground. Common types include footings, raft slabs, and piles. Check excavation depth, bearing capacity, reinforcement, waterproofing, and curing before backfill.",
  footing:
    "A footing is the bottom part of a foundation that spreads column or wall load into the soil. Check depth, width, reinforcement, level, and compaction against the structural drawing.",
  slab:
    "A slab is a horizontal structural element, usually reinforced concrete, forming floors or roofs. Check thickness, reinforcement, level, compaction, joints, and curing.",
  roof:
    "A roof protects the building from weather and may be flat or sloped. Check structure, waterproofing, drainage, fall, insulation, and safe access during installation.",
  floor:
    "A floor is the walking surface of a level in a building. It may be structural slab plus finish such as tile, stone, or screed. Check level, moisture, substrate preparation, and curing before finishes.",
  concrete:
    "Concrete is a mix of cement, fine aggregate, coarse aggregate, and water that hardens into a strong building material. Place quickly after mixing, compact well, protect from rapid drying, and cure for strength gain.",
  mortar:
    "Mortar binds bricks or blocks in masonry. A common site mix is one part cement to five or six parts sand. Keep it workable, fill joints fully, and cure masonry after laying.",
  plaster:
    "Plaster is a finish coat applied to walls or ceilings for a smooth surface. Prepare a clean damp base, apply evenly, level, trowel finish, and cure lightly.",
  brick:
    "A brick is a fired clay or concrete masonry unit used to build walls. Wet lightly before laying, keep mortar joints even, and check line, level, and bond pattern.",
  block:
    "Concrete blocks are hollow or solid units for fast masonry walls. Stack with full mortar joints, check alignment, provide lintels over openings, and cure the wall.",
  lintel:
    "A lintel is a short beam over a wall opening that carries load above doors or windows. Check size, bearing length, level, and support before loading.",
  rebar:
    "Rebar is steel reinforcement inside concrete to resist tension and cracking. Follow bar size, spacing, lap length, cover blocks, and clean placement before pouring.",
  formwork:
    "Formwork is temporary moulding for cast-in-place concrete. It must be tight, supported, oiled if required, and left in place until concrete gains specified strength.",
  scaffold:
    "Scaffolding is temporary access at height. Inspect ties, guardrails, toe boards, decking, base plates, and load limits before each shift.",
  ppe:
    "PPE is personal protective equipment such as helmet, safety shoes, gloves, and eye protection. It supports safety but does not replace controlling hazards at source.",
  curing:
    "Curing keeps cement work moist so it gains strength and avoids cracking. Start after initial set and keep damp, often for at least seven days unless the spec says otherwise.",
  excavation:
    "Excavation removes soil for foundations, trenches, or utilities. Locate services first, shore or slope sides, keep spoil back from edges, and provide safe access.",
  waterproofing:
    "Waterproofing stops water ingress through slabs, walls, or roofs. Clean the base, repair defects, apply primer and membrane coats evenly, and protect the finished layer.",
  tiling:
    "Tiling fixes ceramic or stone units to floors or walls with adhesive. Prepare a flat dry base, use spacers for joints, and grout only after adhesive has set.",
  painting:
    "Painting protects and finishes surfaces. Prepare by cleaning, filling defects, priming, then apply specified coats with correct drying time between layers.",
  plumbing:
    "Plumbing installs water supply, drainage, and fixtures. Follow slope for drains, pressure-test pipes, insulate where needed, and coordinate with structure before closing walls.",
  electrical:
    "Electrical work installs power, lighting, and conduits. De-energize before work, follow codes, use correct cable size, earthing, and inspection before energizing.",
  hvac:
    "HVAC handles heating, ventilation, and air conditioning. Coordinate duct routes with structure, insulate ducts, support equipment safely, and test airflow after installation.",
  crane:
    "A crane lifts heavy materials on site. Use a trained operator, check ground support, load chart, rigging, exclusion zone, and wind limits before each lift.",
  ladder:
    "A ladder gives temporary access at height. Set on stable footing, maintain three-point contact, extend past the landing, and do not overreach.",
  window:
    "A window is a wall opening with glazed units for light and ventilation. Check frame level, fixing, sealant, flashing, and water drainage details.",
  door:
    "A door provides access through a wall. Check frame plumb and level, hinges, clear opening, fire rating if required, and hardware operation.",
  bim:
    "BIM is building information modeling — digital 3D models with data for design, coordination, quantities, and construction planning.",
  osha:
    "OSHA sets workplace safety rules. On construction sites, focus on fall protection, electrical safety, trench protection, PPE, and hazard communication.",
};

const CONSTRUCTION_TOPIC_RE =
  /\b(wall|building|construction|site|concrete|cement|plaster|brick|block|mortar|beam|column|slab|roof|floor|foundation|footing|lintel|rebar|steel|formwork|scaffold|ladder|crane|excavat|trench|ppe|safety|hazard|osha|waterproof|tile|paint|plumb|electr|hvac|duct|wir|mason|structur|civil|finishing|shuttering|curing|ratio|mix|mortar|grout|facade|cladding|insulation|demolit|renovat|repair|inspect|quality|workmanship|drawing|specification|method statement|barricade|housekeeping|hot work|welding|grinder|conduit|panel|distribution|formwork|shoring|backfill|compaction|aggregate|sand|gypsum|pop|false ceiling|drywall|stud|framing|window|door|stair|lift|elevator|basement|terrace|balcony|parapet|chajja|column|raft|pile|bore|grouting|epoxy|adhesive|sealant|primer|coating|render|putty|skim|leveling|screed|paver|asphalt|road|highway|bridge|tunnel|dam|retaining|earthwork|survey|layout|setting out|line level|plumb bob|total station|jcb|loader|batching|readymix|rmc|admixture|shrinkage|honeycomb|spalling|crack|deflection|load bearing|partition|shear|moment|reinforcement|lap length|cover block|chair|spacer|tie wire|shuttering oil|deshuttering|pre cast|precast|post tension|prestress|form work|tie rod|waler|soldier|plywood|mivan|aluminium formwork|tunnel form|slip form|jump form|tower crane|mobile crane|hoist|material hoist|manlift|bosun chair|harness|lanyard|anchor|lifeline|guardrail|toe board|net|fall arrest|work at height|confined space|lockout|tagout|permit|hot permit|fire watch|scaffold tag|competent person|toolbox talk|induction|method|precaution|ratio|proportion|grade|m20|m25|m30|nominal mix|design mix|slump|workability|compaction factor|cube test|core test|rebound hammer|ultrasonic|ndt|itp|checklist|snag|punch list|handover|commissioning)\b/i;

const TOPIC_ALIASES = [
  ["brickwork", "brick"],
  ["masonry", "brick"],
  ["blockwork", "block"],
  ["rc", "concrete"],
  ["rcc", "concrete"],
  ["cement concrete", "concrete"],
  ["personal protective equipment", "ppe"],
  ["scaffolding", "scaffold"],
  ["reinforcement", "rebar"],
  ["footings", "footing"],
  ["columns", "column"],
  ["beams", "beam"],
  ["walls", "wall"],
  ["slabs", "slab"],
  ["roofs", "roof"],
  ["doors", "door"],
  ["windows", "window"],
  ["tiles", "tiling"],
  ["paintwork", "painting"],
];

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isConstructionRelatedQuestion(command) {
  const lower = normalizeText(command);
  if (!lower) return false;
  if (CONSTRUCTION_TOPIC_RE.test(lower)) return true;
  if (extractDefinitionTerm(command)) return true;
  if (/^(how|what|why|when|which|explain|define|tell me|describe)\b/.test(lower)) {
    return CONSTRUCTION_TOPIC_RE.test(lower);
  }
  return false;
}

export function extractDefinitionTerm(command) {
  const lower = normalizeText(command);
  const patterns = [
    /^what is (?:a |an |the )?([a-z][a-z0-9\s-]{1,48})$/,
    /^what are ([a-z][a-z0-9\s-]{1,48})$/,
    /^define (?:a |an |the )?([a-z][a-z0-9\s-]{1,48})$/,
    /^explain (?:a |an |the )?([a-z][a-z0-9\s-]{1,48})$/,
    /^tell me about (?:a |an |the )?([a-z][a-z0-9\s-]{1,48})$/,
    /^describe (?:a |an |the )?([a-z][a-z0-9\s-]{1,48})$/,
    /\bwhat is (?:a |an |the )?([a-z][a-z0-9\s-]{1,48})/,
    /\bwhat are ([a-z][a-z0-9\s-]{1,48})/,
  ];
  for (const pattern of patterns) {
    const match = lower.match(pattern);
    if (match?.[1]) return match[1].trim().replace(/\s+/g, " ");
  }
  return null;
}

function resolveDefinitionKey(term) {
  if (!term) return null;
  let key = term.trim().toLowerCase();
  for (const [alias, target] of TOPIC_ALIASES) {
    if (key === alias || key.includes(alias)) key = target;
  }
  if (CONSTRUCTION_DEFINITIONS[key]) return key;
  if (key.endsWith("s") && CONSTRUCTION_DEFINITIONS[key.slice(0, -1)]) return key.slice(0, -1);
  for (const name of Object.keys(CONSTRUCTION_DEFINITIONS)) {
    if (key === name || key.includes(name) || name.includes(key)) return name;
  }
  return null;
}

export function lookupConstructionDefinition(term) {
  const key = resolveDefinitionKey(term);
  return key ? CONSTRUCTION_DEFINITIONS[key] : null;
}

export function formatDefinitionAnswer(term, body) {
  const label = String(term || "topic")
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  const text = String(body || "").trim();
  if (!text) return `Summary: ${label} — ask for steps, ratio, or safety precautions for more detail.`;
  if (/^summary:/i.test(text)) return text;
  const parts = text.split(". ").filter(Boolean);
  const lead = parts[0] ? `${parts[0]}.` : text;
  const rest = parts.slice(1).join(" ");
  return `Summary: ${label} — ${lead}${rest ? ` ${rest}` : ""}`.trim();
}

function pickMainTopic(lower) {
  for (const key of Object.keys(CONSTRUCTION_DEFINITIONS)) {
    if (lower.includes(key)) return key;
  }
  for (const [alias, target] of TOPIC_ALIASES) {
    if (lower.includes(alias)) return target;
  }
  const words = lower.split(" ").filter((w) => w.length > 3);
  return words.find((w) => CONSTRUCTION_DEFINITIONS[w]) || words[0] || "construction work";
}

function titleCase(term) {
  return String(term || "topic")
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function buildDefinitionAnswer(command) {
  const lower = normalizeText(command);
  const term = extractDefinitionTerm(command);
  if (term) {
    const known = lookupConstructionDefinition(term);
    if (known) return formatDefinitionAnswer(term, known);
  }
  for (const key of Object.keys(CONSTRUCTION_DEFINITIONS)) {
    if (lower.includes(key) && /\b(what|define|explain|mean|tell|describe)\b/.test(lower)) {
      return formatDefinitionAnswer(key, CONSTRUCTION_DEFINITIONS[key]);
    }
  }
  return null;
}

export function buildUniversalConstructionAnswer(command) {
  const lower = normalizeText(command);
  if (!lower) return null;

  const definition = buildDefinitionAnswer(command);
  if (definition) return definition;

  if (!isConstructionRelatedQuestion(command)) return null;

  const term = extractDefinitionTerm(command) || pickMainTopic(lower);
  const label = titleCase(term);

  if (/\b(ratio|mix|proportion|grade|m20|m25|m30)\b/.test(lower)) {
    return (
      `Summary: Mix design depends on the element and project specification. ` +
      `Common nominal guides: concrete about 1 cement : 2 sand : 4 aggregate, brick mortar 1 : 5 to 1 : 6, plaster 1 : 4 to 1 : 6. ` +
      `For ${label}, always confirm the approved mix design, measure materials by gauge box or batching plant, and never add extra water on site without approval.`
    );
  }

  if (/\b(precaution|safety|risk|hazard|danger|ppe|osha|protect)\b/.test(lower)) {
    return (
      `Summary: For safe ${label} work, control the hazard at source first, then use task-specific PPE. ` +
      `Barricade the area, follow the method statement, check tools and access, inspect the work front, and stop if conditions become unsafe. ` +
      `Coordinate with the supervisor before starting and after completing the task.`
    );
  }

  if (/\b(how to|how do|steps|procedure|process|method|install|apply|lay|build|construct|erect)\b/.test(lower)) {
    return (
      `Summary: For ${label}, follow the approved drawing and method statement. ` +
      `Typical site steps: prepare and clean the work area, check materials and tools, set out line and level, execute the work in sequence, inspect quality at each stage, protect finished work, and record checks. ` +
      `Always match the project specification and ITP for ${label}.`
    );
  }

  if (/\b(check|inspect|test|quality|acceptance|itp)\b/.test(lower)) {
    return (
      `Summary: Quality checks for ${label} should follow the inspection and test plan. ` +
      `Verify materials, dimensions, line and level, workmanship, curing, and safety controls before covering work. ` +
      `Record results, raise non-conformance if needed, and get supervisor sign-off before proceeding.`
    );
  }

  if (/\b(why|purpose|reason|importance|need)\b/.test(lower)) {
    const known = lookupConstructionDefinition(term);
    if (known) return formatDefinitionAnswer(term, known);
    return (
      `Summary: ${label} matters in construction because it affects structural safety, durability, weather performance, and code compliance. ` +
      `Correct materials, workmanship, and inspection prevent defects, rework, and delays on site.`
    );
  }

  if (/\b(when|timing|duration|how long|curing time)\b/.test(lower)) {
    return (
      `Summary: Timing for ${label} depends on the specification, weather, and material type. ` +
      `For cement-based work, start curing after initial set and continue as specified, often around seven days unless the mix design says otherwise. ` +
      `Do not load, drill, or finish too early.`
    );
  }

  if (/\b(which|best|type|kind|difference|compare)\b/.test(lower)) {
    return (
      `Summary: The right choice for ${label} depends on structural need, exposure, finish, and local codes. ` +
      `Compare options using strength, durability, cost, buildability, and maintenance. ` +
      `Follow the structural and architectural drawings rather than site guesswork.`
    );
  }

  const known = lookupConstructionDefinition(term);
  if (known) return formatDefinitionAnswer(term, known);

  return (
    `Summary: ${label} is part of building and construction work. ` +
    `Follow the drawing and specification, use correct materials, check line and level, inspect quality, and work safely. ` +
    `Ask me for steps, mix ratio, precautions, or inspection checks on ${label} for more detail.`
  );
}

export function isRefusalAnswer(text) {
  return /can(?:not|'t) answer|only construction related|only answer construction|strongest on construction topics|i can answer general questions, but/i.test(
    String(text || ""),
  );
}
