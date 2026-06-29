from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_AUTO_SHAPE_TYPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt


ROOT = Path(r"E:\G-Model")
OUT_DIR = ROOT / "methodology_build"
PPTX_PATH = OUT_DIR / "professor_ifc_ai_training_deck.pptx"
PPTX_PATH_IMPROVED = OUT_DIR / "professor_ifc_ai_training_deck_improved.pptx"
SCRIPT_PATH = OUT_DIR / "professor_ifc_ai_training_talk_track.md"

FIG_ARCH = OUT_DIR / "fig_architecture_original.png"
FIG_WORKFLOW = OUT_DIR / "fig_workflow_original.png"
FIG_GMODEL_WORKFLOW = ROOT / "paper" / "figures" / "fig_gmodel_workflow_flowchart.png"
FIG_ROUTE = OUT_DIR / "fig_route_original.png"
FIG_MITIGATION = OUT_DIR / "fig_mitigation_flow.png"
FIG_VALIDATION = ROOT / "paper" / "figures" / "fig7_validation_success_rates.png"

AUTHOR = "Ruchika Jagannath Chaudhari"
PLATFORM = "G-Model (construction.html)"
SCOPE = "9 training zones · 24 registered hazards · browser-only (no VR headset)"

TITLE = (
    "An IFC-Grounded Web-Based AI Training Framework for Construction Hazard "
    "Recognition and Rule-Governed Mitigation"
)

ACCENT = RGBColor(24, 94, 160)
ACCENT_2 = RGBColor(215, 95, 0)
TEXT = RGBColor(28, 33, 45)
MUTED = RGBColor(84, 91, 110)
BG = RGBColor(245, 247, 252)
WHITE = RGBColor(255, 255, 255)
BORDER = RGBColor(209, 217, 230)
GREEN = RGBColor(30, 122, 74)


def set_background(slide):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = BG


def add_header(slide, slide_no, title, subtitle=None):
    set_background(slide)

    banner = slide.shapes.add_shape(
        MSO_AUTO_SHAPE_TYPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(0.55)
    )
    banner.fill.solid()
    banner.fill.fore_color.rgb = ACCENT
    banner.line.color.rgb = ACCENT

    label = slide.shapes.add_textbox(Inches(0.45), Inches(0.12), Inches(10), Inches(0.3))
    p = label.text_frame.paragraphs[0]
    run = p.add_run()
    run.text = "Professor Deck"
    run.font.name = "Aptos"
    run.font.size = Pt(17)
    run.font.bold = True
    run.font.color.rgb = WHITE

    num_box = slide.shapes.add_textbox(Inches(11.9), Inches(0.11), Inches(0.9), Inches(0.3))
    p = num_box.text_frame.paragraphs[0]
    p.alignment = PP_ALIGN.RIGHT
    run = p.add_run()
    run.text = f"{slide_no:02d}/15"
    run.font.name = "Aptos"
    run.font.size = Pt(14)
    run.font.bold = True
    run.font.color.rgb = WHITE

    title_box = slide.shapes.add_textbox(Inches(0.6), Inches(0.8), Inches(11.7), Inches(0.8))
    tf = title_box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    run = p.add_run()
    run.text = title
    run.font.name = "Aptos Display"
    run.font.size = Pt(24)
    run.font.bold = True
    run.font.color.rgb = TEXT

    if subtitle:
        sub_box = slide.shapes.add_textbox(Inches(0.6), Inches(1.42), Inches(11.6), Inches(0.45))
        tf = sub_box.text_frame
        tf.word_wrap = True
        p = tf.paragraphs[0]
        run = p.add_run()
        run.text = subtitle
        run.font.name = "Aptos"
        run.font.size = Pt(11.5)
        run.font.color.rgb = MUTED

    divider = slide.shapes.add_shape(
        MSO_AUTO_SHAPE_TYPE.RECTANGLE, Inches(0.6), Inches(1.9), Inches(0.9), Inches(0.05)
    )
    divider.fill.solid()
    divider.fill.fore_color.rgb = ACCENT_2
    divider.line.color.rgb = ACCENT_2


