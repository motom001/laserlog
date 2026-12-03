// A deep copy of a sketch, for the functions that change one (not part of the public API).

import type { Sketch } from './room';

export const clone = (s: Sketch): Sketch => structuredClone(s);
