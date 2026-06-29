"""Build a 6-slide professor presentation for G-Model safety training research."""
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "methodology_build" / "professor_6slide_deck.pptx"
WORKFLOW_IMG = ROOT / "paper" / "figures" / "fig_gmodel_workflow_flowchart.png"

NAVY = RGBColor(15, 23, 42)
ACCENT = RGBColor(37, 99, 235)
ORANGE = RGBColor(234, 88, 12)
WHITE = RGBColor(255, 255, 255)
GRAY = RGBColor(71, 85, 105)


def set_slide_bg(slide, rgb=NAVY):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = rgb


def add_title_block(slide, title, subtitle="", footer=""):
    set_slide_bg(slide)
    box = slide.shapes.add_textbox(Inches(0.6), Inches(0.55), Inches(12.0), Inches(1.4))
    tf = box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = title
    p.font.size = Pt(32)
    p.font.bold = True
    p.font.color.rgb = WHITE
    if subtitle:
        p2 = tf.add_paragraph()
        p2.text = subtitle
        p2.font.size = Pt(16)
        p2.font.color.rgb = RGBColor(203, 213, 225)
        p2.space_before = Pt(8)
    if footer:
        p3 = tf.add_paragraph()
        p3.text = footer
        p3.font.size = Pt(13)
        p3.font.color.rgb = RGBColor(148, 163, 184)
        p3.space_before = Pt(14)


def add_bullets(slide, items, left=0.65, top=1.55, width=12.0, height=5.5, font_size=15):
    box = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = box.text_frame
    tf.word_wrap = True
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = item
        p.font.size = Pt(font_size)
        p.font.color.rgb = WHITE
        p.level = 0
        p.space_after = Pt(6)


