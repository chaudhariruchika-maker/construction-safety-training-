export async function loadHazardsForViewer(viewer, options = {}) {
  const buildingRoot = viewer.getBuildingRoot();
  if (!buildingRoot) {
    viewer.setStatus("Load the model first.");
    return null;
  }

  viewer.setStatus("Loading hazard modules on demand...");
  const [
    { computeMainHallZoneFromModel },
    { buildHazardPropCacheFromCatalog },
    { placeMainHallConstructionHazards },
    { attachRoomBoundaryDebug, detachRoomBoundaryDebug },
  ] = await Promise.all([
    import("../construction/roomRaycast.js"),
    import("../construction/hazardPropLoader.js"),
    import("../construction/mainHallHazardPlacement.js"),
    import("../construction/roomBoundaryVisual.js"),
  ]);

  const fractionInset = Number.isFinite(options.roomFrac) ? options.roomFrac : 0.11;
  const derived = computeMainHallZoneFromModel(buildingRoot, {
    fractionInset,
    wallInset: 0.52,
    floorCeilingGrid: 7,
  });
  if (!derived?.zone || !derived?.rayCtx) {
    viewer.setStatus("Could not compute a room zone for hazards.");
    return null;
  }

  if (options.showBoundary) attachRoomBoundaryDebug(viewer.scene, derived.zone, true);
  else detachRoomBoundaryDebug(viewer.scene);

  viewer.setStatus("Loading hazard props...");
  const { cache } = await buildHazardPropCacheFromCatalog({ scale: 0.35, maxSize: 1.7 });
  viewer.setStatus("Placing OSHA hazards...");
  await placeMainHallConstructionHazards(viewer.scene, viewer.renderer, derived.zone, cache, {
    rayCtx: derived.rayCtx,
    visible: true,
    ceilingDamage: true,
  });

  viewer.setStatus("OSHA hazards loaded.");
  return { zone: derived.zone, rayCtx: derived.rayCtx };
}
