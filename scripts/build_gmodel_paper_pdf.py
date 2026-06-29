from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from build_methodology_pdf import export_docx_to_pdf, render_markdown_to_docx
from docx import Document
from docx.enum.text import WD_LINE_SPACING
from docx.shared import Inches, Pt

ROOT = Path(__file__).resolve().parents[1]
PAPER_DIR = ROOT / "paper"
SOURCE_MD = PAPER_DIR / "buildings_style_safety_training_article.md"
OUTPUT_PDF = PAPER_DIR / "buildings_style_safety_training_article.pdf"


def apply_journal_styles(doc: Document) -> None:
    normal = doc.styles["Normal"]
    normal.font.name = "Computer Modern"
    normal.font.size = Pt(10)
    normal.paragraph_format.line_spacing_rule = WD_LINE_SPACING.DOUBLE
    normal.paragraph_format.space_after = Pt(0)
    normal.paragraph_format.first_line_indent = Inches(0.3)

    for level in range(1, 5):
        style = doc.styles[f"Heading {level}"]
        style.font.name = "Computer Modern"
        style.font.bold = True
        style.paragraph_format.line_spacing_rule = WD_LINE_SPACING.DOUBLE
        style.paragraph_format.space_before = Pt(12)
        style.paragraph_format.space_after = Pt(6)
        style.paragraph_format.first_line_indent = Inches(0)

    doc.styles["Heading 1"].font.size = Pt(12)
    doc.styles["Heading 2"].font.size = Pt(11)
    doc.styles["Heading 3"].font.size = Pt(10)


def render_journal_markdown_to_docx(source_path: Path, output_docx: Path) -> None:
    render_markdown_to_docx(source_path, output_docx)
    doc = Document(str(output_docx))
    apply_journal_styles(doc)
    for paragraph in doc.paragraphs:
        if paragraph.style and paragraph.style.name == "Normal":
            paragraph.paragraph_format.line_spacing_rule = WD_LINE_SPACING.DOUBLE
            if not paragraph.text.strip().startswith("Figure") and paragraph.text.strip():
                paragraph.paragraph_format.first_line_indent = Inches(0.3)
    doc.save(str(output_docx))


def main() -> int:
    if not SOURCE_MD.exists():
        print(f"Source not found: {SOURCE_MD}", file=sys.stderr)
        return 1
    output_docx = OUTPUT_PDF.with_suffix(".docx")
    render_journal_markdown_to_docx(SOURCE_MD, output_docx)
    export_docx_to_pdf(output_docx, OUTPUT_PDF)
    print(f"Built PDF: {OUTPUT_PDF}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
