// What the parts of the room sketch share: the host (the app), the state of the view and
// the functions of each part. createSketchView (sketchview.ts) builds it; every part
// (sketchnames.ts, sketchdraw.ts, …) gets it as `ctx`.

import {
  type DomusVoxLink,
  type Flat,
  type Help,
  type Measure,
  type Opening,
  type OpeningKind,
  type Point,
  type Problem,
  type Review,
  type Sketch,
  type State,
  type Tolerance,
} from '../sketch';
import type { TextKey } from './i18n';
import type { Unit } from './model';

export interface SketchHost {
  t: (key: TextKey, vars?: Record<string, string | number>) => string;
  locale: () => string;
  unit: () => Unit;
  /** A length in the chosen unit, e.g. "4.215 m". */
  length: (meters: number) => string;
  /** A typed length in the chosen unit, in metres, or null. */
  parse: (text: string) => number | null;
  sketch: () => Sketch | undefined;
  /** Keeps the sketch of the open survey (undefined removes it). */
  keep: (s: Sketch | undefined) => void;
  tolerance: () => Tolerance;
  checks: () => boolean;
  /** A laser is connected that can be triggered from here. */
  canMeasure: () => boolean;
  measure: () => void;
  /** Name of the survey, for the openPlan3D file. */
  name: () => string;
  download: (text: string, type: string, file: string) => void;
  /** The open survey. */
  current: () => string;
  /** The surveys of the open project, in order, with their sketches. */
  rooms: () => { id: string; name: string; sketch: Sketch | undefined; domusvoxRoom?: string }[];
  /** Where the open project came from in DomusVox, to send it back; undefined for others. */
  domusvox: () => DomusVoxLink | undefined;
  /** Keeps the sketches of other surveys (undefined removes one). */
  keepMany: (changed: Record<string, Sketch | undefined>) => void;
  /** Opens another survey of the project. */
  openRoom: (id: string) => void;
  /** The rough size typed for the room (#48): the recognised shape takes it. */
  size: () => { a: number; b: number | null } | undefined;
  /** A drawing just became a shape (named, e.g. "a rectangle"): time for the floor plan tour. */
  shaped: (shape: string) => void;
}

export interface SketchView {
  /** Another survey: start afresh (selection, history, view). */
  open: () => void;
  render: () => void;
  /**
   * A reading from the laser while the sketch is shown. True when the sketch
   * took it; false when there is nothing to put it on (it then goes to the list).
   */
  reading: (meters: number) => boolean;
}

type Mode = { type: 'parts' | 'diagonal' | 'indirect'; key: string; values: number[] };
export interface Gesture {
  type: 'draw' | 'pan' | 'pinch' | 'tap' | 'opening' | 'none';
  key?: string;
  id?: string;
  moved?: number;
  last?: Point;
  d0?: number;
  m0?: Point;
  s0?: number;
  before?: Sketch;
  /** Another room of the flat under the finger: a tap opens it. */
  room?: string;
}

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const COLOUR: Record<State, string> = {
  measured: 'var(--ok)',
  tolerance: 'var(--warn)',
  conflict: 'var(--problem)',
  estimated: 'var(--muted)',
  calculated: 'var(--muted)',
};
export const STATE_TEXT: Record<State, TextKey> = {
  measured: 'skMeasured',
  tolerance: 'skTolerance',
  conflict: 'skConflict',
  estimated: 'skEstimated',
  calculated: 'skCalculated',
};
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The flat: the rooms of the project joined door to door (src/sketch/flat.ts). */
export interface FlatNow {
  cur: string;
  rooms: { id: string; name: string; sketch: Sketch | undefined }[];
  all: Record<string, Sketch | undefined>;
  flat: Flat;
  /** The rooms joined with this one, this one included, in project order. */
  group: string[];
}

export const DETAIL_TEXT: Record<OpeningKind, Record<string, TextKey>> = {
  window: {
    revealWidth: 'dReveal',
    frameWidth: 'dFrame',
    glassWidth: 'dGlass',
    revealHeight: 'dReveal',
    frameHeight: 'dFrame',
    glassHeight: 'dGlass',
    sill: 'dSill',
    rise: 'dRise',
    revealDepth: 'dRevealDepth',
    ledgeDepth: 'dLedgeDepth',
    ledgeLength: 'dLedgeLength',
  },
  door: {
    revealWidth: 'dRevealShell',
    frameWidth: 'dFrameOutside',
    clearWidth: 'dClear',
    revealHeight: 'dRevealShell',
    frameHeight: 'dFrameOutside',
    clearHeight: 'dClear',
    wallThickness: 'dWallThickness',
  },
};

