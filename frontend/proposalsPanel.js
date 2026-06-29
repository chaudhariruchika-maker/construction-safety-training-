// UI panel that drives the Reference Recreate workflow:
// upload reference, capture camera pose, analyze, list proposals, confirm/reject.

import {
  analyzeImage,
  confirmProposal,
  fetchHazardTypes,
  fetchHealth,
  isFrontendOnlyMode,
  listHazards,
  listProposals,
  pushRoomPayload,
  rejectProposal,
  rerun,
  setRoomDefaults
} from "./api.js";
import { processRoomVlmHazards } from "../src/construction/vlmHazardPipeline.js";

const STATUS_DEFAULT_TEXT = "Backend status: not checked";

export class ProposalsPanel {
  constructor({ root, callbacks }) {
    this.root = root;
    this.callbacks = callbacks || {};
    this.proposalsList = [];
    this.hazardTypes = [];
    this.lastImageFile = null;
    this.statusElement = null;
    this.proposalsElement = null;
    this.healthElement = null;
    this.fileInput = null;
    this.useCurrentCameraToggle = null;
    this.analyzeButton = null;
    this.rerunButton = null;
    this.defaultsToggle = null;
    this.lastRoomHazardAnalysis = null;
    this._build();
  }

  setStatus(text) {
    if (this.statusElement) this.statusElement.textContent = text;
  }

  setHealthSummary(text) {
    if (this.healthElement) this.healthElement.textContent = text;
  }

  setHazardTypes(types) {
    this.hazardTypes = types || [];
    this.callbacks.onHazardTypes?.(this.hazardTypes);
  }

  _build() {
    this.root.innerHTML = "";
    this.root.classList.add("recreatePanel");

    const headingRow = document.createElement("div");
    headingRow.className = "controlsRow recreatePanel__heading";
    const heading = document.createElement("strong");
    heading.textContent = "Reference Recreate";
    headingRow.appendChild(heading);

    const healthEl = document.createElement("span");
    healthEl.className = "recreatePanel__health";
    healthEl.textContent = STATUS_DEFAULT_TEXT;
    headingRow.appendChild(healthEl);
    this.healthElement = healthEl;

    this.root.appendChild(headingRow);

    const inputRow = document.createElement("div");
    inputRow.className = "controlsRow";

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.id = "recreatePanelFile";
    inputRow.appendChild(fileInput);
    this.fileInput = fileInput;

    const useCurrent = document.createElement("label");
    useCurrent.style.display = "flex";
    useCurrent.style.alignItems = "center";
    useCurrent.style.gap = "3px";
    const useCurrentCheckbox = document.createElement("input");
    useCurrentCheckbox.type = "checkbox";
    useCurrentCheckbox.checked = true;
    useCurrent.appendChild(useCurrentCheckbox);
    const useCurrentLabel = document.createElement("span");
    useCurrentLabel.textContent = "Use current camera";
    useCurrent.appendChild(useCurrentLabel);
    inputRow.appendChild(useCurrent);
    this.useCurrentCameraToggle = useCurrentCheckbox;

    const analyzeBtn = document.createElement("button");
    analyzeBtn.type = "button";
    analyzeBtn.textContent = "Analyze";
    analyzeBtn.id = "recreatePanelAnalyze";
    analyzeBtn.addEventListener("click", () => this._onAnalyzeClicked());
    inputRow.appendChild(analyzeBtn);
    this.analyzeButton = analyzeBtn;

    const rerunBtn = document.createElement("button");
    rerunBtn.type = "button";
    rerunBtn.textContent = "Re-run";
    rerunBtn.id = "recreatePanelRerun";
    rerunBtn.addEventListener("click", () => this._onRerunClicked());
    inputRow.appendChild(rerunBtn);
    this.rerunButton = rerunBtn;

    const defaultsLabel = document.createElement("label");
    defaultsLabel.style.display = "flex";
    defaultsLabel.style.alignItems = "center";
    defaultsLabel.style.gap = "3px";
    const defaultsToggle = document.createElement("input");
    defaultsToggle.type = "checkbox";
    defaultsLabel.appendChild(defaultsToggle);
    const defaultsLabelText = document.createElement("span");
    defaultsLabelText.textContent = "Use room defaults on rerun";
    defaultsLabel.appendChild(defaultsLabelText);
    inputRow.appendChild(defaultsLabel);
    this.defaultsToggle = defaultsToggle;

    this.root.appendChild(inputRow);

    const statusRow = document.createElement("div");
    statusRow.className = "recreatePanel__status";
    statusRow.textContent = "Pick a reference image, position the in-viewer camera so it matches roughly, then Analyze.";
    this.root.appendChild(statusRow);
    this.statusElement = statusRow;

    const proposalsList = document.createElement("div");
    proposalsList.className = "recreatePanel__list";
    this.root.appendChild(proposalsList);
    this.proposalsElement = proposalsList;

    fileInput.addEventListener("change", (event) => {
      const file = event.target?.files?.[0];
      this.lastImageFile = file || null;
      this.setStatus(file ? `Reference selected: ${file.name}` : "No reference selected.");
    });
  }

