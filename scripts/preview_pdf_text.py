from __future__ import annotations

import argparse
from pathlib import Path

from pypdf import PdfReader

DEFAULT_PDF = Path(r"D:\Bridge\Game-Bridge\Reference data\Paper_Methodology_Section_Strong.pdf")


def main() -> int:
    parser = argparse.ArgumentParser(description="Preview PDF text in the terminal.")
    parser.add_argument("pdf", nargs="?", default=str(DEFAULT_PDF))
    parser.add_argument("--page", type=int, help="1-based page number to print")
    parser.add_argument("--chars", type=int, default=5000, help="Max chars per page")
    args = parser.parse_args()

    pdf_path = Path(args.pdf)
    if not pdf_path.exists():
        print(f"PDF not found: {pdf_path}")
        return 1

    reader = PdfReader(str(pdf_path))
    pages = range(len(reader.pages))
    if args.page:
        page_index = args.page - 1
        if page_index < 0 or page_index >= len(reader.pages):
            print(f"Page out of range. PDF has {len(reader.pages)} page(s).")
            return 1
        pages = [page_index]

    for index in pages:
        text = reader.pages[index].extract_text() or "[No text found]"
        print(f"\n===== PAGE {index + 1} / {len(reader.pages)} =====\n")
        print(text[: args.chars])

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