export const GROUP_TEXT = { width: 'groupWidth', height: 'groupHeight', depth: 'groupDepth' } as const;

export interface Tag {
  x: number;
  y: number;
  o: Point;
  text: string;
  st: State;
  key: string;
  aria: string;
  small: boolean;
  w?: number;
  h?: number;
}

/** "Can't reach it?": the ways to a value that cannot be measured straight. */
export const HELP_TEXT: Record<Help, [TextKey, TextKey]> = {
  parts: ['skHelpParts', 'skHelpPartsSub'],
  diagonal: ['skHelpDiagonal', 'skHelpDiagonalSub'],
  opposite: ['skHelpOpposite', 'skHelpOppositeSub'],
  indirect: ['skHelpIndirect', 'skHelpIndirectSub'],
  later: ['skHelpLater', 'skHelpLaterSub'],
};

export type Piece = OpeningKind | 'shaft';

/** The state of the sketch that more than one part reads or changes. */
export interface SketchState {
  stage: HTMLElement;
  svg: SVGSVGElement;
  sel: string | undefined;
  mode: Mode | null;
  cam: { x: number; y: number; s: number };
  W: number;
  H: number;
  stroke: Point[] | null;
  preview: { kind: OpeningKind | 'shaft'; wall: number; along: number } | null;
  /** Undo steps: this room's sketch, and those of other rooms a step changed (joined doors). */
  history: { own: Sketch | undefined; others?: Record<string, Sketch | undefined> }[];
  R: Review | undefined;
  /** The window or door measured in detail, by id. */
  detailOpen: string | undefined;
  /** The flat, worked out anew at each render (sketchpanel.ts). */
  F: FlatNow | undefined;
  /** The plan last handed to openPlan3D, so the link is made once per change (sketchleads.ts). */
  shared: string;
  /** The door whose other side is being chosen (sketchleads.ts). */
  leadsFor: string | undefined;
}

export interface SketchCore {
  host: SketchHost;
  tol: () => Tolerance;
  sketch: () => Sketch | undefined;
  ask: (on: boolean) => void;
  change: (s: Sketch | undefined, others?: Record<string, Sketch | undefined>) => void;
  fullLabel: () => void;
}

export interface SketchNames {
  flatNow: () => FlatNow;
  roomName: (id: string) => string;
  neighbours: () => { id: string; sketch: Sketch; corners: Point[]; here: (q: Point) => Point }[];
  leadsText: (o: Opening) => string | undefined;
  nf: (digits: number) => Intl.NumberFormat;
  short: (v: number) => string;
  cm: (d: number) => string;
  tagText: (v: number, st: State) => string;
  kindName: (k: OpeningKind) => string;
  openingName: (o: Opening) => string;
  nameOf: (m: Measure) => string;
  detailShort: (m: Measure) => string;
  wallName: (i: number) => string;
  measureOf: (k: string | undefined) => Measure | undefined;
  problemText: (p: Problem) => string;
}

export interface SketchDraw {
  toS: (p: Point) => Point;
  toW: (q: Point) => Point;
  along: (s: Sketch, i: number, d: number) => Point;
  fitView: (s: Sketch) => { s: number; x: number; y: number };
  emptyView: () => void;
  animateTo: (target: { x: number; y: number; s: number }) => void;
  focusOn: (k: string | undefined) => void;
  toast: (text: string) => void;
  draw: () => void;
  stateText: (m: Measure) => string;
}

export interface SketchPanel {
  small: (text: string) => HTMLElement;
  render: () => void;
}

export interface SketchLeads {
  share: () => void;
  closeLeads: () => void;
  partnerWidth: (s: Sketch, k: string) => Record<string, Sketch> | undefined;
}

export interface SketchMeasure {
  take: (v: number, how: string) => boolean;
}

export interface SketchGestures {
  fitAll: () => void;
  pos: (e: PointerEvent | WheelEvent) => Point;
  select: (k: string | undefined) => void;
}

export type Ctx = SketchState &
  SketchCore &
  SketchNames &
  SketchDraw &
  SketchPanel &
  SketchLeads &
  SketchMeasure &
  SketchGestures;

export const initialState = (): Omit<SketchState, 'stage' | 'svg'> => ({
  sel: undefined,
  mode: null,
  cam: { x: 3, y: 4, s: 60 },
  W: 0,
  H: 0,
  stroke: null,
  preview: null,
  history: [],
  R: undefined,
  detailOpen: undefined,
  F: undefined,
  shared: '',
  leadsFor: undefined,
});
