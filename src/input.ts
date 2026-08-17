import { El } from './sim/elements';
import type { World } from './sim/world';

const SPRAYED = new Set<number>([El.Fire, El.Smoke, El.Steam]);

export interface BrushState {
  element: number;
  radius: number;
}

/**
 * Translates pointer events on the canvas into grid painting, interpolating
 * between successive positions so fast drags leave a continuous stroke.
 */
export class PointerPainter {
  private drawing = false;
  private last: { x: number; y: number } | null = null;
  private readonly canvas: HTMLCanvasElement;
  private readonly world: World;
  private readonly brush: BrushState;

  constructor(canvas: HTMLCanvasElement, world: World, brush: BrushState) {
    this.canvas = canvas;
    this.world = world;
    this.brush = brush;
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private toGrid(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * this.world.width;
    const y = ((e.clientY - rect.top) / rect.height) * this.world.height;
    return { x: Math.floor(x), y: Math.floor(y) };
  }

  private stamp(x: number, y: number): void {
    // Gases and fire look better sprayed than painted as a solid disc.
    const density = SPRAYED.has(this.brush.element) ? 0.35 : 1;
    this.world.paint(x, y, this.brush.radius, this.brush.element, density);
  }

  private paintLine(from: { x: number; y: number }, to: { x: number; y: number }): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
    for (let s = 1; s <= steps; s++) {
      this.stamp(Math.round(from.x + (dx * s) / steps), Math.round(from.y + (dy * s) / steps));
    }
  }

  private onDown = (e: PointerEvent): void => {
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    this.drawing = true;
    const p = this.toGrid(e);
    this.last = p;
    this.stamp(p.x, p.y);
  };

  private onMove = (e: PointerEvent): void => {
    if (!this.drawing) return;
    e.preventDefault();
    const p = this.toGrid(e);
    if (this.last) this.paintLine(this.last, p);
    else this.stamp(p.x, p.y);
    this.last = p;
  };

  private onUp = (): void => {
    this.drawing = false;
    this.last = null;
  };
}
