from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    steps = [
        [sys.executable, str(ROOT / "scripts" / "generate_paper_figures.py")],
        [sys.executable, str(ROOT / "scripts" / "generate_buildings_style_safety_paper.py")],
        [sys.executable, str(ROOT / "scripts" / "md_to_latex_gmodel_paper.py")],
        [sys.executable, str(ROOT / "scripts" / "build_gmodel_paper_pdf.py")],
    ]
    for cmd in steps:
        subprocess.run(cmd, check=True, cwd=str(ROOT))
    pdf = ROOT / "paper" / "buildings_style_safety_training_article.pdf"
    try:
        from pypdf import PdfReader
        print(f"PDF pages: {len(PdfReader(str(pdf)).pages)}")
    except Exception as exc:
        print(f"Page count unavailable: {exc}")
    print(f"DONE: {pdf}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
