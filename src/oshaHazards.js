export const OSHA_SIMULATION_DISCLAIMER =
  "Educational OSHA-informed simulation only. This game is not OSHA-certified and is not an official OSHA product.";

export const OSHA_TRAINING_SCORES = Object.freeze({
  identifyHazard: 5,
  identifyRisk: 5,
  firstControlAction: 10,
  fullControlSequence: 10,
  unsafeAction: -5,
  ignoredHazard: -10,
  ppeOnlyWithoutSourceControl: -3,
});

export const OSHA_CATEGORY_LABELS = Object.freeze([
  "electrical",
  "fall protection",
  "scaffolding",
  "ladders",
  "housekeeping",
  "PPE",
  "fire protection",
  "chemicals",
  "struck-by",
  "caught-in/between",
  "material storage",
]);

export const OSHA_TOPIC_LINKS = Object.freeze({
  electrical: "https://www.osha.gov/electrical",
  "fall protection": "https://www.osha.gov/fall-protection/construction",
  scaffolding: "https://www.osha.gov/etools/scaffolding",
  ladders: "https://www.osha.gov/fall-protection/construction",
  housekeeping: "https://www.osha.gov/etools/construction/",
  PPE: "https://www.osha.gov/personal-protective-equipment/construction",
  "fire protection": "https://www.osha.gov/etools/construction/",
  chemicals: "https://www.osha.gov/hazcom",
  "struck-by": "https://www.osha.gov/etools/construction/struck-by/",
  "caught-in/between": "https://www.osha.gov/etools/construction/trenching/",
  "material storage": "https://www.osha.gov/etools/electrical-contractors/materials-handling/staging",
  general: "https://www.osha.gov/etools/construction/",
});

function defaultSeverityForCategory(category) {
  if (category === "electrical") return "High";
  if (category === "fall protection" || category === "scaffolding" || category === "ladders") return "High";
  if (category === "caught-in/between" || category === "struck-by") return "High";
  if (category === "chemicals") return "Medium";
  return "Medium";
}

function categoryToType(category) {
  if (!category) return "Construction hazard";
  if (category === "PPE") return "PPE-related hazard";
  return `${category.charAt(0).toUpperCase()}${category.slice(1)} hazard`;
}

const DEFAULT_CATEGORY_OPTIONS = OSHA_CATEGORY_LABELS.map((label) => ({
  id: slugify(label),
  label,
  isCorrect: false,
}));

