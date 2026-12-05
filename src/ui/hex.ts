/**
 * Hexadecimal module — Memory and Nibble Explorer.
 * Base-16 column arithmetic, the Nibble Transformation Machine (4 bits ↔ hex
 * digit), a Memory Explorer grid with byte inspection, and an RGB Color Lab.
 */
import { parseToDigits, formatBigNumber, formatUnsigned, addBig, subtractBig, mulBig, divModBig, type BigNumber } from '../core/baseNumber.js';
import { PlaybackController, buildPlaybackRow, type LabStep } from './playback.js';
import { el, div, panel, clear, buildQuiz, copyText } from './shared.js';

const nib4 = (hexDigit: string) => parseInt(hexDigit, 16).toString(2).padStart(4, '0');

export function renderHex(root: HTMLElement): void {
  let op: '+' | '-' | '×' | '÷' = '+';
  let aText = '2A';
  let bText = '1F';

  const header = div('module-header');
  const titleBlock = div();
  (titleBlock.appendChild(el('h1', 'module-title', '')) as HTMLHeadingElement).innerHTML =
    '<span class="accent-bar"></span>Hexadecimal — Memory & Nibble Explorer';
  titleBlock.appendChild(div('module-subtitle',
    'Hexadecimal is the language of computer memory: one digit = four bits (a nibble), one byte = two digits. Arithmetic runs in base 16; the nibble machine, memory grid and RGB lab keep it concrete.'));
  header.appendChild(titleBlock);
  root.appendChild(header);

  const workspace = div('workspace');
  root.appendChild(workspace);

  // ---- left column ----
  const left = div();
  const inputPanel = panel('Inputs & Operation (base 16)');
  const opRow = div('operand-row');
  const fieldA = mkField('Operand A', 'e.g. 2A', (v) => { aText = v; });
  const fieldB = mkField('Operand B', 'e.g. 1F', (v) => { bText = v; });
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
  const runBtn = el('button', 'primary-btn', 'Run in base 16');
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
  const colPanel = panel('Base-16 Column Machine');
  const colHost = div();
  colPanel.body.appendChild(colHost);
  const nibblePanel = panel('Nibble Transformation Machine — 4 bits ↔ hex digit');
  const nibbleHost = div();
  nibblePanel.body.appendChild(nibbleHost);
  const detailPanel = panel('Working detail');
  const detailHost = div();
  detailPanel.body.appendChild(detailHost);
  right.append(colPanel.root, nibblePanel.root, detailPanel.root);
  workspace.appendChild(right);

  const extras = div('workspace');
  extras.style.marginTop = '18px';
  const memPanel = panel('Memory Explorer — click a byte to inspect it');
  const memHost = div();
  memPanel.body.appendChild(memHost);
  const rgbPanel = panel('RGB Color Laboratory');
  const rgbHost = div();
  rgbPanel.body.appendChild(rgbHost);
  extras.append(memPanel.root, rgbPanel.root);
  root.appendChild(extras);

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
      if (step.nibble !== undefined) drawNibbles(step.nibble);
    },
    onState: () => {},
  });
  buildPlaybackRow(pbRow, player, progressFill, stepCounter);

  interface ColSpec { result: string; note: string; hot: boolean; nib: string }
  let colSpecs: ColSpec[] = [];
  let nibbleData: Array<{ bits: string; digit: string }> = [];
  let selectedNib = -1;
  void selectedNib;

  function drawColumns(tick: number): void {
    clear(colHost);
    const row = div('base-col-row');
    for (let i = colSpecs.length - 1; i >= 0; i--) {
      const s = colSpecs[i];
      const col = div('base-col');
      const box = div('digit-box', s.result);
      if (s.hot && i <= tick) box.classList.add('carry-hot');
      col.appendChild(box);
      col.appendChild(el('span', 'col-note' + (s.hot && i <= tick ? ' hot' : ''), i <= tick ? s.note : ''));
      col.appendChild(el('span', 'bin-echo', i <= tick ? s.nib : '····'));
      row.appendChild(col);
    }
    colHost.appendChild(row);
  }

  function drawNibbles(selected: number): void {
    clear(nibbleHost);
    if (!nibbleData.length) return;
    const groups = div('group-row');
    nibbleData.forEach((n, i) => {
      const group = el('button', 'bit-group' + (i === selected ? ' selected' : ''));
      group.title = `Inspect nibble ${i + 1}`;
      Array.from(n.bits).forEach((ch) => group.appendChild(el('span', 'bit-tile' + (ch === '1' ? ' on' : ''), ch)));
      group.addEventListener('click', () => { selectedNib = i; drawNibbles(selectedNib); });
      groups.appendChild(group);
      if (i < nibbleData.length - 1) groups.appendChild(el('span', 'group-arrow', '|'));
    });
    nibbleHost.appendChild(groups);
    const digits = div('group-row');
    nibbleData.forEach((n, i) => {
      const chip = el('button', 'octal-digit-chip' + (i === selected ? ' selected' : ''), n.digit);
      chip.title = `nibble ${n.bits} = ${n.digit} = ${parseInt(n.digit, 16)}`;
      chip.setAttribute('aria-label', `Hexadecimal digit ${n.digit} from bits ${n.bits}`);
      chip.addEventListener('click', () => { selectedNib = i; drawNibbles(selectedNib); });
      digits.appendChild(chip);
    });
    nibbleHost.appendChild(digits);
    const note = div('conv-note');
    if (selected >= 0 && selected < nibbleData.length) {
      const n = nibbleData[selected];
      note.innerHTML = `Nibble <b>${n.bits}</b> = <code>${n.digit}</code> = <b>${parseInt(n.digit, 16)}</b> in decimal. 2⁴ = 16 — one hexadecimal digit, four bits, always.`;
    } else {
      note.innerHTML = 'Click a 4-bit group or hexadecimal digit to inspect the pair.';
    }
    nibbleHost.appendChild(note);
  }

  function run(): void {
    errorLine.textContent = '';
    steps.length = 0;
    try {
      const a = parseToDigits(aText, 16);
      const b = parseToDigits(bText, 16);
      if (op === '+') buildAdd(a, b);
      else if (op === '-') buildSub(a, b);
      else if (op === '×') buildMul(a, b);
      else buildDiv(a, b);
      player.load(steps);
      drawColumns(0);
      drawNibbles(-1);
    } catch (e) {
      errorLine.textContent = (e as Error).message;
      resultValue.textContent = '—';
    }
  }
  runBtn.addEventListener('click', run);
  clearBtn.addEventListener('click', run);
  fieldA.input.addEventListener('input', run);
  fieldB.input.addEventListener('input', run);

  const hexDigits = (n: BigNumber) => n.magnitude.toString(16).toUpperCase().split('');

  function setNibbles(...nums: BigNumber[]): void {
    let merged = 0n;
    for (const n of nums) merged |= n.magnitude;
    const bits = merged.toString(2);
    const pad = (4 - (bits.length % 4)) % 4;
    const padded = '0'.repeat(pad) + bits;
    nibbleData = [];
    for (let i = 0; i < padded.length; i += 4) {
      const g = padded.slice(i, i + 4);
      nibbleData.push({ bits: g, digit: parseInt(g, 2).toString(16).toUpperCase() });
    }
  }

  function buildAdd(a: BigNumber, b: BigNumber): void {
    const ad = hexDigits(a).reverse();
    const bd = hexDigits(b).reverse();
    const len = Math.max(ad.length, bd.length) + 1;
    const result = addBig(a, b);
    let carry = 0;
    colSpecs = [];
    for (let i = 0; i < len; i++) {
      const va = parseInt(ad[i] ?? '0', 16);
      const vb = parseInt(bd[i] ?? '0', 16);
      const s = va + vb + carry;
      const digit = s % 16;
      const newCarry = s >= 16 ? 1 : 0;
      const dh = digit.toString(16).toUpperCase();
      colSpecs.push({ result: dh, note: `${va}+${vb}${carry ? '+1' : ''}=${s} → ${dh}${newCarry ? ' carry 1' : ''}`, hot: carry === 1, nib: nib4(dh) });
      steps.push({
        tick: i,
        narration: `Column ${i}: ${va} + ${vb}${carry ? ' + 1 carry' : ''} = <b>${s}</b>. Base 16: write <b>${dh}</b>${digit > 9 ? ` — a letter digit standing for ${digit}` : ''}${newCarry ? ', carry <b>1</b> — one group of 16 moves to the next column' : ''}. Nibble: ${nib4(dh)}.`,
        quiz: newCarry ? {
          kind: 'predict',
          question: `Column ${i}: predict the carry into the next column.`,
          options: ['0', '1'],
          answerIndex: 1,
          explain: `${s} is at least 16, so one group of 16 carries.`,
        } : undefined,
      });
      carry = newCarry;
    }
    setNibbles(a, b, result);
    resultValue.textContent = formatBigNumber(result, 16);
    drawNibbles(-1);
    steps.push({ narration: `<b>Final result:</b> ${formatBigNumber(result, 16)}₁₆.`, quiz: mistakeQuiz('A carry happens when a column reaches 16') });
  }

  function buildSub(a: BigNumber, b: BigNumber): void {
    const result = subtractBig(a, b);
    const ad = hexDigits(a).reverse();
    const bd = hexDigits(b).reverse();
    if (result.negative) {
      steps.push({ narration: `|A| < |B| → compute B − A and mark the result negative: <b>${formatBigNumber(result, 16)}</b>.` });
      colSpecs = hexDigits(result).reverse().map((d) => ({ result: d, note: '', hot: false, nib: nib4(d) }));
      setNibbles(result);
      resultValue.textContent = formatBigNumber(result, 16);
      player.load(steps);
      return;
    }
    const len = Math.max(ad.length, bd.length);
    let borrow = 0;
    colSpecs = [];
    for (let i = 0; i < len; i++) {
      let top = parseInt(ad[i] ?? '0', 16) - borrow;
      const bot = parseInt(bd[i] ?? '0', 16);
      let digit = top - bot;
      let borrowed = false;
      if (digit < 0) { top += 16; digit += 16; borrowed = true; borrow = 1; } else borrow = 0;
      const dh = digit.toString(16).toUpperCase();
      colSpecs.push({ result: dh, note: borrowed ? `borrow 16 → ${dh}` : `${top}−${bot}`, hot: borrowed, nib: nib4(dh) });
      steps.push({
        tick: i,
        narration: `Column ${i}: ${top}${borrowed ? ' (after borrowing <b>16</b>)' : ''} − ${bot} = <b>${dh}</b>${digit > 9 ? ` — crossing decimal 9, the digit becomes the letter <b>${dh}</b>` : ''}. Nibble: ${nib4(dh)}.`,
        quiz: borrowed ? {
          kind: 'predict',
          question: `Column ${i} borrows. How much does one borrowed unit add here?`,
          options: ['16', '10', '8'],
          answerIndex: 0,
          explain: 'One hexadecimal place = 2⁴ = 16.',
        } : undefined,
      });
    }
    setNibbles(a, b, result);
    resultValue.textContent = formatBigNumber(result, 16);
    drawNibbles(-1);
    steps.push({ narration: `<b>Final result:</b> ${formatBigNumber(result, 16)}₁₆.`, quiz: mistakeQuiz('Borrowing adds 16 in base 16') });
  }

  function buildMul(a: BigNumber, b: BigNumber): void {
    const result = mulBig(a, b);
    steps.push({ narration: '<b>Base-16 multiplication:</b> partial products shifted by hexadecimal place value (16^k); carries inside each row reach 16.' });
    hexDigits(b).forEach((db, i) => {
      const d = parseInt(db, 16);
      const shift = hexDigits(b).length - 1 - i;
      const value = a.magnitude * BigInt(d) * 16n ** BigInt(shift);
      steps.push({
        tick: i,
        narration: `Partial: A × <b>${db}</b> (${d}) shifted ${shift} place${shift === 1 ? '' : 's'} → <b>${formatUnsigned(value, 16).toUpperCase()}</b>₁₆.`,
        quiz: i === 0 ? {
          kind: 'predict',
          question: 'Hexadecimal partial products shift by…',
          options: ['Powers of 16', 'Powers of 10', 'Nothing'],
          answerIndex: 0,
          explain: 'Place value in base 16 is 16^k.',
        } : undefined,
      });
    });
    steps.push({ narration: `Add the partial products → <b>${formatBigNumber(result, 16)}</b>₁₆.` });
    colSpecs = hexDigits(result).reverse().map((d) => ({ result: d, note: '', hot: false, nib: nib4(d) }));
    setNibbles(result);
    resultValue.textContent = formatBigNumber(result, 16);
    drawNibbles(-1);
    renderMulMatrix(a, b, result);
  }

  function buildDiv(a: BigNumber, b: BigNumber): void {
    if (b.magnitude === 0n) { errorLine.textContent = 'Division by zero is undefined.'; return; }
    const { quotient, remainder } = divModBig(a.magnitude, b.magnitude);
    const q: BigNumber = { negative: a.negative !== b.negative && quotient !== 0n, magnitude: quotient };
    const r: BigNumber = { negative: a.negative && remainder !== 0n, magnitude: remainder };
    steps.push({ narration: '<b>Base-16 long division:</b> choose the largest hexadecimal digit d with d × divisor ≤ working remainder; subtract; bring down the next digit.' });
    hexDigits(q).forEach((d, i) => {
      steps.push({
        tick: i,
        narration: `Quotient digit <b>${d}</b> (${parseInt(d, 16)}, nibble ${nib4(d)}) → partial quotient <b>${quotient.toString(16).toUpperCase().slice(0, i + 1)}</b>₁₆.`,
        quiz: i === 0 ? {
          kind: 'predict',
          question: 'Hexadecimal digits run from…',
          options: ['0 to F', '0 to 9', '1 to 16'],
          answerIndex: 0,
          explain: 'The digits A–F stand for the values 10–15.',
        } : undefined,
      });
    });
    steps.push({ narration: `<b>Final result:</b> quotient ${formatBigNumber(q, 16)}₁₆, remainder <b>${formatBigNumber(r, 16)}</b>₁₆. Check: quotient × divisor + remainder = dividend, exactly.` });
    colSpecs = hexDigits(q).reverse().map((d) => ({ result: d, note: '', hot: false, nib: nib4(d) }));
    setNibbles(q, r);
    resultValue.textContent = `${formatBigNumber(q, 16)} remainder ${formatBigNumber(r, 16)}`;
    drawNibbles(-1);
    renderDivDetail(a, b, q, r);
  }

  function renderMulMatrix(a: BigNumber, b: BigNumber, result: BigNumber): void {
    clear(detailHost);
    const grid = div('mult-grid');
    const table = el('table');
    const head = el('tr');
    head.appendChild(el('th', '', '×'));
    hexDigits(a).forEach((d) => head.appendChild(el('th', '', d)));
    table.appendChild(head);
    hexDigits(b).forEach((db) => {
      const tr = el('tr');
      tr.appendChild(el('th', '', db));
      hexDigits(a).forEach((da) => {
        const p = parseInt(da, 16) * parseInt(db, 16);
        tr.appendChild(el('td', '', p.toString(16).toUpperCase() + (p >= 16 ? ` (+${Math.floor(p / 16)} carry)` : '')));
      });
      table.appendChild(tr);
    });
    const foot = el('tr');
    foot.appendChild(el('th', '', '='));
    hexDigits(result).forEach((d) => foot.appendChild(el('td', '', d)));
    table.appendChild(foot);
    grid.appendChild(table);
    detailHost.appendChild(grid);
  }

  function renderDivDetail(a: BigNumber, b: BigNumber, q: BigNumber, r: BigNumber): void {
    clear(detailHost);
    const parts = div('place-decomp');
    [
      `${formatBigNumber(a, 16)}₁₆ ÷ ${formatBigNumber(b, 16)}₁₆`,
      `quotient <b>${formatBigNumber(q, 16)}</b>₁₆`,
      `remainder <b>${formatBigNumber(r, 16)}</b>₁₆`,
    ].forEach((html) => {
      const chip = el('span', 'place-chip');
      chip.innerHTML = html;
      parts.appendChild(chip);
    });
    detailHost.appendChild(parts);
  }

  // ---------- memory explorer ----------
  function buildMemoryExplorer(): void {
    clear(memHost);
    const grid = div('mem-grid');
    const bytes: number[] = [];
    const seedText = resultValue.textContent || 'AFC';
    let h = 0;
    for (const ch of seedText) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    for (let i = 0; i < 64; i++) {
      h = (h * 1103515245 + 12345) >>> 0;
      bytes.push((h >>> 16) & 0xff);
    }
    const detail = div('mem-detail', 'Click a byte to inspect it.');
    bytes.forEach((byte, i) => {
      const cell = el('button', 'mem-cell');
      const hexByte = byte.toString(16).padStart(2, '0').toUpperCase();
      cell.innerHTML = `<span class="hi-nib">${hexByte[0]}</span>${hexByte[1]}`;
      cell.title = `Address 0x${i.toString(16).padStart(2, '0').toUpperCase()}`;
      cell.setAttribute('aria-label', `Byte ${hexByte} at address 0x${i.toString(16)}`);
      cell.addEventListener('click', () => {
        grid.querySelectorAll('.mem-cell.selected').forEach((x) => x.classList.remove('selected'));
        cell.classList.add('selected');
        const hi = byte >> 4, lo = byte & 0xf;
        detail.innerHTML =
          `Address <b>0x${i.toString(16).padStart(2, '0').toUpperCase()}</b> — byte <b>0x${hexByte}</b>` +
          ` = <b>${byte}</b> in decimal = <b>${byte.toString(2).padStart(8, '0')}</b> in binary<br>` +
          `High nibble <b>${hi.toString(16).toUpperCase()}</b> (${byte.toString(2).padStart(8, '0').slice(0, 4)}) · Low nibble <b>${lo.toString(16).toUpperCase()}</b> (${byte.toString(2).padStart(8, '0').slice(4)})`;
      });
      grid.appendChild(cell);
    });
    memHost.appendChild(grid);
    memHost.appendChild(detail);
  }

  // ---------- RGB lab ----------
  function buildRgbLab(): void {
    clear(rgbHost);
    const row = div('rgb-row');
    const swatch = div('rgb-swatch');
    swatch.style.background = '#af5c19';
    row.appendChild(swatch);
    const channels: Array<{ name: string; cls: string; init: number; input?: HTMLInputElement }> = [
      { name: 'R', cls: 'r', init: 0xaf }, { name: 'G', cls: 'g', init: 0x5c }, { name: 'B', cls: 'b', init: 0x19 },
    ];
    const values = div('rgb-values');
    const update = () => {
      const [r, g, b] = channels.map((c) => (c.input as HTMLInputElement).valueAsNumber);
      const hex = `#${r.toString(16).padStart(2, '0').toUpperCase()}${g.toString(16).padStart(2, '0').toUpperCase()}${b.toString(16).padStart(2, '0').toUpperCase()}`;
      swatch.style.background = hex;
      values.innerHTML =
        `<b>${hex}</b><br>` +
        channels.map((c, i) => `${c.name}: ${[r, g, b][i]} = 0x${[r, g, b][i].toString(16).toUpperCase().padStart(2, '0')} = ${[r, g, b][i].toString(2).padStart(8, '0')}`).join('<br>');
    };
    channels.forEach((c) => {
      const ch = div('rgb-channel');
      ch.appendChild(el('span', `chan-name ${c.cls}`, c.name));
      const input = el('input') as HTMLInputElement;
      input.type = 'range';
      input.min = '0'; input.max = '255'; input.value = String(c.init);
      input.setAttribute('aria-label', `${c.name} channel value`);
      input.addEventListener('input', update);
      ch.appendChild(input);
      const hexLabel = div('nib-box');
      const sync = () => {
        const v = input.valueAsNumber;
        hexLabel.innerHTML = `<b>0x${v.toString(16).toUpperCase().padStart(2, '0')}</b> — high ${v.toString(16).toUpperCase().padStart(2, '0')[0]} · low ${v.toString(16).toUpperCase().padStart(2, '0')[1]}`;
      };
      input.addEventListener('input', sync);
      c.input = input;
      ch.appendChild(hexLabel);
      row.appendChild(ch);
      sync();
    });
    row.appendChild(values);
    rgbHost.appendChild(row);
    update();
  }

  buildMemoryExplorer();
  buildRgbLab();
  run();
}

function mistakeQuiz(correct: string): { kind: 'mistake'; question: string; options: string[]; answerIndex: number; explain: string } {
  return {
    kind: 'mistake',
    question: 'Mistake Detector: which statement about base 16 is TRUE?',
    options: [correct, 'A carry happens at 10', 'The digits A–F are errors'],
    answerIndex: 0,
    explain: 'Hexadecimal place value is 16^k; the digits A–F stand for 10–15; one digit = 4 bits.',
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
