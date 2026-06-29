from __future__ import annotations

import re
from pathlib import Path


ROOT = Path(r"E:\Professor Lu Goa\IFC To cost estimation through automation")
INPUT_MD = ROOT / "construction_html_journal_paper_draft.md"
OUTPUT_TEX = ROOT / "construction_html_journal_paper_draft.tex"


LATEX_SPECIALS = {
    "\\": r"\textbackslash{}",
    "&": r"\&",
    "%": r"\%",
    "$": r"\$",
    "#": r"\#",
    "_": r"\_",
    "{": r"\{",
    "}": r"\}",
    "~": r"\textasciitilde{}",
    "^": r"\textasciicircum{}",
}


def escape_latex(text: str) -> str:
    return "".join(LATEX_SPECIALS.get(ch, ch) for ch in text)


def convert_inline(text: str) -> str:
    parts: list[str] = []
    pos = 0
    pattern = re.compile(r"`([^`]+)`")
    for match in pattern.finditer(text):
        parts.append(escape_latex(text[pos:match.start()]))
        parts.append(r"\texttt{" + escape_latex(match.group(1)) + "}")
        pos = match.end()
    parts.append(escape_latex(text[pos:]))
    converted = "".join(parts)
    converted = re.sub(r"(https?://[^\s]+)", lambda m: r"\url{" + m.group(1) + "}", converted)
    return converted


def slugify_label(text: str, prefix: str) -> str:
    core = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return f"{prefix}:{core or 'item'}"


def split_table_row(line: str) -> list[str]:
    line = line.strip()
    if line.startswith("|"):
        line = line[1:]
    if line.endswith("|"):
        line = line[:-1]
    return [cell.strip() for cell in line.split("|")]


def is_table_separator(line: str) -> bool:
    stripped = line.strip().replace("|", "").replace(":", "").replace("-", "")
    return stripped == ""


def render_table(caption: str, rows: list[str], table_index: int) -> list[str]:
    parsed = [split_table_row(row) for row in rows]
    headers = parsed[0]
    body = parsed[2:]
    align = "".join("l" if i == 0 else "c" for i in range(len(headers)))
    out = [
        r"\begin{table}[htbp]",
        r"\centering",
        rf"\caption{{{convert_inline(caption)}}}",
        rf"\label{{tab:{table_index}}}",
        rf"\begin{{tabular}}{{{align}}}",
        r"\toprule",
        " & ".join(convert_inline(cell) for cell in headers) + r" \\",
        r"\midrule",
    ]
    for row in body:
        out.append(" & ".join(convert_inline(cell) for cell in row) + r" \\")
    out.extend([r"\bottomrule", r"\end{tabular}", r"\end{table}", ""])
    return out


def render_figure(alt_text: str, path_text: str, figure_index: int) -> list[str]:
    path_text = path_text.replace("\\", "/")
    return [
        r"\begin{figure}[htbp]",
        r"\centering",
        rf"\includegraphics[width=0.92\textwidth]{{{path_text}}}",
        rf"\caption{{{convert_inline(alt_text)}}}",
        rf"\label{{fig:{figure_index}}}",
        r"\end{figure}",
        "",
    ]


def emit_paragraph(paragraph_lines: list[str], out: list[str]) -> None:
    if not paragraph_lines:
        return
    text = " ".join(line.strip() for line in paragraph_lines).strip()
    if not text:
        return
    out.append(convert_inline(text))
    out.append("")


