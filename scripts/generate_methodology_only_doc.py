from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "scripts" / "generate_buildings_style_safety_paper.py"
OUTPUT_MD = ROOT / "paper" / "methodology_section_detailed.md"
OUTPUT_PDF = ROOT / "paper" / "methodology_section_detailed.pdf"


def extract_methodology() -> str:
    text = SOURCE.read_text(encoding="utf-8")
    start = text.index("## 3. Methodology")
    end = text.index("## 4. Evaluation Design")
    body = text[start:end].strip()
    header = """# 3. Research Methodology

**An IFC-Enabled Non-Immersive Virtual Training System for Contextual Construction Hazard Recognition and Mitigation**

This document contains the detailed methodology section written in paragraph form for the G-Model construction safety training platform.

"""
    return header + body + "\n"


def main() -> int:
    OUTPUT_MD.write_text(extract_methodology(), encoding="utf-8")
    subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "build_methodology_pdf.py"), str(OUTPUT_MD), str(OUTPUT_PDF)],
        check=True,
        cwd=str(ROOT),
    )
    print(f"WROTE {OUTPUT_MD}")
    print(f"WROTE {OUTPUT_PDF}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
