import { El, elementInfo } from '../sim/elements';
import type { World } from '../sim/world';

const BACKGROUND: [number, number, number] = [11, 13, 20];

/**
 * Draws the grid into an `ImageData` buffer at grid resolution, then upscales it
 * onto the visible canvas with smoothing off. Emissive cells (fire, lava, acid)
 * are additionally drawn into a small blurred canvas composited with `lighter`
 * to give a cheap bloom.
 */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly buffer: HTMLCanvasElement;
  private readonly bufferCtx: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly glow: HTMLCanvasElement;
  private readonly glowCtx: CanvasRenderingContext2D;
  private readonly glowImage: ImageData;
  private readonly palette: Uint8Array;
  private readonly canvas: HTMLCanvasElement;
  private readonly world: World;

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.canvas = canvas;
    this.world = world;
    this.ctx = must(canvas.getContext('2d', { alpha: false }));
    this.buffer = document.createElement('canvas');
    this.buffer.width = world.width;
    this.buffer.height = world.height;
    this.bufferCtx = must(this.buffer.getContext('2d'));
    this.image = this.bufferCtx.createImageData(world.width, world.height);

    this.glow = document.createElement('canvas');
    this.glow.width = world.width;
    this.glow.height = world.height;
    this.glowCtx = must(this.glow.getContext('2d'));
    this.glowImage = this.glowCtx.createImageData(world.width, world.height);

    // 256 pre-multiplied shades per element so per-cell jitter costs no maths.
    this.palette = new Uint8Array(256 * 256 * 3);
    for (let id = 0; id < 256; id++) {
      const info = id === El.Empty ? undefined : elementInfo(id);
      if (!info) continue;
      for (let t = 0; t < 256; t++) {
        const shade = ((t / 255) * 2 - 1) * info.jitter;
        const o = (id * 256 + t) * 3;
        this.palette[o] = clamp(info.base[0] + shade);
        this.palette[o + 1] = clamp(info.base[1] + shade);
        this.palette[o + 2] = clamp(info.base[2] + shade);
      }
    }
  }

  resize(cssWidth: number, cssHeight: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(cssHeight * dpr));
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;
  }

  draw(): void {
    const { world } = this;
    const px = this.image.data;
    const gx = this.glowImage.data;
    let glowing = false;

    for (let i = 0; i < world.cells.length; i++) {
      const id = world.cells[i];
      const p = i * 4;
      if (id === El.Empty) {
        px[p] = BACKGROUND[0];
        px[p + 1] = BACKGROUND[1];
        px[p + 2] = BACKGROUND[2];
        px[p + 3] = 255;
        gx[p + 3] = 0;
        continue;
      }

      let r: number;
      let g: number;
      let b: number;
      let a = 255;

      if (id === El.Fire) {
        // Hot white-yellow at birth cooling to deep red as the cell dies.
        const t = world.life[i] / 70;
        r = 255;
        g = clamp(60 + 195 * t);
        b = clamp(-40 + 220 * t * t);
      } else if (id === El.Smoke) {
        const t = world.life[i] / 190;
        const v = clamp(60 + 90 * t + (world.tint[i] % 24));
        r = v;
        g = v;
        b = clamp(v + 6);
        a = clamp(40 + 150 * t);
      } else if (id === El.Steam) {
        const t = world.life[i] / 220;
        r = clamp(180 + 60 * t);
        g = clamp(200 + 45 * t);
        b = 255;
        a = clamp(70 + 140 * t);
      } else {
        const o = (id * 256 + world.tint[i]) * 3;
        r = this.palette[o];
        g = this.palette[o + 1];
        b = this.palette[o + 2];
      }

      if (a < 255) {
        const k = a / 255;
        r = r * k + BACKGROUND[0] * (1 - k);
        g = g * k + BACKGROUND[1] * (1 - k);
        b = b * k + BACKGROUND[2] * (1 - k);
      }

      px[p] = r;
      px[p + 1] = g;
      px[p + 2] = b;
      px[p + 3] = 255;

      const emissive = elementInfo(id).glow;
      if (emissive > 0) {
        glowing = true;
        gx[p] = r;
        gx[p + 1] = g;
        gx[p + 2] = b;
        gx[p + 3] = (255 * emissive) | 0;
      } else {
        gx[p + 3] = 0;
      }
    }

    this.bufferCtx.putImageData(this.image, 0, 0);

    const ctx = this.ctx;
    const { width: cw, height: ch } = this.canvas;
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.buffer, 0, 0, cw, ch);

    if (glowing) {
      this.glowCtx.putImageData(this.glowImage, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.45;
      ctx.filter = 'blur(6px)';
      ctx.drawImage(this.glow, 0, 0, cw, ch);
      ctx.restore();
    }
  }
}

const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v | 0);

function must<T>(v: T | null): T {
  if (!v) throw new Error('2D canvas context is not available in this browser');
  return v;
}
