export const El = {
  Empty: 0,
  Sand: 1,
  Water: 2,
  Stone: 3,
  Fire: 4,
  Smoke: 5,
  Oil: 6,
  Acid: 7,
  Lava: 8,
  Plant: 9,
  Steam: 10,
  Ice: 11,
} as const;

export type ElId = (typeof El)[keyof typeof El];

export type Rgb = readonly [number, number, number];

export interface ElementInfo {
  id: ElId;
  name: string;
  /** CSS color used for the toolbar swatch. */
  swatch: string;
  /** Base color of the cell, before per-cell variation. */
  base: Rgb;
  /** Maximum per-channel brightness jitter applied per cell. */
  jitter: number;
  /** Heavier things sink through lighter things. Empty is 0. */
  density: number;
  flammable: boolean;
  /** How likely fire is to catch on this element, 0..1. */
  ignition: number;
  /** Emits light, picked up by the glow pass. */
  glow: number;
  description: string;
}

export const ELEMENTS: ElementInfo[] = [
  {
    id: El.Empty,
    name: 'Eraser',
    swatch: 'linear-gradient(135deg,#1b1f2a 45%,#39415a 45%,#39415a 55%,#1b1f2a 55%)',
    base: [8, 10, 16],
    jitter: 0,
    density: 0,
    flammable: false,
    ignition: 0,
    glow: 0,
    description: 'Removes whatever you paint over.',
  },
  {
    id: El.Sand,
    name: 'Sand',
    swatch: '#c2a86c',
    base: [194, 168, 108],
    jitter: 26,
    density: 6,
    flammable: false,
    ignition: 0,
    glow: 0,
    description: 'Falls and piles into heaps. Dissolved by acid.',
  },
  {
    id: El.Water,
    name: 'Water',
    swatch: '#3a7bd5',
    base: [58, 123, 213],
    jitter: 16,
    density: 4,
    flammable: false,
    ignition: 0,
    glow: 0,
    description: 'Flows and pools. Puts out fire, freezes lava into stone.',
  },
  {
    id: El.Stone,
    name: 'Stone',
    swatch: '#7a7a7a',
    base: [122, 122, 122],
    jitter: 20,
    density: 100,
    flammable: false,
    ignition: 0,
    glow: 0,
    description: 'Never moves. Build walls, channels and containers.',
  },
  {
    id: El.Fire,
    name: 'Fire',
    swatch: 'linear-gradient(180deg,#fff3b0,#ff5722)',
    base: [255, 138, 40],
    jitter: 0,
    density: 1,
    flammable: false,
    ignition: 0,
    glow: 1,
    description: 'Burns out quickly, spreading to anything flammable.',
  },
  {
    id: El.Smoke,
    name: 'Smoke',
    swatch: 'linear-gradient(180deg,#9aa0ad,#3c4049)',
    base: [130, 134, 142],
    jitter: 12,
    density: 1,
    flammable: false,
    ignition: 0,
    glow: 0,
    description: 'Drifts upward and fades away.',
  },
  {
    id: El.Oil,
    name: 'Oil',
    swatch: '#4a3b1a',
    base: [74, 59, 26],
    jitter: 14,
    density: 3,
    flammable: true,
    ignition: 0.4,
    glow: 0,
    description: 'Flows like water, floats on it, and burns fiercely.',
  },
  {
    id: El.Acid,
    name: 'Acid',
    swatch: '#7fff3f',
    base: [127, 255, 63],
    jitter: 22,
    density: 4,
    flammable: false,
    ignition: 0,
    glow: 0.35,
    description: 'Flows like water and eats through most materials.',
  },
  {
    id: El.Lava,
    name: 'Lava',
    swatch: 'linear-gradient(180deg,#ffb347,#c1220c)',
    base: [226, 88, 24],
    jitter: 30,
    density: 8,
    flammable: false,
    ignition: 0,
    glow: 1,
    description: 'Creeps slowly, ignites fuel, turns to stone in water.',
  },
  {
    id: El.Plant,
    name: 'Plant',
    swatch: '#3fa14a',
    base: [63, 161, 74],
    jitter: 28,
    density: 100,
    flammable: true,
    ignition: 0.18,
    glow: 0,
    description: 'Static, grows through water, and catches fire easily.',
  },
  {
    id: El.Steam,
    name: 'Steam',
    swatch: 'linear-gradient(180deg,#e8f4ff,#8fb3c9)',
    base: [200, 220, 235],
    jitter: 10,
    density: 1,
    flammable: false,
    ignition: 0,
    glow: 0,
    description: 'Rises, cools, and condenses back into water.',
  },
  {
    id: El.Ice,
    name: 'Ice',
    swatch: '#a9dbf5',
    base: [169, 219, 245],
    jitter: 14,
    density: 100,
    flammable: false,
    ignition: 0,
    glow: 0.15,
    description: 'Solid until heat reaches it, then melts into water.',
  },
];

export const PAINTABLE = ELEMENTS;

const byId: ElementInfo[] = [];
for (const e of ELEMENTS) byId[e.id] = e;
export const elementInfo = (id: number): ElementInfo => byId[id];

export const DENSITY = new Int16Array(ELEMENTS.length);
export const FLAMMABLE = new Uint8Array(ELEMENTS.length);
export const IGNITION = new Float32Array(ELEMENTS.length);
for (const e of ELEMENTS) {
  DENSITY[e.id] = e.density;
  FLAMMABLE[e.id] = e.flammable ? 1 : 0;
  IGNITION[e.id] = e.ignition;
}

/** Liquids flow sideways when they cannot fall. */
export const isLiquid = (id: number): boolean =>
  id === El.Water || id === El.Oil || id === El.Acid || id === El.Lava;

/** Gases rise instead of falling. */
export const isGas = (id: number): boolean =>
  id === El.Smoke || id === El.Steam || id === El.Fire;

export const isHot = (id: number): boolean => id === El.Fire || id === El.Lava;