def add_content_box(slide, x, y, w, h, title=None):
    box = slide.shapes.add_shape(MSO_AUTO_SHAPE_TYPE.ROUNDED_RECTANGLE, x, y, w, h)
    box.fill.solid()
    box.fill.fore_color.rgb = WHITE
    box.line.color.rgb = BORDER
    box.line.width = Pt(1.2)
    if title:
        tb = slide.shapes.add_textbox(x + Inches(0.18), y + Inches(0.08), w - Inches(0.3), Inches(0.25))
        p = tb.text_frame.paragraphs[0]
        run = p.add_run()
        run.text = title
        run.font.name = "Aptos"
        run.font.size = Pt(12)
        run.font.bold = True
        run.font.color.rgb = ACCENT
    return box


def add_bullets(slide, x, y, w, h, bullets, font_size=18, color=TEXT, level0_bold=False):
    tb = slide.shapes.add_textbox(x, y, w, h)
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = Pt(3)
    tf.margin_right = Pt(3)
    first = True
    for item in bullets:
        if isinstance(item, tuple):
            level, text = item
        else:
            level, text = 0, item
        p = tf.paragraphs[0] if first else tf.add_paragraph()
        first = False
        p.level = level
        p.space_after = Pt(6)
        p.line_spacing = 1.12
        run = p.add_run()
        run.text = text
        run.font.name = "Aptos"
        run.font.size = Pt(font_size - level * 1.5)
        run.font.color.rgb = color
        run.font.bold = level0_bold and level == 0
    return tb


def add_script_box(slide, text):
    box = slide.shapes.add_shape(
        MSO_AUTO_SHAPE_TYPE.ROUNDED_RECTANGLE, Inches(0.55), Inches(6.55), Inches(12.15), Inches(0.7)
    )
    box.fill.solid()
    box.fill.fore_color.rgb = RGBColor(250, 251, 254)
    box.line.color.rgb = BORDER
    box.line.width = Pt(1)

    label = slide.shapes.add_textbox(Inches(0.72), Inches(6.62), Inches(1.2), Inches(0.2))
    p = label.text_frame.paragraphs[0]
    run = p.add_run()
    run.text = "Say:"
    run.font.name = "Aptos"
    run.font.size = Pt(10)
    run.font.bold = True
    run.font.color.rgb = MUTED

    tb = slide.shapes.add_textbox(Inches(1.15), Inches(6.63), Inches(11.2), Inches(0.42))
    tf = tb.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    run = p.add_run()
    run.text = text
    run.font.name = "Aptos"
    run.font.size = Pt(11)
    run.font.italic = True
    run.font.color.rgb = TEXT


def add_process_row(slide, labels, y=Inches(3.0), x=Inches(0.72), box_w=Inches(1.52)):
    gap = Inches(0.12)
    arrow_w = Inches(0.28)
    cur_x = x
    for idx, label in enumerate(labels):
        shape = slide.shapes.add_shape(
            MSO_AUTO_SHAPE_TYPE.ROUNDED_RECTANGLE, cur_x, y, box_w, Inches(0.72)
        )
        shape.fill.solid()
        shape.fill.fore_color.rgb = ACCENT if idx % 2 == 0 else ACCENT_2
        shape.line.color.rgb = shape.fill.fore_color.rgb
        tf = shape.text_frame
        tf.word_wrap = True
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = tf.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        run = p.add_run()
        run.text = label
        run.font.name = "Aptos"
        run.font.size = Pt(11)
        run.font.bold = True
        run.font.color.rgb = WHITE
        cur_x += box_w
        if idx < len(labels) - 1:
            arrow = slide.shapes.add_textbox(cur_x, y + Inches(0.18), arrow_w, Inches(0.25))
            p = arrow.text_frame.paragraphs[0]
            p.alignment = PP_ALIGN.CENTER
            run = p.add_run()
            run.text = "\u2192"
            run.font.name = "Aptos"
            run.font.size = Pt(18)
            run.font.bold = True
            run.font.color.rgb = MUTED
            cur_x += arrow_w + gap


def add_picture_safe(slide, path, x, y, w=None, h=None):
    if path.exists():
        if w and h:
            slide.shapes.add_picture(str(path), x, y, width=w, height=h)
        elif w:
            slide.shapes.add_picture(str(path), x, y, width=w)
        elif h:
            slide.shapes.add_picture(str(path), x, y, height=h)
        else:
            slide.shapes.add_picture(str(path), x, y)


