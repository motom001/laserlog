// A room sketch and its measures: walls, doors and windows, room height, each
// measure estimated from the drawing until it is measured. The approach follows
// DomusVox's "measure a room as it stands" (#270): tap a length, measure it, the
// plan follows. Pure: no DOM, unit-tested under Node.
//
// The model is split by task; this file gathers it, so `./sketch` stays the one place to import from.

export * from './room';
export * from './review';
export * from './record';
export * from './openings';
export * from './shafts';
export * from './guide';
export * from './sanitize';
