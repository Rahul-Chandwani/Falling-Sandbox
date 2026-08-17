import './style.css';
import { PointerPainter, type BrushState } from './input';
import { Renderer } from './render/renderer';
import { El } from './sim/elements';
import { World } from './sim/world';
import { Toolbar } from './ui/toolbar';

const GRID_WIDTH = 260;
const GRID_HEIGHT = 160;
const TICK_MS = 1000 / 60;
/** Never simulate more than this many ticks per frame, so a slow tab recovers. */
const MAX_TICKS_PER_FRAME = 4;

const canvas = query<HTMLCanvasElement>('#canvas');
const stage = query<HTMLElement>('#stage');

const world = new World(GRID_WIDTH, GRID_HEIGHT);
const renderer = new Renderer(canvas, world);
const brush: BrushState = { element: El.Sand, radius: 6 };
new PointerPainter(canvas, world, brush);

let paused = false;
let showStats = false;

const toolbar = new Toolbar(
  {
    onElement: (id) => {
      brush.element = id;
    },
    onBrush: (radius) => {
      brush.radius = radius;
    },
    onPauseToggle: () => setPaused(!paused),
    onClear: () => world.clear(),
    onExport: exportWorld,
    onImport: importWorld,
  },
  brush.element,
  brush.radius,
);

function setPaused(next: boolean): void {
  paused = next;
  toolbar.setPaused(paused);
}

async function exportWorld(): Promise<void> {
  const data = world.serialize();
  try {
    await navigator.clipboard.writeText(data);
    window.alert('Scene copied to the clipboard.');
  } catch {
    window.prompt('Copy this scene code:', data);
  }
}

function importWorld(): void {
  const data = window.prompt('Paste a scene code:');
  if (!data) return;
  if (!world.deserialize(data)) window.alert('That scene code could not be loaded.');
}

function query<T extends Element>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

function resize(): void {
  // Keep the canvas at the grid's aspect ratio so cells stay square.
  const box = stage.getBoundingClientRect();
  const scale = Math.min(box.width / GRID_WIDTH, box.height / GRID_HEIGHT);
  renderer.resize(Math.max(1, GRID_WIDTH * scale), Math.max(1, GRID_HEIGHT * scale));
}

new ResizeObserver(resize).observe(stage);
resize();

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  switch (e.key) {
    case ' ':
      e.preventDefault();
      setPaused(!paused);
      break;
    case 'c':
    case 'C':
      world.clear();
      break;
    case '[':
      brush.radius = Math.max(1, brush.radius - 1);
      toolbar.setBrush(brush.radius);
      break;
    case ']':
      brush.radius = Math.min(24, brush.radius + 1);
      toolbar.setBrush(brush.radius);
      break;
    case 'f':
    case 'F':
      showStats = !showStats;
      toolbar.setStats(showStats ? '' : null);
      break;
    default:
      break;
  }
});

let accumulator = 0;
let previous = performance.now();
let framesSinceSample = 0;
let lastSample = previous;
let fps = 0;

function frame(now: number): void {
  const delta = Math.min(now - previous, 250);
  previous = now;

  if (!paused) {
    accumulator += delta;
    let ticks = 0;
    while (accumulator >= TICK_MS && ticks < MAX_TICKS_PER_FRAME) {
      world.step();
      accumulator -= TICK_MS;
      ticks++;
    }
    if (accumulator > TICK_MS * MAX_TICKS_PER_FRAME) accumulator = 0;
  }

  renderer.draw();

  framesSinceSample++;
  if (now - lastSample >= 500) {
    fps = Math.round((framesSinceSample * 1000) / (now - lastSample));
    framesSinceSample = 0;
    lastSample = now;
    if (showStats) toolbar.setStats(`${fps} fps · ${world.count()} cells`);
  }

  requestAnimationFrame(frame);
}

// A little starting scene so the sandbox is never empty on first load.
world.paint(GRID_WIDTH / 2, 30, 14, El.Sand);
for (let x = 40; x < GRID_WIDTH - 40; x++) world.set(x, GRID_HEIGHT - 1, El.Stone);

requestAnimationFrame(frame);
