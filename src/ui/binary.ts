/**
 * Binary module — Logic Circuit Simulator.
 * Visualizes the REAL gate trace produced by the ported Java core:
 * ripple-carry addition, two's-complement subtraction, AND-matrix
 * multiplication and restoring shift-subtract division.
 */
import { execute, type AluResult, type Operator } from '../core/alu.js';
import { BitWord, WIDTH } from '../core/bitword.js';
import { parseBits, bitsToSignedNumber, formatBigNumber } from '../core/baseNumber.js';
import type { AdderCell } from '../core/rippleCarryAdder.js';
import { PlaybackController, buildPlaybackRow, type LabStep } from './playback.js';
import { el, div, panel, clear, buildQuiz, copyText } from './shared.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const ACCENT = 'var(--binary)';

const OP_LABELS: Record<string, string> = { '+': 'Addition', '-': 'Subtraction', '*': 'Multiplication', '/': 'Division', '%': 'Modulo' };
const opSym = (op: Operator) => op === '*' ? '×' : op === '/' ? '÷' : op;

export function renderBinary(root: HTMLElement): void {
  let mode: 'SIGNED' | 'UNSIGNED' = 'UNSIGNED';
  let op: Operator = '+';
  let aText = '1010';
  let bText = '0110';
  let result: AluResult | null = null;
  let aWord = BitWord.zero();
  let bWord = BitWord.zero();

  const header = div('module-header');
  const titleBlock = div();
  (titleBlock.appendChild(el('h1', 'module-title', '')) as HTMLHeadingElement).innerHTML =
    '<span class="accent-bar"></span>Binary — Logic Circuit Simulator';
  titleBlock.appendChild(div('module-subtitle',
    'Every calculation runs through real Boolean gates — half adders, full adders, NOT inverters, the 16 × 16 AND matrix and the restoring shifter. Step through the circuit and watch each signal.'));
  header.appendChild(titleBlock);
  const modeToggle = el('div', 'mode-toggle');
  const signedBtn = el('button', '', 'Signed');
  const unsignedBtn = el('button', 'active', 'Unsigned');
  signedBtn.title = 'Two\u2019s complement 16-bit interpretation';
  unsignedBtn.title = 'Unsigned 16-bit interpretation';
  signedBtn.addEventListener('click', () => { mode = 'SIGNED'; signedBtn.classList.add('active'); unsignedBtn.classList.remove('active'); run(); });
  unsignedBtn.addEventListener('click', () => { mode = 'UNSIGNED'; unsignedBtn.classList.add('active'); signedBtn.classList.remove('active'); run(); });
  modeToggle.append(signedBtn, unsignedBtn);
  header.appendChild(modeToggle);
  root.appendChild(header);

  const workspace = div('workspace');
  root.appendChild(workspace);

  // ---- left column ----
  const left = div();
  const inputPanel = panel('Inputs & Operation');
  const opRow = div('operand-row');
  const fieldA = buildField('Operand A', 'e.g. 1010', (v) => { aText = v; });
  const fieldB = buildField('Operand B', 'e.g. 0110', (v) => { bText = v; });
  fieldA.input.value = aText; fieldB.input.value = bText;
  const opSymbol = el('span', 'op-symbol', '+');
  opRow.append(fieldA.wrap, opSymbol, fieldB.wrap);
  inputPanel.body.appendChild(opRow);
  const errorLine = div('input-error');
  inputPanel.body.appendChild(errorLine);

  const opPicker = div('op-picker');
  const ops: Array<{ sym: Operator; label: string }> = [
    { sym: '+', label: 'Addition' }, { sym: '-', label: 'Subtraction' },
    { sym: '*', label: 'Multiplication' }, { sym: '/', label: 'Division' },
  ];
  const opBtns: HTMLButtonElement[] = [];
  ops.forEach((o, i) => {
    const b = el('button', 'op-btn' + (i === 0 ? ' active' : ''), opSym(o.sym));
    b.title = o.label;
    b.setAttribute('aria-label', o.label);
    b.addEventListener('click', () => {
      op = o.sym;
      opSymbol.textContent = opSym(o.sym);
      opBtns.forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      run();
    });
    opBtns.push(b);
    opPicker.appendChild(b);
  });
  inputPanel.body.appendChild(opPicker);

  const btnRow = div('btn-row');
  const runBtn = el('button', 'primary-btn', 'Run on the circuit');
  const clearBtn = el('button', 'ghost-btn', 'Clear');
  clearBtn.addEventListener('click', () => {
    aText = '0'; bText = '0';
    fieldA.input.value = '0'; fieldB.input.value = '0';
    run();
  });
  btnRow.append(runBtn, clearBtn);
  inputPanel.body.appendChild(btnRow);

  const resultLine = div('result-line');
  const resultValue = el('span', '', '—');
  const copyBtn = el('button', 'copy-btn', 'Copy result');
  copyBtn.addEventListener('click', async () => {
    await copyText(resultValue.textContent ?? '');
    copyBtn.textContent = 'Copied ✓';
    setTimeout(() => { copyBtn.textContent = 'Copy result'; }, 1200);
  });
  resultLine.append(resultValue, copyBtn);
  inputPanel.body.appendChild(resultLine);
  const flagsRow = div('flags-row');
  inputPanel.body.appendChild(flagsRow);
  left.appendChild(inputPanel.root);

  const playbackPanel = panel('Calculation Time Machine');
  const pbRow = div();
  playbackPanel.body.appendChild(pbRow);
  const progressFill = div('progress-fill');
  const stepCounter = el('span', 'step-counter', 'Step 0 of 0');
  const narration = div('narration', 'Ready. Run a calculation, then step through the circuit.');
  playbackPanel.body.appendChild(narration);
  const quizHost = div();
  playbackPanel.body.appendChild(quizHost);
  left.appendChild(playbackPanel.root);
  workspace.appendChild(left);

  // ---- right column ----
  const right = div();
  const circuitPanel = panel('Ripple-Carry Circuit — 16 full adders');
  const circuitHost = div('circuit-wrap');
  circuitPanel.body.appendChild(circuitHost);
  const resultBitsPanel = panel('Result bits (most significant → least significant)');
  const resultBits = div('result-bits');
  resultBitsPanel.body.appendChild(resultBits);
  const detailPanel = panel('Operation detail');
  const detailHost = div();
  detailPanel.body.appendChild(detailHost);
  right.append(circuitPanel.root, resultBitsPanel.root, detailPanel.root);
  workspace.appendChild(right);

  const player = new PlaybackController({
    onStep: (_i, step) => {
      narration.innerHTML = step.narration;
      clear(quizHost);
      if (step.quiz) {
        const q = buildQuiz(step.quiz);
        if (q) quizHost.appendChild(q);
      }
      if (result) drawCircuitTick(result, step.tick ?? 0);
    },
    onState: () => {},
  });
  buildPlaybackRow(pbRow, player, progressFill, stepCounter);

  function validate(): { a: BitWord; b: BitWord } | null {
    fieldA.input.classList.remove('invalid');
    fieldB.input.classList.remove('invalid');
    errorLine.textContent = '';
    try {
      aWord = BitWord.fromLeastSignificantFirst(parseBits(aText.trim() || '0', WIDTH));
      bWord = BitWord.fromLeastSignificantFirst(parseBits(bText.trim() || '0', WIDTH));
      return { a: aWord, b: bWord };
    } catch (e) {
      errorLine.textContent = (e as Error).message;
      if (binaryInvalid(aText)) fieldA.input.classList.add('invalid');
      if (binaryInvalid(bText)) fieldB.input.classList.add('invalid');
      return null;
    }
  }
  const binaryInvalid = (t: string) => /[^01]/.test(t.trim()) || t.trim().length > WIDTH || t.trim().length === 0;

  function run(): void {
    const ok = validate();
    if (!ok) { resultValue.textContent = '—'; return; }
    try {
      result = execute(ok.a, ok.b, op, mode);
      errorLine.textContent = '';
      const signedVal = bitsToSignedNumber(result.word.bitsLsbFirst());
      resultValue.textContent =
        result.word.toFixedWidthBinary() +
        `  =  ${mode === 'SIGNED' ? formatBigNumber(signedVal, 10) : String(result.word.toUnsigned())}` +
        (result.kind === 'div' ? `  (remainder ${result.divider!.remainder.toBinaryString()})` : '');
      renderFlags(result);
      buildSteps(result);
      renderDetail(result, 0);
    } catch (e) {
      errorLine.textContent = (e as Error).message;
      resultValue.textContent = '—';
    }
  }
  runBtn.addEventListener('click', run);
  fieldA.input.addEventListener('input', () => { aText = fieldA.input.value; });
  fieldB.input.addEventListener('input', () => { bText = fieldB.input.value; });

  function renderFlags(r: AluResult): void {
    clear(flagsRow);
    const f = r.flags;
    const mk = (name: string, on: boolean, desc: string) => {
      const s = el('span', 'flag' + (on ? ' on' : ''), name);
      s.title = desc;
      flagsRow.appendChild(s);
    };
    mk('CARRY', f.carry, 'Carry out of the most significant full adder');
    mk('OVERFLOW', f.overflow, 'The result does not fit the current 16-bit mode');
    mk('ZERO', f.zero, 'The result is all zeros');
    mk('NEGATIVE', f.negative, 'The most significant bit is 1');
  }

  function buildSteps(r: AluResult): void {
    const steps: LabStep[] = [];
    steps.push({ tick: 0, narration: `Loaded A = ${aWord.toFixedWidthBinary()} and B = ${bWord.toFixedWidthBinary()}. Operation: ${OP_LABELS[op]}. Mode: ${mode === 'SIGNED' ? 'signed (two\u2019s complement)' : 'unsigned'}.` });
    if (r.adder) {
      const sub = op === '-';
      if (sub) steps.push({ tick: 0, narration: '<b>Two\u2019s complement:</b> all 16 bits of B pass through NOT gates, and the adder starts with carry-in = 1. Subtraction becomes A + NOT(B) + 1.' });
      r.adder.cells.forEach((c: AdderCell, i) => {
        steps.push({
          tick: i + 1,
          narration: `Full adder <b>FA[${i}]</b>: ${bit(c.a)} + ${bit(c.b)}${c.carryIn ? ' + 1' : ''} → sum bit <b>${bit(c.sum)}</b>, carry-out <b>${bit(c.carryOut)}</b>.`,
          quiz: i < r.adder!.cells.length - 1 ? {
            kind: 'predict',
            question: `Before the next step: does FA[${i}] carry out a 1?`,
            options: ['No carry', 'Carry = 1'],
            answerIndex: c.carryOut ? 1 : 0,
            explain: `${bit(c.a)} + ${bit(c.b)}${c.carryIn ? ' + 1' : ''} = ${count(c.a, c.b, c.carryIn)} → carry ${bit(c.carryOut)}.`,
          } : undefined,
        });
      });
      steps.push({
        tick: WIDTH,
        narration: `<b>Final result:</b> ${r.word.toFixedWidthBinary()}${r.carryOut ? ' with final carry 1' : ''}. ${r.flags.overflow ? '⚠ Overflow: the answer does not fit the ' + mode + ' 16-bit range.' : 'No overflow.'}`,
      });
    } else if (r.multiplier) {
      const m = r.multiplier;
      steps.push({ tick: 0, narration: '<b>AND matrix:</b> each pair of bits (aᵢ · bⱼ) enters an AND gate — that is one partial product. 16 × 16 = 256 gates fire.' });
      m.partialRows.forEach((row, i) => {
        steps.push({
          tick: i + 1,
          narration: `Partial row ${i} (B bit ${i} = ${bit(bWord.bitAt(i))}): contributes <b>${rowToValue(row, i)}</b> to the product.`,
          quiz: i === 1 ? {
            kind: 'predict',
            question: 'Row 1 is shifted one position to the left. Why?',
            options: ['It is multiplied by 2', 'It is sign-extended', 'It is a parity bit'],
            answerIndex: 0,
            explain: 'Partial row i equals B[i] × A × 2^i — the shift encodes the power of two.',
          } : undefined,
        });
      });
      steps.push({ tick: WIDTH, narration: `<b>Product:</b> 32 bits formed by ripple-adding the shifted rows. Low 16 bits = ${r.word.toFixedWidthBinary()}${m.overflow ? ' — ⚠ overflow: the high bits are not all zero.' : '.'}` });
    } else if (r.divider) {
      const dv = r.divider;
      steps.push({ tick: 0, narration: '<b>Restoring division:</b> each step shifts the remainder left, pulls down one dividend bit, tries subtracting the divisor, and restores when the result would go negative.' });
      dv.steps.slice().reverse().forEach((s, i) => {
        steps.push({
          tick: i + 1,
          narration: `Step ${i + 1} (bit position ${s.position}): partial remainder ${bitsOf(s.partial)} → ${s.subtracted ? 'subtract divisor ✓ quotient bit 1' : 'would go negative — restore, quotient bit 0'}.`,
          quiz: i === 0 ? {
            kind: 'predict',
            question: 'If the shifted partial remainder is smaller than the divisor, what does the circuit do?',
            options: ['Restores and writes 0', 'Borrows from the next bit', 'Halts'],
            answerIndex: 0,
            explain: 'Restoring division always undoes the subtraction and writes a 0 quotient bit.',
          } : undefined,
        });
      });
      steps.push({ tick: WIDTH, narration: `<b>Final result:</b> quotient ${dv.quotient.toFixedWidthBinary()} (.${dv.fractionalBits} fractional), remainder ${dv.remainder.toBinaryString()}. Both quotient and remainder are reported — nothing is silently truncated.` });
    }
    steps.push({
      tick: WIDTH,
      narration: 'Inspection complete. Change the operands or the mode and run again.',
      quiz: {
        kind: 'mistake',
        question: 'Mistake Detector: which statement about this circuit is FALSE?',
        options: ['Subtraction uses NOT gates plus carry-in 1', 'Partial products come from AND gates', 'The sum bits are computed with OR gates'],
        answerIndex: 2,
        explain: 'Sum bits come from XOR gates (parity); OR only combines the two carry terms.',
      },
    });
    player.load(steps);
    drawCircuitTick(r, 0);
  }

  function renderDetail(r: AluResult, tick: number): void {
    clear(detailHost);
    if (r.adder) {
      detailHost.appendChild(div('muted', 'Circuit: 16 chained full adders (each = 2 half adders + an OR gate). Highlighted wires show the active carry chain.'));
    } else if (r.multiplier) {
      const grid = div('partial-grid');
      grid.style.gridTemplateColumns = 'repeat(32, 15px)';
      r.multiplier.partialRows.forEach((row, ri) => {
        row.forEach((b) => {
          const cell = div('partial-cell', b ? '1' : '');
          if (b && tick >= ri + 1) cell.classList.add('on');
          if (!b) cell.classList.add('ghost');
          grid.appendChild(cell);
        });
      });
      detailHost.appendChild(grid);
    } else if (r.divider) {
      const list = div('div-steps');
      r.divider.steps.slice().reverse().forEach((s) => {
        const row = div('div-step-row');
        row.appendChild(el('span', 'qbit', s.quotientBit ? '1' : '0'));
        row.appendChild(document.createTextNode(`position ${s.position}: ${bitsOf(s.partial)} ${s.subtracted ? '− divisor ✓' : '(restore)'}`));
        list.appendChild(row);
      });
      detailHost.appendChild(list);
    }
  }

  // ---------- circuit drawing ----------
  function drawCircuitTick(r: AluResult, tick: number): void {
    clear(circuitHost);
    clear(resultBits);
    renderDetail(r, tick);
    if (r.adder) {
      circuitHost.appendChild(buildAdderSvg(r, tick));
      drawResultBits(r.word, r.adder.cells, tick);
    } else if (r.multiplier) {
      circuitHost.appendChild(buildMatrixSvg(r.multiplier.partialRows, tick));
      drawResultBits(r.word, null, tick);
    } else if (r.divider) {
      circuitHost.appendChild(buildDivSvg(r, tick));
      drawResultBits(r.divider.quotient, null, tick);
    }
  }

  function buildAdderSvg(r: AluResult, tick: number): SVGSVGElement {
    const cells = r.adder!.cells;
    const cellW = 46, padX = 26;
    const svgW = padX * 2 + cells.length * cellW;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${svgW} 190`);
    svg.classList.add('circuit-svg');
    cells.forEach((c, idx) => {
      const visualIndex = cells.length - 1 - idx; // least significant bit on the right
      const x = padX + visualIndex * cellW;
      const active = tick >= idx + 1;
      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', String(x)); rect.setAttribute('y', '40');
      rect.setAttribute('width', String(cellW - 10)); rect.setAttribute('height', '58');
      rect.setAttribute('rx', '6');
      rect.classList.add('gate-box');
      if (active) rect.classList.add('active');
      svg.appendChild(rect);
      const label = svgLabel(x + (cellW - 10) / 2, 58, `FA${idx}`, 'gate-label' + (active ? ' hot' : ''));
      svg.appendChild(label);
      const sumText = svgLabel(x + (cellW - 10) / 2, 82, active ? bit(c.sum) : '·', 'bit-cell');
      sumText.style.fill = active ? ACCENT : 'var(--text-faint)';
      svg.appendChild(sumText);
      if (idx < cells.length - 1) {
        const line = document.createElementNS(SVG_NS, 'path');
        const x1 = x + (cellW - 10) / 2, y1 = 98;
        const x2 = padX + (visualIndex + 1) * cellW + (cellW - 10) / 2, y2 = 40;
        line.setAttribute('d', `M ${x1} ${y1} C ${x1} ${y1 + 26}, ${x2} ${y2 - 26}, ${x2} ${y2}`);
        line.classList.add('wire');
        if (tick > idx + 1 && c.carryOut) line.classList.add('live-1');
        svg.appendChild(line);
        if (c.carryOut && tick > idx + 1) {
          const t = svgLabel((x1 + x2) / 2, (y1 + y2) / 2, 'carry 1', 'carry-pill hot');
          svg.appendChild(t);
        }
      }
      svg.appendChild(svgLabel(x + (cellW - 10) / 2, 30, active ? bit(c.a) : '·', 'bit-cell' + (active ? ' hot' : '')));
      svg.appendChild(svgLabel(x + (cellW - 10) / 2, 122, active ? bit(c.b) : '·', 'bit-cell' + (active ? ' hot' : '')));
    });
    svg.appendChild(svgText(padX, 158, op === '-' ? 'B passes through NOT gates · carry-in = 1 (two\u2019s complement)' : `carry-in = 0 · ${mode} mode`, 'var(--text-faint)'));
    return svg;
  }

  function svgLabel(x: number, y: number, text: string, cls: string): SVGTextElement {
    const t = document.createElementNS(SVG_NS, 'text');
    t.setAttribute('x', String(x)); t.setAttribute('y', String(y));
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('class', cls);
    t.textContent = text;
    return t;
  }

  function svgText(x: number, y: number, text: string, fill: string): SVGTextElement {
    const t = document.createElementNS(SVG_NS, 'text');
    t.setAttribute('x', String(x)); t.setAttribute('y', String(y));
    t.style.fill = fill;
    t.setAttribute('class', 'gate-label');
    t.textContent = text;
    return t;
  }

  function buildMatrixSvg(rows: boolean[][], tick: number): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, 'svg');
    const cell = 17, offX = 40, offY = 18;
    const svgW = offX * 2 + 32 * cell, svgH = offY + 16 * cell + 30;
    svg.setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);
    svg.classList.add('circuit-svg');
    for (let r = 0; r < 16; r++) {
      const rowActive = tick >= 2 + r;
      for (let c = 0; c < 32; c++) {
        const rect = document.createElementNS(SVG_NS, 'rect');
        const x = svgW - offX - (c + 1) * cell, y = offY + r * cell;
        rect.setAttribute('x', String(x)); rect.setAttribute('y', String(y));
        rect.setAttribute('width', String(cell - 2)); rect.setAttribute('height', String(cell - 2));
        rect.setAttribute('rx', '3');
        rect.setAttribute('class', 'cell-rect');
        const on = rowActive && rows[r][c];
        if (on) rect.classList.add('on');
        if (!rowActive && rows[r][c]) rect.style.opacity = '.25';
        rect.classList.add('gate-box');
        svg.appendChild(rect);
        if (on) {
          const t = svgLabel(x + (cell - 2) / 2, y + 11, '1', 'gate-label');
          t.style.fill = '#fff';
          svg.appendChild(t);
        }
      }
    }
    svg.appendChild(svgText(offX, svgH - 8, 'AND matrix: row r = B[r] · A shifted left by r. Rows light up as the Time Machine advances.', 'var(--text-faint)'));
    return svg;
  }

  function buildDivSvg(r: AluResult, tick: number): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, 'svg');
    const steps = r.divider!.steps.slice().reverse();
    const rowH = 22, offX = 250, offY = 20;
    const shown = Math.min(steps.length, 16);
    const svgW = offX + 16 * 30 + 90, svgH = offY + shown * rowH + 34;
    svg.setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);
    svg.classList.add('circuit-svg');
    steps.slice(0, shown).forEach((s, i) => {
      const active = tick >= 1 + i;
      const y = offY + i * rowH;
      const bitsStr = bitsOf(s.partial).slice(-16);
      Array.from(bitsStr).forEach((ch, j) => {
        const t = svgLabel(offX + (15 - j) * 30, y + 12, active ? ch : '·', 'gate-label');
        t.style.fill = active ? (ch === '1' ? ACCENT : 'var(--text-faint)') : 'var(--line-strong)';
        svg.appendChild(t);
      });
      const q = svgText(offX - 70, y + 12, active ? (s.quotientBit ? 'Q = 1' : 'Q = 0') : '··', active ? (s.quotientBit ? ACCENT : 'var(--text-faint)') : 'var(--line-strong)');
      svg.appendChild(q);
      const note = svgText(offX + 16 * 30 + 14, y + 12, active ? (s.subtracted ? '− divisor' : 'restore') : '', 'var(--text-faint)');
      svg.appendChild(note);
    });
    svg.appendChild(svgText(offX, svgH - 8, 'Restoring shift-and-subtract: one quotient bit is decided per row.', 'var(--text-faint)'));
    return svg;
  }

  function drawResultBits(word: BitWord, cells: AdderCell[] | null, tick: number): void {
    clear(resultBits);
    for (let p = WIDTH - 1; p >= 0; p--) {
      const revealed = cells ? tick >= p + 1 : true;
      const b = el('span', 'res-bit', revealed ? (word.bitAt(p) ? '1' : '0') : '·');
      if (revealed && word.bitAt(p)) b.classList.add('on');
      if (revealed && cells && tick === p + 1) b.classList.add('just-set');
      resultBits.appendChild(b);
    }
  }

  function rowToValue(row: boolean[], r: number): string {
    let v = 0n;
    for (let i = 0; i < WIDTH; i++) if (row[i]) v |= 1n << BigInt(i);
    v <<= BigInt(r);
    return v.toString();
  }

  run();
}

function buildField(label: string, placeholder: string, onInput: (v: string) => void): { input: HTMLInputElement; wrap: HTMLDivElement } {
  const wrap = div('field');
  const lab = el('label', '', label);
  const input = el('input') as HTMLInputElement;
  input.spellcheck = false;
  input.placeholder = placeholder;
  input.setAttribute('aria-label', label);
  input.addEventListener('input', () => onInput(input.value));
  wrap.append(lab, input);
  return { input, wrap };
}

function bit(b: boolean): string { return b ? '1' : '0'; }
function count(a: boolean, b: boolean, c: boolean): string {
  return String((a ? 1 : 0) + (b ? 1 : 0) + (c ? 1 : 0));
}
function bitsOf(bits: boolean[]): string {
  return bits.map((b) => (b ? '1' : '0')).join('');
}