  async checkHealth() {
    try {
      if (isFrontendOnlyMode()) {
        this.setHealthSummary("Frontend-only mode (backend disabled)");
        return;
      }
      const health = await fetchHealth();
      const flags = ["yolo", "depth", "sam", "text_to_3d"]
        .map((flag) => `${flag}:${health[flag] ? "ok" : "off"}`)
        .join(" | ");
      this.setHealthSummary(`Backend ok (${flags})`);
    } catch (error) {
      this.setHealthSummary(`Backend offline: ${error.message}`);
    }
  }

  async refreshHazardTypes() {
    try {
      if (isFrontendOnlyMode()) {
        this.setHazardTypes([]);
        return;
      }
      const data = await fetchHazardTypes();
      this.setHazardTypes(data.types || []);
    } catch (error) {
      console.warn("Failed to load hazard types:", error);
    }
  }

  async _onAnalyzeClicked() {
    if (!this.lastImageFile) {
      this.setStatus("Pick a reference image first.");
      return;
    }
    const ctx = this.callbacks.gatherContext?.();
    if (!ctx) {
      this.setStatus("Select a room before analyzing.");
      return;
    }
    if (!ctx.roomId) {
      this.setStatus("No room selected. Click a room or detect a boundary first.");
      return;
    }

    this.setStatus(`Analyzing ${this.lastImageFile.name} for room ${ctx.roomLabel || ctx.roomId}...`);
    try {
      if (isFrontendOnlyMode()) {
        this.proposalsList = [];
        this._renderProposals();
        this.callbacks.onProposalsUpdated?.(this.proposalsList);
        this.setStatus("Frontend-only mode: backend image analyze is disabled. Local model finding still works.");
        return;
      }
      if (ctx.roomPayload) {
        await pushRoomPayload(ctx.roomId, ctx.roomPayload);
      }
      const result = await analyzeImage({
        roomId: ctx.roomId,
        imageFile: this.lastImageFile,
        cameraPose: ctx.cameraPose,
        intrinsics: ctx.intrinsics
      });
      this.proposalsList = result.proposals || [];
      this._renderProposals();
      this.callbacks.onProposalsUpdated?.(this.proposalsList);
      await this._processRoomHazardAnalysis(result, ctx);
      this.setStatus(this._buildAnalyzeStatus(result));
    } catch (error) {
      console.error(error);
      this.setStatus(`Analyze failed: ${error.message}`);
    }
  }

  async _onRerunClicked() {
    const ctx = this.callbacks.gatherContext?.();
    if (!ctx?.roomId) {
      this.setStatus("Select a room before re-running.");
      return;
    }
    this.setStatus("Re-running with previous reference and pose...");
    try {
      if (isFrontendOnlyMode()) {
        this.proposalsList = [];
        this._renderProposals();
        this.callbacks.onProposalsUpdated?.(this.proposalsList);
        this.setStatus("Frontend-only mode: backend rerun is disabled. Use room/model hazards locally.");
        return;
      }
      const result = await rerun({
        roomId: ctx.roomId,
        useRoomDefaults: !!this.defaultsToggle?.checked
      });
      this.proposalsList = result.proposals || [];
      this._renderProposals();
      this.callbacks.onProposalsUpdated?.(this.proposalsList);
      await this._processRoomHazardAnalysis(result, ctx);
      this.setStatus(this._buildAnalyzeStatus(result, "Re-run"));
    } catch (error) {
      console.error(error);
      this.setStatus(`Re-run failed: ${error.message}`);
    }
  }

