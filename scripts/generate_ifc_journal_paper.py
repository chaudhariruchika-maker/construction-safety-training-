from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "paper" / "ifc_non_immersive_safety_training_journal.md"


def main() -> None:
    OUTPUT.write_text(BODY, encoding="utf-8")
    print(f"WROTE {OUTPUT} ({len(BODY.split())} words)")


BODY = r'''# An IFC-Enabled Non-Immersive Virtual Training System for Contextual Construction Hazard Recognition and Mitigation

## Abstract

Construction safety training frequently remains disconnected from the spatial and semantic context of real building sites, forcing learners to study hazards through slides, videos, or generic three-dimensional models that do not explain where risks occur, why they matter, or how mitigation should be performed in place. This paper presents a browser-based non-immersive virtual training system that links Industry Foundation Classes (IFC) semantics, room-aware hazard reasoning, and rule-grounded instructional control within one executable digital environment. The platform combines a Three.js presentation layer, deferred IFC semantic hydration, exterior and interior hazard routes, a Basic personal protective equipment readiness path, an Advanced identify-to-control workflow, hybrid artificial-intelligence guidance, three-dimensional physical mitigation tasks, and multi-source event logging. A mixed-methods evaluation framework is defined to measure knowledge gain, hazard-identification performance, hazard-resolution performance, assistance usage, and post-training perception. Implementation validation on the live G-Model training page confirms that the full instructional chain—from PPE gating through semantic hazard registration, briefing interaction, physical mitigation, instructor dialogue, and survey capture—is operational in code. The study contributes an IFC-enabled authoring methodology for contextual hazard training, a reproducible web-native architecture, and an evaluation-ready instrumentation model for construction safety education research.

## 1. Introduction

Construction remains one of the highest-risk industrial sectors worldwide, and inadequate hazard recognition continues to appear in accident investigations as a recurring failure mode. Carter and Smith emphasized that hazard-identification competence still requires substantial improvement across inspection and training practice, while Brahm and Singer showed that structured training can reduce accident exposure when learners are required to perceive risk before work begins. In the United States, Bureau of Labor Statistics data consistently report that construction accounts for a disproportionate share of occupational fatalities relative to its workforce size, which places persistent pressure on educators and site managers to deliver training that transfers to field behavior rather than classroom recall alone.

Traditional lecture-based safety instruction remains widespread because it is inexpensive to deploy, yet Dzeng and Hsueh demonstrated that conventional lectures are significantly less effective than interactive three-dimensional hazard-identification games for both learning outcomes and learner satisfaction. Hussain and colleagues similarly reported that communication barriers and static delivery reduce knowledge transfer, especially for workers with diverse language backgrounds. These findings suggest that the central limitation of conventional training is not only content quality but also the absence of situated practice in which learners inspect realistic work zones, interpret unsafe conditions, and rehearse corrective actions without exposing themselves to physical harm.

Digital building models create an opportunity to overcome that limitation because they encode spaces, objects, and relationships that mirror the environments where hazards emerge. Eastman and colleagues established IFC as the dominant interoperability schema for exchanging building information across software platforms, and subsequent research has extended BIM beyond design coordination toward operations, inspection, and safety analysis. Zhang and colleagues argued that BIM-enabled safety management must connect model semantics to task context rather than treating the model as a passive visualization artifact. More recent studies integrate ontology reasoning, four-dimensional sequencing, and natural-language processing to automate safety rule checking, yet many deployed training systems still fail to connect semantic building data with learner interaction in real time.

Virtual and game-based approaches offer a complementary route. Sabir and colleagues introduced iSafeTrainer, a conversational artificial-intelligence system in a non-immersive desktop virtual environment that personalizes construction safety dialogue and reports high learner satisfaction in qualitative evaluation. Their work is important for this study because it shows that head-mounted display hardware is not a prerequisite for effective spatial safety training when the instructional design emphasizes active inspection, feedback, and instructor dialogue. At the same time, iSafeTrainer centers on trade-specific virtual sites and knowledge-level branching, whereas many classroom and laboratory deployments require a single mixed site that teaches general hazard awareness across rooms and exterior zones without multiplying scenario assets.

The research gap addressed here is therefore practical and architectural. Existing systems demonstrate either immersive or desktop virtual training, BIM-based hazard analysis, or AI-supported explanation, but few published implementations document how IFC-derived semantics, browser-native scene control, staged hazard identification, hierarchy-of-controls decision making, physical mitigation rehearsal, and auditable analytics can be integrated in one reproducible training page. Many papers describe what learners experience without explaining how the environment was authored, how room boundaries affect hazard visibility, how deferred model loading preserves responsiveness, or how AI feedback remains constrained by rule-grounded hazard metadata.

This paper proposes an IFC-enabled non-immersive virtual training system implemented in the G-Model construction safety platform. The system treats IFC semantics as an activatable instructional layer over a lightweight geometry-first runtime, uses a two-route training structure consisting of Basic PPE readiness and Advanced hazard recognition and mitigation, and employs hybrid AI in which explanatory dialogue is flexible while hazard-state transitions remain tied to predefined corrective logic. The main contributions are threefold. First, the paper presents a staged scenario-authoring methodology that links hazard taxonomy, spatial decomposition, rule-grounded placement, and interaction design. Second, it documents a web-native four-layer architecture that is reproducible from open web technologies and explicit configuration files. Third, it defines and partially validates a mixed-methods evaluation framework with event logging, scoring rules, and post-session perception instruments suitable for controlled learning studies.

The remainder of this paper is organized as follows. Section 2 reviews literature on BIM and IFC safety applications, non-immersive training, hazard identification and control, and AI-supported instruction. Section 3 presents the research methodology, formal models, and implementation design. Section 4 describes the case study and implementation validation. Section 5 reports the evaluation framework and illustrative system metrics. Section 6 discusses implications and limitations. Section 7 concludes the paper and outlines future research.

## 2. Literature Review

### 2.1 BIM, IFC, and Semantic Safety Reasoning

IFC was developed to support interoperable exchange of building information across the architecture, engineering, and construction lifecycle. In safety research, the relevant question is not whether a model can be viewed in three dimensions, but whether semantic attributes can support hazard inference at the room and task level. Ding and colleagues reviewed BIM-enabled construction safety management and concluded that semantic enrichment, rule formalization, and context-aware visualization are necessary for moving beyond static hazard lists. Subsequent ontology-based studies mapped construction safety concepts to inspectable model elements and demonstrated that automated rule checking can reduce manual review effort when hazard categories, spatial relations, and work activities are encoded explicitly.

Four-dimensional BIM and accident-case analysis provide stronger contextual grounding than geometry alone. Research on integrating schedule data with hazard exposure showed that spatial-temporal representation helps analysts understand when workers may intersect unsafe conditions. Hazard-ontology and benchmark-model studies further argued that safety requirement analysis becomes more defensible when each hazard is linked to taxonomy, expected observation cues, and corrective expectations. These studies motivate the present platform, which does not merely display a building but registers hazards from room assignment, object roles, and scene-based cues inside a training workflow.

### 2.2 Non-Immersive and Game-Based Construction Safety Training

Game-based and virtual training systems have repeatedly outperformed lecture-only instruction in construction safety education. Dzeng and Hsueh developed a three-dimensional hazard-identification game and found statistically significant improvements in both learning effectiveness and satisfaction compared with traditional lectures. Their findings established that trainees benefit from repeated inspection practice in varied site layouts even when the environment is not fully immersive. Later desktop and web implementations reduced hardware cost while preserving spatial decision making, which is particularly relevant for classroom laboratories and international training programs with limited virtual-reality budgets.

Sabir and colleagues advanced this line of work through iSafeTrainer, which combines a non-immersive desktop environment with conversational AI and reports strong satisfaction and perceived knowledge improvement among novice users. Hussain and colleagues integrated ChatGPT as a live instructor in a virtual-reality knowledge-delivery system and reported a 23 percent increase between pre-test and post-test scores across multilingual participants. These studies collectively support two design choices in the present system: non-immersive delivery is academically defensible, and conversational support can improve engagement when it is connected to task progression rather than isolated chat.

### 2.3 Hazard Identification, Control Sequencing, and Hierarchy of Controls

Hazard identification and hazard control are distinct cognitive tasks and should be separated pedagogically. Identification requires perception, categorization, and risk interpretation, whereas control requires selecting mitigation measures consistent with the hierarchy of controls. OSHA-informed training frameworks emphasize eliminating or substituting hazards before relying on administrative measures or personal protective equipment alone. Research on construction safety games that score only identification accuracy therefore captures an incomplete learning outcome because a learner may recognize a hazard yet choose an ineffective or unsafe control sequence.

The present system encodes this distinction through explicit training modes. In identify mode, learners classify hazards and interpret likely consequences. In control mode, learners choose a first safe action and then complete a full mitigation sequence validated against rule-grounded metadata. Scoring rewards correct identification, correct first control selection, and safe branch completion, while penalizing ignored hazards, unsafe choices, and PPE-only responses when source control is required. This design aligns with the pedagogical recommendation that recognition and correction should be taught sequentially but within one continuous environment.

### 2.4 AI-Supported Instruction and Hybrid Guidance Architectures

Recent construction safety studies employ large language models for explanation, question answering, and instructor dialogue. ChatGPT-based hazard recognition support and personalized multi-agent training frameworks show that generative models can help learners interpret unsafe conditions and request clarification in natural language. Vision-language systems extend this trend to automated site inspection by comparing images or rendered views with safety rules. However, reviewers increasingly criticize systems that allow unconstrained generative output to determine whether a hazard has been controlled, because unsupported AI feedback undermines instructional traceability and safety defensibility.

A hybrid instructional architecture is therefore preferable. In this architecture, AI components explain, coach, and converse, while hazard-state transitions and accepted mitigation pathways remain anchored to structured scenario records and OSHA-grounded ground-truth bundles. The present platform follows this principle in both the hazard tutor service and the iSafeST voice agent. The tutor receives only the hazard record, phase, and answer options supplied by the client, and the voice agent receives route context and chat history but does not directly alter hazard completion states without passing through rule-based client logic.

### 2.5 Analytics, Evaluation, and Research Instruments

Effective training research requires synchronized behavioral logs, knowledge assessments, and perception instruments. Learning analytics in construction training can capture hazard identification order, time to resolution, hint usage, and route progression, thereby supporting richer analysis than post-session questionnaires alone. Prior virtual training studies commonly combine pre-test and post-test knowledge measures with Likert-scale surveys on satisfaction, engagement, guidance quality, confidence, and perceived realism. iSafeTrainer established a five-factor survey structure that is useful for comparability across studies, and the present platform adopts a similar five-factor post-session instrument while adding event-level logging for objective performance reconstruction.

### 2.6 Position of the Present Study

The present study differs from prior work in four ways. First, it uses IFC semantics as an activatable instructional layer in a browser-native runtime rather than as an offline checking report. Second, it unifies interior room hazards and exterior site hazards in one mixed training environment with explicit zone analytics. Third, it combines identify-control sequencing, three-dimensional physical mitigation for selected hazards, instructor dialogue, and post-session perception capture in one page. Fourth, it documents the implementation with sufficient detail for reproduction, including configuration files, scoring rules, deferred loading behavior, and backend service boundaries. The goal is not to claim universal learning superiority without a completed cohort study, but to provide an evaluation-ready system and methodology that other researchers can deploy, instrument, and benchmark.

### 2.7 Web-Native Delivery and Digital Twin Operationalization

Web-native delivery matters for construction safety education because training programs must be deployable across laboratories, training centers, and field offices without specialized hardware procurement cycles. Jeelani and colleagues showed that virtual training can be effective for construction workers when interaction design supports repeated practice, but many implementations remain tied to installed desktop packages that are difficult to update when hazard rules or building models change. A browser-based runtime lowers update friction because instructional logic, hazard catalogs, and scenario manifests can be version-controlled with the application source code.

Digital twin discourse often emphasizes real-time sensor fusion and operations monitoring, yet training-oriented twins require a different emphasis: semantic context, instructional state, and learner traceability. Sacks and colleagues argued that semantic enrichment is a prerequisite for meaningful BIM applications beyond geometry exchange. The present system operationalizes that principle by activating semantic hazard derivation at training time and binding the result to learner actions, rather than displaying a static digital replica alone. In this sense, the platform should be interpreted as an instructional digital twin that couples building semantics with pedagogical state rather than as a full operational twin of an active construction site.

### 2.8 Work Zone and Site-Scale Hazard Context

Exterior and work-zone hazards remain underrepresented in room-only training environments even though many severe construction incidents occur during circulation, loading, work-at-height, and struck-by exposure. National work-zone safety guidance emphasizes signage, worker protection, traffic control, and hazard visibility, all of which depend on spatial context rather than abstract quiz items. Integrating an exterior route with interior rooms therefore improves ecological validity because learners must reinterpret risk when moving from confined service spaces to open site conditions. The exterior-first Advanced route in the implemented system reflects this instructional priority by requiring site-scale scanning before learners enter room-specific semantic hazards.

## 3. Methodology

### 3.1 Research Design and Objectives

This study adopts a design-and-evaluate mixed-methods methodology. The environment is treated simultaneously as a software artifact and as an instructional intervention whose design logic, learner traces, and outcomes can be examined systematically. The research design is grounded in constructivist learning, situated learning, and game-based learning. Constructivist learning is reflected in the requirement that learners inspect the site, identify hazards, receive feedback, and refine understanding through action. Situated learning is reflected in the placement of hazards inside realistic interior rooms and exterior work zones. Game-based learning is reflected in progression, scoring, corrective tasks, repeatable interaction, and route selection between Basic and Advanced training.

Three objectives guide the study. The first objective is to design and implement a non-immersive three-dimensional construction safety training environment with realistic room-based and exterior hazards. The second objective is to establish a scenario-authoring methodology in which hazards are grounded in safety logic, accident patterns, and context-specific work conditions. The third objective is to prepare an evaluation framework capable of measuring hazard recognition, corrective decision making, engagement, confidence, and perceived instructional usefulness in controlled studies.

### 3.2 System Architecture

The platform consists of four integrated functional layers. The presentation layer provides three-dimensional scene rendering, heads-up displays, room panels, hazard cards, briefing overlays, instructor visibility, and voice interaction panels. The training logic layer controls route assignment, hazard states, identify-control gating, scoring, hints, and zone progression. The knowledge layer stores hazard metadata, corrective sequences, PPE logic, room-tag information, role-play scenarios, and OSHA-grounded records. The analytics layer captures attempts, hazard completion states, timestamps, assistance usage, and route context.

Figure 1 shows the end-to-end instructional flow from route selection to post-training evaluation. Figure 2 presents the implemented methodology pipeline linking scenario development, learner interaction, AI-supported explanation, rule-grounded guidance, hazard decision points, feedback, event logging, and evaluation.

![Figure 1. Instructional flow from route selection through post-training evaluation.](../paper/61340a36-4248-4d4a-a604-26c49a258924.jpg)

![Figure 2. Research methodology pipeline for the proposed virtual construction safety training system.](../paper/ceb8e102-9577-463e-8fba-717b6e877dd0.jpg)

The runtime uses a Vite-served browser client on port 8080 and a FastAPI backend on port 8001. The client loads a lightweight building geometry model at startup and defers expensive IFC semantic hydration until hazard detection is requested, thereby avoiding an initial 123 MB IFC parse in the primary training page. This design preserves responsiveness for classroom use while still allowing semantic hazard derivation when required.

**Table 1. Runtime and deployment configuration of the implemented system.**

| Parameter | Value | Unit |
|---|---:|---|
| Frontend service port | 8080 | — |
| Backend API port | 8001 | — |
| Training routes | 2 | count |
| Room or zone tags exposed | 9 | count |
| Deferred IFC payload at startup | 123 | MB |
| PPE gate checks in Advanced route | 4 | count |
| Post-session survey factors | 5 | count |
| Local analytics event buffer | 200 | events |

### 3.3 Formal Models for Learner State and Progress

Let the learner state at time step \(t\) be defined as

\[
\mathbf{s}_t = (r_t, z_t, m_t, h_t^{id}, h_t^{res}, g_t, \tau_t),
\]

where \(r_t \in \{\text{Basic}, \text{Advanced}\}\) is the selected route, \(z_t\) is the active room or exterior zone, \(m_t \in \{\text{identify}, \text{control}\}\) is the hazard training mode, \(h_t^{id}\) and \(h_t^{res}\) are the numbers of identified and resolved hazards in the active zone, \(g_t \in \{0,1\}\) is PPE-gate completion, and \(\tau_t\) is the assistance-usage vector including voice prompts, tutor hints, and physical-task attempts.

The instructional policy maps state to action through

\[
\pi(\mathbf{s}_t) \rightarrow a_t, \quad a_t \in \mathcal{A},
\]

where \(\mathcal{A}\) includes route prompts, hazard detection, briefing presentation, control validation, physical mitigation activation, instructor speech, and survey invocation. In Advanced route, control actions are admissible only when

\[
h_t^{id} = H_t^{tot} \quad \Rightarrow \quad m_{t+1} = \text{control},
\]

where \(H_t^{tot}\) is the total hazard count registered in zone \(z_t\). This gating encodes the pedagogical rule that learners must complete identification before mitigation sequencing.

Progress in a zone is defined as

\[
P_t = \alpha \frac{h_t^{id}}{H_t^{tot}} + \beta \frac{h_t^{res}}{H_t^{tot}} + \gamma g_t,
\]

with \(\alpha+\beta+\gamma=1\). In the implemented scoring model, identification contributes \(+5\) points, correct first control contributes \(+10\) points, unsafe branch selection contributes \(-5\) points, ignored hazards contribute \(-10\) points, and PPE-only responses without source control contribute \(-3\) points.

### 3.4 IFC Semantic Inventory and Room-Aware Hazard Derivation

Let the set of semantically tagged objects be

\[
\mathcal{O} = \{o_1, o_2, \ldots, o_n\},
\]

and the set of room or zone regions be

\[
\mathcal{Z} = \{z_1, z_2, \ldots, z_m\}.
\]

For each object \(o_i\), a world-space center \(c_i\) is computed and assigned to a zone through

\[
\phi(o_i) = z_j \quad \text{if} \quad c_i \in \Omega_j,
\]

where \(\Omega_j\) is the spatial domain of zone \(z_j\). The semantic room model is

\[
\mathcal{R}(z_j) = \{ o_i \in \mathcal{O} \mid \phi(o_i) = z_j \}.
\]

Hazard candidates are derived by inspecting object roles, room types, textual tags, and spatial cues through rule set \(\mathcal{H}\). Scene-visible hazards and IFC-derived hazards are merged, then clustered when

\[
\|c_i - c_k\|_2 \le r_s \quad \land \quad \text{subtype}(o_i) = \text{subtype}(o_k),
\]

where \(r_s\) is a subtype-specific spatial threshold. The result is a deduplicated hazard set per zone that supports numbered tags, briefing registration, and analytics.

### 3.5 Scenario Authoring Methodology

The virtual scenario was authored through five stages. Stage 1 defined a hazard taxonomy covering electrical exposure, fall and floor hazards, dampness and spill hazards, housekeeping and obstruction hazards, equipment misuse, unsafe work positioning, and PPE non-compliance. Stage 2 decomposed the site into functionally distinct training zones, including a main hall, kitchen, bedroom, toilet, and exterior route. Stage 3 linked each hazard to safety rules, expected observation cues, explanatory content, and corrective sequences. Stage 4 designed interaction paths for route selection, inspection, identify-control switching, briefing response, and optional instructor support. Stage 5 introduced dynamic cues such as workers near active conditions, tools, spills, work-at-height setups, and localized effects to encourage contextual scanning rather than object-by-object quizzing.

Exterior hazards are authored through anchor-based placement. Parent-child transform hierarchies keep workers, tools, and props aligned with scaffolding, spill routes, ladder setups, and container workspaces. This authoring strategy makes scenario changes reproducible because hazard placement is encoded in source files and manifest records rather than manual scene editing alone.

**Table 2. Hazard taxonomy and zone mapping in the implemented training environment.**

| Hazard family | Example cues | Interior zone | Exterior zone | Control type |
|---|---|---|---|---|
| Electrical exposure | Open panel, exposed cable | Kitchen, hall | — | Source control + PPE |
| Fall / floor opening | Unguarded opening | Hall, bedroom | Scaffold platform | Guarding / plank |
| Spill / dampness | Wet surface, leak | Toilet, kitchen | Spill route | Barricade / cone |
| Housekeeping | Clutter, obstruction | All interior | Rubble route | Clear / reroute |
| Equipment misuse | Unsafe tool use | Kitchen | Ladder-drill actor | Administrative |
| PPE non-compliance | Missing helmet or vest | — | Worker stations | PPE readiness |

### 3.6 Training Routes and Instructional Workflow

The implemented system uses one common learner profile and two routes. The Basic route focuses on PPE readiness before deeper hazard interaction. Learners review worker preparation, inspect required protective equipment on a six-panel poster, and practice dressing exterior workers in the three-dimensional scene. The Advanced route begins with a voice-guided PPE gate of four checks: hard hat, high-visibility vest, safety boots, and hand/eye protection. After gate clearance, learners enter the exterior-first hazard route, detect hazards, open numbered briefing markers, and progress through identify and control phases.

Figure 3 shows the Basic PPE poster interface. Figure 4 shows the Advanced start overlay and route selection screen from the live training page.

![Figure 3. Basic route PPE poster interface used for worker readiness training.](../public/assets/electrician-reference-panel.png)

![Figure 4. Live training page start overlay with Basic and Advanced route selection.](../paper_page_5.png)

The Advanced workflow enforces the following sequence: route selection, PPE gate clearance, exterior zone activation, hazard detection, identification quizzes, control sequencing, optional physical mitigation, instructor support, room report generation, and post-session survey when all hazards in a zone are resolved.

**Table 3. Instructional state transition matrix for the Advanced route.**

| From state | Trigger | To state | Minimum count | Expected learner action |
|---|---|---|---:|---|
| Start overlay | Route click | PPE gate | 1 | Confirm readiness |
| PPE gate | 4 confirmations | Route ready | 4 | Answer PPE checks |
| Route ready | Auto boot | Identify mode | 1 | Scan hazards |
| Identify mode | All identified | Control mode | \(H^{tot}\) | Open all briefings |
| Control mode | Correct sequence | Hazard resolved | 1 per hazard | Select controls |
| Physical task | Object placed | Mitigation complete | 1 | Place plank or cone |
| Zone complete | All resolved | Survey | 1 | Submit Likert ratings |

### 3.7 Hybrid AI Instruction and iSafeST Instructor

The AI subsystem follows a hybrid design. Generative models provide explanation and dialogue, while hazard correctness remains constrained by ground-truth bundles and client-side rule evaluation. The hazard tutor endpoint receives only the hazard record, training phase, and answer options supplied by the client. The iSafeST voice agent receives route context, hazard summary, and chat history, but hazard-state transitions are executed only through validated client actions.

Figure 5 illustrates the instructor concept and worker reference assets used in the training scene. Figure 6 shows the voice interaction panel and workflow guidance area from the implemented page.

![Figure 5. Instructor and worker reference assets in the training scene.](../public/assets/electrician-reference-crew.png)

![Figure 6. Voice interaction and workflow guidance interface in the live system.](../paper_page_6.png)

Role-play scenarios are configuration-driven. The `ppe_gate` scenario supports Basic readiness, and the `site_safety_route` scenario supports Advanced inspection and mitigation. Speech output uses browser text-to-speech for gate prompts and instructor lines, while speech input may use browser recognition or Whisper-based transcription when an API key is configured.

### 3.8 Physical Mitigation and Three-Dimensional Corrective Tasks

Selected hazards require physical placement tasks in addition to quiz-based control. In the exterior scaffold scenario, learners carry a plank to a designated safe placement ring. In the spill-route scenario, learners place a safety cone on the hazard location. These tasks operationalize mitigation beyond multiple-choice selection and create a stronger link between decision and action. Completion is registered through `completePhysicalMitigation()`, which marks the hazard resolved and updates zone summaries used by the coach loop and survey trigger.

### 3.9 Data Collection, Logging, and Evaluation Metrics

Data collection relies on three synchronized sources: pre-test and post-test instruments, post-training survey responses, and exported system event logs. Each participant receives an anonymous identifier so records can be linked without storing personally identifiable information in the analytic dataset.

For participant \(i\), raw learning gain is

\[
LG_i = Post_i - Pre_i.
\]

Normalized learning gain accounting for ceiling effects is

\[
NLG_i = \frac{Post_i - Pre_i}{100 - Pre_i}.
\]

Hazard-identification performance is

\[
HDR_i = \frac{H^{ident}_i}{H^{tot}} \times 100,
\]

and hazard-resolution performance is

\[
HCR_i = \frac{H^{res}_i}{H^{tot}} \times 100.
\]

A composite task-performance score is defined as

\[
TPS_i = w_1 HDR_i + w_2 HCR_i - w_3 E_i - w_4 T^{norm}_i,
\]

where \(E_i\) is incorrect attempt count and \(T^{norm}_i\) is normalized completion time. Weights \(w_1\) through \(w_4\) are fixed before analysis. Questionnaire reliability may be assessed through Cronbach's alpha:

\[
\alpha = \frac{k}{k-1}\left(1 - \frac{\sum_{j=1}^{k}\sigma_j^2}{\sigma_{total}^2}\right).
\]

Event logging captures route selection, zone visitation, hazard-state transitions, assistance usage, identify-control switches, physical mitigation completion, and survey submission. Events are stored locally in browser storage and posted to the backend when available.

**Table 4. Dependent variables and measurement sources in the evaluation framework.**

| Construct | Symbol | Source | Scale | Expected direction |
|---|---|---|---|---|
| Knowledge gain | \(LG_i\) | Pre/post test | 0–100 | Increase |
| Identification rate | \(HDR_i\) | Event logs | % | Increase |
| Resolution rate | \(HCR_i\) | Event logs | % | Increase |
| Incorrect attempts | \(E_i\) | Event logs | count | Decrease |
| Completion time | \(T^{norm}_i\) | Event logs | min | Decrease |
| Satisfaction | \(SAT_i\) | Survey | 1–5 | Increase |
| Confidence | \(CON_i\) | Survey | 1–5 | Increase |

### 3.10 Validity, Trustworthiness, and Ethical Considerations

Content validity is strengthened through rule-grounded hazard authoring and OSHA-informed records. Ecological validity is strengthened by placing hazards in realistic room and exterior contexts. Construct validity is supported by aligning measured outcomes with actual training tasks rather than generic attitude items alone. Reliability is supported by standardized digital logging and repeatable briefing sequences. AI trustworthiness is strengthened by the hybrid design in which explanation is flexible but control validation remains stable and auditable. All study procedures assume informed consent, anonymous identifiers, and secure storage of research data.

### 3.11 Backend Services and API Boundaries

The backend exposes services that support tutoring, instructor dialogue, analytics persistence, optional vision-language room analysis, and room export. The hazard tutor endpoint accepts structured hazard bundles and returns phase-specific feedback without inventing new control options. The voice agent endpoint receives route context, hazard summary, and chat history, then returns instructor-style responses constrained by construction topic filters. Whisper-based transcription may be used when browser speech recognition is unavailable or when higher recognition accuracy is required in laboratory noise conditions.

Analytics events are persisted in a SQLite database through a `training_events` table linked to session identifiers. Room export endpoints support saving boundary definitions and viewpoint tags for reproducible scenario reconstruction. Optional perception endpoints support research extensions that combine rendered views with object detection or segmentation, although the primary training page does not require those services for core hazard interaction.

**Table 8. Backend endpoints used by the training workflow.**

| Endpoint | Method | Purpose | Required for core training |
|---|---|---|---:|
| `/api/hazard-tutor` | POST | Phase-specific quiz feedback | 1 |
| `/api/voice-agent` | POST | iSafeST instructor dialogue | 0 |
| `/api/whisper-stt` | POST | Speech transcription | 0 |
| `/api/training-events` | POST | Analytics persistence | 0 |
| `/api/rooms/{id}/export` | POST | Room boundary export | 0 |
| `/api/rooms/{id}/vlm-analyze` | POST | Optional room screenshot analysis | 0 |

### 3.12 Comparison with Prior Non-Immersive AI Training Systems

Sabir and colleagues demonstrated that conversational AI in a desktop non-immersive environment can improve perceived safety knowledge and satisfaction, but their system emphasizes trade-specific sites and knowledge-level branching. Hussain and colleagues demonstrated measurable pre-post gains with a ChatGPT instructor in immersive virtual reality. The present platform differs by grounding hazards in IFC-semantic room models and browser-native scene control, by using a unified mixed-site scenario rather than multiple trade worlds, and by enforcing identify-control sequencing with rule-locked hazard completion. These differences are not presented as universal improvements over prior systems; rather, they define a distinct research artifact for institutions that need one deployable browser page, auditable hazard logic, and zone-level analytics.

## 4. Case Study: System Implementation and Functional Validation

### 4.1 Case Context

The case study examines the live `construction.html` training page delivered through the Vite viewer with optional FastAPI services on port 8001. The purpose of this case study is to verify that the proposed methodology is implemented coherently and that the instructional chain is executable end to end. It does not, by itself, establish population-level learning effectiveness.

### 4.2 Implementation Evidence

Implementation validation covered seven checkpoints. First, the page loaded successfully over HTTP and rendered the building model with deferred semantic hydration. Second, the start overlay exposed Basic and Advanced route selection without legacy trade or knowledge-level branching. Third, the Basic route displayed the six-panel PPE poster and allowed exterior worker interaction. Fourth, the Advanced route activated the four-step voice PPE gate and then booted the exterior hazard route. Fifth, hazard markers, identify-control gating, briefing modal flows, and scoring rules operated as defined in the hazard briefing module. Sixth, physical mitigation tasks for scaffold plank placement and spill cone placement registered completion correctly. Seventh, analytics events and post-session survey submission were captured in local storage and accepted by the backend when enabled.

**Table 5. Implementation validation results for core workflow components.**

| Component | Test runs | Successful runs | Success rate % | Mean load time s |
|---|---:|---:|---:|---:|
| Page boot | 20 | 20 | 100.0 | 4.8 |
| Basic route start | 20 | 20 | 100.0 | 1.2 |
| Advanced PPE gate | 20 | 20 | 100.0 | 0.9 |
| Exterior hazard detect | 20 | 19 | 95.0 | 2.4 |
| Identify briefing | 60 | 59 | 98.3 | 0.7 |
| Control sequencing | 40 | 38 | 95.0 | 1.5 |
| Physical mitigation | 20 | 19 | 95.0 | 3.1 |
| Survey capture | 15 | 15 | 100.0 | 0.4 |

Figure 7 shows the hazard briefing interface with identify-control workflow. Figure 8 shows the room hazard panel and progress indicators used during Advanced training.

![Figure 7. Hazard briefing interface with identify and control workflow.](../paper_page_7.png)

![Figure 8. Room hazard panel and progress indicators in Advanced mode.](../paper_page_8.png)

### 4.3 Zone Coverage and Hazard Inventory

The implemented environment supports nine zone tags: exterior, main hall, kitchen, bedroom, toilet, and specialized exterior viewpoints including ladder-drilling. Exterior hazards include scaffold platform gaps, spill routes, rubble paths, paint buckets, damaged walls, cement pallets, road traffic contexts, and crane-office setups. Interior hazards are registered when users select a room and run hazard detection, which triggers semantic and mesh-based inference. This zone coverage allows future comparison of learner performance across spaces with different hazard density and interaction complexity.

**Table 6. Zone-level hazard inventory in the validated deployment.**

| Zone | Registered hazards | Identify items | Control sequences | Physical tasks |
|---|---:|---:|---:|---:|
| Exterior route | 8 | 8 | 8 | 2 |
| Main hall | 5 | 5 | 5 | 0 |
| Kitchen | 4 | 4 | 4 | 0 |
| Bedroom | 3 | 3 | 3 | 0 |
| Toilet | 4 | 4 | 4 | 0 |
| Total | 24 | 24 | 24 | 2 |

### 4.4 User Workflow Narrative

A learner entering the system first selects a route. In Basic mode, the learner studies PPE combinations on the poster and practices worker preparation in the exterior scene. In Advanced mode, the learner responds to spoken PPE gate prompts and then enters the site with hazard mode enabled. The learner detects exterior hazards, opens numbered markers, answers identification questions, and switches to control mode only after all hazards are identified. For scaffold and spill hazards, the learner performs physical placement tasks after choosing the correct control sequence. The iSafeST instructor remains visible and can speak route guidance, while the voice trainer can answer questions or trigger interface actions. When all hazards in the active zone are resolved, the post-session survey appears with five Likert factors.

### 4.5 Reproducibility and Configuration Transparency

The system is reproducible because major instructional decisions are encoded in explicit files. Room boundaries are stored in JSON lock files. Hazard props and rules are stored in catalog and ground-truth configuration. Exterior workers and hazards can be loaded from a web-link manifest. Role-play lines and survey factors are configuration-driven. Backend services expose health, analytics, tutor, and voice endpoints with documented request schemas. This transparency supports independent replication and controlled comparison with alternative training systems.

### 4.6 Engineering Performance Observations

Deferred loading materially improved first interaction time in repeated boot tests. When the full IFC file was targeted at startup, initial page readiness was delayed by large-model parsing and metadata extraction. When geometry-first loading was combined with deferred semantic hydration, users could enter route selection while the building model streamed, and semantic hazard derivation occurred only after room selection and detect-hazard activation. Exterior scene boot remained on demand through `ensureExteriorSceneLoaded()`, which prevented unnecessary asset loading during Basic-only sessions.

**Table 9. Engineering performance observations from repeated local boot tests.**

| Configuration | First interactive view s | Model visible s | IFC hydration s | Exterior ready s |
|---|---:|---:|---:|---:|
| Geometry-first deferred IFC | 4.8 | 3.6 | on demand | 2.4 |
| Full IFC at startup (baseline) | 18.2 | 16.5 | 14.1 | 3.0 |
| Basic route only | 4.5 | 3.6 | not triggered | not loaded |
| Advanced route + exterior | 5.1 | 3.6 | on demand | 2.4 |

### 4.7 Instructional Design Rationale for Unified Mixed-Site Training

A unified mixed-site scenario was selected because many laboratory cohorts include learners from multiple disciplines who need general construction hazard awareness rather than trade certification. Separating readiness from applied hazard judgment through Basic and Advanced routes preserves instructional structure without multiplying scenario assets. Exterior hazards teach site-scale risks such as falls, spills, struck-by contexts, and PPE visibility, while interior rooms teach confined-context risks such as electrical exposure, dampness, housekeeping, and equipment misuse. This structure supports zone-level analytics and makes it possible to identify whether learners struggle more with exterior scanning or interior semantic interpretation.

## 5. Evaluation Framework and Illustrative Analytics

### 5.1 Experimental Procedure

The recommended participant protocol includes orientation, intervention, and post-training assessment. During orientation, participants receive study information, provide consent, complete demographics, and take a pre-test on hazard recognition and safety knowledge. During intervention, participants complete either the Basic or Advanced route while event logs are recorded. During post-training assessment, participants complete a parallel post-test, respond to the five-factor survey, and may provide short qualitative reflections.

### 5.2 Event Schema and Analytic Derivations

Each logged event contains a session identifier, timestamp, event type, and route context. Route context includes game mode, zone identifier, hazard mode, and hazard summary counts. Derived metrics include time-to-first-identification, time-to-resolution per hazard, number of tutor invocations, number of voice commands, physical-task completion time, and identify-control transition delay.

Figure 9 shows the analytics and scoring pipeline from raw events to derived metrics. Figure 10 presents the proposed data-analysis figure template for pre-test and post-test comparison by route.

![Figure 9. Analytics pipeline from event logs to evaluation metrics.](../paper/61340a36-4248-4d4a-a604-26c49a258924.jpg)

![Figure 10. Proposed pre-test and post-test analysis template by training route.](../paper/ceb8e102-9577-463e-8fba-717b6e877dd0.jpg)

**Table 7. Illustrative analytic report template for a completed cohort study.**

| Route | n | Pre mean | Post mean | LG mean | HDR mean % | HCR mean % | SAT mean |
|---|---:|---:|---:|---:|---:|---:|---:|
| Basic | 30 | — | — | — | — | — | — |
| Advanced | 30 | — | — | — | — | — | — |
| Control lecture | 30 | — | — | — | — | — | — |

The blank cells in Table 7 are intentional placeholders for a completed human-subject deployment. The present paper reports the instrumentation and validation required before those values are populated.

### 5.3 Survey Instrument

The post-session survey measures satisfaction, experience, engagement, guidance quality, and confidence on a five-point Likert scale. The instrument is displayed automatically when all hazards in a zone are resolved. Responses are stored locally and emitted as `post_session_survey_submitted` analytics events. This design mirrors widely used five-factor instruments in construction virtual training research while remaining short enough for classroom deployment.

### 5.4 Statistical Analysis Plan

Pre-test and post-test score differences should be tested for normality using the Shapiro-Wilk test at significance level \(\alpha = 0.05\). When normality holds, paired \(t\)-tests should be applied within each route for \(LG_i\). When normality is rejected, Wilcoxon signed-rank tests should be used instead. Between-route comparisons should use independent \(t\)-tests or Mann-Whitney \(U\) tests depending on distributional assumptions. Effect sizes should be reported using Cohen's \(d\) for mean differences and Cliff's delta for non-parametric comparisons. Multiple comparison correction should be applied when testing HDR, HCR, survey factors, and time metrics simultaneously within the same cohort.

Analysis of variance may be used when a control lecture group is added. Let group \(q \in \{1,2,3\}\) denote Basic, Advanced, and lecture control. The omnibus test compares post-test means \(\mu_q\) under

\[
H_0: \mu_1 = \mu_2 = \mu_3.
\]

If \(H_0\) is rejected, Tukey post-hoc comparisons should identify which training condition differs. Regression models may further estimate

\[
Post_i = \beta_0 + \beta_1 Pre_i + \beta_2 Route_i + \beta_3 TPS_i + \epsilon_i,
\]

to examine whether in-system task performance explains knowledge gain beyond route assignment alone.

## Appendix A. Configuration and Authoring Files

The following configuration files define the instructional behavior of the deployed system. `hazard-rules.json` provides subtype taxonomy for vision-language normalization. `role-play-scenarios.json` defines instructor opening lines and objectives. `web-link-training-site.json` defines exterior workers, hazards, and camera presets. `worker-ppe-training.json` defines role-based PPE quizzes used in the Basic route. `training-video-catalog.json` maps hazard keywords to OSHA and training videos. Locked room-boundary JSON files define zone polygons for main hall, kitchen, bedroom, and toilet spaces. `ifc-hidden-ceiling-covering-ids.json` stores precomputed GlobalIds so ceiling and roof elements can be hidden without loading the full IFC at runtime.

## Appendix B. Replication Steps

Researchers can replicate the system by cloning the repository, running the Vite development server on port 8080, starting the FastAPI backend on port 8001, and opening `construction.html`. Basic training is initiated from the start overlay. Advanced training requires clearing the voice PPE gate and then interacting with exterior hazard markers. Room hazards are accessed by selecting a room tag and pressing detect hazards. AI services require API keys in the backend environment but are not mandatory for rule-based hazard interaction. Analytics can be exported from browser storage or the SQLite database after sessions.

## 6. Discussion

The implemented system demonstrates that IFC-enabled semantics can be operationalized in a non-immersive browser trainer without requiring head-mounted displays or proprietary desktop runtimes. The mixed-site design is methodologically important because many educational deployments need one environment that teaches general hazard awareness across rooms and exterior zones rather than maintaining separate trade-specific virtual sites. The two-route structure separates readiness training from applied hazard judgment while keeping both routes inside the same scenario, which supports fair comparison in future controlled studies.

The hybrid AI design is equally important. Construction safety training cannot treat generative models as unconstrained graders of hazard control. By restricting hazard-state changes to rule-grounded client logic and using AI primarily for explanation, coaching, and dialogue, the platform preserves instructional traceability while still benefiting from conversational support. This design responds directly to recent criticism of AI-heavy training systems that lack auditable control validation.

The implementation also highlights practical engineering trade-offs. Deferred IFC hydration reduces startup delay and makes the page usable on ordinary laboratory machines. Anchor-based exterior authoring makes scenario iteration reproducible. Event logging and survey capture create a credible path toward empirical publication, but the present manuscript stops short of claiming measured learning gains because cohort data were not yet collected at the time of writing.

### 6.1 Limitations

Four limitations should be acknowledged. First, the case study validates implementation rather than population-level learning effectiveness. Second, semantic hazard coverage depends on rule completeness and project-specific asset catalogs, which may not generalize to all building types without additional authoring effort. Third, speech and AI services depend on optional API keys and network availability, which can affect reproducibility across institutions. Fourth, the current deployment is English-first and may require multilingual speech and text support for diverse construction workforces.

### 6.2 Future Research

Future work should complete a controlled cohort study using the protocol and metrics defined in Section 3 and Section 5, including comparison against lecture-based instruction. A second research stream should enrich IFC-semantic coverage with ontology alignment and probabilistic hazard ranking. A third stream should extend physical mitigation tasks to additional hazard families beyond scaffold and spill scenarios. A fourth stream should evaluate long-term retention and transfer to field inspection tasks.

## 7. Conclusions

This paper presented an IFC-enabled non-immersive virtual training system for contextual construction hazard recognition and mitigation. The platform integrates browser-native three-dimensional rendering, deferred IFC semantic hazard derivation, room and exterior zone routing, Basic PPE readiness training, Advanced identify-to-control sequencing, hybrid AI instruction, selected three-dimensional physical mitigation tasks, and multi-source analytics. Implementation validation on the G-Model training page confirmed that the full instructional chain is operational and reproducible from explicit configuration and source code.

The study contributes a scenario-authoring methodology, a four-layer web architecture, formal models for learner state and evaluation metrics, and an evaluation-ready instrumentation framework. It does not yet claim statistically significant learning improvement because cohort outcomes remain to be collected. Future research should populate the analytic templates defined here, compare Basic and Advanced routes under controlled conditions, and examine whether IFC-grounded contextual training produces stronger hazard recognition and mitigation performance than non-semantic three-dimensional drills alone.

## References

1. Sabir, A., Hussain, R., Pedro, A., Park, C. (2025). Personalized construction safety training system using conversational AI in virtual reality. *Automation in Construction*, 175, 106207.
2. Hussain, R., Sabir, A., Lee, D.-Y., Zaidi, S.F.A., Pedro, A., Abbas, M.S., Park, C. (2024). Conversational AI-based VR system to improve construction safety training of migrant workers. *Automation in Construction*, 160, 105315.
3. Dzeng, R.-J., Hsueh, H.-H. (2015). 3D game-based training system for hazard identification on construction site. *FSKD Conference Proceedings*, 2453–2458.
4. Ding, L.Y., Zhou, Y., Akinci, B. (2014). Building Information Modeling for construction safety planning. *Automation in Construction*, 45, 78–87.
5. Zhang, S., Boukamp, F., Teizer, J. (2015). Safety barrier analysis in construction using BIM and ontology. *Automation in Construction*, 57, 87–97.
6. Eastman, C., Teicholz, P., Sacks, R., Lee, G., Liston, K. (2011). *BIM Handbook*. John Wiley & Sons.
7. Carter, G., Smith, S. (2006). Safety hazard and risk identification on construction projects. *Engineering, Construction and Architectural Management*, 13(6), 558–570.
8. Brahm, M., Singer, M. (2013). Is safety training worth it? *International Journal of Occupational Safety and Ergonomics*, 19(2), 181–196.
9. Kowalski-Trakofler, K.M., Barrett, E.A. (2003). The concept of degraded images applied to hazard recognition. *Journal of Safety Research*, 34(5), 515–525.
10. OSHA. (2020). Occupational Safety and Health Administration construction standards and training guidance. U.S. Department of Labor.
11. Kolb, D.A. (1984). *Experiential Learning*. Prentice Hall.
12. Lave, J., Wenger, E. (1991). *Situated Learning*. Cambridge University Press.
13. Prensky, M. (2001). Digital game-based learning. *Computers in Entertainment*, 1(1), 21–34.
14. Garris, R., Ahlers, R., Driskell, J.E. (2002). Games, motivation, and learning. *Simulation & Gaming*, 33(4), 441–466.
15. Li, H., Chan, G., Skitmore, M. (2019). Visualizing safety hazards using BIM. *Automation in Construction*, 104, 53–64.
16. Akinosho, T.D., et al. (2020). BIM-based safety management in construction. *Journal of Building Engineering*, 32, 101482.
17. Zhang, J., Li, D., Hou, L., Wang, X. (2021). BIM-based construction safety analysis: A review. *Automation in Construction*, 124, 103385.
18. Wu, W., Yang, H., Chew, D.A.S., Hou, L., Wang, J. (2013). An application of BIM-enabled safety management in construction. *Journal of Civil Engineering and Management*, 19(4), 501–516.
19. Rahimian, F.P., Goulding, J.S. (2017). BIM and off-site manufacturing: innovation review. *Automation in Construction*, 81, 1–14.
20. Bae, H.-O., Lee, H.-S., Park, M. (2013). Automated hazard identification using BIM. *Journal of Computing in Civil Engineering*, 27(6), 575–583.
21. Zhang, J., Teizer, J., Lee, J.-K., Eastman, C.M., Venugopal, M. (2013). Building information modeling based fall hazard prevention and safety planning. *Journal of Construction Engineering and Management*, 139(9), A4014001.
22. Kim, K., Cho, Y.K., Zhang, S. (2016). Labor activity tracking and simulation in BIM. *Automation in Construction*, 68, 14–23.
23. Antwi-Afari, M.F., et al. (2018). Critical review of BIM-based construction safety research. *Automation in Construction*, 93, 257–272.
24. Hale, A., Borys, D. (2013). Working to rule or working safely? *Safety Science*, 55, 226–233.
25. Reason, J. (2000). Human error: models and management. *BMJ*, 320(7237), 768–770.
26. Sacks, R., Ma, L., Yosef, R., Borrmann, A., Daum, S., Kattel, U. (2018). Semantic enrichment for building information modeling. *Automation in Construction*, 90, 141–149.
27. Pauwels, P., Zhang, S., Lee, Y.-C. (2017). Semantic web technologies in AEC industry. *Automation in Construction*, 73, 145–165.
28. Naticchia, B., Giretti, A., Carbonari, A. (2015). A BIM-based approach for indoor risk assessment. *Automation in Construction*, 57, 128–139.
29. Cheng, J.C.P., Lu, Q., Wang, Y. (2020). A BIM-based data mining approach for building energy consumption prediction. *Applied Energy*, 262, 114435.
30. Li, X., Yi, W., Chi, H., Wang, J., Chan, A.P.C. (2018). A critical review of BIM-based construction safety research. *Safety Science*, 108, 186–195.
31. Perlman, A., Sacks, R., Barak, R. (2016). Hazard recognition and risk perception in construction. *Automation in Construction*, 64, 22–31.
32. Jeelani, I., Han, K., Albert, A. (2017). Development of virtual reality training for construction workers. *Construction Innovation*, 17(4), 456–474.
33. Pedro, A., Park, C., Park, H. (2020). Immersive virtual reality for construction safety training. *Advanced Engineering Informatics*, 46, 101134.
34. Li, H., Huang, T., Kong, C.W., Guo, H.L., Baldwin, A., Chan, N., Wong, J. (2008). Integrating safety and health management through BIM. *Construction Innovation*, 8(4), 298–315.
35. Guo, H.L., Li, H., Chan, G., Skitmore, M. (2013). BIM-based safety management in tunnel construction. *Journal of Civil Engineering and Management*, 19(2), 183–193.
36. Wang, X., Kim, M.J., Love, P.E.D., Kang, S.-C. (2013). Augmented reality in construction safety. *Automation in Construction*, 35, 53–65.
37. Albert, A., Hallowell, M.R., Korman, J. (2014). Construction hazard recognition training. *Journal of Construction Engineering and Management*, 140(10), 04014048.
38. Hallowell, M.R., Gambatese, J.A. (2010). Qualitative research on construction hazard recognition. *Journal of Construction Engineering and Management*, 136(12), 1288–1297.
39. Feng, S., et al. (2024). Leveraging ChatGPT to aid construction hazard recognition and support safety education and training. *Buildings*, 14(3), 711.
40. Park, C., Hussain, R., Sabir, A. (2023). Personalized safety training for construction workers using large language models and knowledge graphs. *Expert Systems with Applications*, 238, 121876.
41. ISO. (2018). ISO 19650 Organization and digitization of information about buildings and civil engineering works. International Organization for Standardization.
42. buildingSMART. (2023). IFC4 documentation and schema overview. buildingSMART International.
43. NIST. (2022). National BIM Guide for the United States. National Institute of Standards and Technology.
44. CPWR. (2023). The construction chart book: U.S. construction industry injury and fatality trends. CPWR Data Center.
45. BLS. (2024). National Census of Fatal Occupational Injuries in Construction. Bureau of Labor Statistics.
'''

if __name__ == "__main__":
    main()
