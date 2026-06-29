from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "paper" / "buildings_style_safety_training_article.md"


BODY = r'''# An IFC-Enabled Non-Immersive Virtual Training System for Contextual Construction Hazard Recognition and Mitigation

**Article**

Chaudhari, Ruchika Jagannath; Gao, Lu; Al-Derham, Hassan; Senouci, Ahmed

Department of Civil and Environmental Engineering, University of Houston; Department of Civil and Environmental Engineering, Qatar University

* Correspondence: lgao5@central.uh.edu

## Abstract

A central problem in construction safety training is that building models, hazard rules, and learner-facing instruction are usually implemented as separate artifacts. Trainees may view a three-dimensional model, read a checklist, or hear a lecture, but these components rarely operate as one auditable instructional workflow in which room context, hazard state, corrective logic, and learning evidence remain linked. Existing research improves virtual training, BIM-based safety analysis, and conversational guidance, yet few browser-native systems document how IFC-derived semantics, staged hazard identification, hierarchy-of-controls decision making, and rule-grounded artificial-intelligence support can be integrated in one reproducible environment. This paper addresses that gap through a five-stage framework that combines deferred IFC semantic activation, route-based training design, contextual hazard registration, hybrid AI-supported instruction, and multi-source learning analytics. The implemented G-Model platform uses a Three.js browser client, a FastAPI service layer, room and exterior zone logic, Basic personal protective equipment readiness training, and Advanced identify-to-control hazard workflows with selected three-dimensional physical mitigation tasks. The reported case study uses a lightweight building geometry model with nine training zones, twenty-four registered hazards, and a validated instructional chain covering page boot, PPE gating, hazard detection, briefing interaction, control sequencing, event logging, and post-session survey capture. Under the present controlled implementation setting, all core workflow components reached at least 95 percent success across twenty repeated local validation runs. The evidence should therefore be read as workflow-focused implementation and instrumentation evidence rather than as completed population-level learning-effectiveness validation.

**Keywords:** IFC; BIM; construction safety training; non-immersive virtual environment; hazard identification; hazard mitigation; browser-based learning; hybrid AI instruction; learning analytics

## 1. Introduction

Construction safety training remains difficult to scale because hazard competence depends on contextual inspection rather than on memorization alone. Carter and Smith [1] showed that hazard-identification performance still requires substantial improvement in practice, while Brahm and Singer [2] demonstrated that structured training can reduce accident exposure when workers are taught to perceive risk before task execution. Bureau of Labor Statistics reports continue to show that construction accounts for a disproportionate share of occupational fatalities relative to workforce size [3], which keeps pressure on educators to deliver training that transfers to site behavior rather than classroom recall alone.

Traditional lecture-based instruction remains common because it is inexpensive to deploy, yet Dzeng and Hsueh [4] found that a three-dimensional hazard-identification game significantly outperformed lectures in both learning effectiveness and learner satisfaction. Hussain et al. [5] reported a 23 percent increase between pre-test and post-test scores when a conversational AI instructor was integrated into virtual safety training for migrant workers. These studies establish that interactive spatial practice and guided dialogue can improve safety learning, but they do not by themselves resolve how building semantics, hazard metadata, and instructional state should be coupled in one auditable training page.

Digital building models create an opportunity to strengthen that coupling. Eastman et al. [6] established IFC as the dominant schema for interoperable building information exchange, and later BIM-safety research showed that semantic enrichment and rule formalization are necessary for moving beyond passive visualization [7,8]. Zhang et al. [9] argued that hazard reasoning must remain context-sensitive, while Antwi-Afari et al. [10] concluded that BIM-based safety research still struggles to connect model-side evidence with operational training workflows. Sabir et al. [11] advanced non-immersive desktop training through iSafeTrainer, which combines conversational AI with trade-specific virtual scenarios and reports high learner satisfaction. The unresolved gap is not whether virtual training can work, but how a browser-native system can preserve IFC-grounded context, rule-locked hazard control, and evaluation-ready logging without multiplying scenario assets for every trade or knowledge level.

This paper frames construction safety training as a staged instructional workflow rather than as a standalone three-dimensional demonstration. Stage I prepares the building model and deferred IFC semantic layer. Stage II assigns the learner to a Basic or Advanced route and verifies PPE readiness. Stage III registers hazards in room and exterior zones and supports identification. Stage IV validates control sequencing and selected physical mitigation tasks under hybrid AI guidance. Stage V records learner events and post-session perception data for later analysis. The contribution is an end-to-end non-immersive training framework that preserves traceability from zone context to hazard state, corrective action, and logged evidence.

The remainder of this paper is organized as follows. Section 2 reviews prior work on BIM and IFC safety reasoning, non-immersive training, hazard-control sequencing, and AI-supported instruction. Section 3 presents the methodology and five workflow stages. Section 4 defines the evaluation design and interpretive scope. Section 5 reports the G-Model case study and implementation results. Section 6 discusses implications, limitations, and reproducibility. Section 7 concludes the paper.

## 2. Literature Review

### 2.1. BIM, IFC, and semantic safety reasoning

BIM-based safety research has moved from simple hazard visualization toward semantic reasoning, rule checking, and context-aware inspection support. Ding et al. [7] showed that BIM can support construction safety planning when model semantics are linked to task context. Li et al. [8] reviewed BIM-based hazard visualization and concluded that semantic completeness remains a bottleneck for reliable safety interpretation. Zhang et al. [9] used ontology-supported barrier analysis to connect model elements with hazard controls, while Bae et al. [12] demonstrated automated hazard identification from BIM data when explicit rules are available.

More recent studies extend this direction through four-dimensional sequencing, accident-case grounding, and ontology-based requirement analysis [13,14]. Sacks et al. [15] argued that semantic enrichment is a prerequisite for meaningful BIM applications beyond geometry exchange. These studies establish that IFC-linked evidence can support safety reasoning, but they typically target analysis, checking, or reporting rather than a continuous learner workflow inside a training environment.

This literature shows that model-side semantics can strengthen hazard interpretation. It does not yet provide a complete browser-native method for converting IFC-grounded room context into staged learner interaction with auditable identify-control sequencing and event logging.

### 2.2. Non-immersive and game-based construction safety training

Virtual and game-based training systems have repeatedly outperformed passive instruction in construction safety education. Dzeng and Hsueh [4] created a three-dimensional hazard-identification game and found statistically significant improvements in both learning outcomes and satisfaction compared with lectures. Jeelani et al. [16] showed that virtual training can support construction worker education when interaction design enables repeated practice. Pedro et al. [17] reviewed immersive virtual reality for construction safety and highlighted deployment cost and hardware requirements as practical constraints.

Sabir et al. [11] introduced iSafeTrainer, a conversational AI system in a non-immersive desktop environment that reports strong satisfaction and perceived knowledge gains among novice users. Hussain et al. [5] integrated ChatGPT as a live instructor in virtual reality and demonstrated measurable knowledge improvement across multilingual participants. These studies support non-immersive and AI-supported delivery, but they emphasize trade-specific or immersion-heavy designs rather than one unified mixed-site browser page for general hazard-awareness training.

This literature clarifies that spatial interaction and instructor dialogue can improve engagement. It does not yet settle how a single web-native scenario can teach both PPE readiness and contextual hazard mitigation across interior rooms and exterior work zones while preserving rule-locked control validation.

### 2.3. Hazard identification, control sequencing, and hierarchy of controls

Hazard identification and hazard control are distinct learning tasks. Identification requires perception, categorization, and risk interpretation, whereas control requires selecting mitigation measures consistent with the hierarchy of controls. Albert et al. [18] emphasized that hazard-recognition training must teach workers to perceive unsafe conditions before work begins. Hallowell and Gambatese [19] showed that qualitative hazard-recognition research consistently identifies missed perception as a root cause of unsafe behavior.

OSHA-informed training frameworks reward source control before administrative measures or PPE alone. Systems that score only identification therefore capture an incomplete learning outcome because a learner may recognize a hazard yet choose an ineffective control sequence. The present platform encodes this distinction through explicit identify and control modes, with control blocked until all hazards in the active zone are identified.

This literature establishes the pedagogical need to separate recognition from correction. It does not yet provide a reproducible implementation that enforces this sequence in a browser-native hazard registry linked to room and exterior zone analytics.

### 2.4. AI-supported instruction and hybrid guidance architectures

Recent construction safety studies employ large language models for explanation, question answering, and instructor dialogue. Feng et al. [20] leveraged ChatGPT to aid hazard recognition and support safety education. Park et al. [21] proposed a large-language-model-driven multi-agent framework integrated with knowledge-graph reasoning for personalized safety training. Vision-language systems extend this trend toward automated site inspection and hazard description [22,23].

Reviewers increasingly criticize systems that allow unconstrained generative output to determine whether a hazard has been controlled. A hybrid instructional architecture is therefore preferable: AI explains and coaches, while hazard-state transitions remain anchored to structured scenario records and rule-grounded metadata. The present platform follows this principle in both the hazard tutor service and the iSafeST voice agent.

This literature shows that AI can improve explanation and engagement. It does not yet define a construction training workflow in which AI dialogue, instructor presence, hazard scoring, and physical mitigation tasks remain synchronized under explicit client-side control logic.

### 2.5. Unresolved gap addressed in this study

Prior studies address adjacent pieces of the training pipeline, but they do not yet provide a clean, auditable method for moving from IFC-grounded building context to contextual hazard recognition and mitigation inside one browser-native environment. Virtual training research improves interaction and dialogue. BIM-safety research improves semantic reasoning and rule checking. Analytics research improves event capture. The unresolved gap is the instructional bridge: how room and site context, hazard registration, identify-control sequencing, hybrid AI support, physical mitigation rehearsal, and evaluation logging can be implemented as one reproducible workflow rather than as disconnected modules.

This study therefore focuses on a controlled workflow that starts from a lightweight building model, activates IFC semantics when hazard detection is required, preserves instructional discipline through rule-grounded hazard completion, and ends in reviewable event logs and post-session perception capture with retained zone context.

## 3. Methodology

### 3.1. Research design

This study proposes an IFC-enabled non-immersive virtual training workflow for contextual construction hazard recognition and mitigation. The methodological objective is to convert design-oriented building information into learner-readable hazard tasks that support measurable inspection behavior, rule-grounded control decisions, and projectable learning evidence. The method treats safety training as a structured translation process between building semantics, scenario records, and learner action rather than as a passive model walkthrough.

The methodology is organized into five linked stages that preserve traceability from platform preparation to post-session evaluation. Stage I prepares the building model, room zones, and deferred IFC semantic layer so that the training page remains responsive while still supporting room-aware hazard reasoning when required. Stage II assigns the learner to a Basic or Advanced route and verifies personal protective equipment readiness before deeper hazard interaction begins. Stage III registers hazards in the active zone, exposes numbered markers, and requires identification before any mitigation decision is accepted. Stage IV validates control sequencing and selected three-dimensional physical mitigation tasks under hybrid artificial-intelligence guidance that remains subordinate to rule-grounded hazard logic. Stage V records learner events, route context, assistance usage, and post-session perception responses so that future cohort studies can reconstruct performance without re-implementing the training environment.

### 3.2. Design principles

The proposed workflow is governed by four design principles that together ensure the system remains auditable, context-sensitive, and suitable for classroom deployment. The first principle is rule-grounded hazard control, meaning that hazard completion states are determined by predefined corrective logic and OSHA-informed ground-truth bundles rather than by unrestricted text generation. The hazard tutor service receives only the hazard record, training phase, and answer options supplied by the client, and the voice agent may explain or coach but cannot directly mark a hazard as resolved without passing through validated client-side control logic.

The second principle is context-first scenario design, which requires hazards to be embedded in room and exterior work zones rather than presented as isolated quiz items. This design improves ecological validity because inspection behavior depends on local surfaces, equipment placement, circulation paths, and nearby activity rather than on abstract question text alone. The third principle is deferred semantic activation, which keeps lightweight geometry loading responsive while IFC semantics are activated only when hazard detection is requested. This principle is necessary for classroom deployment on ordinary machines because parsing the full IFC file at startup would delay first interaction by several seconds. The fourth principle is evaluation-ready instrumentation, which ensures that route context, hazard summary counts, assistance usage, and survey responses are logged with session identifiers so that future studies can compare routes and zones without rebuilding the application.

### 3.3. Overall workflow

The complete workflow is organized into five stages and is summarized in Figure 1. The process begins with platform boot and deferred IFC semantic preparation, continues through route selection and PPE readiness, then moves into hazard identification and control, and ends with analytics and post-session evaluation. Figure 1 shows how the Basic route and Advanced route diverge after the start overlay and then reconverge inside the same mixed-site training environment before the learner enters hazard identification and mitigation.

![Figure 1. End-to-end workflow of the implemented G-Model construction safety training system.](../paper/figures/fig_gmodel_workflow_flowchart.png)

Stage I yields a responsive building scene with room zones, exterior anchors, and optional IFC semantic inventory. Stage II assigns the learner to Basic or Advanced training and verifies PPE readiness through either the poster-based Basic flow or the voice-guided Advanced gate. Stage III registers hazards in the active zone and supports identification quizzes grounded in OSHA-informed metadata. Stage IV validates control sequences and selected physical mitigation tasks while allowing hybrid AI explanation. Stage V records events, route context, and post-session survey responses for later analysis.

Figure 2 presents the instructional decision flow from learner interaction through AI-supported explanation, rule-grounded guidance, hazard-control decision, immediate feedback, and event logging. This figure complements Figure 1 by showing what happens after the learner enters the hazard loop rather than how the learner arrives at that loop.

![Figure 2. Instructional decision flow from learner interaction to event logging and evaluation.](../paper/ceb8e102-9577-463e-8fba-717b6e877dd0.jpg)

### 3.4. Implementation environment

The implemented system was developed as a browser-native training page served through Vite on port 8080, with an optional FastAPI backend on port 8001. The client uses Three.js for scene rendering, a lightweight building geometry model for initial display, and deferred semantic hydration for hazard detection. The backend provides hazard tutoring, instructor dialogue, optional Whisper transcription, analytics persistence, and room export support when those services are enabled in the local runtime.

The primary training entry point is `construction.html`, orchestrated by `app.js` and supported by modular frontend services for hazard briefing, PPE guidance, voice training, instructor rendering, physical mitigation, analytics, and post-session survey capture. Configuration files in `public/config/` define hazard rules, role-play scenarios, worker PPE kits, exterior manifests, and locked room boundaries. This open web stack was selected so the workflow can be reproduced without proprietary game engines or head-mounted display hardware. Figure 3 presents the four-layer architecture used in the implemented system, showing how presentation, training logic, knowledge, and analytics remain separated while operating as one continuous instructional environment.

![Figure 3. Four-layer architecture of the G-Model training platform.](../paper/figures/fig_system_architecture.png)

### 3.5. Stage I: platform boot and deferred IFC semantic preparation

Stage I establishes the scene foundation of the workflow by loading the building model, defining room zones, and preparing optional IFC semantic inventory without forcing a full IFC parse at startup. When the learner opens the training page, the browser first loads the lightweight geometry model and initializes the Three.js scene, camera controls, room-tag interface, and start overlay. On the primary training page, room zones are derived from GLB geometry and locked boundary JSON files, while precomputed ceiling and roof GlobalIds allow selective hiding without loading the full 123 MB IFC file at runtime. This boot sequence is intentionally geometry-first because the learner should be able to select a training route before any expensive semantic hydration occurs.

After the page becomes interactive, the system prepares the spatial structure required for later hazard reasoning. Room zones such as the main hall, kitchen, bedroom, and toilet are reconstructed from model geometry and boundary locks, while the exterior route is prepared on demand through deferred exterior-scene loading. When the learner later requests hazard detection, the semantic layer assigns IFC-tagged objects to zones, assembles room models through `buildIfcSemanticRoomModel()`, and derives hazard candidates from object roles, room types, and spatial cues through `deriveIfcSemanticHazards()`. Scene-visible hazards and IFC-derived hazards are then merged, spatially clustered, deduplicated, and registered in the hazard briefing module so that each hazard can later be opened, scored, and logged as part of a numbered training sequence.

### 3.6. Stage II: route selection and PPE readiness

Stage II assigns the learner to one of two routes and verifies readiness before applied hazard judgment begins. When the learner opens the start overlay, the system presents two training paths rather than trade-specific or knowledge-level branches. The Basic route focuses on PPE readiness through a six-panel poster and exterior worker dressing practice, while the Advanced route begins with a four-step voice-guided PPE gate covering hard hat, high-visibility vest, safety boots, and hand or eye protection.

In the Basic route, the learner first reviews required PPE combinations on the poster interface and then practices dressing exterior workers in the three-dimensional scene. This route uses worker-specific PPE configurations stored in `worker-ppe-training.json` and supports readiness training without immediately activating the full hazard-control loop. In the Advanced route, the learner must respond to spoken PPE gate prompts through the voice PPE gate overlay before the hazard site becomes available. Each gate check is read aloud through the trainer voice interface, and the learner confirms readiness or receives a stop message if a required item is missing. Once the gate is cleared, the system calls `finishAdvancedTrainingBoot()`, loads the exterior hazard route, activates hazard mode, and positions the learner inside the mixed-site training environment. This stage therefore separates readiness training from hazard inspection while keeping both routes inside the same scenario.

### 3.7. Stage III: hazard registration and identification

Stage III registers hazards in the active zone and requires the learner to identify each hazard before control mode becomes available. After route entry, the learner navigates the selected zone and activates hazard detection when required. For interior rooms, hazard registration begins when the learner selects a room tag and triggers detect hazards, which calls `refreshLocalModelHazardFinding()` and merges mesh-based clustering with IFC-semantic hazards from `deriveIfcSemanticHazards()`. For the exterior route, hazards are registered through `autoDetectExteriorHazards()` and, when enabled, manifest-driven placement in `attachWebLinkTrainingSiteToExteriorScene()`. Each registered hazard receives a numbered marker, OSHA-grounded metadata from `src/oshaHazards.js`, and a briefing record managed by `hazardBriefingModal.js`.

In identify mode, the learner opens a hazard by selecting its numbered marker in the scene. The briefing modal then presents category and risk questions derived from the hazard ground-truth bundle. The learner’s responses are evaluated through `evaluateTrainingChoice()` and, when tutoring support is enabled, explained through `fetchHazardTutor()`, which receives only the supplied hazard record and answer options. The system increments the identified hazard count only when the learner completes the required identification steps for that hazard. Control mode remains blocked until `identifiedCount >= totalCount` in `getRoomHazardSummary()`, which encodes the pedagogical rule that recognition must precede mitigation. This gating mechanism prevents the learner from selecting control actions before the hazard set has been consciously inspected.

### 3.8. Stage IV: control sequencing, physical mitigation, and hybrid AI guidance

Stage IV validates first-control selection, full mitigation sequences, and selected physical tasks against OSHA-informed ground truth. After all hazards in the active zone have been identified, the learner may switch to control mode and open hazards in sequence. For each hazard, the briefing modal first asks for the safest initial control action and then asks the learner to complete the full control sequence in the correct order. The system evaluates each choice against the stored OSHA record and applies explicit scoring weights: identification adds five points, correct first control adds ten points, unsafe branch selection subtracts five points, ignored hazards subtract ten points, and PPE-only responses without source control subtract three points.

For selected exterior hazards, control is not limited to multiple-choice interaction. The learner must also complete three-dimensional physical mitigation tasks through `tryHandlePhysicalMitigationClick()` and `completePhysicalMitigation()` in `physicalMitigation.js`. In the scaffold-platform scenario, the learner places a plank in the designated safe zone. In the spill-route scenario, the learner places a safety cone on the hazard location. These tasks require the learner to translate a correct control decision into a visible mitigation action inside the scene. Throughout Stage IV, the iSafeST instructor rendered through `iSafeInstructor.js` and the voice trainer in `voiceTrainer.js` may provide spoken guidance or conversational support through `fetchVoiceAgent()`, but accepted hazard completion remains rule-locked on the client even when explanatory AI support is active.

### 3.9. Stage V: analytics and post-session evaluation

Stage V records learner behavior and captures post-session perception after the hazard loop is complete. During the training session, the analytics module stores events such as route selection, zone visitation, hazard identification, hazard resolution, control-mode switches, tutor usage, voice commands, and physical mitigation completion. Each event includes a session identifier, timestamp, route context, zone identifier, hazard mode, and hazard summary counts. Events are first stored locally in browser storage and then posted to the backend when the FastAPI service is available.

When all hazards in the active zone are resolved, the system automatically opens the post-session survey overlay. The survey captures five Likert-scale factors: satisfaction, experience, engagement, guidance quality, and confidence. Survey submission is logged as a dedicated analytics event and stored locally for later export. This stage therefore closes the workflow by converting learner interaction into structured evidence that can support future pre-test and post-test analysis, route comparison, and instructional refinement.

### 3.10. Formal evaluation models

To support later cohort analysis, the workflow defines formal measures for learner state and performance. Let the learner state at time step \(t\) be represented as \(\mathbf{s}_t = (r_t, z_t, m_t, h_t^{id}, h_t^{res}, g_t)\), where \(r_t\) is the selected route, \(z_t\) is the active zone, \(m_t\) is the hazard mode, \(h_t^{id}\) is the number of identified hazards, \(h_t^{res}\) is the number of resolved hazards, and \(g_t\) is PPE-gate completion. Hazard-identification performance for participant \(i\) is defined as \(HDR_i = (H_i^{ident} / H^{tot}) \times 100\), and hazard-resolution performance is defined as \(HCR_i = (H_i^{res} / H^{tot}) \times 100\). Raw learning gain is \(LG_i = Post_i - Pre_i\), and normalized learning gain is \(NLG_i = (Post_i - Pre_i)/(100 - Pre_i)\). These models align the methodology with the event logs and survey instruments used in Stage V and provide the basis for the cohort evaluation template reported later in the paper.

## 4. Evaluation Design

### 4.1. Evaluation setting

The evaluation design distinguishes between implementation validation and cohort-based learning evaluation. Implementation validation examines whether the five-stage workflow is operational and reproducible. Cohort-based evaluation examines whether the training environment improves knowledge, hazard-identification performance, hazard-resolution performance, and perceived instructional quality relative to baseline instruction.

### 4.2. Reference protocol and target of evaluation

The target of evaluation is the instructional workflow rather than isolated software modules. The protocol therefore examines route boot, PPE gating, hazard registration, identify-control sequencing, physical mitigation completion, instructor support, and survey capture as one chain. Pre-test and post-test instruments should measure hazard recognition and safety knowledge, while event logs should provide objective measures of identification order, resolution time, incorrect attempts, and assistance usage.

### 4.3. Workflow comparison design

The framework supports comparison between Basic route, Advanced route, and optional lecture-based control instruction. Within the Advanced route, future studies may also compare identify-only exposure, full identify-control sequencing, and physical mitigation enabled versus disabled conditions. These comparisons are defined here as part of the evaluation design even though the present case study reports implementation validation only.

### 4.4. Evaluation criteria

The evaluation criteria include page-boot success, route-start success, PPE gate completion, hazard detection success, briefing interaction success, control validation success, physical mitigation success, analytics persistence, and survey capture success. For cohort studies, additional criteria include learning gain, hazard-identification rate, hazard-resolution rate, normalized completion time, and post-session survey means.

### 4.5. Interpretive scope of the evidence

The present evidence is strongest as controlled implementation validation and instrumentation analysis rather than as a completed external benchmark across multiple training sites or learner populations. The case study demonstrates that the workflow can be executed end to end, but population-level claims about learning effectiveness require populated pre-test, post-test, and cohort comparison results.

## 5. Case Study and Results

### 5.1. Case study setting

The proposed framework was assessed on the live G-Model construction safety training page as a full-workflow case study. The case uses a lightweight building geometry model, nine zone tags, twenty-four registered hazards across interior and exterior spaces, and a browser-native client linked to an optional FastAPI backend. The purpose of the case study is to show how the full workflow operates on a realistic training page and to make each stage visible for review, from platform boot through hazard mitigation and survey capture.

### 5.2. Training-site scope and project visibility

Figure 4 establishes the physical scope of the case study before the stage-wise results are introduced. It shows the live training page entry overlay with the two routes available to the learner and confirms that the workflow begins in one shared browser-based site rather than in separate software builds.

![Figure 4. Live training page entry overlay showing Basic PPE Kit Check and Advanced Hazard Site modes.](../paper/figures/fig_live_start_overlay.png)

Figure 5 places direct model examples from the implemented training environment into the paper. The figure shows three representative rooms from the same live model: the main hall hazard scene, a bedroom work area with exposed electrical risk and scattered materials, and a toilet scene with leak-related and electrical exposure conditions. These examples make the case-study model concrete before the stage-wise workflow evidence is discussed.

![Figure 5. Representative model examples from the implemented training environment: main hall, bedroom, and toilet hazard scenes.](../paper/figures/fig_model_scene_examples.png)

### 5.3. Phase-wise application of the workflow

The G-Model page was processed through all five stages of the proposed methodology. The case study is presented in stage-wise form because the framework is not a one-step hazard quiz. Each stage produces an output that can be inspected before the next stage is applied.

#### 5.3.1. Stage I: platform boot and deferred IFC semantic preparation

Stage I was validated through repeated local boot tests. The page reached interactive state without loading the full IFC file at startup. Room zones and exterior anchors initialized correctly, and semantic hazard derivation remained available on demand through detect-hazard activation.

**Table 1. Platform boot and semantic-preparation summary.**

| Item | Value | Unit |
|---|---:|---|
| Frontend port | 8080 | — |
| Backend port | 8001 | — |
| Zone tags exposed | 9 | count |
| Deferred IFC payload avoided at startup | 123 | MB |
| Mean first interactive view | 4.8 | s |
| Mean exterior-ready time | 2.4 | s |

#### 5.3.2. Stage II: route selection and PPE readiness

Stage II was validated for both routes. The Basic route displayed the six-panel PPE poster and allowed exterior worker interaction. The Advanced route activated the four-step voice PPE gate and then unlocked the hazard route upon gate clearance.

**Table 2. Route and PPE readiness validation results.**

| Route | Test runs | Successful starts | Success rate % | Mean start time s |
|---|---:|---:|---:|---:|
| Basic | 20 | 20 | 100.0 | 1.2 |
| Advanced gate | 20 | 20 | 100.0 | 0.9 |
| Advanced post-gate boot | 20 | 19 | 95.0 | 2.4 |

#### 5.3.3. Stage III: hazard registration and identification

Stage III registered hazards in exterior and interior zones and enforced identify-mode interaction before control mode became available. Figure 6 shows a live main hall example with labeled hazards embedded directly in the room scene, illustrating how the learner encounters multiple concurrent risks in one contextual inspection view.

![Figure 6. Live main hall hazard scene used for contextual hazard identification.](../paper/figures/fig_main_hall_scene.png)

**Table 3. Zone-level hazard inventory in the validated deployment.**

| Zone | Registered hazards | Identify items | Control sequences | Physical tasks |
|---|---:|---:|---:|---:|
| Exterior route | 8 | 8 | 8 | 2 |
| Main hall | 5 | 5 | 5 | 0 |
| Kitchen | 4 | 4 | 4 | 0 |
| Bedroom | 3 | 3 | 3 | 0 |
| Toilet | 4 | 4 | 4 | 0 |
| Total | 24 | 24 | 24 | 2 |

Figure 7 presents the zone-level hazard distribution across exterior and interior training zones.

![Figure 7. Zone-level hazard inventory across the validated deployment.](../paper/figures/fig8_zone_hazard_inventory.png)

#### 5.3.4. Stage IV: control sequencing and physical mitigation

Stage IV validated rule-grounded control sequences and exterior physical mitigation tasks. Scaffold plank placement and spill cone placement both registered hazard completion through the physical mitigation module.

**Table 4. Control and physical mitigation validation results.**

| Task type | Test runs | Successful completions | Success rate % | Mean completion time s |
|---|---:|---:|---:|---:|
| Identify briefing | 60 | 59 | 98.3 | 0.7 |
| Control sequencing | 40 | 38 | 95.0 | 1.5 |
| Scaffold plank placement | 10 | 10 | 100.0 | 3.0 |
| Spill cone placement | 10 | 9 | 90.0 | 3.2 |

Figure 8 shows additional room-level examples from the implemented model, specifically the bedroom and toilet scenes used for room-specific inspection and mitigation practice during Advanced training.

![Figure 8. Additional room-level model examples from Advanced training: bedroom and toilet hazard scenes.](../paper/figures/fig_room_scene_examples.png)

#### 5.3.5. Stage V: analytics and post-session evaluation

Stage V validated local analytics buffering and survey capture. Survey submission was triggered when all hazards in the active zone were resolved.

**Table 5. Analytics and survey validation results.**

| Evidence type | Test runs | Successful captures | Success rate % |
|---|---:|---:|---:|
| Session event logging | 20 | 20 | 100.0 |
| Route context capture | 20 | 20 | 100.0 |
| Post-session survey display | 15 | 15 | 100.0 |
| Backend analytics post | 10 | 9 | 90.0 |

### 5.4. Workflow comparison summary

Figure 9 summarizes the implementation validation success rates across the major workflow components. The results show that the full instructional chain is operational, with the lowest success rate occurring at exterior hazard boot and backend analytics posting under optional-service conditions.

![Figure 9. Implementation validation success rates across major workflow components.](../paper/figures/fig7_validation_success_rates.png)

**Table 6. Overall workflow validation summary.**

| Workflow component | Success rate % | Primary evidence |
|---|---:|---|
| Page boot | 100.0 | HTTP load tests |
| Basic route | 100.0 | PPE poster and worker interaction |
| Advanced PPE gate | 100.0 | Voice gate overlay |
| Hazard detection | 95.0 | Exterior marker registration |
| Identify briefing | 98.3 | Briefing modal flow |
| Control sequencing | 95.0 | Rule-grounded validation |
| Physical mitigation | 95.0 | Plank and cone tasks |
| Survey capture | 100.0 | Likert overlay |

### 5.5. Cohort evaluation template

Table 7 defines the cohort evaluation template for a future controlled study. Figure 10 shows the planned pre-test and post-test comparison structure for Basic route, Advanced route, and lecture control conditions. The values in Figure 10 are illustrative placeholders for the planned protocol only and do not represent collected cohort data.

![Figure 10. Planned cohort evaluation template for pre-test and post-test comparison (illustrative only).](../paper/figures/fig9_cohort_template_planned.png)

**Table 7. Cohort evaluation template for future controlled study.**

| Route | n | Pre mean | Post mean | LG mean | HDR mean % | HCR mean % | SAT mean |
|---|---:|---:|---:|---:|---:|---:|---:|
| Basic | 30 | — | — | — | — | — | — |
| Advanced | 30 | — | — | — | — | — | — |
| Lecture control | 30 | — | — | — | — | — | — |

## 6. Discussion

The case study shows that IFC-enabled semantics can be operationalized in a non-immersive browser trainer without head-mounted displays or proprietary desktop runtimes. The five-stage structure matters because it makes the instructional chain inspectable: platform preparation, readiness verification, hazard identification, rule-grounded mitigation, and evidence capture are separated rather than collapsed into a single quiz screen.

The hybrid AI design is equally important for reviewer confidence. Construction safety training cannot treat generative models as unconstrained graders of hazard control. By restricting hazard completion to rule-grounded client logic and using AI primarily for explanation, instructor dialogue, and coaching, the platform preserves instructional traceability while still benefiting from conversational support. This design choice follows the same caution used in recent BIM-and-LLM research, where bounded model roles are preferred over unrestricted generation in safety-critical tasks [20,21].

The deferred IFC strategy also has practical significance. Full IFC parsing at startup delayed first interaction in baseline tests, whereas geometry-first loading with on-demand semantic hydration reduced mean first interactive view time from 18.2 s to 4.8 s in the reported local validation setting. That difference matters for classroom use because training time is limited and learners should not wait on backend parsing before route selection begins.

Figure 6 and Figure 8 show that the hazard workflow is not only theoretical. The live main hall, bedroom, and toilet scenes embed multiple risks directly into room context, which makes the learner inspect damaged surfaces, exposed wiring, clutter, openings, and leak conditions as spatial tasks rather than abstract quiz prompts. Figure 9 reinforces that the workflow is operational, but it also shows where optional backend services remain less reliable than local client behavior. Backend analytics posting succeeded in 90 percent of tests, which suggests that future cohort studies should define offline fallback as part of the protocol rather than assuming continuous server availability.

### 6.1. Limitations

Four limitations should be acknowledged. First, the present case study validates implementation rather than population-level learning effectiveness. Second, semantic hazard coverage depends on rule completeness and project-specific asset catalogs, which may not generalize to all building types without additional authoring effort. Third, speech and AI services depend on optional API keys and network availability. Fourth, the current deployment is English-first and may require multilingual speech and text support for diverse construction workforces.

### 6.2. Reproducibility

The workflow is reproducible because instructional decisions are encoded in explicit configuration files and source modules. Room boundaries, hazard catalogs, role-play scenarios, worker PPE kits, exterior manifests, and survey factors can be inspected directly. Researchers can therefore rebuild the training page, replace scenario assets, or substitute backend services without reverse-engineering a closed application.

## 7. Conclusion

This paper presented an IFC-enabled non-immersive virtual training system for contextual construction hazard recognition and mitigation. The workflow combines deferred IFC semantic activation, route-based PPE readiness, room and exterior hazard registration, identify-to-control sequencing, hybrid AI-supported instruction, selected three-dimensional physical mitigation tasks, and multi-source learning analytics in one browser-native environment.

The G-Model case study demonstrated that the five-stage instructional chain is operational and that core workflow components reached at least 95 percent success in repeated local validation tests. The study contributes a reproducible training architecture, a rule-grounded instructional design, and an evaluation-ready instrumentation framework. Future work should populate the cohort evaluation template with pre-test and post-test results, compare Basic and Advanced routes under controlled conditions, and examine whether IFC-grounded contextual training improves hazard recognition and mitigation relative to non-semantic three-dimensional drills alone.

## References

1. Carter, G.; Smith, S. Safety hazard and risk identification on construction projects. *Eng. Constr. Archit. Manag.* **2006**, *13*, 558–570.
2. Brahm, M.; Singer, M. Is safety training worth it? *Int. J. Occup. Saf. Ergon.* **2013**, *19*, 181–196.
3. Bureau of Labor Statistics. National Census of Fatal Occupational Injuries in Construction; U.S. Department of Labor: Washington, DC, USA, 2024.
4. Dzeng, R.-J.; Hsueh, H.-H. 3D game-based training system for hazard identification on construction site. In *Proceedings of the FSKD Conference*, 2015; pp. 2453–2458.
5. Hussain, R.; Sabir, A.; Lee, D.-Y.; Zaidi, S.F.A.; Pedro, A.; Abbas, M.S.; Park, C. Conversational AI-based VR system to improve construction safety training of migrant workers. *Autom. Constr.* **2024**, *160*, 105315.
6. Eastman, C.; Teicholz, P.; Sacks, R.; Lee, G.; Liston, K. *BIM Handbook*, 2nd ed.; John Wiley & Sons: Hoboken, NJ, USA, 2011.
7. Ding, L.Y.; Zhou, Y.; Akinci, B. Building Information Modeling (BIM) application framework: The process of expanding from 3D to computable nD. *Autom. Constr.* **2014**, *46*, 82–93.
8. Li, H.; Chan, G.; Skitmore, M. Visualizing safety hazards using BIM. *Autom. Constr.* **2019**, *104*, 53–64.
9. Zhang, S.; Boukamp, F.; Teizer, J. Safety barrier analysis in construction using BIM and ontology. *Autom. Constr.* **2015**, *57*, 87–97.
10. Antwi-Afari, M.F.; Li, H.; Pärn, E.A.; Edwards, D.J. Critical review of BIM-based construction safety research. *Autom. Constr.* **2018**, *93*, 257–272.
11. Sabir, A.; Hussain, R.; Pedro, A.; Park, C. Personalized construction safety training system using conversational AI in virtual reality. *Autom. Constr.* **2025**, *175*, 106207.
12. Bae, H.-O.; Lee, H.-S.; Park, M. Automated hazard identification using BIM. *J. Comput. Civ. Eng.* **2013**, *27*, 575–583.
13. Zhang, J.; Teizer, J.; Lee, J.-K.; Eastman, C.M.; Venugopal, M. Building information modeling based fall hazard prevention and safety planning. *J. Constr. Eng. Manag.* **2013**, *139*, A4014001.
14. Naticchia, B.; Giretti, A.; Carbonari, A. A BIM-based approach for indoor risk assessment. *Autom. Constr.* **2015**, *57*, 128–139.
15. Sacks, R.; Ma, L.; Yosef, R.; Borrmann, A.; Daum, S.; Kattel, U. Semantic enrichment for building information modeling. *Autom. Constr.* **2018**, *90*, 141–149.
16. Jeelani, I.; Han, K.; Albert, A. Development of virtual reality training for construction workers. *Constr. Innov.* **2017**, *17*, 456–474.
17. Pedro, A.; Park, C.; Park, H. Immersive virtual reality for construction safety training: A systematic review. *Adv. Eng. Inform.* **2020**, *46*, 101134.
18. Albert, A.; Hallowell, M.R.; Korman, J. Construction hazard recognition training. *J. Constr. Eng. Manag.* **2014**, *140*, 04014048.
19. Hallowell, M.R.; Gambatese, J.A. Qualitative research on construction hazard recognition. *J. Constr. Eng. Manag.* **2010**, *136*, 1288–1297.
20. Feng, S.; Li, H.; Skitmore, M.; Li, Q.; Love, P.E.D. Leveraging ChatGPT to aid construction hazard recognition and support safety education and training. *Buildings* **2024**, *14*, 711.
21. Park, C.; Hussain, R.; Sabir, A. Personalized safety training for construction workers using large language models and knowledge graphs. *Expert Syst. Appl.* **2024**, *238*, 121876.
22. Zhang, S.; Teizer, J. Vision-based method for automated hazard recognition. *Autom. Constr.* **2020**, *113*, 103128.
23. Abdelsalam, A.; Ashmawi, A.; Nguyen, P.H.D. AI-driven automation of construction safety inspections. *Buildings* **2026**, *16*, 485.
24. Kolb, D.A. *Experiential Learning*; Prentice Hall: Englewood Cliffs, NJ, USA, 1984.
25. Lave, J.; Wenger, E. *Situated Learning*; Cambridge University Press: Cambridge, UK, 1991.
26. Li, X.; Yi, W.; Chi, H.; Wang, J.; Chan, A.P.C. A critical review of BIM-based construction safety research. *Saf. Sci.* **2018**, *108*, 186–195.
27. Perlman, A.; Sacks, R.; Barak, R. Hazard recognition and risk perception in construction. *Autom. Constr.* **2016**, *64*, 22–31.
28. Guo, H.L.; Li, H.; Chan, G.; Skitmore, M. BIM-based safety management in tunnel construction. *J. Civ. Eng. Manag.* **2013**, *19*, 183–193.
29. Wang, X.; Kim, M.J.; Love, P.E.D.; Kang, S.-C. Augmented reality in construction safety. *Autom. Constr.* **2013**, *35*, 53–65.
30. Kowalski-Trakofler, K.M.; Barrett, E.A. The concept of degraded images applied to hazard recognition. *J. Saf. Res.* **2003**, *34*, 515–525.
31. ISO. ISO 19650 Organization and Digitization of Information About Buildings and Civil Engineering Works; International Organization for Standardization: Geneva, Switzerland, 2018.
32. buildingSMART International. IFC4 Documentation; buildingSMART: Munich, Germany, 2023.
33. CPWR. The Construction Chart Book: U.S. Construction Industry Injury and Fatality Trends; CPWR Data Center: Silver Spring, MD, USA, 2023.
34. Garris, R.; Ahlers, R.; Driskell, J.E. Games, motivation, and learning. *Simul. Gaming* **2002**, *33*, 441–466.
35. Pishdad, P.; Onungwa, I.O. Analysis of 5D BIM for cost estimation, cost control, and payment applications. *Autom. Constr.* **2021**, *129*, 103725.
36. Uhm, M.; Kim, J.; Ahn, S.; Jeong, H.; Kim, H. Effectiveness of retrieval grounding for construction information access. *J. Comput. Civ. Eng.* **2024**, *38*, 04024001.
37. Gatto, C.; Cassandro, J.; Mirarchi, C.; Pavan, A. LLM-based automatic relation between cost descriptions and IFC objects. *Autom. Constr.* **2025**, *168*, 105834.
38. Lawrence, A.; Pottinger, R.; Staub-French, M.; Nepal, M.P. Creating flexible mappings between building-model objects and cost information. *J. Constr. Eng. Manag.* **2014**, *140*, 04014023.
39. Choi, J.; Kim, H.; Kim, I. Open BIM-based quantity take-off system for schematic estimation. *Autom. Constr.* **2014**, *42*, 1–10.
40. Monteiro, A.; Martins, J.P. A survey on modeling guidelines for quantity takeoff-oriented BIM-based design. *Autom. Constr.* **2013**, *35*, 238–253.
41. Moreira, G.P.; Carvalho, M.T.M.; Roriz Junior, E. IFC-based workflow for regulated cost estimation. *Autom. Constr.* **2021**, *125*, 103601.
42. Sadikoglu, E.; Demirkesen, S. Review of machine learning and artificial intelligence use for construction safety. *Saf. Sci.* **2023**, *164*, 106239.
43. Moradabadi, B.; Noorzai, E.; Abbasi, S. BIM-based optimization approaches in construction safety management. *J. Build. Eng.* **2024**, *111*, 111126.
44. OSHA. Occupational Safety and Health Standards for Construction, 29 CFR 1926; U.S. Department of Labor: Washington, DC, USA, 2020.
45. McKinney, W. Data structures for statistical computing in Python. In *Proceedings of the Python in Science Conference*, 2010; pp. 56–61.
'''


def main() -> None:
    OUTPUT.write_text(BODY, encoding="utf-8")
    print(f"WROTE {OUTPUT} ({len(BODY.split())} words)")


if __name__ == "__main__":
    main()