function slugify(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function cloneOptions(options = []) {
  return options.map((option) => ({
    id: option.id,
    label: option.label,
    isCorrect: !!option.isCorrect,
    unsafeAction: !!option.unsafeAction,
    ppeOnly: !!option.ppeOnly,
  }));
}

function categoryOptions(correctCategory) {
  return DEFAULT_CATEGORY_OPTIONS.map((option) => ({
    ...option,
    isCorrect: option.label === correctCategory,
  }));
}

function makeRiskOptions(correctLabel, extra = []) {
  return [
    { id: `${slugify(correctLabel)}-risk`, label: correctLabel, isCorrect: true },
    ...extra.map((label) => ({ id: slugify(label), label, isCorrect: false })),
  ];
}

function makeControlOption(label, index, flags = {}) {
  return {
    id: `${slugify(label)}-${index + 1}`,
    label,
    isCorrect: true,
    unsafeAction: !!flags.unsafeAction,
    ppeOnly: !!flags.ppeOnly,
  };
}

function makeDistractorOption(label, flags = {}) {
  return {
    id: slugify(label),
    label,
    isCorrect: false,
    unsafeAction: !!flags.unsafeAction,
    ppeOnly: !!flags.ppeOnly,
  };
}

function makeHazardRecord(config) {
  const category = config.category || "housekeeping";
  const resourceLink = config.resourceLink || OSHA_TOPIC_LINKS[category] || OSHA_TOPIC_LINKS.general;
  const correctControlSteps = Array.isArray(config.correctControlSteps) ? config.correctControlSteps.slice() : [];
  const wrongFeedback = { ...(config.wrongFeedback || {}) };
  for (let i = 1; i < correctControlSteps.length; i += 1) {
    const step = correctControlSteps[i];
    if (!wrongFeedback[step]) {
      wrongFeedback[step] = `"${step}" comes later. First complete: "${correctControlSteps[i - 1]}".`;
    }
  }
  const firstStep = correctControlSteps[0] || "Secure the area and control the source.";
  const firstActionOptions = [
    makeControlOption(firstStep, 0),
    ...(config.firstActionDistractors || []),
  ];
  const fullSequenceOptions = [
    ...correctControlSteps.map((step, index) => makeControlOption(step, index)),
    ...(config.fullSequenceDistractors || []),
  ];

  return {
    id: config.id,
    title: config.title,
    type: config.type || categoryToType(category),
    category,
    severity: config.severity || defaultSeverityForCategory(category),
    constructionArea: config.constructionArea,
    oshaReferenceLabel: config.oshaReferenceLabel,
    locationType: config.locationType,
    location: config.location || "Current room",
    observationClues: config.observationClues,
    description: config.description || config.riskDescription,
    riskDescription: config.riskDescription,
    oshaReason: config.oshaReason || config.learningMessage || config.oshaReferenceLabel,
    correctControlSteps,
    correctSteps: correctControlSteps.slice(),
    wrongFeedback,
    wrongActionFeedback: config.wrongActionFeedback,
    learningMessage: config.learningMessage,
    scoreValue: Number.isFinite(config.scoreValue) ? config.scoreValue : 10,
    points: Number.isFinite(config.points) ? config.points : (Number.isFinite(config.scoreValue) ? config.scoreValue : 10),
    resourceLink,
    dialogue: {
      workerIdentify:
        config.dialogue?.workerIdentify
        || `Supervisor, I found ${String(config.title || "a hazard").toLowerCase()} in this area.`,
      workerReady:
        config.dialogue?.workerReady
        || "I understand. Tell me the safe control sequence.",
      supervisorIdentify:
        config.dialogue?.supervisorIdentify
        || `Good catch. This is a ${categoryToType(category).toLowerCase()} with ${String(config.riskDescription || "serious jobsite risk").toLowerCase()}`,
      supervisorObserve:
        config.dialogue?.supervisorObserve
        || `Observe the condition first, then control the source before reopening the area.`,
      supervisorStartSolving:
        config.dialogue?.supervisorStartSolving
        || `Let's control it safely. Start with: ${firstStep}`,
      workerResolved:
        config.dialogue?.workerResolved
        || "The control steps are complete and the area is ready for final confirmation.",
      supervisorResolved:
        config.dialogue?.supervisorResolved
        || `Good work. ${config.title || "This hazard"} is now controlled and the area can stay marked safe.`,
    },
    identifyQuestion: {
      prompt: config.identifyQuestionPrompt || "Which OSHA-inspired category best fits this hazard?",
      options:
        Array.isArray(config.identifyOptions) && config.identifyOptions.length > 0
          ? cloneOptions(config.identifyOptions)
          : categoryOptions(category),
    },
    riskQuestion: {
      prompt: config.riskQuestionPrompt || "What risk should the player recognize before taking action?",
      options: cloneOptions(config.riskOptions || []),
    },
    controlQuestion: {
      firstActionPrompt: config.firstActionPrompt || "What is the safest first control action?",
      fullSequencePrompt: config.fullSequencePrompt || "Select the correct control sequence in order.",
      firstActionOptions: cloneOptions(firstActionOptions),
      fullSequenceOptions: cloneOptions(fullSequenceOptions),
    },
  };
}

export function createConfiguredHazardRecord(config = {}) {
  return makeHazardRecord(config);
}

export const OSHA_HAZARD_CATALOG = Object.freeze({
  open_distribution_panel: makeHazardRecord({
    id: "open_distribution_panel",
    title: "Open distribution panel",
    category: "electrical",
    constructionArea: "temporary power and energized equipment",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926 Subpart K / 1926.416",
    locationType: "wall",
    observationClues: [
      "Panel door is open or missing.",
      "Live components or breakers are exposed at worker reach height.",
      "Work area allows accidental contact during walkthrough or task setup.",
    ],
    riskDescription: "Exposed energized parts can lead to electric shock, arc flash, burns, or ignition of nearby materials.",
    correctControlSteps: [
      "Keep workers back and restrict access to the exposed electrical panel.",
      "De-energize and lock out the circuit using site procedures before touching components.",
      "Have a qualified person secure the panel cover, inspect the enclosure, and verify guarding is restored.",
      "Re-open the area only after the panel is closed, labeled, and confirmed safe.",
    ],
    wrongActionFeedback:
      "Do not touch exposed electrical parts, rely on gloves alone, or continue work beside an open energized panel.",
    learningMessage:
      "Electrical hazards should be controlled at the source first. PPE supports the task but does not replace de-energizing and guarding exposed parts.",
    scoreValue: 20,
    riskOptions: makeRiskOptions("Electric shock, arc flash, and fire risk.", [
      "Minor housekeeping issue only.",
      "Noise exposure only.",
      "Sun glare only.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Put on gloves and close the panel while it remains energized.", { unsafeAction: true, ppeOnly: true }),
      makeDistractorOption("Ignore it because the panel is mounted off the floor."),
      makeDistractorOption("Move tools nearby and continue working around the open enclosure.", { unsafeAction: true }),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Rely on PPE only and leave the panel open.", { ppeOnly: true }),
      makeDistractorOption("Touch breakers first and decide later whether to isolate power.", { unsafeAction: true }),
      makeDistractorOption("Leave the panel open if only one trade is in the room."),
    ],
  }),
  improper_wiring: makeHazardRecord({
    id: "improper_wiring",
    title: "Loose or improper wiring",
    category: "electrical",
    constructionArea: "temporary wiring and cable routing",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.405 / 1926.416",
    locationType: "wall",
    observationClues: [
      "Loose conductors hang from walls or panels.",
      "Cables are damaged, unsupported, or routed through walking paths.",
      "Wiring appears exposed where workers or tools can contact it.",
    ],
    riskDescription: "Improper wiring can create shock, electrocution, fire, and trip hazards if cables are damaged or energized.",
    correctControlSteps: [
      "Stop nearby work and keep people away from the exposed or loose wiring.",
      "De-energize the affected circuit and prevent re-energizing per site procedure.",
      "Remove damaged cable from service and replace, guard, or reroute it with a qualified person.",
      "Inspect the repaired routing before allowing the area back into use.",
    ],
    wrongActionFeedback:
      "Do not step over damaged cable, tape it loosely and keep working, or treat exposed wiring as a simple housekeeping issue.",
    learningMessage:
      "Control the electrical source first, then repair routing and guarding. Gloves by themselves do not make exposed wiring safe.",
    scoreValue: 20,
    riskOptions: makeRiskOptions("Shock, fire, and trip exposure from damaged or exposed wiring.", [
      "Only a cosmetic wall issue.",
      "Only a weather concern.",
      "Only an ergonomic lifting concern.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Wear PPE and move the live wire by hand.", { unsafeAction: true, ppeOnly: true }),
      makeDistractorOption("Push the cable aside with a boot and continue working.", { unsafeAction: true }),
      makeDistractorOption("Leave it in place because another trade may need it."),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Wrap exposed wiring with cloth tape and continue work.", { unsafeAction: true }),
      makeDistractorOption("Use PPE only and skip de-energizing.", { ppeOnly: true }),
      makeDistractorOption("Route the damaged cable back through the walkway."),
    ],
  }),
  floor_opening: makeHazardRecord({
    id: "floor_opening",
    title: "Unprotected floor opening",
    category: "fall protection",
    constructionArea: "walking-working surfaces and openings",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.501(b)(4)",
    locationType: "opening",
    observationClues: [
      "Open hole or floor opening lacks cover, guardrail, or barricade.",
      "Edges are broken or chipped, increasing slip and collapse risk.",
      "The opening is in a travel path or work area.",
    ],
    riskDescription: "Workers can fall through the opening or drop tools and materials onto people below.",
    correctControlSteps: [
      "Barricade the area immediately and keep workers away from the opening.",
      "Install a secured cover or guardrail system that protects the opening.",
      "Mark the opening clearly and inspect nearby edges for damage before reopening the space.",
      "Release the area only after fall protection is in place and stable.",
    ],
    wrongActionFeedback:
      "Do not rely only on a warning shout, a cone by itself, or PPE without physically guarding the opening.",
    learningMessage:
      "For fall hazards, the priority is to eliminate exposure with guarding or covers. PPE does not replace securing the opening itself.",
    scoreValue: 20,
    riskOptions: makeRiskOptions("Fall-through and dropped-object risk.", [
      "Only a housekeeping concern.",
      "Only eye irritation from dust.",
      "Only a noise hazard.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Tell people to be careful and keep the opening unguarded."),
      makeDistractorOption("Put on PPE and work beside the opening without barricades.", { ppeOnly: true }),
      makeDistractorOption("Step across it carefully while carrying materials.", { unsafeAction: true }),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Use PPE only and skip installing a cover.", { ppeOnly: true }),
      makeDistractorOption("Leave the opening exposed after the first worker crosses.", { unsafeAction: true }),
      makeDistractorOption("Cover it loosely without securing the cover."),
    ],
  }),
  ladder: makeHazardRecord({
    id: "ladder",
    title: "Unsafe ladder setup",
    category: "ladders",
    constructionArea: "access and elevated work",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.1053",
    locationType: "equipment",
    observationClues: [
      "Ladder angle, footing, or landing position appears unstable.",
      "The ladder is set in a congested walkway or near other hazards.",
      "The top and base are not secured for the task.",
    ],
    riskDescription: "An unstable ladder can slip, tip, or throw the worker off balance during ascent or descent.",
    correctControlSteps: [
      "Stop use and keep others from climbing the ladder until it is corrected.",
      "Reposition the ladder on stable footing and secure the top or base as required.",
      "Check ladder condition, access path, and surrounding clearance before reuse.",
      "Resume work only after the ladder setup is stable and appropriate for the task.",
    ],
    wrongActionFeedback:
      "Do not steady a bad ladder by hand, rush up it once, or rely only on a harness while the ladder remains unstable.",
    learningMessage:
      "Safe ladder use starts with stable setup and access. PPE and worker skill do not make an unstable ladder acceptable.",
    scoreValue: 15,
    riskOptions: makeRiskOptions("Slip, tip-over, and fall-from-ladder risk.", [
      "Only a storage issue.",
      "Only a respiratory hazard.",
      "Only a lighting concern.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Climb carefully once and fix it from the top.", { unsafeAction: true }),
      makeDistractorOption("Wear PPE and use the ladder as-is.", { ppeOnly: true }),
      makeDistractorOption("Ask a coworker to hold it while you continue."),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Keep using the ladder if it feels stable enough.", { unsafeAction: true }),
      makeDistractorOption("Rely on PPE without correcting ladder footing.", { ppeOnly: true }),
      makeDistractorOption("Move materials first and inspect the ladder later."),
    ],
  }),
  one_hand_drilling_on_ladder: makeHazardRecord({
    id: "one_hand_drilling_on_ladder",
    title: "One-handed drilling while standing on ladder",
    category: "ladders",
    constructionArea: "elevated wall work from a ladder",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.1053(b)(22)",
    locationType: "equipment",
    observationClues: [
      "Worker is standing on a ladder while operating a power drill with only one hand.",
      "The free hand is not holding the ladder, removing three-point contact while drilling overhead or at height.",
      "Drilling force and vibration are being applied directly into a wall while the worker balances on ladder rungs.",
    ],
    riskDescription:
      "Operating a drill one-handed on a ladder removes three-point contact and balance support. The reaction force and vibration from drilling can throw the worker off balance, causing a fall from height.",
    correctControlSteps: [
      "Stop drilling and have the worker climb down or secure both hands on the ladder first.",
      "Reposition for the task: use a secured ladder with proper foot/top support, or switch to a scaffold or lift for overhead drilling.",
      "Keep one hand on the ladder for three-point contact, or use a tool belt/harness so the drill does not require an unsupported free hand.",
      "Resume drilling only when the worker has stable footing and maintains contact with the ladder or platform.",
    ],
    wrongActionFeedback:
      "Do not keep drilling one-handed at height, rely on balance alone, or assume a quick task does not need a stable platform or three-point contact.",
    learningMessage:
      "Three-point contact on a ladder is the core control for elevated work. A power tool's reaction force can overcome balance in an instant, so the platform and hand contact must be secured before drilling begins.",
    scoreValue: 18,
    riskOptions: makeRiskOptions("Loss-of-balance and fall-from-ladder risk from one-handed drilling at height.", [
      "Only a tool maintenance issue.",
      "Only a noise hazard.",
      "Only a housekeeping concern.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Keep drilling one-handed since the task is almost done.", { unsafeAction: true }),
      makeDistractorOption("Wear a harness and continue drilling one-handed.", { ppeOnly: true }),
      makeDistractorOption("Brace against the wall with your shoulder and keep drilling.", { unsafeAction: true }),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Switch hands occasionally but stay one-handed on the ladder.", { unsafeAction: true }),
      makeDistractorOption("Use PPE only without restoring three-point contact or a stable platform.", { ppeOnly: true }),
      makeDistractorOption("Resume drilling before confirming the ladder and hand contact are secure."),
    ],
  }),
  scaffold: makeHazardRecord({
    id: "scaffold",
    title: "Scaffold hazard",
    category: "scaffolding",
    constructionArea: "supported scaffold work platform",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.451",
    locationType: "equipment",
    observationClues: [
      "Scaffold platform or access appears incomplete or unsecured.",
      "Guardrails, planking, or access components may be missing.",
      "Workers could be exposed to falls from height or struck-by materials below.",
    ],
    riskDescription: "Unsafe scaffold setup can lead to falls from elevation, collapse, or falling-object injuries.",
    correctControlSteps: [
      "Keep workers off the scaffold and restrict access to the affected bay.",
      "Have a competent person inspect the scaffold structure, planking, access, and fall protection.",
      "Correct missing or unsafe components before allowing use.",
      "Return the scaffold to service only after inspection confirms it is safe.",
    ],
    wrongActionFeedback:
      "Do not climb an incomplete scaffold, use improvised access, or depend on PPE while the platform remains unsafe.",
    learningMessage:
      "Scaffolding controls start with inspection and correction by a competent person. Personal gear does not replace safe structure and access.",
    scoreValue: 18,
    riskOptions: makeRiskOptions("Fall, collapse, and falling-object risk on elevated work platforms.", [
      "Only a paint-quality issue.",
      "Only a housekeeping concern.",
      "Only a weather exposure issue.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Climb up and inspect it from the platform yourself.", { unsafeAction: true }),
      makeDistractorOption("Put on PPE and use the scaffold while waiting for inspection.", { ppeOnly: true }),
      makeDistractorOption("Move materials onto it first to test stability.", { unsafeAction: true }),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Use the scaffold if it holds one worker.", { unsafeAction: true }),
      makeDistractorOption("Rely on PPE instead of fixing missing scaffold parts.", { ppeOnly: true }),
      makeDistractorOption("Skip competent-person inspection if the task is short."),
    ],
  }),
  unsafe_scaffold_plank: makeHazardRecord({
    id: "unsafe_scaffold_plank",
    title: "Unsafe scaffold plank",
    category: "scaffolding",
    constructionArea: "scaffold platform decking",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.451(b)",
    locationType: "equipment",
    observationClues: [
      "Plank is loose, incomplete, or visibly unsupported.",
      "Walking surface shows gaps or uneven support.",
      "The exposed plank area is part of an elevated work route.",
    ],
    riskDescription: "A failed or incomplete plank can cause a sudden fall from height and may drop tools or materials below.",
    correctControlSteps: [
      "Stop use of the affected scaffold bay and block worker access.",
      "Replace or secure the plank and confirm full platform support.",
      "Verify guardrails, access, and platform continuity before reuse.",
      "Resume work only after scaffold components are complete and inspected.",
    ],
    wrongActionFeedback:
      "Do not step over plank gaps, balance across a loose board, or assume PPE makes an incomplete platform safe.",
    learningMessage:
      "Platform integrity is a source control issue. The scaffold surface itself must be complete and secure before work resumes.",
    scoreValue: 18,
    riskOptions: makeRiskOptions("Fall-through or step-off risk from incomplete platform decking.", [
      "Only a material storage issue.",
      "Only an electrical issue.",
      "Only a weather issue.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Test the plank by walking on it once.", { unsafeAction: true }),
      makeDistractorOption("Use a harness and keep working on the loose plank.", { ppeOnly: true }),
      makeDistractorOption("Stack materials on the weak plank to hold it down.", { unsafeAction: true }),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Leave the loose plank in place if the task is short.", { unsafeAction: true }),
      makeDistractorOption("Rely on PPE instead of fixing the platform.", { ppeOnly: true }),
      makeDistractorOption("Skip the platform inspection after replacing the board."),
    ],
  }),
  rubble_cluster: makeHazardRecord({
    id: "rubble_cluster",
    title: "Rubble and broken material in walkway",
    category: "housekeeping",
    constructionArea: "walking-working surfaces and debris management",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.25",
    locationType: "floor",
    observationClues: [
      "Broken bricks or rubble are scattered in a walking path.",
      "Material edges create unstable footing.",
      "Workers must step around debris to reach tasks or exits.",
    ],
    riskDescription: "Loose rubble creates slip, trip, and ankle-turn hazards and can slow safe exit from the room.",
    correctControlSteps: [
      "Keep traffic out of the cluttered path until debris is addressed.",
      "Remove rubble and broken material to a designated storage or disposal area.",
      "Restore a clear walking path and inspect for remaining sharp or unstable pieces.",
      "Return the area to service after housekeeping is complete.",
    ],
    wrongActionFeedback:
      "Do not kick debris aside, step over it repeatedly, or depend on boots alone instead of clearing the path.",
    learningMessage:
      "Housekeeping hazards are controlled by removing the source and restoring the walking surface, not by accepting the clutter as normal site conditions.",
    scoreValue: 10,
    riskOptions: makeRiskOptions("Trip, slip, and blocked-access risk.", [
      "Only a fall-arrest equipment issue.",
      "Only a noise hazard.",
      "Only an energized equipment issue.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Step over the rubble carefully and continue work."),
      makeDistractorOption("Wear boots and leave the debris in the walkway.", { ppeOnly: true }),
      makeDistractorOption("Kick broken pieces toward the nearest worker area.", { unsafeAction: true }),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Push the rubble to the room edge and leave it there."),
      makeDistractorOption("Use PPE only without clearing the walking path.", { ppeOnly: true }),
      makeDistractorOption("Ignore the last sharp fragments because the main pile is gone."),
    ],
  }),
  scattered_tools: makeHazardRecord({
    id: "scattered_tools",
    title: "Scattered tools and fasteners",
    category: "housekeeping",
    constructionArea: "tool staging and walking paths",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.25(a)",
    locationType: "floor",
    observationClues: [
      "Tools or fasteners are left loose on the floor.",
      "Sharp edges or points may face upward in the walking path.",
      "Workers could step on, trip over, or drop items while moving through the room.",
    ],
    riskDescription: "Loose tools and fasteners can cause trips, puncture injuries, and secondary struck-by incidents when dropped or kicked.",
    correctControlSteps: [
      "Pause movement through the cluttered area and alert nearby workers.",
      "Collect the loose tools and fasteners into proper storage or staging.",
      "Inspect the floor for small sharp items left behind.",
      "Reopen the path only after the area is clean and organized.",
    ],
    wrongActionFeedback:
      "Do not leave tools where they fall, push them under benches, or rely on boots instead of cleaning the work surface.",
    learningMessage:
      "Tool control is part of housekeeping. Good staging prevents trips and reduces the chance of secondary injuries.",
    scoreValue: 10,
    riskOptions: makeRiskOptions("Trip, puncture, and dropped-object risk from poor tool staging.", [
      "Only a chemical splash hazard.",
      "Only a hearing hazard.",
      "Only a weather issue.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Leave the tools in place until the end of the shift."),
      makeDistractorOption("Rely on boots only and keep walking through them.", { ppeOnly: true }),
      makeDistractorOption("Kick sharp tools toward another corner.", { unsafeAction: true }),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Stack the tools loosely on the floor by the wall."),
      makeDistractorOption("Use PPE only and skip tool pickup.", { ppeOnly: true }),
      makeDistractorOption("Ignore scattered fasteners after moving the larger tools."),
    ],
  }),
  spill: makeHazardRecord({
    id: "spill",
    title: "Spill or wet surface",
    category: "chemicals",
    constructionArea: "surface contamination and cleanup",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.21 / HazCom-related safe handling",
    locationType: "floor",
    observationClues: [
      "Liquid, sheen, or pooled material is visible on the floor.",
      "The surface appears slippery and may spread into walking routes.",
      "The substance may be paint, oil, or another construction chemical.",
    ],
    riskDescription: "Spills can cause slips and, depending on the material, skin, eye, or inhalation exposure.",
    correctControlSteps: [
      "Isolate the spill area and keep traffic away until cleanup is ready.",
      "Identify the material and use the correct cleanup method and absorbents.",
      "Wear the task-appropriate PPE while removing the spill and contaminated waste.",
      "Confirm the floor is dry and safe before reopening the area.",
    ],
    wrongActionFeedback:
      "Do not walk through the spill, wipe it without checking the material, or rely on PPE while leaving the slippery surface in place.",
    learningMessage:
      "Spill response starts with controlling access and the source. PPE supports cleanup, but the floor must actually be cleaned and restored.",
    scoreValue: 12,
    riskOptions: makeRiskOptions("Slip exposure and possible chemical contact or inhalation risk.", [
      "Only a ladder hazard.",
      "Only a guardrail issue.",
      "Only a lighting issue.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Walk through it carefully and clean it later."),
      makeDistractorOption("Put on gloves only and leave the spill on the floor.", { ppeOnly: true }),
      makeDistractorOption("Spread the spill thin with a boot so it is less visible.", { unsafeAction: true }),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Skip material identification and use any rag nearby."),
      makeDistractorOption("Use PPE only without removing the slippery contamination.", { ppeOnly: true }),
      makeDistractorOption("Leave the floor damp after pickup because the room is almost done."),
    ],
  }),
  rope_trip: makeHazardRecord({
    id: "rope_trip",
    title: "Rope or cable trip hazard",
    category: "housekeeping",
    constructionArea: "walkway access and cable management",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.25",
    locationType: "floor",
    observationClues: [
      "Coiled rope or cable lies in a walking path.",
      "The item crosses travel routes without protection or storage.",
      "Workers could snag tools or feet on the material.",
    ],
    riskDescription: "Loose rope or cable on the floor can trip workers and create sudden fall or drop incidents.",
    correctControlSteps: [
      "Keep traffic away from the trip point while it is being addressed.",
      "Remove, reroute, or secure the rope or cable out of the walking path.",
      "Confirm the route is clear and the material is properly staged.",
      "Resume normal access once the path is unobstructed.",
    ],
    wrongActionFeedback:
      "Do not step over it all shift, flatten it with your foot, or rely on boots instead of removing the trip source.",
    learningMessage:
      "Trip hazards are source-control problems. Safe access depends on removing the obstruction from the walking route.",
    scoreValue: 10,
    riskOptions: makeRiskOptions("Trip and dropped-object risk from obstructed walking path.", [
      "Only an arc-flash hazard.",
      "Only a fire-extinguisher issue.",
      "Only a scaffold access issue.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Step over it carefully and keep the path open."),
      makeDistractorOption("Wear boots and leave the rope where it is.", { ppeOnly: true }),
      makeDistractorOption("Pull the rope fast across the work area without checking who is nearby.", { unsafeAction: true }),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Push the rope to the side but leave part of it in the walkway."),
      makeDistractorOption("Use PPE only without securing the rope.", { ppeOnly: true }),
      makeDistractorOption("Leave the cable loose because workers can see it."),
    ],
  }),
  material_clutter: makeHazardRecord({
    id: "material_clutter",
    title: "Poor material storage",
    category: "material storage",
    constructionArea: "staging, stacking, and stored materials",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.250",
    locationType: "floor",
    observationClues: [
      "Buckets, bags, or stored materials are scattered in active work space.",
      "Items are not staged in a stable or designated storage area.",
      "Stored material narrows access or could shift into workers.",
    ],
    riskDescription: "Poorly staged materials can block access, create trip hazards, and shift or fall onto workers.",
    correctControlSteps: [
      "Stop using the obstructed path and keep people clear of unstable materials.",
      "Move and stack materials in the designated storage area with stable placement.",
      "Verify the path is clear and stored materials are secure against shifting.",
      "Return the area to normal use once storage is organized and stable.",
    ],
    wrongActionFeedback:
      "Do not leave materials where they were dropped, stack them loosely, or rely on PPE while the storage layout remains unsafe.",
    learningMessage:
      "Material storage controls reduce both housekeeping and struck-by exposure. The goal is stable storage and clear access routes.",
    scoreValue: 12,
    riskOptions: makeRiskOptions("Trip, blocked-access, and shifting-material risk.", [
      "Only a welding spark hazard.",
      "Only an excavation cave-in issue.",
      "Only a noise hazard.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Keep working around the clutter because it is near the wall."),
      makeDistractorOption("Wear PPE and leave the storage layout unchanged.", { ppeOnly: true }),
      makeDistractorOption("Stack materials quickly without checking stability.", { unsafeAction: true }),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Lean materials loosely until the next crew handles them.", { unsafeAction: true }),
      makeDistractorOption("Use PPE only without reorganizing the storage area.", { ppeOnly: true }),
      makeDistractorOption("Clear the path but leave unstable stacks behind."),
    ],
  }),
  wall_damage: makeHazardRecord({
    id: "wall_damage",
    title: "Damaged wall or unstable surface",
    category: "struck-by",
    constructionArea: "partially damaged structure",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.20(b)",
    locationType: "wall",
    observationClues: [
      "Wall surface is cracked, spalled, or visibly damaged.",
      "Loose material appears ready to break away into the work area.",
      "Workers may pass or work directly beneath the damaged section.",
    ],
    riskDescription: "Loose wall material can break free and strike workers, especially when vibration or contact occurs nearby.",
    correctControlSteps: [
      "Keep workers clear of the damaged wall zone.",
      "Barricade the area and have the surface inspected before repair work begins.",
      "Remove loose material or stabilize the wall using the approved repair method.",
      "Return the area to service only after the wall is secured and debris removed.",
    ],
    wrongActionFeedback:
      "Do not work directly under loose material, tap the damaged wall to test it, or treat it as cosmetic damage only.",
    learningMessage:
      "Damaged structural surfaces create struck-by exposure. The safest response is to isolate the area and stabilize the loose material before normal work resumes.",
    scoreValue: 15,
    riskOptions: makeRiskOptions("Falling material and struck-by risk from unstable wall damage.", [
      "Only an eye-wash issue.",
      "Only a ladder access issue.",
      "Only a hearing hazard.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Stand under it briefly and inspect it from below.", { unsafeAction: true }),
      makeDistractorOption("Put on PPE and keep working beside the loose wall.", { ppeOnly: true }),
      makeDistractorOption("Ignore the cracks if the wall is still standing."),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Leave loose material in place after posting a warning sign."),
      makeDistractorOption("Use PPE only without isolating the wall area.", { ppeOnly: true }),
      makeDistractorOption("Hit the damaged surface to knock pieces free while workers remain nearby.", { unsafeAction: true }),
    ],
  }),
  slab_crack: makeHazardRecord({
    id: "slab_crack",
    title: "Overhead crack or slab damage",
    category: "struck-by",
    constructionArea: "ceiling and overhead work area",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.20(b)",
    locationType: "ceiling",
    observationClues: [
      "Cracks, spalling, or damaged overhead surfaces are visible.",
      "Loose fragments or staining suggest the surface may deteriorate further.",
      "Workers pass or work beneath the damaged overhead area.",
    ],
    riskDescription: "Overhead damage can release material and strike workers below, especially during vibration or ongoing construction activity.",
    correctControlSteps: [
      "Keep workers out from under the damaged overhead area.",
      "Barricade the drop zone and have the slab or ceiling inspected.",
      "Stabilize, repair, or remove loose overhead material before resuming work below.",
      "Reopen the space only after the overhead hazard is controlled and debris is cleared.",
    ],
    wrongActionFeedback:
      "Do not continue working beneath loose overhead material, rely only on hard hats, or assume staining is harmless without inspection.",
    learningMessage:
      "Hard hats help reduce injury severity, but they are not source control. Overhead struck-by hazards must be isolated and repaired before normal work continues.",
    scoreValue: 15,
    riskOptions: makeRiskOptions("Falling-material and overhead struck-by risk.", [
      "Only a confined-space issue.",
      "Only a scaffold access issue.",
      "Only a noise hazard.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Keep working beneath it and watch for falling pieces.", { unsafeAction: true }),
      makeDistractorOption("Put on PPE only and continue work under the cracked slab.", { ppeOnly: true }),
      makeDistractorOption("Ignore stains because they do not touch the floor."),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Leave the drop zone open while inspection is pending.", { unsafeAction: true }),
      makeDistractorOption("Use PPE only without isolating the overhead hazard.", { ppeOnly: true }),
      makeDistractorOption("Sweep debris but leave loose overhead fragments in place."),
    ],
  }),
  ceiling_damage: makeHazardRecord({
    id: "ceiling_damage",
    title: "Sagging overhead structural hazard",
    category: "caught-in/between",
    constructionArea: "unstable overhead structure",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.21 / competent inspection",
    locationType: "ceiling",
    observationClues: [
      "Overhead element sags or appears partially detached.",
      "The area below would trap or crush a worker if the element failed.",
      "Nearby vibration or work activity could worsen the instability.",
    ],
    riskDescription: "Failure of a sagging overhead element can trap, crush, or strike workers beneath it.",
    correctControlSteps: [
      "Clear workers out of the drop and collapse zone immediately.",
      "Barricade the area and stop nearby work that could worsen the instability.",
      "Have the structure evaluated and stabilized before any task resumes below it.",
      "Reopen the area only after the overhead element is secured and verified safe.",
    ],
    wrongActionFeedback:
      "Do not keep working below a sagging structural element, poke it to test strength, or rely on PPE while leaving the collapse zone occupied.",
    learningMessage:
      "Caught-in/between hazards often involve unstable structure and limited escape time. Isolation and competent evaluation come before all other work.",
    scoreValue: 18,
    riskOptions: makeRiskOptions("Collapse, crush, and struck-by risk from unstable overhead structure.", [
      "Only a ladder housekeeping issue.",
      "Only a glare issue.",
      "Only a paperwork issue.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Work quickly under it before it gets worse.", { unsafeAction: true }),
      makeDistractorOption("Wear PPE and continue working in the collapse zone.", { ppeOnly: true }),
      makeDistractorOption("Tap the sagging piece to see if it moves.", { unsafeAction: true }),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Leave workers in the area during inspection.", { unsafeAction: true }),
      makeDistractorOption("Use PPE only without clearing the collapse zone.", { ppeOnly: true }),
      makeDistractorOption("Resume work once the area looks quiet, without stabilization."),
    ],
  }),
  room_hazard: makeHazardRecord({
    id: "room_hazard",
    title: "General construction hazard",
    category: "PPE",
    constructionArea: "general work area",
    oshaReferenceLabel: "Possible OSHA reference: 29 CFR 1926.20 / 1926.21",
    locationType: "floor",
    observationClues: [
      "A hazard has been detected in the active room.",
      "Workers should pause and assess the source before proceeding.",
      "The item needs observation, risk recognition, and controlled correction.",
    ],
    riskDescription: "Unassessed site hazards can expose workers to injury if they continue work without identifying the source and selecting proper controls.",
    correctControlSteps: [
      "Pause work and keep others from entering the hazard area.",
      "Identify the hazard source and select a control that removes or isolates it.",
      "Use task-appropriate PPE while completing the control and cleanup.",
      "Reinspect the area before releasing it back to normal work.",
    ],
    wrongActionFeedback:
      "Do not skip source control, guess at the hazard, or treat PPE as the only corrective action.",
    learningMessage:
      "PPE is a support layer, not the first or only control. Start by identifying the source and choosing a control that removes or isolates the hazard.",
    scoreValue: 10,
    riskOptions: makeRiskOptions("Worker injury can occur if the hazard source is not identified and controlled.", [
      "No real risk if the room is almost complete.",
      "Only a scheduling problem.",
      "Only a cosmetic issue.",
    ]),
    firstActionDistractors: [
      makeDistractorOption("Put on PPE only and continue work.", { ppeOnly: true }),
      makeDistractorOption("Ignore the hazard until another trade complains."),
      makeDistractorOption("Try a quick fix without stopping nearby work.", { unsafeAction: true }),
    ],
    fullSequenceDistractors: [
      makeDistractorOption("Use PPE only without controlling the source.", { ppeOnly: true }),
      makeDistractorOption("Skip the final inspection after cleanup."),
      makeDistractorOption("Let workers stay in the area during the correction.", { unsafeAction: true }),
    ],
  }),
});

const SUBTYPE_TO_RECORD_ID = Object.freeze({
  open_distribution_panel: "open_distribution_panel",
  improper_wiring: "improper_wiring",
  floor_opening: "floor_opening",
  ladder: "ladder",
  one_hand_drilling_on_ladder: "one_hand_drilling_on_ladder",
  scaffold: "scaffold",
  unsafe_scaffold_plank: "unsafe_scaffold_plank",
  rubble_cluster: "rubble_cluster",
  scattered_tools: "scattered_tools",
  spill: "spill",
  floor_moisture: "spill",
  rope_trip: "rope_trip",
  material_clutter: "material_clutter",
  wall_damage: "wall_damage",
  slab_crack: "slab_crack",
  slab_gap: "floor_opening",
  distracted_workers_near_moving_equipment: "scattered_tools",
  vehicle_backing_near_tripod: "scattered_tools",
  false_ceiling_damage: "slab_crack",
  ceiling_damage: "ceiling_damage",
  lintel_defect: "ceiling_damage",
  room_hazard: "room_hazard",
});

function inferSubtypeFromText(text) {
  const value = String(text || "").toLowerCase();
  if (!value) return "room_hazard";
  const rules = [
    [/distribution panel|electrical box|breaker panel|panel/, "open_distribution_panel"],
    [/wire|wiring|cable|conduit/, "improper_wiring"],
    [/floor opening|hole|pit|opening|slab gap|missing slab|open edge/, "floor_opening"],
    [/one[- ]hand(ed)?.*drill|drill.*ladder|ladder.*drill/, "one_hand_drilling_on_ladder"],
    [/distract|talking.*equipment|equipment.*moving|shovel/, "distracted_workers_near_moving_equipment"],
    [/tripod|reversing vehicle|backing vehicle/, "vehicle_backing_near_tripod"],
    [/ladder/, "ladder"],
    [/scaffold plank/, "unsafe_scaffold_plank"],
    [/scaffold/, "scaffold"],
    [/spill|wet surface|wet floor|paint spill|oil spill|moisture/, "spill"],
    [/rope|cable on floor/, "rope_trip"],
    [/material storage|bucket|bag|stored material|storage/, "material_clutter"],
    [/tool|fastener|hammer|wrench|drill|screwdriver/, "scattered_tools"],
    [/rubble|debris|brick|broken material/, "rubble_cluster"],
    [/ceiling|slab crack|spalling|overhead/, "slab_crack"],
    [/wall crack|wall damage|damaged wall|exposed brick/, "wall_damage"],
    [/sag|lintel|beam/, "ceiling_damage"],
  ];
  const matched = rules.find(([pattern]) => pattern.test(value));
  return matched ? matched[1] : "room_hazard";
}

export function resolveOshaHazardRecord(source = {}) {
  const subtype =
    source.subtype
    || source.hazardSubtype
    || source?.object3d?.userData?.hazardLogic?.subtype
    || inferSubtypeFromText(source.title || source.listLabel || source.label || source?.object3d?.name);
  const recordId = SUBTYPE_TO_RECORD_ID[subtype] || "room_hazard";
  const baseRecord = OSHA_HAZARD_CATALOG[recordId] || OSHA_HAZARD_CATALOG.room_hazard;
  const resolved = {
    ...baseRecord,
    location: source.zoneName || source.location || baseRecord.location || "Current room",
    title: source.title || source.listLabel || source.label || baseRecord.title,
    identifyQuestion: {
      ...baseRecord.identifyQuestion,
      options: cloneOptions(baseRecord.identifyQuestion.options),
    },
    riskQuestion: {
      ...baseRecord.riskQuestion,
      options: cloneOptions(baseRecord.riskQuestion.options),
    },
    controlQuestion: {
      ...baseRecord.controlQuestion,
      firstActionOptions: cloneOptions(baseRecord.controlQuestion.firstActionOptions),
      fullSequenceOptions: cloneOptions(baseRecord.controlQuestion.fullSequenceOptions),
    },
  };
  resolved.description = resolved.description || resolved.riskDescription;
  resolved.correctSteps = Array.isArray(resolved.correctSteps) ? resolved.correctSteps.slice() : resolved.correctControlSteps.slice();
  resolved.points = Number.isFinite(resolved.points) ? resolved.points : resolved.scoreValue;
  return resolved;
}

export function evaluateTrainingChoice({ phase, isCorrect, option = null } = {}) {
  const flags = {
    unsafeAction: !!option?.unsafeAction,
    ppeOnly: !!option?.ppeOnly,
  };

  if (phase === "identify-category") {
    return { delta: isCorrect ? OSHA_TRAINING_SCORES.identifyHazard : 0, reason: isCorrect ? "identifyHazard" : "noScore" };
  }
  if (phase === "identify-risk") {
    return { delta: isCorrect ? OSHA_TRAINING_SCORES.identifyRisk : 0, reason: isCorrect ? "identifyRisk" : "noScore" };
  }
  if (!isCorrect && flags.unsafeAction) {
    return { delta: OSHA_TRAINING_SCORES.unsafeAction, reason: "unsafeAction" };
  }
  if (!isCorrect && flags.ppeOnly) {
    return { delta: OSHA_TRAINING_SCORES.ppeOnlyWithoutSourceControl, reason: "ppeOnlyWithoutSourceControl" };
  }
  if (phase === "control-first") {
    return { delta: isCorrect ? OSHA_TRAINING_SCORES.firstControlAction : 0, reason: isCorrect ? "firstControlAction" : "noScore" };
  }
  if (phase === "control-sequence") {
    return { delta: isCorrect ? OSHA_TRAINING_SCORES.fullControlSequence : 0, reason: isCorrect ? "fullControlSequence" : "noScore" };
  }
  return { delta: 0, reason: "noScore" };
}

export function scoreIgnoredHazard() {
  return { delta: OSHA_TRAINING_SCORES.ignoredHazard, reason: "ignoredHazard" };
}

export function buildHazardVisualActionPlan(recordOrSteps, fallbackCategory = "general") {
  const record = Array.isArray(recordOrSteps) ? null : (recordOrSteps || null);
  const steps = Array.isArray(recordOrSteps)
    ? recordOrSteps
    : Array.isArray(record?.correctSteps)
      ? record.correctSteps
      : Array.isArray(record?.correctControlSteps)
        ? record.correctControlSteps
        : [];
  const category = record?.category || fallbackCategory;

  return steps.map((step, index) => {
    const text = String(step || "").toLowerCase();
    let kind = "general";
    if (/keep workers back|restrict access|stop access|barricade|block worker access|keep traffic away|stop use/.test(text)) kind = "barricade";
    else if (/de-energize|turn off power|isolate energy|prevent re-energizing|lock out/.test(text)) kind = "isolate";
    else if (/notify|qualified person|competent person|supervisor|electrician/.test(text)) kind = "notify";
    else if (/repair|replace|reroute|remove damaged cable|secure the panel|correct missing/.test(text)) kind = "repair";
    else if (/inspect|verify|confirm|re-open|reopen|reinspect|return to service|resume work/.test(text)) kind = "inspect";
    else if (/remove rubble|collect|clear walking path|housekeeping|storage|stack materials|dispose/.test(text)) kind = "cleanup";
    else if (/spill|absorbents|dry|contaminated waste|cleanup method/.test(text)) kind = "spill";
    else if (/guardrail|cover|opening|fall protection|secure the plank/.test(text)) kind = "guard";
    else if (/stable footing|secure the top|secure the base|ladder|scaffold/.test(text)) kind = "stabilize";

    let color = "#60a5fa";
    if (kind === "barricade") color = "#f97316";
    else if (kind === "isolate") color = "#38bdf8";
    else if (kind === "notify") color = "#c084fc";
    else if (kind === "repair") color = "#fbbf24";
    else if (kind === "inspect") color = "#22c55e";
    else if (kind === "cleanup" || kind === "spill") color = "#14b8a6";
    else if (kind === "guard" || kind === "stabilize") color = "#f59e0b";

    if (category === "electrical" && kind === "general") kind = "isolate";
    if ((category === "fall protection" || category === "ladders" || category === "scaffolding") && kind === "general") kind = "guard";
    if ((category === "housekeeping" || category === "material storage") && kind === "general") kind = "cleanup";
    if (category === "chemicals" && kind === "general") kind = "spill";

    return {
      index,
      step,
      kind,
      color,
      shortLabel: `${index + 1}. ${String(step || "").replace(/\.$/, "")}`,
    };
  });
}

export function recommendNextTrainingTopic(summary) {
  const weakAreas = Array.isArray(summary?.weakAreas) ? summary.weakAreas : [];
  const firstWeak = weakAreas[0];
  if (!firstWeak?.category) return "general site hazard recognition";
  return `${firstWeak.category} hazard controls`;
}

export function summarizeTrainingEntries(entries = []) {
  const safeEntries = Array.isArray(entries) ? entries : [];
  const byCategory = new Map();
  let totalScore = 0;
  let hazardsIdentified = 0;
  let correctControlsSelected = 0;
  let unsafeActions = 0;
  let ruleChecksPassed = 0;
  let ruleChecksFailed = 0;
  let safeBranchCount = 0;
  let unsafeBranchCount = 0;
  let coachHintsUsed = 0;
  let explainersShown = 0;

  for (const entry of safeEntries) {
    const record = entry.oshaRecord || resolveOshaHazardRecord(entry);
    const category = record.category || "general";
    const score = Number(entry.training?.score || 0);
    totalScore += score;
    if (entry.training?.identified) hazardsIdentified += 1;
    if (entry.training?.controlled) correctControlsSelected += 1;
    unsafeActions += Number(entry.training?.unsafeActions || 0);
    ruleChecksPassed += Number(entry.training?.ruleChecksPassed || 0);
    ruleChecksFailed += Number(entry.training?.ruleChecksFailed || 0);
    safeBranchCount += Number(entry.training?.safeBranchCount || 0);
    unsafeBranchCount += Number(entry.training?.unsafeBranchCount || 0);
    coachHintsUsed += Number(entry.training?.coachHintsUsed || 0);
    explainersShown += Number(entry.training?.explainersShown || 0);

    if (!byCategory.has(category)) {
      byCategory.set(category, {
        category,
        total: 0,
        identified: 0,
        controlled: 0,
        unsafeActions: 0,
        ruleChecksPassed: 0,
        ruleChecksFailed: 0,
        score: 0,
      });
    }
    const bucket = byCategory.get(category);
    bucket.total += 1;
    bucket.score += score;
    if (entry.training?.identified) bucket.identified += 1;
    if (entry.training?.controlled) bucket.controlled += 1;
    bucket.unsafeActions += Number(entry.training?.unsafeActions || 0);
    bucket.ruleChecksPassed += Number(entry.training?.ruleChecksPassed || 0);
    bucket.ruleChecksFailed += Number(entry.training?.ruleChecksFailed || 0);
  }

  const weakAreas = Array.from(byCategory.values())
    .map((bucket) => ({
      ...bucket,
      identifyRate: bucket.total > 0 ? bucket.identified / bucket.total : 0,
      controlRate: bucket.total > 0 ? bucket.controlled / bucket.total : 0,
      rulePassRate: (bucket.ruleChecksPassed + bucket.ruleChecksFailed) > 0
        ? bucket.ruleChecksPassed / (bucket.ruleChecksPassed + bucket.ruleChecksFailed)
        : 0,
      averageScore: bucket.total > 0 ? bucket.score / bucket.total : 0,
    }))
    .sort((a, b) => {
      const scoreDiff = a.averageScore - b.averageScore;
      if (Math.abs(scoreDiff) > 0.001) return scoreDiff;
      const controlDiff = a.controlRate - b.controlRate;
      if (Math.abs(controlDiff) > 0.001) return controlDiff;
      return b.unsafeActions - a.unsafeActions;
    });

  const totalRuleChecks = ruleChecksPassed + ruleChecksFailed;
  const toPercentLabel = (value) => `${Math.round((Number.isFinite(value) ? value : 0) * 100)}%`;
  const summary = {
    totalHazards: safeEntries.length,
    hazardsIdentified,
    correctControlsSelected,
    unsafeActions,
    totalRuleChecks,
    ruleChecksPassed,
    ruleChecksFailed,
    safeBranchCount,
    unsafeBranchCount,
    coachHintsUsed,
    explainersShown,
    totalScore,
    weakAreas: weakAreas.filter((area) => area.total > 0).slice(0, 3),
  };
  summary.accH = summary.totalHazards > 0 ? hazardsIdentified / summary.totalHazards : 0;
  summary.accA = totalRuleChecks > 0 ? ruleChecksPassed / totalRuleChecks : 0;
  summary.accC = summary.totalHazards > 0 ? correctControlsSelected / summary.totalHazards : 0;
  summary.accHLabel = toPercentLabel(summary.accH);
  summary.accALabel = toPercentLabel(summary.accA);
  summary.accCLabel = toPercentLabel(summary.accC);
  summary.weaknessTags = summary.weakAreas.map((area) => `${area.category}-controls`);
  summary.reviewTopics = summary.weakAreas.map((area) => area.category);
  summary.recommendedNextTrainingTopic = recommendNextTrainingTopic(summary);
  return summary;
}
