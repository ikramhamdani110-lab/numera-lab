/**
 * Decimal module — Mechanical Arithmetic Machine.
 * Rotating digit wheels (0–9) with a real carry/borrow mechanism,
 * a multiplication grid of partial products and long division.
 * All arithmetic on BigInt — no floating-point anywhere.
 */
import { parseToDigits, addBig, subtractBig, mulBig, divModBig, formatBigNumber, type BigNumber } from '../core/baseNumber.js';
import { PlaybackController, buildPlaybackRow, type LabStep } from './playback.js';
import { el, div, panel, clear, buildQuiz, copyText } from './shared.js';

const PLACE_NAMES = ['ones', 'tens', 'hundreds', 'thousands', 'ten thousands', 'hundred thousands', 'millions', 'ten millions', 'hundred millions'];
const placeName = (i: number) => PLACE_NAMES[i] ?? `10^${i}`;

export function renderDecimal(root: HTMLElement): void {
  let op: '+' | '-' | '×' | '÷' = '+';
  let aText = '748';
  let bText = '369';

  const header = div('module-header');
  const titleBlock = div();
  (titleBlock.appendChild(el('h1', 'module-title', '')) as HTMLHeadingElement).innerHTML =
    '<span class="accent-bar"></span>Decimal — Mechanical Arithmetic Machine';
  titleBlock.appendChild(div('module-subtitle',
    'Watch human arithmetic become a machine: digit wheels rotate column by column, carries ratchet one unit into the next wheel, and borrows pull one back.'));
  header.appendChild(titleBlock);
  root.appendChild(header);

  const workspace = div('workspace');
  root.appendChild(workspace);

  // ---- left column ----
  const left = div();
  const inputPanel = panel('Inputs & Operation');
  const opRow = div('operand-row');
  const fieldA = mkField('Operand A', 'e.g. 748', (v) => { aText = v; });
  const fieldB = mkField('Operand B', 'e.g. 369', (v) => { bText = v; });
  fieldA.input.value = aText; fieldB.input.value = bText;
  const opSymbol = el('span', 'op-symbol', '+');
  opRow.append(fieldA.wrap, opSymbol, fieldB.wrap);
  inputPanel.body.append(opRow);
  const errorLine = div('input-error');
  inputPanel.body.append(errorLine);

  const opPicker = div('op-picker');
  const symbols: Array<['+' | '-' | '×' | '÷', string]> = [['+', 'Addition'], ['-', 'Subtraction'], ['×', 'Multiplication'], ['÷', 'Division']];
  const opBtns: HTMLButtonElement[] = [];
  symbols.forEach(([sym, label], i) => {
    const b = el('button', 'op-btn' + (i === 0 ? ' active' : ''), sym);
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => {
      op = sym;
      opSymbol.textContent = sym;
      opBtns.forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      run();
    });
    opBtns.push(b);
    opPicker.appendChild(b);
  });
  inputPanel.body.append(opPicker);

  const btnRow = div('btn-row');
  const runBtn = el('button', 'primary-btn', 'Run the machine');
  const clearBtn = el('button', 'ghost-btn', 'Clear');
  clearBtn.addEventListener('click', () => {
    aText = '0'; bText = '0';
    fieldA.input.value = '0'; fieldB.input.value = '0';
    run();
  });
  btnRow.append(runBtn, clearBtn);
  inputPanel.body.append(btnRow);

  const resultLine = div('result-line');
  const resultValue = el('span', '', '—');
  const copyBtn = el('button', 'copy-btn', 'Copy result');
  copyBtn.addEventListener('click', async () => {
    await copyText(resultValue.textContent ?? '');
    copyBtn.textContent = 'Copied ✓';
    setTimeout(() => { copyBtn.textContent = 'Copy result'; }, 1200);
  });
  resultLine.append(resultValue, copyBtn);
  inputPanel.body.append(resultLine);
  left.appendChild(inputPanel.root);

  const playbackPanel = panel('Calculation Time Machine');
  const pbRow = div();
  playbackPanel.body.appendChild(pbRow);
  const progressFill = div('progress-fill');
  const stepCounter = el('span', 'step-counter', 'Step 0 of 0');
  const narration = div('narration', 'Ready.');
  playbackPanel.body.append(narration);
  const quizHost = div();
  playbackPanel.body.appendChild(quizHost);
  left.appendChild(playbackPanel.root);
  workspace.appendChild(left);

  // ---- right column ----
  const right = div();
  const machinePanel = panel('Digit Wheel Machine');
  const wheelHost = div();
  machinePanel.body.appendChild(wheelHost);
  const detailPanel = panel('Working detail');
  const detailHost = div();
  detailPanel.body.appendChild(detailHost);
  right.append(machinePanel.root, detailPanel.root);
  workspace.appendChild(right);

  const steps: LabStep[] = [];
  const player = new PlaybackController({
    onStep: (_i, step) => {
      narration.innerHTML = step.narration;
      clear(quizHost);
      if (step.quiz) {
        const q = buildQuiz(step.quiz);
        if (q) quizHost.appendChild(q);
      }
      if (step.tick !== undefined) drawWheels(step.tick);
    },
    onState: () => {},
  });
  buildPlaybackRow(pbRow, player, progressFill, stepCounter);

  interface WheelSpec { value: number; label: string; carry: boolean; spin: number }
  let wheelSpecs: WheelSpec[] = [];

  function drawWheels(tick: number): void {
    clear(wheelHost);
    const row = div('wheel-row');
    wheelSpecs.forEach((s, i) => {
      const slot = div('digit-slot');
      slot.appendChild(el('span', 'place-label', s.label));
      const wheel = div('wheel');
      wheel.appendChild(el('span', 'value', String(s.value)));
      wheel.appendChild(el('span', 'tick'));
      if (i < tick) {
        wheel.style.transform = `rotate(${s.spin}deg)`;
        wheel.classList.add('spinning');
      }
      slot.appendChild(wheel);
      if (s.carry && i > 0) {
        slot.appendChild(el('span', 'carry-arrow' + (i <= tick ? ' hot' : ''), '⤴ carry 1'));
      }
      row.appendChild(slot);
    });
    wheelHost.appendChild(row);
  }

  function run(): void {
    errorLine.textContent = '';
    steps.length = 0;
    try {
      const a = parseToDigits(aText, 10);
      const b = parseToDigits(bText, 10);
      if (op === '+') buildAdd(a, b);
      else if (op === '-') buildSub(a, b);
      else if (op === '×') buildMul(a, b);
      else buildDiv(a, b);
      player.load(steps);
      drawWheels(0);
    } catch (e) {
      errorLine.textContent = (e as Error).message;
      resultValue.textContent = '—';
    }
  }
  runBtn.addEventListener('click', run);
  fieldA.input.addEventListener('input', run);
  fieldB.input.addEventListener('input', run);

  const digitsOf = (n: BigNumber) => n.magnitude.toString().split('').map(Number);

  function buildAdd(a: BigNumber, b: BigNumber): void {
    const ad = digitsOf(a).reverse();
    const bd = digitsOf(b).reverse();
    const len = Math.max(ad.length, bd.length) + 1;
    const result = addBig(a, b);
    const rd = digitsOf(result).reverse();
    let carry = 0;
    const carries: number[] = [];
    wheelSpecs = [];
    for (let i = 0; i < len; i++) {
      const s = (ad[i] ?? 0) + (bd[i] ?? 0) + carry;
      const digit = s % 10;
      const newCarry = s >= 10 ? 1 : 0;
      carries.push(carry);
      steps.push({
        tick: i,
        narration: `Column ${i} (${placeName(i)}): ${(ad[i] ?? 0)} + ${(bd[i] ?? 0)}${carry ? ' + 1 carry' : ''} = <b>${s}</b> → the wheel shows <b>${digit}</b>${newCarry ? ', ratchet <b>1</b> to the next wheel' : ''}.`,
        quiz: i > 0 && i < len - 1 ? {
          kind: 'predict',
          question: `Before column ${i}: predict the carry entering this column.`,
          options: ['0', '1'],
          answerIndex: carries[i],
          explain: `The previous column produced a carry of ${carries[i]}.`,
        } : undefined,
      });
      carry = newCarry;
    }
    for (let i = len - 1; i >= 0; i--) {
      wheelSpecs.push({ value: rd[i] ?? 0, label: placeName(i), carry: (carries[i] ?? 0) === 1, spin: 360 });
    }
    resultValue.textContent = formatBigNumber(result, 10);
    buildPlaceDecomp(result);
    steps.push({ narration: `<b>Final result:</b> ${formatBigNumber(result, 10)}.`, quiz: mistakeQuiz('A carry ratchets one unit to the next wheel') });
  }

  function buildSub(a: BigNumber, b: BigNumber): void {
    const result = subtractBig(a, b);
    const ad = digitsOf(a).reverse();
    const bd = digitsOf(b).reverse();
    if (result.negative) {
      steps.push({ narration: `|A| < |B|, so the machine computes B − A and marks the result negative: <b>${formatBigNumber(result, 10)}</b>.` });
      wheelSpecs = digitsOf(result).reverse().map((d, i) => ({ value: d, label: placeName(i), carry: false, spin: 360 }));
      resultValue.textContent = formatBigNumber(result, 10);
      buildPlaceDecomp(result);
      player.load(steps);
      return;
    }
    const len = Math.max(ad.length, bd.length);
    const rd = digitsOf(result).reverse();
    let borrow = 0;
    wheelSpecs = [];
    for (let i = 0; i < len; i++) {
      let top = (ad[i] ?? 0) - borrow;
      const bot = bd[i] ?? 0;
      let digit = top - bot;
      let borrowed = false;
      if (digit < 0) { top += 10; digit += 10; borrowed = true; borrow = 1; } else borrow = 0;
      steps.push({
        tick: i,
        narration: `Column ${i} (${placeName(i)}): ${top}${borrowed ? ' <span class="borrow-note">(after borrowing 10)</span>' : ''} − ${bot} = <b>${digit}</b>${borrowed ? ', borrow 1 from the next wheel' : ''}.`,
        quiz: borrowed ? {
          kind: 'predict',
          question: `Column ${i} needs to borrow. How much does one borrowed unit add here?`,
          options: ['10', '8', '16'],
          answerIndex: 0,
          explain: 'Base 10: one borrowed unit from the next place is worth 10.',
        } : undefined,
      });
    }
    for (let i = len - 1; i >= 0; i--) {
      wheelSpecs.push({ value: rd[i] ?? 0, label: placeName(i), carry: false, spin: -360 });
    }
    resultValue.textContent = formatBigNumber(result, 10);
    buildPlaceDecomp(result);
    steps.push({ narration: `<b>Final result:</b> ${formatBigNumber(result, 10)}.`, quiz: mistakeQuiz('Borrowing adds 10 in base 10') });
  }

  function buildMul(a: BigNumber, b: BigNumber): void {
    const ad = digitsOf(a);
    const bd = digitsOf(b);
    const result = mulBig(a, b);
    const partials: Array<{ digit: number; value: bigint; shift: number }> = [];
    for (let i = bd.length - 1; i >= 0; i--) {
      const d = bd[i];
      const value = a.magnitude * BigInt(d);
      const shift = bd.length - 1 - i;
      partials.push({ digit: d, value, shift });
      steps.push({
        tick: bd.length - 1 - i,
        narration: `Row: multiply every wheel of A by <b>${d}</b> → partial product <b>${value}</b>, then shift ${shift} place${shift === 1 ? '' : 's'} to the left.`,
        quiz: i === 1 ? {
          kind: 'predict',
          question: `The partial product for digit ${d} is shifted ${shift} to the left. Why?`,
          options: [`It is worth ${d} × 10^${shift}`, 'It is a rounding step', 'Wheels cannot rotate twice'],
          answerIndex: 0,
          explain: `Digit ${d} sits in the 10^${shift} place, so its contribution is ${d} × 10^${shift} × A.`,
        } : undefined,
      });
    }
    steps.push({ narration: `Add all ${partials.length} shifted partial products → <b>${formatBigNumber(result, 10)}</b>.` });
    wheelSpecs = digitsOf(result).reverse().map((d, i) => ({ value: d, label: placeName(i), carry: false, spin: 360 * bd.length }));
    resultValue.textContent = formatBigNumber(result, 10);
    buildMulGrid(ad, partials, result);
    steps.push({ narration: `<b>Final result:</b> ${formatBigNumber(result, 10)}.`, quiz: mistakeQuiz('Partial products are shifted by place value before adding') });
  }

  function buildDiv(a: BigNumber, b: BigNumber): void {
    if (b.magnitude === 0n) { errorLine.textContent = 'Division by zero is undefined.'; return; }
    const { quotient, remainder } = divModBig(a.magnitude, b.magnitude);
    const qResult: BigNumber = { negative: a.negative !== b.negative && quotient !== 0n, magnitude: quotient };
    const rResult: BigNumber = { negative: a.negative && remainder !== 0n, magnitude: remainder };
    steps.push({ narration: `<b>Long division</b> of ${formatBigNumber(a, 10)} by ${formatBigNumber(b, 10)}: quotient digits appear one place at a time.` });
    quotient.toString().split('').forEach((d, i) => {
      steps.push({
        tick: i,
        narration: `Quotient digit <b>${d}</b> locks into place → partial quotient <b>${quotient.toString().slice(0, i + 1)}</b>.`,
        quiz: i === 0 ? {
          kind: 'predict',
          question: 'How is each quotient digit chosen?',
          options: ['The largest d with d × divisor ≤ current remainder', 'A random wheel spin', 'Always 5'],
          answerIndex: 0,
          explain: 'Long division picks the biggest digit that still fits into the working remainder.',
        } : undefined,
      });
    });
    steps.push({ narration: `<b>Final result:</b> quotient ${formatBigNumber(qResult, 10)}, remainder <b>${formatBigNumber(rResult, 10)}</b>. Check: quotient × divisor + remainder = dividend, exactly.` });
    wheelSpecs = digitsOf(qResult).reverse().map((d, i) => ({ value: d, label: placeName(i), carry: false, spin: 360 }));
    resultValue.textContent = `${formatBigNumber(qResult, 10)} remainder ${formatBigNumber(rResult, 10)}`;
    buildLongDivDetail(a, b, qResult, rResult);
  }

  function buildPlaceDecomp(result: BigNumber): void {
    clear(detailHost);
    const box = div('place-decomp');
    const digits = result.magnitude.toString();
    const n = digits.length;
    for (let i = 0; i < n; i++) {
      const place = n - 1 - i;
      const chip = el('span', 'place-chip');
      chip.innerHTML = `${digits[i]} × <b>10^${place}</b> = ${Number(digits[i]) * 10 ** place}`;
      box.appendChild(chip);
    }
    detailHost.appendChild(box);
  }

  function buildMulGrid(ad: number[], partials: Array<{ digit: number; value: bigint; shift: number }>, result: BigNumber): void {
    clear(detailHost);
    const grid = div('mult-grid');
    const table = el('table');
    const head = el('tr');
    head.appendChild(el('th', '', '×'));
    ad.forEach((d) => head.appendChild(el('th', '', String(d))));
    table.appendChild(head);
    partials.forEach((p) => {
      const tr = el('tr');
      tr.appendChild(el('th', '', String(p.digit)));
      ad.forEach((d) => tr.appendChild(el('td', '', String(d * p.digit))));
      tr.appendChild(el('td', 'partial-hl', (p.value * 10n ** BigInt(p.shift)).toString()));
      table.appendChild(tr);
    });
    const foot = el('tr');
    foot.appendChild(el('th', '', '='));
    result.magnitude.toString().split('').forEach((d) => foot.appendChild(el('td', '', d)));
    table.appendChild(foot);
    grid.appendChild(table);
    detailHost.appendChild(grid);
  }

  function buildLongDivDetail(a: BigNumber, b: BigNumber, quotient: BigNumber, remainder: BigNumber): void {
    clear(detailHost);
    const parts = div('place-decomp');
    const product: BigNumber = { negative: quotient.negative !== b.negative && quotient.magnitude !== 0n, magnitude: quotient.magnitude * b.magnitude };
    const chips: string[] = [
      `${formatBigNumber(a, 10)} ÷ ${formatBigNumber(b, 10)}`,
      `quotient <b>${formatBigNumber(quotient, 10)}</b>`,
      `remainder <b>${formatBigNumber(remainder, 10)}</b>`,
      `check: <b>${formatBigNumber(product, 10)} + ${formatBigNumber(remainder, 10)} = ${formatBigNumber(a, 10)}</b>`,
    ];
    chips.forEach((html) => {
      const chip = el('span', 'place-chip');
      chip.innerHTML = html;
      parts.appendChild(chip);
    });
    detailHost.appendChild(parts);
  }

  run();
}

function mistakeQuiz(correct: string): { kind: 'mistake'; question: string; options: string[]; answerIndex: number; explain: string } {
  return {
    kind: 'mistake',
    question: 'Mistake Detector: which statement about this machine is TRUE?',
    options: [correct, 'The wheels use floating-point arithmetic', 'Carries and borrows are decorative only'],
    answerIndex: 0,
    explain: 'The wheels implement exact digit arithmetic — carries and borrows follow the base.',
  };
}

function mkField(label: string, placeholder: string, onInput: (v: string) => void): { input: HTMLInputElement; wrap: HTMLDivElement } {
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
