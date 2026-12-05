/**
 * Calculation Time Machine — shared step player for every module.
 * Owns a list of steps (each with narration and optional quiz hooks) and
 * exposes Previous / Next / Auto Play / Pause / Reset with progress reporting.
 */
export interface QuizQuestion {
  kind: 'predict' | 'mistake';
  question: string;
  options: string[];
  answerIndex: number;
  explain: string;
}

export interface LabStep {
  narration: string;
  quiz?: QuizQuestion;
  /** optional tick for visualizations keyed to step index */
  tick?: number;
  /** optional group index for grouping visualizations */
  group?: number;
  /** optional nibble index for hexadecimal visualizations */
  nibble?: number;
}

export interface PlaybackCallbacks {
  onStep(index: number, step: LabStep): void;
  onState(state: { index: number; total: number; playing: boolean }): void;
}

export class PlaybackController {
  private steps: LabStep[] = [];
  private index = -1;
  private timer: ReturnType<typeof setInterval> | null = null;
  private speedMs = 1200;
  cb: PlaybackCallbacks;

  constructor(cb: PlaybackCallbacks) {
    this.cb = cb;
  }

  load(steps: LabStep[]): void {
    this.pause();
    this.steps = steps;
    this.index = -1;
    this.emitState();
  }

  get total(): number { return this.steps.length; }
  get current(): number { return this.index; }
  get isPlaying(): boolean { return this.timer !== null; }

  next(): void {
    if (this.index >= this.steps.length - 1) { this.pause(); return; }
    this.index++;
    this.cb.onStep(this.index, this.steps[this.index]);
    this.emitState();
  }

  prev(): void {
    if (this.index <= 0) return;
    this.index--;
    this.cb.onStep(this.index, this.steps[this.index]);
    this.emitState();
  }

  reset(): void {
    this.pause();
    this.index = -1;
    this.cb.onStep(this.index, { narration: 'Ready. Press Next or Auto Play to walk through the calculation.' });
    this.emitState();
  }

  play(): void {
    if (this.timer !== null) return;
    if (this.index >= this.steps.length - 1) this.index = -1;
    this.timer = setInterval(() => {
      if (this.index >= this.steps.length - 1) { this.pause(); return; }
      this.next();
    }, this.speedMs);
    this.emitState();
    this.next();
  }

  pause(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
      this.emitState();
    }
  }

  toggle(): void {
    if (this.isPlaying) this.pause(); else this.play();
  }

  private emitState(): void {
    this.cb.onState({ index: this.index, total: this.steps.length, playing: this.timer !== null });
  }
}

/** Builds the standard playback control row wired to a controller. */
export function buildPlaybackRow(
  host: HTMLElement,
  controller: PlaybackController,
  progressFill: HTMLElement,
  stepCounter: HTMLElement,
): void {
  host.innerHTML = '';
  host.className = 'playback';
  const prevBtn = mkBtn('◀ Previous', () => controller.prev());
  const nextBtn = mkBtn('Next ▶', () => controller.next());
  const playBtn = mkBtn('▶ Auto Play', () => controller.toggle());
  const resetBtn = mkBtn('↺ Reset', () => controller.reset());
  host.append(prevBtn, playBtn, nextBtn, resetBtn);
  const progress = document.createElement('div');
  progress.className = 'progress';
  progress.appendChild(progressFill);
  host.append(progress, stepCounter);

  const moduleOnStep = controller.cb.onStep;
  controller.cb = {
    onStep: (i, s) => moduleOnStep(i, s),
    onState: (s) => {
      prevBtn.disabled = s.index <= 0;
      nextBtn.disabled = !s.playing && s.index >= s.total - 1;
      progressFill.style.width = `${Math.max(0, Math.round(((s.index + 1) / Math.max(1, s.total)) * 100))}%`;
      stepCounter.textContent = `Step ${Math.max(0, s.index + 1)} of ${s.total}`;
      playBtn.textContent = s.playing ? '⏸ Pause' : '▶ Auto Play';
      playBtn.classList.toggle('active', s.playing);
    },
  };
}

function mkBtn(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = 'pb-btn';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}
