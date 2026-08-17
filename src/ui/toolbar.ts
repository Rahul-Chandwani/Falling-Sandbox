import { PAINTABLE, elementInfo } from '../sim/elements';

export interface ToolbarHandlers {
  onElement(id: number): void;
  onBrush(radius: number): void;
  onPauseToggle(): void;
  onClear(): void;
  onExport(): void;
  onImport(): void;
}

/** Builds the element picker and wires up every control in the side panel. */
export class Toolbar {
  private readonly buttons = new Map<number, HTMLButtonElement>();
  private readonly hint = query<HTMLParagraphElement>('#hint');
  private readonly pauseBtn = query<HTMLButtonElement>('#pause');
  private readonly brushValue = query<HTMLSpanElement>('#brush-value');
  private readonly stats = query<HTMLDivElement>('#stats');

  constructor(handlers: ToolbarHandlers, initialElement: number, initialRadius: number) {
    const list = query<HTMLDivElement>('#element-list');
    for (const el of PAINTABLE) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'element-btn';
      btn.title = el.description;
      btn.setAttribute('aria-pressed', String(el.id === initialElement));

      const swatch = document.createElement('span');
      swatch.className = 'element-swatch';
      swatch.style.background = el.swatch;
      const label = document.createElement('span');
      label.textContent = el.name;

      btn.append(swatch, label);
      btn.addEventListener('click', () => {
        handlers.onElement(el.id);
        this.selectElement(el.id);
      });
      list.append(btn);
      this.buttons.set(el.id, btn);
    }
    this.selectElement(initialElement);

    const brush = query<HTMLInputElement>('#brush');
    brush.value = String(initialRadius);
    this.brushValue.textContent = String(initialRadius);
    brush.addEventListener('input', () => {
      const r = Number(brush.value);
      this.brushValue.textContent = String(r);
      handlers.onBrush(r);
    });
    this.setBrush = (r) => {
      brush.value = String(r);
      this.brushValue.textContent = String(r);
    };

    this.pauseBtn.addEventListener('click', handlers.onPauseToggle);
    query<HTMLButtonElement>('#clear').addEventListener('click', handlers.onClear);
    query<HTMLButtonElement>('#export').addEventListener('click', handlers.onExport);
    query<HTMLButtonElement>('#import').addEventListener('click', handlers.onImport);
  }

  setBrush: (radius: number) => void = () => {};

  selectElement(id: number): void {
    for (const [key, btn] of this.buttons) btn.setAttribute('aria-pressed', String(key === id));
    this.hint.textContent = elementInfo(id).description;
  }

  setPaused(paused: boolean): void {
    this.pauseBtn.textContent = paused ? 'Play' : 'Pause';
  }

  setStats(text: string | null): void {
    this.stats.classList.toggle('hidden', text === null);
    if (text !== null) this.stats.textContent = text;
  }
}

function query<T extends Element>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}