def build_tex() -> str:
    lines = INPUT_MD.read_text(encoding="utf-8", errors="replace").splitlines()
    if not lines:
      raise RuntimeError("Input markdown is empty.")

    title = lines[0].lstrip("#").strip()
    body = lines[1:]

    out: list[str] = [
        r"\documentclass[10pt,a4paper]{article}",
        r"\usepackage[margin=1in]{geometry}",
        r"\usepackage{fontspec}",
        r"\usepackage{amsmath}",
        r"\usepackage{booktabs}",
        r"\usepackage{graphicx}",
        r"\usepackage{hyperref}",
        r"\usepackage{enumitem}",
        r"\usepackage{float}",
        r"\usepackage{longtable}",
        r"\usepackage{xcolor}",
        r"\setmainfont{Latin Modern Roman}",
        r"\setsansfont{Latin Modern Sans}",
        r"\setmonofont{Latin Modern Mono}",
        r"\hypersetup{colorlinks=true,linkcolor=blue,urlcolor=blue,citecolor=blue}",
        r"\setlength{\parindent}{1.2em}",
        r"\setlength{\parskip}{0.2em}",
        rf"\title{{{escape_latex(title)}}}",
        r"\author{}",
        r"\date{}",
        r"\begin{document}",
        r"\maketitle",
        "",
    ]

    paragraph_lines: list[str] = []
    in_equation = False
    in_list = False
    figure_index = 0
    table_index = 0
    i = 0

    while i < len(body):
        line = body[i]
        stripped = line.strip()

        if stripped.startswith("**Draft status.**"):
            i += 1
            continue

        if in_equation:
            out.append(line)
            if stripped == r"\]":
                out.append("")
                in_equation = False
            i += 1
            continue

        if stripped == r"\[":
            emit_paragraph(paragraph_lines, out)
            paragraph_lines = []
            out.append(r"\[")
            in_equation = True
            i += 1
            continue

        if not stripped:
            emit_paragraph(paragraph_lines, out)
            paragraph_lines = []
            if in_list:
                out.append(r"\end{enumerate}")
                out.append("")
                in_list = False
            i += 1
            continue

        if stripped.startswith("#"):
            emit_paragraph(paragraph_lines, out)
            paragraph_lines = []
            if in_list:
                out.append(r"\end{enumerate}")
                out.append("")
                in_list = False
            level = len(stripped) - len(stripped.lstrip("#"))
            heading_text = stripped[level:].strip()
            if level == 2:
                out.append(rf"\section{{{convert_inline(heading_text)}}}")
            elif level == 3:
                out.append(rf"\subsection{{{convert_inline(heading_text)}}}")
            elif level == 4:
                out.append(rf"\subsubsection{{{convert_inline(heading_text)}}}")
            out.append("")
            i += 1
            continue

        fig_match = re.match(r"!\[(.*?)\]\((.*?)\)", stripped)
        if fig_match:
            emit_paragraph(paragraph_lines, out)
            paragraph_lines = []
            if in_list:
                out.append(r"\end{enumerate}")
                out.append("")
                in_list = False
            figure_index += 1
            out.extend(render_figure(fig_match.group(1), fig_match.group(2), figure_index))
            i += 1
            continue

        if stripped.startswith("**Table ") and i + 2 < len(body) and body[i + 1].strip().startswith("|") and is_table_separator(body[i + 2]):
            emit_paragraph(paragraph_lines, out)
            paragraph_lines = []
            if in_list:
                out.append(r"\end{enumerate}")
                out.append("")
                in_list = False
            caption = stripped.strip("*")
            table_rows = [body[i + 1], body[i + 2]]
            j = i + 3
            while j < len(body) and body[j].strip().startswith("|"):
                table_rows.append(body[j])
                j += 1
            table_index += 1
            out.extend(render_table(caption, table_rows, table_index))
            i = j
            continue

        list_match = re.match(r"(\d+)\.\s+(.*)", stripped)
        if list_match:
            emit_paragraph(paragraph_lines, out)
            paragraph_lines = []
            if not in_list:
                out.append(r"\begin{enumerate}[leftmargin=1.5em]")
                in_list = True
            out.append(r"\item " + convert_inline(list_match.group(2)))
            i += 1
            continue

        if in_list:
            out.append(r"\end{enumerate}")
            out.append("")
            in_list = False

        if stripped.startswith("**Figure "):
            out.append(r"\paragraph{" + convert_inline(stripped.strip("*")) + r"}")
            out.append("")
            i += 1
            continue

        paragraph_lines.append(line)
        i += 1

    emit_paragraph(paragraph_lines, out)
    if in_list:
        out.append(r"\end{enumerate}")
        out.append("")

    out.append(r"\end{document}")
    out.append("")
    return "\n".join(out)


def main() -> None:
    tex = build_tex()
    OUTPUT_TEX.write_text(tex, encoding="utf-8")
    print(f"WROTE {OUTPUT_TEX}")


if __name__ == "__main__":
    main()