def slide_title(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_slide_bg(slide)
    t = slide.shapes.add_textbox(Inches(0.7), Inches(1.6), Inches(11.5), Inches(2.2))
    tf = t.text_frame
    p = tf.paragraphs[0]
    p.text = "IFC-Enabled Non-Immersive Virtual Training"
    p.font.size = Pt(34)
    p.font.bold = True
    p.font.color.rgb = WHITE
    p2 = tf.add_paragraph()
    p2.text = "Contextual Construction Hazard Recognition & Mitigation"
    p2.font.size = Pt(22)
    p2.font.color.rgb = RGBColor(191, 219, 254)
    p2.space_before = Pt(10)
    meta = slide.shapes.add_textbox(Inches(0.7), Inches(4.0), Inches(11.0), Inches(1.2))
    mtf = meta.text_frame
    m1 = mtf.paragraphs[0]
    m1.text = "G-Model Platform  |  Browser-based (Three.js + FastAPI)"
    m1.font.size = Pt(14)
    m1.font.color.rgb = RGBColor(203, 213, 225)
    m2 = mtf.add_paragraph()
    m2.text = "Ruchika Jagannath Chaudhari  |  University of Houston"
    m2.font.size = Pt(14)
    m2.font.color.rgb = RGBColor(203, 213, 225)
    m2.space_before = Pt(6)
    tag = slide.shapes.add_textbox(Inches(0.7), Inches(5.2), Inches(11.5), Inches(0.6))
    tfp = tag.text_frame.paragraphs[0]
    tfp.text = "One auditable workflow: IFC context + hazard logic + corrective action + learning evidence"
    tfp.font.size = Pt(13)
    tfp.font.italic = True
    tfp.font.color.rgb = ORANGE


def slide_problem_gap_objective(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_title_block(
        slide,
        "Why This Topic Matters — Gap — Objective",
        "Training must change site behavior, not only classroom recall",
    )
    items = [
        "WHY IMPORTANT: Construction fatalities remain high; hazards are context-dependent (room, route, equipment, people).",
        "BIM/IFC exists on projects but is rarely used as live training intelligence. AI tutors explain well but often grade without auditable rules.",
        "RESEARCH GAP: VR/3D games, BIM checking, AI tutors, and LMS analytics exist — but rarely in ONE browser workflow with zone-linked hazard state.",
        "MISSING LINK: IFC-grounded context + identify-to-control sequencing + hybrid AI + physical mitigation + analytics.",
        "OBJECTIVE: Build an IFC-enabled, non-immersive web trainer for contextual hazard recognition, rule-governed mitigation, and logged evaluation.",
        "RQ1–RQ4: Room semantics? PPE→hazard routes? Hybrid AI without losing rule-lock? Auditable logs for cohort studies?",
    ]
    add_bullets(slide, items, font_size=14)


def slide_system_workflow(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_title_block(slide, "What We Built — G-Model Five-Stage Workflow", "No VR headset · 9 zones · 24 hazards · construction.html")
    if WORKFLOW_IMG.exists():
        slide.shapes.add_picture(str(WORKFLOW_IMG), Inches(0.55), Inches(1.45), width=Inches(6.1))
    items = [
        "Stage I: Boot scene + room zones; IFC semantics on demand (fast laptop deploy).",
        "Stage II: Basic PPE poster OR Advanced voice PPE gate (iSafeST) before site entry.",
        "Stage III: Numbered hazards; proximity/list detect; identify quizzes (OSHA metadata).",
        "Stage IV: Control blocked until all identified; first-action + full sequence; 3D mitigation (scaffold plank, spill cone).",
        "Stage V: Analytics events + post-session survey (satisfaction, engagement, confidence).",
        "Layers: Presentation (3D UI) → Training logic → Knowledge (rules/OSHA) → Analytics.",
    ]
    add_bullets(slide, items, left=6.85, top=1.5, width=5.9, font_size=12)


def slide_achieved_steps(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_title_block(slide, "How We Achieved It — Steps & Validation", "Technical feasibility validated; learning-effectiveness → pilot next")
    items = [
        "IMPLEMENTED: Vite frontend (8080) + FastAPI backend (8001); Three.js scene; hazard briefing modal; voice trainer; physical mitigation.",
        "IFC HYBRID: Authored 3D hazards (ladder drill, spills, scaffold) merged with semantic rules (open panel, slab gap, wiring).",
        "PEDAGOGY: Identify mode first → Control mode only after all hazards identified (hierarchy of controls).",
        "HYBRID AI: AI explains/coaches; client + stored rules decide pass/fail — not unconstrained LLM grading.",
        "VALIDATION: 20 repeated local runs; core workflow chain ≥95% success (boot, PPE gate, detect, briefing, control, survey).",
        "METRICS DEFINED: HDR (detection rate), HCR (control rate), LG/NLG for planned 10–15 student pilot + expert review.",
        "RESEARCH STEPS: Model → zones → hazard records → routes → gating → mitigation → analytics → cohort study.",
    ]
    add_bullets(slide, items, font_size=13)


def slide_difference(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_title_block(slide, "Why Our Workflow Is Different & More Defensible", "Stronger integration — not yet proven best for all populations")
    rows, cols = 6, 3
    left, top, width, height = Inches(0.55), Inches(1.55), Inches(12.2), Inches(4.8)
    table = slide.shapes.add_table(rows, cols, left, top, width, height).table
    table.columns[0].width = Inches(2.4)
    table.columns[1].width = Inches(4.8)
    table.columns[2].width = Inches(4.8)
    headers = ["Dimension", "Typical VR / AI demo", "G-Model workflow"]
    data = [
        ("Building context", "Decorative 3D background", "Room + exterior zones, IFC-assisted rules"),
        ("Training flow", "Single quiz or walkthrough", "PPE gate → Identify → Control → Survey"),
        ("AI role", "May grade answers freely", "Explains only; rules + client validate"),
        ("Mitigation", "Multiple choice only", "MCQ + 3D physical tasks (plank, cone)"),
        ("Trust / proof", "Completion button", "Sequence checks + timestamped event logs"),
    ]
    for c, h in enumerate(headers):
        cell = table.cell(0, c)
        cell.text = h
        for p in cell.text_frame.paragraphs:
            p.font.bold = True
            p.font.size = Pt(11)
            p.font.color.rgb = WHITE
        cell.fill.solid()
        cell.fill.fore_color.rgb = ACCENT
    for r, row in enumerate(data, start=1):
        for c, val in enumerate(row):
            cell = table.cell(r, c)
            cell.text = val
            for p in cell.text_frame.paragraphs:
                p.font.size = Pt(10)
                p.font.color.rgb = NAVY if c > 0 else WHITE
            if c == 0:
                cell.fill.solid()
                cell.fill.fore_color.rgb = RGBColor(30, 41, 59)
                for p in cell.text_frame.paragraphs:
                    p.font.color.rgb = WHITE
    note = slide.shapes.add_textbox(Inches(0.55), Inches(6.45), Inches(12.0), Inches(0.5))
    np = note.text_frame.paragraphs[0]
    np.text = "Honest claim: integration, traceability, and evaluation-readiness — expert review + student pilot are the next validation stage."
    np.font.size = Pt(11)
    np.font.italic = True
    np.font.color.rgb = ORANGE


def slide_close(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_title_block(slide, "Contribution · Next Steps · Thank You", "Questions welcome")
    items = [
        "CONTRIBUTION: End-to-end browser-native framework linking IFC context, staged training, rule-governed control, hybrid AI, and analytics.",
        "NOT JUST A 3D DEMO: Every hazard clearance is traceable to stored rules, zone ID, and logged events.",
        "NEXT: Expert validation of scenarios → pilot 10–15 students (pre/post + survey) → compare Basic vs Advanced routes.",
        "PUBLICATION: Journal draft ready (Buildings-style); case study: 9 zones, 24 hazards, full chain operational.",
        "DEMO: http://localhost:8080/construction.html  |  Advanced route + exterior web-link training.",
        "30-SEC PITCH: We turn BIM building information into a structured, auditable safety training process workers can practice without VR.",
    ]
    add_bullets(slide, items, font_size=14)
    thanks = slide.shapes.add_textbox(Inches(0.65), Inches(6.35), Inches(12.0), Inches(0.5))
    tp = thanks.text_frame.paragraphs[0]
    tp.text = "Thank you — I welcome your feedback on scope, claims, and pilot design."
    tp.font.size = Pt(16)
    tp.font.bold = True
    tp.font.color.rgb = ORANGE
    tp.alignment = PP_ALIGN.CENTER


def main():
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    slide_title(prs)
    slide_problem_gap_objective(prs)
    slide_system_workflow(prs)
    slide_achieved_steps(prs)
    slide_difference(prs)
    slide_close(prs)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(OUT))
    print(f"Saved: {OUT}")


if __name__ == "__main__":
    main()
