"""Generate the main workflow flowchart for the G-Model safety training paper."""
from __future__ import annotations

from pathlib import Path

import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "paper" / "figures" / "fig_gmodel_workflow_flowchart.png"
OUT.parent.mkdir(parents=True, exist_ok=True)

plt.rcParams.update({
    "font.family": "serif",
    "font.size": 9.5,
    "figure.dpi": 150,
    "savefig.dpi": 300,
    "savefig.bbox": "tight",
})


def box(ax, x, y, w, h, text, fc="#e8f1ff", ec="#1e3a5f", fontsize=9, bold=False):
    patch = FancyBboxPatch(
        (x - w / 2, y - h / 2),
        w,
        h,
        boxstyle="round,pad=0.02,rounding_size=0.08",
        linewidth=1.2,
        edgecolor=ec,
        facecolor=fc,
    )
    ax.add_patch(patch)
    ax.text(
        x,
        y,
        text,
        ha="center",
        va="center",
        fontsize=fontsize,
        fontweight="bold" if bold else "normal",
        wrap=True,
    )


def arrow(ax, x1, y1, x2, y2, text=None):
    arr = FancyArrowPatch(
        (x1, y1),
        (x2, y2),
        arrowstyle="-|>",
        mutation_scale=12,
        linewidth=1.2,
        color="#334155",
        shrinkA=4,
        shrinkB=4,
    )
    ax.add_patch(arr)
    if text:
        ax.text((x1 + x2) / 2, (y1 + y2) / 2 + 0.15, text, ha="center", fontsize=8, color="#475569")


def main() -> None:
    fig, ax = plt.subplots(figsize=(12, 8.5))
    ax.set_xlim(0, 12)
    ax.set_ylim(0, 10)
    ax.axis("off")

    ax.text(
        6,
        9.55,
        "G-Model Construction Safety Training Workflow",
        ha="center",
        fontsize=13,
        fontweight="bold",
    )
    ax.text(
        6,
        9.15,
        "IFC-enabled non-immersive browser system (construction.html)",
        ha="center",
        fontsize=10,
        color="#475569",
    )

    # Stage I
    box(ax, 6, 8.35, 4.8, 0.75, "Stage I — Platform boot\nLoad GLB model • Room zones • Deferred IFC semantics (123 MB)", "#dbeafe")
    arrow(ax, 6, 7.97, 6, 7.55)

    # Start
    box(ax, 6, 7.2, 3.2, 0.65, "Start overlay\nSelect training route", "#fef3c7", bold=True)
    arrow(ax, 4.2, 7.2, 2.4, 6.45)
    arrow(ax, 7.8, 7.2, 9.6, 6.45)

    # Basic branch
    box(ax, 2.4, 6.05, 3.5, 0.95, "Basic route\nPPE poster • Dress exterior workers\nPractice readiness on site", "#dcfce7")
    arrow(ax, 2.4, 5.57, 2.4, 4.95)

    # Advanced branch
    box(ax, 9.6, 6.05, 3.8, 0.95, "Advanced route\nVoice PPE gate (4 checks)\nUnlock hazard site", "#fee2e2")
    arrow(ax, 9.6, 5.57, 9.6, 4.95)

    # Merge to hazard zone
    box(ax, 6, 4.55, 5.2, 0.8, "Enter training zone\nExterior site and/or interior rooms (9 zone tags)", "#e0e7ff")
    arrow(ax, 2.4, 4.55, 4.0, 4.55)
    arrow(ax, 9.6, 4.55, 8.0, 4.55)

    arrow(ax, 6, 4.15, 6, 3.75)

    # Stage III
    box(ax, 6, 3.35, 5.4, 0.85, "Stage III — Hazard registration & identify\nDetect hazards • Numbered markers • Category/risk quizzes", "#dbeafe")
    arrow(ax, 6, 2.92, 6, 2.55)

    # Stage IV
    box(ax, 6, 2.15, 5.8, 0.95, "Stage IV — Control & mitigation\nControl sequence • iSafeST / voice guidance\nPhysical tasks: plank + cone", "#dbeafe")
    arrow(ax, 6, 1.67, 6, 1.3)

    # Stage V
    box(ax, 6, 0.85, 5.6, 0.75, "Stage V — Analytics & survey\nEvent logs • Post-session 5-factor Likert survey", "#f3e8ff")

    # Side support boxes
    box(ax, 0.95, 3.35, 2.0, 1.0, "IFC semantics\n(on demand)\nRoom assignment\nHazard rules", "#f8fafc", ec="#64748b", fontsize=8)
    box(ax, 11.05, 3.35, 2.0, 1.0, "Hybrid AI support\nHazard tutor\nVoice agent / Whisper", "#f8fafc", ec="#64748b", fontsize=8)

    arrow(ax, 2.0, 3.35, 3.2, 3.35)
    arrow(ax, 10.0, 3.35, 8.8, 3.35)

    ax.text(
        6,
        0.18,
        "Figure. End-to-end workflow from platform boot to analytics in the implemented G-Model training system.",
        ha="center",
        fontsize=9,
        color="#334155",
    )

    fig.savefig(OUT)
    plt.close(fig)
    print(f"WROTE {OUT}")


if __name__ == "__main__":
    main()
