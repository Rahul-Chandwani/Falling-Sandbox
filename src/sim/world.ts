import { DENSITY, El, FLAMMABLE, IGNITION, isGas } from './elements';

const FIRE_LIFE = 70;
const OIL_FIRE_LIFE = 150;
const SMOKE_LIFE = 190;
const STEAM_LIFE = 220;
const ACID_CHARGES = 6;

/**
 * Cellular-automaton grid. Cell state lives in parallel flat typed arrays:
 * `cells` holds element ids, `life` a per-cell counter (lifespan, acid charges,
 * lava sluggishness) and `tint` a stable per-cell colour jitter.
 */
export class World {
  readonly width: number;
  readonly height: number;
  readonly cells: Uint8Array;
  readonly life: Uint8Array;
  readonly tint: Uint8Array;
  private readonly moved: Uint8Array;
  /** Flips every step so sideways checks have no directional bias. */
  private parity = 0;
  frame = 0;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    const n = width * height;
    this.cells = new Uint8Array(n);
    this.life = new Uint8Array(n);
    this.tint = new Uint8Array(n);
    this.moved = new Uint8Array(n);
  }

  idx(x: number, y: number): number {
    return y * this.width + x;
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(x: number, y: number): number {
    return this.inBounds(x, y) ? this.cells[this.idx(x, y)] : El.Stone;
  }

  clear(): void {
    this.cells.fill(El.Empty);
    this.life.fill(0);
    this.tint.fill(0);
  }

  set(x: number, y: number, id: number): void {
    if (!this.inBounds(x, y)) return;
    this.spawn(this.idx(x, y), id);
  }

  private spawn(i: number, id: number): void {
    this.cells[i] = id;
    this.tint[i] = (Math.random() * 256) | 0;
    this.life[i] = initialLife(id);
  }

  count(): number {
    let n = 0;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] !== El.Empty) n++;
    return n;
  }

  /** Paints a filled circle of `id` cells, `density` controls sparse spraying. */
  paint(cx: number, cy: number, radius: number, id: number, density = 1): void {
    const r2 = radius * radius;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (!this.inBounds(x, y)) continue;
        if (density < 1 && Math.random() > density) continue;
        const i = this.idx(x, y);
        if (id !== El.Empty && this.cells[i] !== El.Empty && DENSITY[this.cells[i]] >= 100) continue;
        this.spawn(i, id);
      }
    }
  }

  private swap(a: number, b: number): void {
    const c = this.cells[a];
    this.cells[a] = this.cells[b];
    this.cells[b] = c;
    const l = this.life[a];
    this.life[a] = this.life[b];
    this.life[b] = l;
    const t = this.tint[a];
    this.tint[a] = this.tint[b];
    this.tint[b] = t;
    this.moved[a] = 1;
    this.moved[b] = 1;
  }

  private become(i: number, id: number): void {
    this.spawn(i, id);
    this.moved[i] = 1;
  }

  /** One simulation tick: bottom-to-top, with alternating horizontal bias. */
  step(): void {
    this.moved.fill(0);
    this.parity ^= 1;
    this.frame++;
    const { width: w, height: h } = this;
    for (let y = h - 1; y >= 0; y--) {
      const flip = (y + this.parity) & 1;
      for (let k = 0; k < w; k++) {
        const x = flip ? w - 1 - k : k;
        const i = y * w + x;
        if (this.moved[i]) continue;
        const id = this.cells[i];
        if (id === El.Empty) continue;
        this.update(x, y, i, id);
      }
    }
  }

  private update(x: number, y: number, i: number, id: number): void {
    switch (id) {
      case El.Sand:
        this.powder(x, y, i, id);
        break;
      case El.Stone:
        break;
      case El.Water:
        if (!this.reactWater(x, y, i)) this.liquid(x, y, i, id, 5);
        break;
      case El.Oil:
        this.liquid(x, y, i, id, 3);
        break;
      case El.Acid:
        if (!this.reactAcid(x, y, i)) this.liquid(x, y, i, id, 4);
        break;
      case El.Lava:
        this.reactLava(x, y, i);
        if (this.cells[i] === El.Lava && this.frame % 3 === 0) this.liquid(x, y, i, id, 1);
        break;
      case El.Fire:
        this.reactFire(x, y, i);
        break;
      case El.Smoke:
      case El.Steam:
        this.gas(x, y, i, id);
        break;
      case El.Plant:
        this.growPlant(x, y);
        break;
      case El.Ice:
        this.meltIce(x, y, i);
        break;
      default:
        break;
    }
  }

  /** True if `mover` can displace whatever sits in the target cell. */
  private canEnter(mover: number, x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const target = this.cells[this.idx(x, y)];
    if (target === El.Empty) return true;
    if (DENSITY[target] >= 100) return false;
    if (isGas(mover)) return DENSITY[target] < DENSITY[mover];
    return DENSITY[target] < DENSITY[mover];
  }

  private tryMove(i: number, id: number, x: number, y: number): boolean {
    if (!this.canEnter(id, x, y)) return false;
    this.swap(i, this.idx(x, y));
    return true;
  }

  private powder(x: number, y: number, i: number, id: number): void {
    if (this.tryMove(i, id, x, y + 1)) return;
    const dir = Math.random() < 0.5 ? -1 : 1;
    if (this.tryMove(i, id, x + dir, y + 1)) return;
    this.tryMove(i, id, x - dir, y + 1);
  }

  private liquid(x: number, y: number, i: number, id: number, spread: number): void {
    if (this.tryMove(i, id, x, y + 1)) return;
    const dir = Math.random() < 0.5 ? -1 : 1;
    if (this.tryMove(i, id, x + dir, y + 1)) return;
    if (this.tryMove(i, id, x - dir, y + 1)) return;
    // Slide as far as there is room, so pools level out instead of mounding.
    let cur = i;
    let cx = x;
    for (let s = 0; s < spread; s++) {
      if (!this.canEnter(id, cx + dir, y)) break;
      const next = this.idx(cx + dir, y);
      this.swap(cur, next);
      cur = next;
      cx += dir;
      if (this.canEnter(id, cx, y + 1)) {
        this.swap(cur, this.idx(cx, y + 1));
        return;
      }
    }
  }

  private gas(x: number, y: number, i: number, id: number): void {
    if (this.life[i] <= 1) {
      this.become(i, id === El.Steam ? El.Water : El.Empty);
      return;
    }
    this.life[i]--;
    if (this.tryMove(i, id, x, y - 1)) return;
    const dir = Math.random() < 0.5 ? -1 : 1;
    if (this.tryMove(i, id, x + dir, y - 1)) return;
    if (this.tryMove(i, id, x - dir, y - 1)) return;
    this.tryMove(i, id, x + dir, y);
  }

  private reactFire(x: number, y: number, i: number): void {
    if (this.life[i] <= 1) {
      this.become(i, Math.random() < 0.6 ? El.Smoke : El.Empty);
      return;
    }
    this.life[i]--;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!this.inBounds(nx, ny)) continue;
        const j = this.idx(nx, ny);
        const n = this.cells[j];
        if (n === El.Water) {
          this.become(i, El.Steam);
          this.become(j, Math.random() < 0.4 ? El.Steam : El.Water);
          return;
        }
        if (n === El.Ice) {
          this.become(j, El.Water);
          continue;
        }
        if (FLAMMABLE[n] && Math.random() < IGNITION[n]) {
          this.become(j, El.Fire);
          if (n === El.Oil) this.life[j] = OIL_FIRE_LIFE;
        }
      }
    }
    // Fire drifts upward through free space.
    if (Math.random() < 0.7) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      if (!this.tryMove(i, El.Fire, x, y - 1)) this.tryMove(i, El.Fire, x + dir, y - 1);
    }
  }

  private reactWater(x: number, y: number, i: number): boolean {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!this.inBounds(nx, ny)) continue;
        const j = this.idx(nx, ny);
        const n = this.cells[j];
        if (n === El.Fire) {
          this.become(j, El.Steam);
          return false;
        }
        if (n === El.Lava) {
          this.become(j, El.Stone);
          this.become(i, El.Steam);
          return true;
        }
      }
    }
    return false;
  }

  private reactAcid(x: number, y: number, i: number): boolean {
    const dirs = [
      [0, 1],
      [-1, 0],
      [1, 0],
      [0, -1],
    ];
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (!this.inBounds(nx, ny)) continue;
      const j = this.idx(nx, ny);
      const n = this.cells[j];
      if (n === El.Empty || n === El.Acid) continue;
      const resistant = n === El.Stone || n === El.Ice;
      if (resistant && Math.random() > 0.06) continue;
      if (Math.random() > 0.5) continue;
      this.become(j, El.Empty);
      if (this.life[i] <= 1) {
        this.become(i, Math.random() < 0.5 ? El.Smoke : El.Empty);
        return true;
      }
      this.life[i]--;
      return false;
    }
    return false;
  }

  private reactLava(x: number, y: number, i: number): void {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!this.inBounds(nx, ny)) continue;
        const j = this.idx(nx, ny);
        const n = this.cells[j];
        if (n === El.Water) {
          this.become(i, El.Stone);
          this.become(j, El.Steam);
          return;
        }
        if (n === El.Ice) {
          this.become(j, El.Water);
          continue;
        }
        if (FLAMMABLE[n] && Math.random() < IGNITION[n] * 1.5) {
          this.become(j, El.Fire);
          if (n === El.Oil) this.life[j] = OIL_FIRE_LIFE;
        }
      }
    }
  }

  private growPlant(x: number, y: number): void {
    if (Math.random() > 0.08) return;
    const dx = ((Math.random() * 3) | 0) - 1;
    const dy = ((Math.random() * 3) | 0) - 1;
    if (!dx && !dy) return;
    const nx = x + dx;
    const ny = y + dy;
    if (!this.inBounds(nx, ny)) return;
    const j = this.idx(nx, ny);
    if (this.cells[j] === El.Water) this.become(j, El.Plant);
  }

  private meltIce(x: number, y: number, i: number): void {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = this.get(x + dx, y + dy);
        if (n === El.Fire || n === El.Lava) {
          if (Math.random() < 0.25) this.become(i, El.Water);
          return;
        }
      }
    }
  }

  /** Serialises the grid as a compact run-length encoded string. */
  serialize(): string {
    const runs: string[] = [];
    let run = 1;
    for (let i = 1; i <= this.cells.length; i++) {
      if (i < this.cells.length && this.cells[i] === this.cells[i - 1]) {
        run++;
        continue;
      }
      runs.push(`${this.cells[i - 1]}x${run}`);
      run = 1;
    }
    return `fs1:${this.width}:${this.height}:${runs.join(',')}`;
  }

  /** Loads a string produced by `serialize`; returns false if it is invalid. */
  deserialize(data: string): boolean {
    const parts = data.trim().split(':');
    if (parts.length !== 4 || parts[0] !== 'fs1') return false;
    const w = Number(parts[1]);
    const h = Number(parts[2]);
    if (w !== this.width || h !== this.height) return false;
    const next = new Uint8Array(this.cells.length);
    let at = 0;
    for (const chunk of parts[3].split(',')) {
      const [idStr, runStr] = chunk.split('x');
      const id = Number(idStr);
      const run = Number(runStr);
      if (!Number.isFinite(id) || !Number.isFinite(run) || at + run > next.length) return false;
      next.fill(id, at, at + run);
      at += run;
    }
    if (at !== next.length) return false;
    this.clear();
    for (let i = 0; i < next.length; i++) if (next[i] !== El.Empty) this.spawn(i, next[i]);
    return true;
  }
}

function initialLife(id: number): number {
  switch (id) {
    case El.Fire:
      return FIRE_LIFE;
    case El.Smoke:
      return SMOKE_LIFE;
    case El.Steam:
      return STEAM_LIFE;
    case El.Acid:
      return ACID_CHARGES;
    default:
      return 0;
  }
}
