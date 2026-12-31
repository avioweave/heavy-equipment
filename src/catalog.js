// Catalog of machine types for v1. Grouped the same way as the README (earthmoving, paving train,
// lifting, concrete, compaction) but only the six types below have real procedural geometry so far;
// everything else in the README's full wishlist is future work (see README "Status").
//
// locomotion: 'tracks' | 'wheels' — drives which undercarriage builder gets used in build.js.
// size: [length, width, height] in metres, roughly to scale against each other (not to any single
// real machine's exact spec sheet).

export const CATALOG = {
  excavator: {
    label: 'Excavator',
    group: 'earthmoving',
    locomotion: 'tracks',
    size: [7.6, 2.8, 3.1],
    body: 0xf2b705,
    accent: 0x1a1a1a,
  },
  bulldozer: {
    label: 'Bulldozer',
    group: 'earthmoving',
    locomotion: 'tracks',
    size: [6.4, 3.2, 3.0],
    body: 0xffcc00,
    accent: 0x2a2a2a,
  },
  dump_truck: {
    label: 'Dump truck',
    group: 'earthmoving',
    locomotion: 'wheels',
    size: [9.2, 2.9, 3.5],
    body: 0xd4451a,
    accent: 0x222222,
  },
  wheel_loader: {
    label: 'Wheel loader',
    group: 'earthmoving',
    locomotion: 'wheels',
    size: [7.0, 2.6, 3.3],
    body: 0xf2b705,
    accent: 0x1a1a1a,
  },
  backhoe_loader: {
    label: 'Backhoe loader',
    group: 'earthmoving',
    locomotion: 'wheels',
    size: [5.8, 2.3, 3.2],
    body: 0xffcc00,
    accent: 0x2a2a2a,
  },
  mobile_crane: {
    label: 'Mobile (hydraulic truck) crane',
    group: 'lifting',
    locomotion: 'wheels',
    size: [11.5, 2.6, 3.7],
    body: 0xd6271b,
    accent: 0xdddddd,
  },
};

export const TYPE_KEYS = Object.keys(CATALOG);

export function normalizeType(type) {
  if (type && CATALOG[type]) return type;
  return TYPE_KEYS[0];
}