  async loadExistingProposals(roomId) {
    if (isFrontendOnlyMode()) {
      this.proposalsList = [];
      this._renderProposals();
      return;
    }
    if (!roomId) {
      this.proposalsList = [];
      this._renderProposals();
      return;
    }
    try {
      const data = await listProposals(roomId, "proposed");
      this.proposalsList = data.proposals || [];
      this._renderProposals();
      this.callbacks.onProposalsUpdated?.(this.proposalsList);
    } catch (error) {
      console.warn("Could not load proposals:", error);
    }
  }

  async loadExistingHazards(roomId) {
    if (isFrontendOnlyMode()) return [];
    if (!roomId) return [];
    try {
      const data = await listHazards(roomId);
      return data.hazards || [];
    } catch (error) {
      console.warn("Could not load hazards:", error);
      return [];
    }
  }

  async confirm(proposalId, position, rotation) {
    if (isFrontendOnlyMode()) {
      this.setStatus("Frontend-only mode: no backend proposal confirm.");
      return null;
    }
    try {
      const hazard = await confirmProposal({ proposalId, position, rotation });
      this.proposalsList = this.proposalsList.filter((p) => p.id !== proposalId);
      this._renderProposals();
      this.callbacks.onProposalConfirmed?.(hazard, proposalId);
      this.setStatus(`Confirmed hazard #${hazard.id} (${hazard.hazard_type}).`);
      return hazard;
    } catch (error) {
      console.error(error);
      this.setStatus(`Confirm failed: ${error.message}`);
      return null;
    }
  }

  async reject(proposalId) {
    if (isFrontendOnlyMode()) {
      this.setStatus("Frontend-only mode: no backend proposal reject.");
      return;
    }
    try {
      await rejectProposal(proposalId);
      this.proposalsList = this.proposalsList.filter((p) => p.id !== proposalId);
      this._renderProposals();
      this.callbacks.onProposalRejected?.(proposalId);
      this.setStatus(`Rejected proposal #${proposalId}.`);
    } catch (error) {
      console.error(error);
      this.setStatus(`Reject failed: ${error.message}`);
    }
  }

  async saveCurrentDefaults(roomId) {
    if (isFrontendOnlyMode()) {
      this.setStatus("Frontend-only mode: backend room defaults are disabled.");
      return;
    }
    if (!roomId) return;
    const hazardIds = Array.from(new Set(this.proposalsList.map((p) => p.hazard_type)));
    try {
      await setRoomDefaults(roomId, hazardIds);
      this.setStatus(`Saved ${hazardIds.length} default hazards for ${roomId}.`);
    } catch (error) {
      this.setStatus(`Save defaults failed: ${error.message}`);
    }
  }

  _renderProposals() {
    if (!this.proposalsElement) return;
    this.proposalsElement.innerHTML = "";
    if (this.proposalsList.length === 0) {
      const empty = document.createElement("div");
      empty.className = "recreatePanel__empty";
      empty.textContent = "No active proposals.";
      this.proposalsElement.appendChild(empty);
      return;
    }
    for (const proposal of this.proposalsList) {
      const row = document.createElement("div");
      row.className = "recreatePanel__row";
      row.dataset.proposalId = String(proposal.id);

      const swatch = document.createElement("span");
      swatch.className = "recreatePanel__swatch";
      const hazardEntry = this.hazardTypes.find((entry) => entry.id === proposal.hazard_type);
      swatch.style.background = hazardEntry?.color || "#ec4899";

      const label = document.createElement("span");
      label.className = "recreatePanel__label";
      label.textContent = `${hazardEntry?.name || proposal.hazard_type} (${proposal.surface}, ${(proposal.confidence * 100).toFixed(0)}%)`;

      const focusBtn = document.createElement("button");
      focusBtn.type = "button";
      focusBtn.textContent = "Focus";
      focusBtn.addEventListener("click", () => this.callbacks.onFocus?.(proposal));

      const confirmBtn = document.createElement("button");
      confirmBtn.type = "button";
      confirmBtn.textContent = "Confirm";
      confirmBtn.addEventListener("click", () => this.confirm(proposal.id));

      const rejectBtn = document.createElement("button");
      rejectBtn.type = "button";
      rejectBtn.textContent = "Reject";
      rejectBtn.addEventListener("click", () => this.reject(proposal.id));

      row.appendChild(swatch);
      row.appendChild(label);
      row.appendChild(focusBtn);
      row.appendChild(confirmBtn);
      row.appendChild(rejectBtn);
      this.proposalsElement.appendChild(row);
    }
  }

