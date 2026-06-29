from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.shared import Inches, Pt

SOURCE_MD = Path(r"D:\Bridge\Game-Bridge\Reference data\Paper_Methodology_Section_Strong.md")
OUTPUT_DOCX = SOURCE_MD.with_suffix(".docx")
OUTPUT_PDF = SOURCE_MD.with_suffix(".pdf")

HEADING_RE = re.compile(r"^(#{1,6})\s+(.*)$")
NUMBERED_RE = re.compile(r"^\d+\.\s+(.*)$")


def set_styles(doc: Document) -> None:
    normal = doc.styles["Normal"]
    normal.font.name = "Computer Modern"
    normal.font.size = Pt(10)
    normal.paragraph_format.line_spacing_rule = WD_LINE_SPACING.SINGLE
    normal.paragraph_format.space_after = Pt(6)

    for level in range(1, 5):
        style = doc.styles[f"Heading {level}"]
        style.font.name = "Computer Modern"
        style.font.bold = True
        style.paragraph_format.line_spacing_rule = WD_LINE_SPACING.SINGLE
        style.paragraph_format.space_before = Pt(8)
        style.paragraph_format.space_after = Pt(4)
        style.paragraph_format.first_line_indent = Inches(0)

    doc.styles["Heading 1"].font.size = Pt(12)
    doc.styles["Heading 2"].font.size = Pt(11)
    doc.styles["Heading 3"].font.size = Pt(10)
    doc.styles["Heading 4"].font.size = Pt(10)


def add_inline_runs(paragraph, text: str) -> None:
    parts = re.split(r"(\*\*.*?\*\*)", text)
    for part in parts:
        if not part:
            continue
        if part.startswith("**") and part.endswith("**") and len(part) >= 4:
            run = paragraph.add_run(part[2:-2])
            run.bold = True
        else:
            paragraph.add_run(part)


def add_body_paragraph(doc: Document, text: str) -> None:
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.first_line_indent = Inches(0.3)
    add_inline_runs(paragraph, text)


def add_list_item(doc: Document, text: str, style_name: str) -> None:
    paragraph = doc.add_paragraph(style=style_name)
    add_inline_runs(paragraph, text)


def split_table_row(line: str) -> list[str]:
    stripped = line.strip().strip("|")
    return [cell.strip() for cell in stripped.split("|")]


def is_separator_row(cells: list[str]) -> bool:
    if not cells:
        return False
    return all(cell and set(cell) <= {"-", ":"} for cell in cells)


def add_markdown_table(doc: Document, lines: list[str]) -> None:
    rows = [split_table_row(line) for line in lines if line.strip()]
    if len(rows) < 2:
        for row in rows:
            add_body_paragraph(doc, " | ".join(row))
        return

    headers = rows[0]
    body_rows = [row for row in rows[1:] if not is_separator_row(row)]
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER

    header_cells = table.rows[0].cells
    for index, value in enumerate(headers):
        header_cells[index].text = value
        for paragraph in header_cells[index].paragraphs:
            for run in paragraph.runs:
                run.bold = True

    for row_values in body_rows:
        row = table.add_row().cells
        for index, value in enumerate(row_values):
            if index < len(row):
                row[index].text = value

    doc.add_paragraph()


def render_markdown_to_docx(source_path: Path, output_docx: Path) -> None:
    lines = source_path.read_text(encoding="utf-8").splitlines()
    doc = Document()
    set_styles(doc)

    paragraph_buffer: list[str] = []
    line_index = 0

    def flush_paragraph() -> None:
        if not paragraph_buffer:
            return
        text = " ".join(part.strip() for part in paragraph_buffer if part.strip()).strip()
        paragraph_buffer.clear()
        if text:
            add_body_paragraph(doc, text)

    while line_index < len(lines):
        line = lines[line_index].rstrip()
        stripped = line.strip()

        if not stripped:
            flush_paragraph()
            line_index += 1
            continue

        if stripped.startswith("|"):
            flush_paragraph()
            table_lines: list[str] = []
            while line_index < len(lines) and lines[line_index].strip().startswith("|"):
                table_lines.append(lines[line_index].rstrip())
                line_index += 1
            add_markdown_table(doc, table_lines)
            continue

        heading_match = HEADING_RE.match(stripped)
        if heading_match:
            flush_paragraph()
            level = min(len(heading_match.group(1)), 4)
            heading = doc.add_heading(level=level)
            heading.alignment = WD_ALIGN_PARAGRAPH.LEFT
            add_inline_runs(heading, heading_match.group(2).strip())
            line_index += 1
            continue

        if stripped == "---":
            flush_paragraph()
            doc.add_paragraph()
            line_index += 1
            continue

        if stripped.startswith("- "):
            flush_paragraph()
            add_list_item(doc, stripped[2:].strip(), "List Bullet")
            line_index += 1
            continue

        numbered_match = NUMBERED_RE.match(stripped)
        if numbered_match:
            flush_paragraph()
            add_list_item(doc, numbered_match.group(1).strip(), "List Number")
            line_index += 1
            continue

        paragraph_buffer.append(stripped)
        line_index += 1

    flush_paragraph()
    output_docx.parent.mkdir(parents=True, exist_ok=True)
    doc.save(output_docx)


def powershell_quote(path: Path) -> str:
    return str(path).replace("'", "''")


def export_docx_to_pdf(docx_path: Path, pdf_path: Path) -> None:
    ps_script = (
        "$word = New-Object -ComObject Word.Application\n"
        "$word.Visible = $false\n"
        "$doc = $word.Documents.Open('{docx}')\n"
        "$doc.ExportAsFixedFormat('{pdf}', 17)\n"
        "$doc.Close($false)\n"
        "$word.Quit()\n"
    ).format(docx=powershell_quote(docx_path), pdf=powershell_quote(pdf_path))

    subprocess.run(
        ["powershell", "-NoProfile", "-Command", ps_script],
        check=True,
    )


def main() -> int:
    source_path = Path(sys.argv[1]) if len(sys.argv) > 1 else SOURCE_MD
    output_pdf = Path(sys.argv[2]) if len(sys.argv) > 2 else OUTPUT_PDF
    output_docx = output_pdf.with_suffix(".docx")

    if not source_path.exists():
        print(f"Source markdown not found: {source_path}", file=sys.stderr)
        return 1

    render_markdown_to_docx(source_path, output_docx)
    export_docx_to_pdf(output_docx, output_pdf)
    print(f"Built PDF: {output_pdf}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
