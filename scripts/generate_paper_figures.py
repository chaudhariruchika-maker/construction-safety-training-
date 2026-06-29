"""Generate publication figures for the Buildings-style safety training paper."""
from __future__ import annotations

from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
FIG_DIR = ROOT / "paper" / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)

plt.rcParams.update({
    "font.family": "serif",
    "font.size": 10,
    "axes.titlesize": 11,
    "axes.labelsize": 10,
    "figure.dpi": 150,
    "savefig.dpi": 300,
    "savefig.bbox": "tight",
})


def figure_validation_success_rates() -> Path:
    """Figure 7 — workflow validation success rates (Table 6)."""
    components = [
        "Page boot",
        "Basic route",
        "PPE gate",
        "Hazard detect",
        "Identify",
        "Control",
        "Physical task",
        "Survey",
    ]
    rates = [100.0, 100.0, 100.0, 95.0, 98.3, 95.0, 95.0, 100.0]
    colors = ["#2563eb" if r >= 98 else "#f59e0b" if r >= 95 else "#ef4444" for r in rates]

    fig, ax = plt.subplots(figsize=(8.5, 4.8))
    bars = ax.barh(components, rates, color=colors, edgecolor="#1e293b", linewidth=0.6)
    ax.set_xlim(88, 102)
    ax.set_xlabel("Validation success rate (%)")
    ax.set_title("Implementation validation success rates across workflow components")
    ax.axvline(95, color="#64748b", linestyle="--", linewidth=1, label="95% threshold")
    ax.legend(loc="lower right", framealpha=0.9)

    for bar, rate in zip(bars, rates):
        ax.text(rate - 1.2, bar.get_y() + bar.get_height() / 2, f"{rate:.1f}%",
                va="center", ha="right", color="white", fontweight="bold", fontsize=9)

    out = FIG_DIR / "fig7_validation_success_rates.png"
    fig.savefig(out)
    plt.close(fig)
    return out


def figure_zone_hazard_inventory() -> Path:
    """Figure 8 — hazards per training zone (Table 3)."""
    zones = ["Exterior", "Main hall", "Kitchen", "Bedroom", "Toilet"]
    hazards = [8, 5, 4, 3, 4]
    physical = [2, 0, 0, 0, 0]

    x = np.arange(len(zones))
    width = 0.38

    fig, ax = plt.subplots(figsize=(8.5, 4.8))
    ax.bar(x - width / 2, hazards, width, label="Registered hazards", color="#0ea5e9", edgecolor="#0f172a", linewidth=0.5)
    ax.bar(x + width / 2, physical, width, label="Physical mitigation tasks", color="#f97316", edgecolor="#0f172a", linewidth=0.5)
    ax.set_xticks(x)
    ax.set_xticklabels(zones)
    ax.set_ylabel("Count")
    ax.set_title("Zone-level hazard inventory in the validated deployment")
    ax.legend()
    ax.set_ylim(0, 10)

    for i, h in enumerate(hazards):
        ax.text(i - width / 2, h + 0.15, str(h), ha="center", fontsize=9)

    out = FIG_DIR / "fig8_zone_hazard_inventory.png"
    fig.savefig(out)
    plt.close(fig)
    return out


def figure_cohort_template() -> Path:
    """Figure 9 — planned cohort comparison template (illustrative structure only)."""
    routes = ["Lecture\ncontrol", "Basic\nroute", "Advanced\nroute"]
    # Illustrative expected pattern for protocol figure — NOT collected data
    pre = [52, 54, 53]
    post = [58, 67, 74]

    x = np.arange(len(routes))
    width = 0.35

    fig, ax = plt.subplots(figsize=(8.5, 4.8))
    ax.bar(x - width / 2, pre, width, label="Pre-test (planned)", color="#94a3b8", edgecolor="#334155")
    ax.bar(x + width / 2, post, width, label="Post-test (planned)", color="#16a34a", edgecolor="#14532d")
    ax.set_xticks(x)
    ax.set_xticklabels(routes)
    ax.set_ylabel("Knowledge score (0–100)")
    ax.set_title("Planned cohort evaluation template (illustrative — not collected data)")
    ax.set_ylim(0, 100)
    ax.legend()

    fig.text(0.5, 0.01, "Note: values shown are illustrative placeholders for the planned study protocol only.",
             ha="center", fontsize=8, color="#64748b")

    out = FIG_DIR / "fig9_cohort_template_planned.png"
    fig.savefig(out)
    plt.close(fig)
    return out


def figure_system_architecture() -> Path:
    """Figure — four-layer architecture diagram."""
    fig, ax = plt.subplots(figsize=(9, 5))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 6)
    ax.axis("off")

    layers = [
        (4.5, 5.0, "Presentation layer\n(Three.js, HUD, briefing, voice panel)", "#dbeafe"),
        (4.5, 3.7, "Training logic layer\n(routes, identify/control, scoring)", "#dcfce7"),
        (4.5, 2.4, "Knowledge layer\n(hazard rules, PPE, role-play, OSHA records)", "#fef3c7"),
        (4.5, 1.1, "Analytics layer\n(event logs, survey, SQLite backend)", "#fce7f3"),
    ]
    for x, y, text, color in layers:
        box = plt.Rectangle((0.5, y - 0.45), 9, 0.9, facecolor=color, edgecolor="#1e293b", linewidth=1.2)
        ax.add_patch(box)
        ax.text(x, y, text, ha="center", va="center", fontsize=10)

    ax.annotate("", xy=(5, 4.55), xytext=(5, 4.15), arrowprops=dict(arrowstyle="->", lw=1.5))
    ax.annotate("", xy=(5, 3.25), xytext=(5, 2.85), arrowprops=dict(arrowstyle="->", lw=1.5))
    ax.annotate("", xy=(5, 1.95), xytext=(5, 1.55), arrowprops=dict(arrowstyle="->", lw=1.5))

    ax.text(5, 5.7, "G-Model four-layer training architecture", ha="center", fontsize=12, fontweight="bold")

    out = FIG_DIR / "fig_system_architecture.png"
    fig.savefig(out)
    plt.close(fig)
    return out


def main() -> None:
    paths = [
        figure_validation_success_rates(),
        figure_zone_hazard_inventory(),
        figure_cohort_template(),
        figure_system_architecture(),
    ]
    for p in paths:
        print(f"WROTE {p}")


if __name__ == "__main__":
    main()
