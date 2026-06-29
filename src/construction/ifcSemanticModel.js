import * as THREE from "three";

function lowerText(...parts) {
  return parts
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function buildCirculationBox(bounds) {
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const width = Math.max(0.8, size.x * 0.42);
  const depth = Math.max(0.8, size.z * 0.42);
  return new THREE.Box3(
    new THREE.Vector3(center.x - width * 0.5, bounds.min.y, center.z - depth * 0.5),
    new THREE.Vector3(center.x + width * 0.5, bounds.max.y, center.z + depth * 0.5),
  );
}

function computeFlags(zoneBounds, bbox, text, ifcType) {
  const center = bbox.getCenter(new THREE.Vector3());
  const size = bbox.getSize(new THREE.Vector3());
  const floorY = zoneBounds.min.y;
  const ceilingY = zoneBounds.max.y;
  const onFloor = bbox.min.y <= floorY + 0.18;
  const lowMounted = bbox.max.y <= floorY + 1.35;
  const wallMounted =
    Math.abs(center.x - zoneBounds.min.x) < 0.28
    || Math.abs(center.x - zoneBounds.max.x) < 0.28
    || Math.abs(center.z - zoneBounds.min.z) < 0.28
    || Math.abs(center.z - zoneBounds.max.z) < 0.28;
  const overhead = bbox.min.y >= floorY + 1.9 || (ceilingY - bbox.max.y) < 0.35;
  const smallFootprint = (size.x * size.z) < 0.8;
  const elongated = Math.max(size.x, size.z) > 1.1 && Math.min(size.x, size.z) < 0.18;
  const electrical = ifcType === "IFCDISTRIBUTIONELEMENT" || /electrical|panel|switchboard|distribution|db panel|socket|conduit|wire|cable|wiring/.test(text);
  const ladder = /ladder/.test(text);
  const scaffold = /scaffold/.test(text);
  const opening = /opening|void|pit|shaft|lift opening|service opening/.test(text);
  const structural = /wall|slab|ceiling|roof|beam|lintel|crack|damage|spall|damp|plaster/.test(text);
  const material = /material|stack|storage|bag|bucket|paint|brick|cement|board|proxy|debris|rubble/.test(text);
  const tools = /tool|hammer|wrench|drill|fastener|screwdriver|screw|nail/.test(text);
  const moisture = /wet|moisture|leak|spill|drain|basin puddle|puddle/.test(text);
  return {
    center,
    size,
    onFloor,
    lowMounted,
    wallMounted,
    overhead,
    smallFootprint,
    elongated,
    electrical,
    ladder,
    scaffold,
    opening,
    structural,
    material,
    tools,
    moisture,
  };
}

export function buildIfcSemanticRoomModel({
  zone,
  roomType = "",
  objectsInsideRoom = [],
} = {}) {
  if (!zone?.bounds) return null;
  const circulationBox = buildCirculationBox(zone.bounds);
  const elements = [];
  const byRole = {
    electrical: [],
    accessEquipment: [],
    materials: [],
    tools: [],
    moisture: [],
    openings: [],
    structural: [],
    general: [],
  };

  for (const rawObject of Array.isArray(objectsInsideRoom) ? objectsInsideRoom : []) {
    if (!rawObject?.bbox || !rawObject.mesh) continue;
    const text = lowerText(rawObject.ifcType, rawObject.name, rawObject.objectType, rawObject.tag, rawObject.mesh?.name, rawObject.mesh?.parent?.name);
    const flags = computeFlags(zone.bounds, rawObject.bbox, text, rawObject.ifcType || "");
    const inCirculationPath = circulationBox.intersectsBox(rawObject.bbox);

    const element = {
      ...rawObject,
      text,
      center: flags.center,
      size: flags.size,
      inCirculationPath,
      ...flags,
    };
    elements.push(element);

    if (element.electrical) byRole.electrical.push(element);
    else if (element.ladder || element.scaffold) byRole.accessEquipment.push(element);
    else if (element.opening) byRole.openings.push(element);
    else if (element.structural) byRole.structural.push(element);
    else if (element.moisture) byRole.moisture.push(element);
    else if (element.tools) byRole.tools.push(element);
    else if (element.material) byRole.materials.push(element);
    else byRole.general.push(element);
  }

  return {
    roomId: zone.id,
    roomName: zone.name || zone.roomName || zone.id,
    roomType,
    bounds: zone.bounds.clone(),
    center: zone.bounds.getCenter(new THREE.Vector3()),
    circulationBox,
    elements,
    byRole,
  };
}