def add_table(slide, x, y, w, h, cols, rows):
    table = slide.shapes.add_table(len(rows) + 1, len(cols), x, y, w, h).table
    for i, col in enumerate(cols):
        cell = table.cell(0, i)
        cell.text = col
        cell.fill.solid()
        cell.fill.fore_color.rgb = ACCENT
        for p in cell.text_frame.paragraphs:
            for run in p.runs:
                run.font.name = "Aptos"
                run.font.size = Pt(11)
                run.font.bold = True
                run.font.color.rgb = WHITE
    for r, row in enumerate(rows, start=1):
        for c, value in enumerate(row):
            cell = table.cell(r, c)
            cell.text = value
            cell.fill.solid()
            cell.fill.fore_color.rgb = WHITE if r % 2 else RGBColor(246, 249, 254)
            for p in cell.text_frame.paragraphs:
                for run in p.runs:
                    run.font.name = "Aptos"
                    run.font.size = Pt(10.5)
                    run.font.color.rgb = TEXT
    return table


def build_deck():
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    # Slide 1
    slide = prs.slides.add_slide(blank)
    set_background(slide)
    hero = slide.shapes.add_shape(
        MSO_AUTO_SHAPE_TYPE.ROUNDED_RECTANGLE, Inches(0.55), Inches(0.7), Inches(12.2), Inches(5.4)
    )
    hero.fill.solid()
    hero.fill.fore_color.rgb = WHITE
    hero.line.color.rgb = BORDER
    title_box = slide.shapes.add_textbox(Inches(0.95), Inches(1.15), Inches(10.8), Inches(1.6))
    tf = title_box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    run = p.add_run()
    run.text = TITLE
    run.font.name = "Aptos Display"
    run.font.size = Pt(26)
    run.font.bold = True
    run.font.color.rgb = TEXT
    sub = slide.shapes.add_textbox(Inches(0.98), Inches(2.75), Inches(8.5), Inches(1.4))
    p = sub.text_frame.paragraphs[0]
    run = p.add_run()
    run.text = (
        f"{AUTHOR}\n{PLATFORM}  |  {SCOPE}\n"
        "Story: Problem \u2192 Gap \u2192 Framework \u2192 Workflow \u2192 Validation \u2192 Next steps"
    )
    run.font.name = "Aptos"
    run.font.size = Pt(15)
    run.font.color.rgb = MUTED
    tags = ["IFC / BIM context", "Web training", "Hybrid AI", "Rule-governed control", "Analytics"]
    x = 0.98
    for tag in tags:
        shp = slide.shapes.add_shape(
            MSO_AUTO_SHAPE_TYPE.ROUNDED_RECTANGLE, Inches(x), Inches(4.25), Inches(1.85), Inches(0.42)
        )
        shp.fill.solid()
        shp.fill.fore_color.rgb = RGBColor(233, 241, 252)
        shp.line.color.rgb = BORDER
        p = shp.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        run = p.add_run()
        run.text = tag
        run.font.name = "Aptos"
        run.font.size = Pt(11)
        run.font.bold = True
        run.font.color.rgb = ACCENT
        x += 1.96
    add_picture_safe(slide, FIG_ARCH, Inches(9.2), Inches(1.3), w=Inches(2.8))
    add_script_box(
        slide,
        "Sir, this is not just a 3D demo. It is a complete, auditable safety training workflow that links "
        "building context, hazard logic, corrective action, and learning evidence in one browser page.",
    )

    # Slide 2
    slide = prs.slides.add_slide(blank)
    add_header(slide, 2, "Why this topic?", "Training must change site behavior — not only classroom recall.")
    add_content_box(slide, Inches(0.6), Inches(2.15), Inches(5.85), Inches(3.9), "The problem today")
    add_bullets(
        slide,
        Inches(0.82),
        Inches(2.55),
        Inches(5.35),
        Inches(3.2),
        [
            "Construction carries a disproportionate share of occupational fatalities.",
            "Most training is still passive: slides, lectures, posters, or generic videos.",
            "Hazards are context-dependent — room, route, equipment, and people matter.",
            "Learners may know theory but struggle to identify and correct hazards in realistic settings.",
        ],
        font_size=16,
    )
    add_content_box(slide, Inches(6.65), Inches(2.15), Inches(6.05), Inches(3.9), "Why a new approach")
    add_bullets(
        slide,
        Inches(6.9),
        Inches(2.55),
        Inches(5.55),
        Inches(3.2),
        [
            "3D and guided interaction improve hazard identification vs. lecture alone.",
            "BIM/IFC models already exist on projects — rarely used as live training intelligence.",
            "A browser trainer scales to classrooms and labs without VR hardware.",
            "Workers need to see, interpret, and correct — not memorize isolated facts.",
        ],
        font_size=16,
    )
    add_script_box(
        slide,
        "The topic matters because realistic hazard practice in spatial context is still limited, "
        "even when safety content is theoretically available.",
    )

    # Slide 3
    slide = prs.slides.add_slide(blank)
    add_header(slide, 3, "The research gap", "Prior work solves parts well — integration and auditability are still weak.")
    cols = ["Prior work does well", "What is still missing"]
    rows = [
        ["VR / 3D hazard games", "Often disconnected from BIM room semantics"],
        ["BIM hazard checking", "Targets analysis, not learner workflow"],
        ["AI tutors (voice / chat)", "Explain well but lack rule-locked grading"],
        ["LMS quizzes and posters", "Separate from site hazard mitigation"],
        ["Training analytics", "Rarely tied to zone + hazard state in 3D"],
    ]
    add_table(slide, Inches(0.75), Inches(2.15), Inches(11.85), Inches(3.35), cols, rows)
    gap_box = slide.shapes.add_textbox(Inches(0.85), Inches(5.65), Inches(11.6), Inches(0.55))
    p = gap_box.text_frame.paragraphs[0]
    run = p.add_run()
    run.text = (
        "Gap: Few browser-native systems integrate IFC context + identify-to-control sequencing + "
        "hybrid AI + physical mitigation + analytics in one reproducible workflow."
    )
    run.font.name = "Aptos"
    run.font.size = Pt(13)
    run.font.bold = True
    run.font.color.rgb = ACCENT_2
    add_script_box(
        slide,
        "I am not claiming nobody has done VR or AI before. The gap is integration — "
        "one page where context, hazard state, and evidence stay linked.",
    )

    # Slide 4
    slide = prs.slides.add_slide(blank)
    add_header(slide, 4, "How I came up with this idea", "By comparing what existing systems do well and what they still miss.")
    add_content_box(slide, Inches(0.7), Inches(2.15), Inches(5.8), Inches(3.9), "What I observed")
    add_bullets(
        slide,
        Inches(0.95),
        Inches(2.55),
        Inches(5.2),
        Inches(3.1),
        [
            "AI- and VR-based papers improve engagement and hazard visualization.",
            "BIM/IFC studies improve semantic and spatial grounding.",
            "Some trainers support hazard recognition — fewer guide rule-governed mitigation.",
            "Analytics often appear only at the end, not inside the training loop.",
        ],
        font_size=16,
    )
    add_content_box(slide, Inches(6.75), Inches(2.15), Inches(5.85), Inches(3.9), "What motivated G-Model")
    add_bullets(
        slide,
        Inches(6.98),
        Inches(2.55),
        Inches(5.3),
        Inches(3.1),
        [
            "Missing combination: IFC grounding + web delivery + staged identify-control flow.",
            "Need stored corrective logic — not AI opinion alone — for pass/fail.",
            "Need event logs tied to zone ID, hazard ID, mode, and timestamp.",
            "One integrated framework instead of separate tools.",
        ],
        font_size=16,
    )
    add_script_box(
        slide,
        "My idea came from seeing that many studies solve one part well, "
        "but very few bring the full training chain together in one auditable workflow.",
    )

    # Slide 5
    slide = prs.slides.add_slide(blank)
    add_header(slide, 5, "Research gap (precise claim)", "Hazard explanation alone is not enough — the system must know the correct action and log performance.")
    add_content_box(slide, Inches(0.7), Inches(2.1), Inches(12.0), Inches(4.2), "Gap statement")
    add_bullets(
        slide,
        Inches(1.0),
        Inches(2.55),
        Inches(11.4),
        Inches(3.0),
        [
            "Many systems detect or explain hazards but do not verify the learner's correct first control.",
            "Hazard context, corrective sequence, and scoring are rarely stored in one rule-check layer.",
            "Analytics for attempts, unsafe choices, hints, and route-specific performance remain limited.",
            "Result: systems illustrate safety but do not operationalize training as a measurable workflow.",
            "Honest scope: we claim stronger integration — not yet proven best for all populations.",
        ],
        font_size=16,
    )
    add_script_box(
        slide,
        "The gap is that hazard explanation alone is not enough. "
        "The system should also know what the correct action is and log how the learner performed.",
    )

    # Slide 6
    slide = prs.slides.add_slide(blank)
    add_header(slide, 6, "Research objective & questions", f"IFC-enabled web trainer — {SCOPE}")
    add_content_box(slide, Inches(0.85), Inches(2.1), Inches(11.75), Inches(2.15), "Core objective")
    add_bullets(
        slide,
        Inches(1.1),
        Inches(2.45),
        Inches(11.2),
        Inches(1.55),
        [
            "Design a browser-based framework for contextual hazard recognition, "
            "hierarchy-of-controls mitigation, rule-governed completion, and evaluation-ready logging.",
            "Learner path: identify hazards \u2192 select correct first control \u2192 complete mitigation \u2192 receive scored report.",
        ],
        font_size=16,
        level0_bold=True,
    )
    add_content_box(slide, Inches(0.85), Inches(4.35), Inches(11.75), Inches(1.85), "Four research questions")
    add_bullets(
        slide,
        Inches(1.1),
        Inches(4.7),
        Inches(11.2),
        Inches(1.35),
        [
            "RQ1: Can IFC/room semantics improve contextual hazard registration in a web trainer?",
            "RQ2: Does a two-stage route (PPE readiness \u2192 hazard training) support realistic progression?",
            "RQ3: Can hybrid AI (explain + coach) work without breaking rule-locked hazard clearance?",
            "RQ4: Can the workflow produce auditable logs for future learning-effectiveness studies?",
        ],
        font_size=14.5,
    )
    add_script_box(
        slide,
        "My objective is not only to show hazards. It is to create a training loop where the learner "
        "identifies, acts, receives feedback, and gets measured.",
    )

    # Slide 7
    slide = prs.slides.add_slide(blank)
    add_header(slide, 7, "Proposed system architecture", "Four layers — separated responsibilities, integrated in one pipeline.")
    add_picture_safe(slide, FIG_ARCH, Inches(0.75), Inches(2.2), w=Inches(5.55))
    add_content_box(slide, Inches(6.6), Inches(2.05), Inches(5.7), Inches(4.25), "Layer roles")
    add_bullets(
        slide,
        Inches(6.88),
        Inches(2.42),
        Inches(5.15),
        Inches(3.4),
        [
            "Presentation: Three.js scene, hazard list, PPE gate, voice UI.",
            "Training logic: Basic vs Advanced routes, identify-before-control gating, proximity detect.",
            "Knowledge: OSHA hazard records, IFC semantic rules, web-link manifest.",
            "Analytics: trainingAnalytics.js + FastAPI events (zone, hazard, mode, timestamp).",
            "Hybrid AI: tutor/voice explains and coaches — client + rules decide pass/fail.",
            "Stack: Vite :8080 frontend + FastAPI :8001 backend (optional voice/tutor).",
        ],
        font_size=14.5,
    )
    add_script_box(
        slide,
        "Each layer has a clear job. AI helps explain, but the rule layer protects decision consistency and auditability.",
    )

    # Slide 8
    slide = prs.slides.add_slide(blank)
    add_header(slide, 8, "Five-stage learner workflow", "Every step is implemented in G-Model — not only drawn on a diagram.")
    add_picture_safe(slide, FIG_GMODEL_WORKFLOW, Inches(0.72), Inches(2.05), w=Inches(5.65))
    if not FIG_GMODEL_WORKFLOW.exists():
        add_picture_safe(slide, FIG_WORKFLOW, Inches(0.72), Inches(2.12), w=Inches(5.6))
    add_content_box(slide, Inches(6.55), Inches(2.02), Inches(5.8), Inches(4.35), "Stages I\u2013V")
    add_bullets(
        slide,
        Inches(6.82),
        Inches(2.38),
        Inches(5.2),
        Inches(3.5),
        [
            "I — Boot: load scene, define room zones; IFC semantics on demand (fast laptop deploy).",
            "II — Route & PPE: Basic poster path OR Advanced voice PPE gate before site entry.",
            "III — Identify: register hazards, proximity/list detect, category & risk quizzes.",
            "IV — Control: blocked until all identified; first-action quiz + 3D mitigation (plank, cone).",
            "V — Analytics: event logs + post-session 5-factor survey when zone completes.",
        ],
        font_size=14.5,
    )
    add_script_box(
        slide,
        "The workflow is staged so the learner does not jump to scoring. "
        "Readiness, context, recognition, and control all come before reporting.",
    )

    # Slide 9
    slide = prs.slides.add_slide(blank)
    add_header(slide, 9, "Why IFC grounding matters", "The building model is training intelligence — not wallpaper.")
    add_content_box(slide, Inches(0.7), Inches(2.1), Inches(5.9), Inches(4.1), "Without vs with IFC")
    add_bullets(
        slide,
        Inches(0.95),
        Inches(2.48),
        Inches(5.3),
        Inches(3.3),
        [
            "Without IFC: hazards = random 3D props or generic quiz items.",
            "With IFC: room zones, object roles (electrical, structural, openings).",
            "Rule-derived candidates: open panel, slab gap, wiring, moisture zones.",
            "Merged with authored scene hazards: ladder drill, spills, scaffold, workers.",
            "Deferred activation: full IFC not parsed at startup \u2192 page stays responsive.",
        ],
        font_size=15.5,
    )
    add_content_box(slide, Inches(6.8), Inches(2.1), Inches(5.55), Inches(4.1), "Practical effect")
    add_bullets(
        slide,
        Inches(7.05),
        Inches(2.48),
        Inches(5.0),
        Inches(3.3),
        [
            "Hazards map to actual work zones — bedroom, main hall, exterior.",
            "Rule prompts refer to local conditions, not generic safety text.",
            "Analytics compare performance by room, hazard type, and route.",
            "Framework extends to other IFC models with different layouts.",
        ],
        font_size=15.5,
    )
    add_script_box(
        slide,
        "The building model helps decide which hazards belong in which room and supports defensible scenario design.",
    )

    # Slide 10
    slide = prs.slides.add_slide(blank)
    add_header(slide, 10, "Basic vs Advanced route", "Two instructional depths — one shared baseline and analytics layer.")
    add_picture_safe(slide, FIG_ROUTE, Inches(0.72), Inches(2.15), w=Inches(4.6))
    add_content_box(slide, Inches(5.6), Inches(2.05), Inches(3.25), Inches(4.2), "Basic route")
    add_bullets(
        slide,
        Inches(5.82),
        Inches(2.45),
        Inches(2.85),
        Inches(3.4),
        [
            "PPE poster + dress workers on site.",
            "Entry control and foundational orientation.",
            "Lower cognitive load for first-time users.",
            "Checks readiness before hazard entry.",
        ],
        font_size=14.5,
    )
    add_content_box(slide, Inches(9.0), Inches(2.05), Inches(3.35), Inches(4.2), "Advanced route")
    add_bullets(
        slide,
        Inches(9.22),
        Inches(2.45),
        Inches(2.95),
        Inches(3.4),
        [
            "Voice PPE gate (iSafeST) — once per session.",
            "Walk site (WASD); proximity + list hazard detect.",
            "Identify \u2192 assess risk \u2192 select first control.",
            "Complete mitigation sequence + 3D physical tasks.",
        ],
        font_size=14.5,
    )
    add_script_box(
        slide,
        "Basic checks readiness first. Advanced evaluates recognition and corrective reasoning with full hazard loop.",
    )

    # Slide 11
    slide = prs.slides.add_slide(blank)
    add_header(slide, 11, "Hazard\u2013rule\u2013action table", "Stored mappings make decision logic explicit, reviewable, and expert-validatable.")
    cols = ["Hazard", "Rule / principle", "Correct first action"]
    rows = [
        ["Exposed wire", "De-energize and isolate before work", "Barricade and isolate source"],
        ["Wet floor", "Remove source before normal circulation", "Restrict area and clean spill"],
        ["One-hand ladder drill", "Three-point contact; stabilize access first", "Stop climb and secure ladder"],
        ["Missing PPE", "Readiness before hazard entry", "Complete PPE then unlock route"],
        ["Scaffold gap", "Platform integrity before access", "Stop access; restore plank/barricade"],
        ["Open-edge railing (no slab)", "Fall protection at open edges", "Barricade edge; restrict access"],
    ]
    add_table(slide, Inches(0.7), Inches(2.15), Inches(7.3), Inches(3.6), cols, rows)
    add_picture_safe(slide, FIG_MITIGATION, Inches(8.3), Inches(2.2), w=Inches(4.3))
    trust = slide.shapes.add_textbox(Inches(0.75), Inches(5.85), Inches(11.9), Inches(0.45))
    p = trust.text_frame.paragraphs[0]
    run = p.add_run()
    run.text = "Trust = hazard clearance requires rule-checked sequence — AI cannot mark resolved without client validation."
    run.font.name = "Aptos"
    run.font.size = Pt(11.5)
    run.font.italic = True
    run.font.color.rgb = ACCENT_2
    add_script_box(
        slide,
        "This table is important because experts can review whether the first control and mitigation sequence are valid.",
    )

    # Slide 12
    slide = prs.slides.add_slide(blank)
    add_header(slide, 12, "Hybrid AI role", "AI coaches — stored rules grade. This separation is a core design decision.")
    add_content_box(slide, Inches(0.75), Inches(2.1), Inches(5.75), Inches(4.15), "What AI does")
    add_bullets(
        slide,
        Inches(1.0),
        Inches(2.48),
        Inches(5.15),
        Inches(3.3),
        [
            "Explains hazards in plain language (hazard tutor, voice agent).",
            "Provides hints when the learner struggles.",
            "Supports voice or text — improves engagement and accessibility.",
            "Recommends repair videos for selected hazard types.",
        ],
        font_size=15.5,
    )
    add_content_box(slide, Inches(6.75), Inches(2.1), Inches(5.55), Inches(4.15), "What AI does NOT do")
    add_bullets(
        slide,
        Inches(7.0),
        Inches(2.48),
        Inches(4.95),
        Inches(3.3),
        [
            "Does not decide pass/fail by itself.",
            "Does not override stored OSHA hazard-control rules.",
            "Does not replace expert safety logic or hierarchy of controls.",
            "Cannot clear a hazard without client rule validation.",
        ],
        font_size=15.5,
        color=ACCENT_2,
    )
    add_script_box(
        slide,
        "AI remains helpful without becoming a risky decision-maker. "
        "Trust comes from traceability, not from AI confidence.",
    )

    # Slide 13
    slide = prs.slides.add_slide(blank)
    add_header(slide, 13, "Validation plan", "Technical feasibility validated; learning-effectiveness \u2192 expert review + pilot.")
    add_content_box(slide, Inches(0.75), Inches(2.05), Inches(5.7), Inches(4.3), "Technical validation (done)")
    add_bullets(
        slide,
        Inches(1.0),
        Inches(2.45),
        Inches(5.1),
        Inches(3.5),
        [
            "20 repeated local runs; core workflow chain \u2265 95% success.",
            "Boot, route select, PPE gate, hazard detect, briefing, control, survey.",
            "Identify-before-control gating enforced in client logic.",
            "Physical mitigation (scaffold plank, spill cone) operational.",
            "Event logs capture zone ID, hazard ID, mode, timestamp.",
        ],
        font_size=14.5,
    )
    add_content_box(slide, Inches(6.7), Inches(2.05), Inches(5.65), Inches(4.3), "Learning metrics (defined)")
    add_bullets(
        slide,
        Inches(6.95),
        Inches(2.45),
        Inches(5.05),
        Inches(3.5),
        [
            "HDR = hazard detection rate (identified / total).",
            "HCR = hazard control rate (resolved / total).",
            "LG / NLG = pre-test to post-test learning gain.",
            "Planned: pre/post test + 5-factor survey + 10\u201315 student pilot.",
            "Population claims deferred until cohort study completes.",
        ],
        font_size=14.5,
    )
    add_picture_safe(slide, FIG_VALIDATION, Inches(8.0), Inches(4.55), w=Inches(3.85))
    add_script_box(
        slide,
        "I separate these clearly: the system runs correctly in code before its educational impact is fully tested.",
    )

    # Slide 14
    slide = prs.slides.add_slide(blank)
    add_header(slide, 14, "Why G-Model is more defensible", "Stronger integration — honest next step is expert review + student pilot.")
    cols = ["Dimension", "Typical VR / AI demo", "G-Model"]
    rows = [
        ["Building context", "Decorative 3D", "Room + exterior zones, IFC-assisted"],
        ["Training flow", "Single quiz or walkthrough", "PPE \u2192 Identify \u2192 Control \u2192 Survey"],
        ["AI role", "May grade freely", "Explains only; rules validate"],
        ["Mitigation", "Multiple choice only", "MCQ + 3D physical tasks"],
        ["Proof", "Completion button", "Sequence checks + event logs"],
    ]
    add_table(slide, Inches(0.72), Inches(2.12), Inches(7.35), Inches(3.55), cols, rows)
    add_content_box(slide, Inches(8.35), Inches(2.1), Inches(4.35), Inches(4.15), "Next evidence steps")
    add_bullets(
        slide,
        Inches(8.58),
        Inches(2.48),
        Inches(3.9),
        Inches(3.3),
        [
            "Expert review: 2\u20133 safety experts validate hazard\u2013rule\u2013action mappings.",
            "Pilot: 10\u201315 students, pre/post test + survey.",
            "Compare Basic vs Advanced route outcomes.",
            "Pilot is planned — not yet claimed as completed evidence.",
        ],
        font_size=14,
    )
    add_script_box(
        slide,
        "We should not claim proven best in every way. The honest claim is a more complete, auditable, evaluation-ready framework.",
    )

    # Slide 15
    slide = prs.slides.add_slide(blank)
    add_header(slide, 15, "Contribution, next steps & ask", "One sentence: BIM building information \u2192 structured, auditable safety training — not just a walkthrough.")
    add_content_box(slide, Inches(0.8), Inches(2.05), Inches(5.7), Inches(4.2), "Main contribution")
    add_bullets(
        slide,
        Inches(1.05),
        Inches(2.45),
        Inches(5.05),
        Inches(3.4),
        [
            "Integrated workflow: IFC context + PPE + hazards + control + analytics.",
            "Pedagogical discipline: identify before mitigate (OSHA-aligned).",
            "Hybrid AI: guidance without uncontrolled grading.",
            "Non-immersive access: classroom/lab deployable without VR.",
            "Evaluation-ready: HDR, HCR, LG/NLG + timestamped event trace.",
        ],
        font_size=14.5,
    )
    add_content_box(slide, Inches(6.8), Inches(2.05), Inches(5.5), Inches(4.2), "Next steps & ask")
    add_bullets(
        slide,
        Inches(7.05),
        Inches(2.45),
        Inches(4.9),
        Inches(3.4),
        [
            "Finalize expert review of hazard scenarios and control sequences.",
            "Run 10\u201315 participant pilot; refine prompts from feedback.",
            "Journal draft ready (Buildings-style article).",
            "Demo: construction.html (Advanced + exterior web-link mode).",
            "Ask: Is gap statement & scope of claims acceptable for committee?",
        ],
        font_size=14.5,
    )
    add_script_box(
        slide,
        "Sir, my contribution is an integrated, auditable safety training process — not just a 3D scene. "
        "I welcome your feedback on scope, claims, and pilot design.",
    )

    out_path = PPTX_PATH
    try:
        prs.save(str(out_path))
    except PermissionError:
        out_path = PPTX_PATH_IMPROVED
        prs.save(str(out_path))
    print(f"Saved: {out_path}")

