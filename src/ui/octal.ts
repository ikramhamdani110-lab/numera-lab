/**
 * Octal module — Three-Bit Grouping Machine.
 * Base-8 column arithmetic with real base-8 carry/borrow mechanics, plus the
 * signature visualization: binary split into 3-bit groups ↔ octal digits.
 */
import { parseToDigits, formatBigNumber, formatUnsigned, addBig, subtractBig, mulBig, divModBig, type BigNumber } from '../core/baseNumber.js';
import { PlaybackController, buildPlaybackRow, type LabStep } from './playback.js';
import { el, div, panel, clear, buildQuiz, copyText } from './shared.js';

const bin3 = (d: number) => d.toString(2).padStart(3, '0');

export function renderOctal(root: HTMLElement): void {
  let op: '+' | '-' | '×' | '÷' = '+';
  let aText = '17';
  let bText = '6';

  const header = div('module-header');
  const titleBlock = div();
  (titleBlock.appendChild(el('h1', 'module-title', '')) as HTMLHeadingElement).innerHTML =
    '<span class="accent-bar"></span>Octal — Three-Bit Grouping Machine';
  titleBlock.appendChild(div('module-subtitle',
    'Every octal digit is exactly three binary bits. Arithmetic runs in base 8 — carry when a column reaches 8 — while the grouping machine below keeps the binary view synchronized.'));
  header.appendChild(titleBlock);
  root.appendChild(header);

  const workspace = div('workspace');
  root.appendChild(workspace);

  // ---- left column ----
  const left = div();
  const inputPanel = panel('Inputs & Operation (base 8)');
  const opRow = div('operand-row');
  const fieldA = mkField('Operand A', 'e.g. 17', (v) => { aText = v; });
  const fieldB = mkField('Operand B', 'e.g. 6', (v) => { bText = v; });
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
      op = sym; opSymbol.textContent = sym;
      opBtns.forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      run();
    });
    opBtns.push(b); opPicker.appendChild(b);
  });
  inputPanel.body.append(opPicker);

  const btnRow = div('btn-row');
  const runBtn = el('button', 'primary-btn', 'Run in base 8');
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
  const colPanel = panel('Base-8 Column Machine');
  const colHost = div();
  colPanel.body.appendChild(colHost);
  const groupPanel = panel('Signature: 3-bit groups ↔ octal digits');
  const groupHost = div();
  groupPanel.body.appendChild(groupHost);
  const detailPanel = panel('Working detail');
  const detailHost = div();
  detailPanel.body.appendChild(detailHost);
  right.append(colPanel.root, groupPanel.root, detailPanel.root);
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
      if (step.tick !== undefined) drawColumns(step.tick);
      if (step.group !== undefined) drawGroups(step.group);
    },
    onState: () => {},
  });
  buildPlaybackRow(pbRow, player, progressFill, stepCounter);

  interface ColSpec { result: number; note: string; hot: boolean; binary: string }
  let colSpecs: ColSpec[] = [];
  let groupData: Array<{ bits: string; digit: number }> = [];
  let selectedGroup = -1;

  function drawColumns(tick: number): void {
    clear(colHost);
    const row = div('base-col-row');
    for (let i = colSpecs.length - 1; i >= 0; i--) {
      const s = colSpecs[i];
      const col = div('base-col');
      const box = div('digit-box', String(s.result));
      if (s.hot && i <= tick) box.classList.add('carry-hot');
      col.appendChild(box);
      col.appendChild(el('span', 'col-note' + (s.hot && i <= tick ? ' hot' : ''), i <= tick ? s.note : ''));
      col.appendChild(el('span', 'bin-echo', i <= tick ? s.binary : '···'));
      row.appendChild(col);
    }
    colHost.appendChild(row);
  }

  function drawGroups(selected: number): void {
    clear(groupHost);
    if (!groupData.length) return;
    const groups = div('group-row');
    groupData.forEach((g, i) => {
      const group = el('button', 'bit-group' + (i === selected ? ' selected' : ''));
      group.title = `Inspect group ${i + 1}`;
      Array.from(g.bits).forEach((ch) => group.appendChild(el('span', 'bit-tile' + (ch === '1' ? ' on' : ''), ch)));
      group.addEventListener('click', () => { selectedGroup = i; drawGroups(selectedGroup); });
      groups.appendChild(group);
      if (i < groupData.length - 1) groups.appendChild(el('span', 'group-arrow', '|'));
    });
    groupHost.appendChild(groups);
    const digits = div('group-row');
    groupData.forEach((g, i) => {
      const chip = el('button', 'octal-digit-chip' + (i === selected ? ' selected' : ''), g.digit.toString(8));
      chip.title = `bits ${g.bits} = ${g.digit}`;
      chip.setAttribute('aria-label', `Octal digit ${g.digit} from bits ${g.bits}`);
      chip.addEventListener('click', () => { selectedGroup = i; drawGroups(selectedGroup); });
      digits.appendChild(chip);
    });
    groupHost.appendChild(digits);
    const note = div('conv-note');
    if (selected >= 0 && selected < groupData.length) {
      const g = groupData[selected];
      note.innerHTML = `Group <b>${g.bits}</b> = <code>${g.digit.toString(8)}</code> in octal — three bits, one digit. 2³ = 8, so every octal digit maps to exactly one 3-bit group.`;
    } else {
      note.innerHTML = 'Click any 3-bit group or octal digit to inspect the pair.';
    }
    groupHost.appendChild(note);
  }

  function run(): void {
    errorLine.textContent = '';
    steps.length = 0;
    try {
      const a = parseToDigits(aText, 8);
      const b = parseToDigits(bText, 8);
      if (op === '+') buildAdd(a, b);
      else if (op === '-') buildSub(a, b);
      else if (op === '×') buildMul(a, b);
      else buildDiv(a, b);
      player.load(steps);
      drawColumns(0);
      drawGroups(-1);
    } catch (e) {
      errorLine.textContent = (e as Error).message;
      resultValue.textContent = '—';
    }
  }
  runBtn.addEventListener('click', run);
  clearBtn.addEventListener('click', run);
  fieldA.input.addEventListener('input', run);
  fieldB.input.addEventListener('input', run);

  const digitsOf = (n: BigNumber) => n.magnitude.toString(8).split('').map((d) => parseInt(d, 8));

  function setGroupsFromResult(...nums: BigNumber[]): void {
    let merged = 0n;
    for (const n of nums) merged |= n.magnitude;
    const bits = merged.toString(2);
    const pad = (3 - (bits.length % 3)) % 3;
    const padded = '0'.repeat(pad) + bits;
    groupData = [];
    for (let i = 0; i < padded.length; i += 3) {
      const g = padded.slice(i, i + 3);
      groupData.push({ bits: g, digit: parseInt(g, 2) });
    }
  }

  function buildAdd(a: BigNumber, b: BigNumber): void {
    const ad = digitsOf(a).reverse();
    const bd = digitsOf(b).reverse();
    const len = Math.max(ad.length, bd.length) + 1;
    const result = addBig(a, b);
    const rd = digitsOf(result).reverse();
    let carry = 0;
    colSpecs = [];
    for (let i = 0; i < len; i++) {
      const s = (ad[i] ?? 0) + (bd[i] ?? 0) + carry;
      const digit = s % 8;
      const newCarry = s >= 8 ? 1 : 0;
      colSpecs.push({
        result: rd[i] ?? 0,
        note: `${ad[i] ?? 0}+${bd[i] ?? 0}${carry ? '+1' : ''}=${s} → ${digit}${newCarry ? ' carry 1' : ''}`,
        hot: carry === 1,
        binary: bin3(digit),
      });
      steps.push({
        tick: i,
        narration: `Column ${i}: ${(ad[i] ?? 0)} + ${(bd[i] ?? 0)}${carry ? ' + 1 carry' : ''} = <b>${s}</b>. Base 8: write <b>${digit}</b>${newCarry ? ', carry <b>1</b> — one group of 8 moves to the next column' : ''}. Binary echo: ${bin3(digit)}.`,
        quiz: carry === 1 ? {
          kind: 'predict',
          question: `Column ${i}: predict the carry into the next column.`,
          options: ['0', '1'],
          answerIndex: newCarry,
          explain: `${s} is ${s >= 8 ? 'at least 8, so one group of 8 carries' : 'less than 8, so no carry'}.`,
        } : undefined,
      });
      carry = newCarry;
    }
    setGroupsFromResult(a, b, result);
    resultValue.textContent = formatBigNumber(result, 8);
    drawGroups(-1);
    steps.push({ narration: `<b>Final result:</b> ${formatBigNumber(result, 8)}₈.`, quiz: mistakeQuiz('A carry happens when a column reaches 8') });
  }

  function buildSub(a: BigNumber, b: BigNumber): void {
    const result = subtractBig(a, b);
    const ad = digitsOf(a).reverse();
    const bd = digitsOf(b).reverse();
    if (result.negative) {
      steps.push({ narration: `|A| < |B| → compute B − A and mark the result negative: <b>${formatBigNumber(result, 8)}</b>.` });
      colSpecs = digitsOf(result).reverse().map((d) => ({ result: d, note: '', hot: false, binary: bin3(d) }));
      setGroupsFromResult(result);
      resultValue.textContent = formatBigNumber(result, 8);
      player.load(steps);
      return;
    }
    const rd = digitsOf(result).reverse();
    const len = Math.max(ad.length, bd.length);
    let borrow = 0;
    colSpecs = [];
    for (let i = 0; i < len; i++) {
      let top = (ad[i] ?? 0) - borrow;
      const bot = bd[i] ?? 0;
      let digit = top - bot;
      let borrowed = false;
      if (digit < 0) { top += 8; digit += 8; borrowed = true; borrow = 1; } else borrow = 0;
      colSpecs.push({
        result: rd[i] ?? 0,
        note: borrowed ? `borrow 8 → ${digit}` : `${top}−${bot}=${digit}`,
        hot: borrowed,
        binary: bin3(digit),
      });
      steps.push({
        tick: i,
        narration: `Column ${i}: ${top}${borrowed ? ' <span class="borrow-note">(after borrowing 8)</span>' : ''} − ${bot} = <b>${digit}</b>. ${borrowed ? 'Borrowing one unit from the next octal place adds <b>8</b> here — that is 2³.' : ''} Binary echo: ${bin3(digit)}.`,
        quiz: borrowed ? {
          kind: 'predict',
          question: `Column ${i} borrows. How much does one borrowed unit add in base 8?`,
          options: ['8', '10', '16'],
          answerIndex: 0,
          explain: 'One octal place = 2³ = 8.',
        } : undefined,
      });
    }
    setGroupsFromResult(a, b, result);
    resultValue.textContent = formatBigNumber(result, 8);
    drawGroups(-1);
    steps.push({ narration: `<b>Final result:</b> ${formatBigNumber(result, 8)}₈.`, quiz: mistakeQuiz('Borrowing adds 8 in base 8') });
  }

  function buildMul(a: BigNumber, b: BigNumber): void {
    const result = mulBig(a, b);
    steps.push({ narration: '<b>Base-8 multiplication:</b> each B digit multiplies A; partial products are shifted by their octal place (× 8^k).' });
    const bd = digitsOf(b);
    bd.forEach((d, i) => {
      const shift = bd.length - 1 - i;
      const value = a.magnitude * BigInt(d) * 8n ** BigInt(shift);
      steps.push({
        tick: i,
        narration: `Partial: A × <b>${d}</b> (${d}) shifted ${shift} octal place${shift === 1 ? '' : 's'} → <b>${formatUnsigned(value, 8)}</b>₈.`,
        quiz: i === 0 ? {
          kind: 'predict',
          question: 'In octal multiplication, each partial product is shifted by…',
          options: ['Powers of 8', 'Powers of 10', 'Powers of 2'],
          answerIndex: 0,
          explain: 'Place value in base 8 is 8^k.',
        } : undefined,
      });
    });
    steps.push({ narration: `Add the partial products → <b>${formatBigNumber(result, 8)}</b>₈.` });
    colSpecs = digitsOf(result).reverse().map((d) => ({ result: d, note: '', hot: false, binary: bin3(d) }));
    setGroupsFromResult(result);
    resultValue.textContent = formatBigNumber(result, 8);
    drawGroups(-1);
    renderMulMatrix(a, b, result);
    steps.push({ narration: `<b>Final result:</b> ${formatBigNumber(result, 8)}₈.`, quiz: mistakeQuiz('Octal place values are powers of 8') });
  }

  function buildDiv(a: BigNumber, b: BigNumber): void {
    if (b.magnitude === 0n) { errorLine.textContent = 'Division by zero is undefined.'; return; }
    const { quotient, remainder } = divModBig(a.magnitude, b.magnitude);
    const qResult: BigNumber = { negative: a.negative !== b.negative && quotient !== 0n, magnitude: quotient };
    const rResult: BigNumber = { negative: a.negative && remainder !== 0n, magnitude: remainder };
    steps.push({ narration: '<b>Base-8 long division:</b> choose the largest octal digit d with d × divisor ≤ current remainder, subtract, then bring down the next digit.' });
    quotient.toString(8).split('').forEach((d, i) => {
      steps.push({
        tick: i,
        narration: `Quotient digit <b>${d}</b> (binary ${bin3(parseInt(d, 8))}) locks in → partial quotient <b>${quotient.toString(8).slice(0, i + 1)}</b>₈.`,
        quiz: i === 0 ? {
          kind: 'predict',
          question: 'A quotient digit in octal can be…',
          options: ['0–7', '0–9', '0–F'],
          answerIndex: 0,
          explain: 'Base-8 digits run from 0 to 7.',
        } : undefined,
      });
    });
    steps.push({ narration: `<b>Final result:</b> quotient ${formatBigNumber(qResult, 8)}₈, remainder <b>${formatBigNumber(rResult, 8)}</b>₈. Check: quotient × divisor + remainder = dividend, exactly.` });
    colSpecs = digitsOf(qResult).reverse().map((d) => ({ result: d, note: '', hot: false, binary: bin3(d) }));
    setGroupsFromResult(qResult, rResult);
    resultValue.textContent = `${formatBigNumber(qResult, 8)} remainder ${formatBigNumber(rResult, 8)}`;
    drawGroups(-1);
    renderDivDetail(a, b, qResult, rResult);
  }

  function renderMulMatrix(a: BigNumber, b: BigNumber, result: BigNumber): void {
    clear(detailHost);
    const grid = div('mult-grid');
    const table = el('table');
    const head = el('tr');
    head.appendChild(el('th', '', '×'));
    a.magnitude.toString(8).split('').forEach((d) => head.appendChild(el('th', '', d)));
    table.appendChild(head);
    b.magnitude.toString(8).split('').forEach((db) => {
      const tr = el('tr');
      tr.appendChild(el('th', '', db));
      a.magnitude.toString(8).split('').forEach((da) => {
        const p = parseInt(da, 8) * parseInt(db, 8);
        tr.appendChild(el('td', '', p.toString(8) + (p >= 8 ? ` (+${Math.floor(p / 8)} carry)` : '')));
      });
      table.appendChild(tr);
    });
    const foot = el('tr');
    foot.appendChild(el('th', '', '='));
    result.magnitude.toString(8).split('').forEach((d) => foot.appendChild(el('td', '', d)));
    table.appendChild(foot);
    grid.appendChild(table);
    detailHost.appendChild(grid);
  }

  function renderDivDetail(a: BigNumber, b: BigNumber, q: BigNumber, r: BigNumber): void {
    clear(detailHost);
    const parts = div('place-decomp');
    [
      `${formatBigNumber(a, 8)}₈ ÷ ${formatBigNumber(b, 8)}₈`,
      `quotient <b>${formatBigNumber(q, 8)}</b>₈`,
      `remainder <b>${formatBigNumber(r, 8)}</b>₈`,
    ].forEach((html) => {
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
    question: 'Mistake Detector: which statement about base 8 is TRUE?',
    options: [correct, 'A carry happens at 10', 'Octal digits run from 0 to F'],
    answerIndex: 0,
    explain: 'Octal digits run from 0 to 7; each is exactly 3 bits (2³ = 8).',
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