  _buildAnalyzeStatus(result, prefix = "Analyze") {
    const base = `${prefix} produced ${this.proposalsList.length} proposal${this.proposalsList.length === 1 ? "" : "s"}.`;
    const summary = this.lastRoomHazardAnalysis?.summary;
    if (!summary) return `${base} ${result?.notes?.[0] || ""}`.trim();
    const cats = Object.entries(summary.by_category || {})
      .map(([key, value]) => `${key}:${value}`)
      .join(", ");
    return `${base} Grouped room hazards: ${summary.total}.${cats ? ` ${cats}` : ""}`;
  }

  _extractVlmHazardPayload(result) {
    if (Array.isArray(result?.vlm_hazards)) {
      return { hazards: result.vlm_hazards };
    }
    if (result?.vlm_json && Array.isArray(result.vlm_json.hazards)) {
      return result.vlm_json;
    }
    if (Array.isArray(result?.hazards)) {
      return { hazards: result.hazards };
    }
    return this._buildFallbackHazardPayloadFromProposals(this.proposalsList);
  }

  _buildFallbackHazardPayloadFromProposals(proposals = []) {
    const subtypeFromHazardType = {
      cement_bag: "material_clutter",
      ladder: "unsafe_ladder",
      scaffold_plank: "unsafe_scaffold_plank",
      cable_cluster: "improper_wiring",
      bucket: "material_clutter",
      helmet: "material_clutter",
      cone: "material_clutter",
      debris: "rubble_cluster",
      fire_source: "hot_work_exposure",
      tool_grinder: "scattered_tools",
      open_pit: "floor_opening",
      hazard_sign: "room_hazard",
      wall_plaster_damage: "wall_damage",
      exposed_brick: "wall_damage",
      broken_ceiling_panel: "false_ceiling_damage",
      exposed_framing: "ceiling_damage",
      hanging_wire: "improper_wiring",
      material_stack: "material_clutter",
      ppe_violation: "material_clutter",
    };
    return {
      hazards: proposals.map((proposal) => ({
        category: "general",
        subtype: subtypeFromHazardType[proposal.hazard_type] || "room_hazard",
        label: proposal.hazard_type,
        severity: proposal.hazard_type === "open_pit" ? "critical" : "medium",
        confidence: Number.isFinite(proposal.confidence) ? proposal.confidence : 0,
        count_mode: "cluster",
        location_text: proposal.surface || "",
        world_hint: proposal.position || null,
      })),
    };
  }

  async _processRoomHazardAnalysis(result, ctx) {
    this.lastRoomHazardAnalysis = null;
    if (!ctx?.roomBounds) return;
    try {
      const vlmPayload = this._extractVlmHazardPayload(result);
      if (!vlmPayload?.hazards?.length) return;
      const analysis = await processRoomVlmHazards({
        vlmJson: vlmPayload,
        roomBounds: ctx.roomBounds,
      });
      this.lastRoomHazardAnalysis = analysis;
      this.callbacks.onRoomHazardAnalysis?.({
        roomId: ctx.roomId,
        zoneId: ctx.zoneId || ctx.roomId,
        roomLabel: ctx.roomLabel || ctx.roomId,
        analysis,
        source: Array.isArray(result?.vlm_hazards) || result?.vlm_json ? "vlm" : "proposal-fallback",
      });
    } catch (error) {
      console.warn("Room hazard analysis failed:", error);
    }
  }
}