def write_talk_track():
    text = f"""# Professor Talk Track

## Short opening script (30 sec)
"Sir, my work is not just a 3D demo. It is a complete, auditable construction safety training workflow that connects building model context, hazard logic, corrective action, and learning evidence in one browser-based system called G-Model. The gap is integration — prior VR, BIM, and AI tools solve parts well, but rarely link IFC-grounded zones, identify-to-control sequencing, hybrid AI, physical mitigation, and analytics in one reproducible page. Technical validation is done at 95%+ success; the next step is expert review and a 10–15 student pilot."

## One-line cue per slide
1. Introduce topic, G-Model platform, and story flow (problem → gap → framework → validation).
2. Construction fatalities are high; training is passive; hazards are context-dependent.
3. Show gap table: VR, BIM, AI, LMS each do one thing — integration is missing.
4. Idea came from comparing prior work; missing combination motivated one integrated framework.
5. Precise gap: explain hazards is not enough — need stored corrective logic and measurable workflow.
6. Objective + four RQs; scope: 9 zones, 24 hazards, browser-only.
7. Four layers: presentation, training logic, knowledge, analytics; hybrid AI principle.
8. Walk through five implemented stages from boot to survey; show workflow figure.
9. IFC is training intelligence: room zones, semantic rules, deferred activation, hybrid hazards.
10. Basic = PPE readiness; Advanced = full identify-control loop with voice gate.
11. Hazard-rule-action table is auditable; experts can validate first controls.
12. AI coaches; rules grade — trust from traceability, not AI confidence.
13. Technical validation done (95%+); HDR/HCR/LG metrics defined; pilot planned.
14. Comparison vs typical demos; expert review + student pilot as honest next evidence.
15. Contribution summary, next steps, demo offer, ask professor about scope and claims.

## Live demo order (if time)
1. Open construction.html → Advanced route
2. Complete PPE voice gate
3. Exterior: ladder drill, shovel distraction, open-edge railing
4. Bedroom: detect hazards → identify → control → physical mitigation
5. Show analytics / post-session survey
"""
    SCRIPT_PATH.write_text(text, encoding="utf-8")



if __name__ == "__main__":
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    build_deck()
    write_talk_track()


