/**
 * Conversion Studio — enter a value in any base, see all four number systems
 * update consistently. Binary bits highlight their octal groups (3 bits) and
 * hexadecimal nibbles (4 bits); the conversion process is explained.
 */
import { parseToDigits, formatBigNumber, formatUnsigned, digitsToBinaryBits, bitsToSignedNumber, type Base } from '../core/baseNumber.js';
import { el, div, panel, clear } from './shared.js';

export function renderStudio(root: HTMLElement): void {
  let base: Base = 10;
  let text = '175';
  let bits: boolean[] = [];
  let negative = false;
  let magnitude = 0n;
  let selectedGroup = -1;

  const header = div('module-header');
  const titleBlock = div();
  (titleBlock.appendChild(el('h1', 'module-title', '')) as HTMLHeadingElement).innerHTML =
    '<span class="accent-bar"></span>Number System Conversion Studio';
  titleBlock.appendChild(div('module-subtitle',
    'Type a value in any base and all four representations update together, with the bit-level relationship highlighted: one octal digit = 3 bits, one hexadecimal digit = 4 bits.'));
  header.appendChild(titleBlock);
  root.appendChild(header);

  const inputPanel = panel('Enter a value');
  const inputs = div('studio-inputs');
  const basePicker = div('op-picker');
  const bases: Array<[Base, string]> = [[2, 'BIN'], [8, 'OCT'], [10, 'DEC'], [16, 'HEX']];
  const baseBtns: HTMLButtonElement[] = [];
  bases.forEach(([b, label], i) => {
    const btn = el('button', 'op-btn' + (i === 2 ? ' active' : ''), label);
    btn.title = `Interpret the input in base ${b}`;
    btn.setAttribute('aria-label', `Base ${b}`);
    btn.addEventListener('click', () => {
      base = b;
      baseBtns.forEach((x) => x.classList.remove('active'));
      btn.classList.add('active');
      run();
    });
    baseBtns.push(btn);
    basePicker.appendChild(btn);
  });
  const field = div('field');
  field.style.minWidth = '260px';
  field.appendChild(el('label', '', 'Value'));
  const input = el('input') as HTMLInputElement;
  input.value = text;
  input.spellcheck = false;
  input.placeholder = 'e.g. 175 or -2A';
  input.setAttribute('aria-label', 'Value to convert');
  input.addEventListener('input', () => { text = input.value; run(); });
  field.appendChild(input);
  inputs.append(basePicker, field);
  inputPanel.body.appendChild(inputs);
  const errorLine = div('input-error');
  inputPanel.body.appendChild(errorLine);
  const convNote = div('conv-note');
  inputPanel.body.appendChild(convNote);
  root.appendChild(inputPanel.root);

  const resultsPanel = panel('All number systems');
  const cards = div('studio-results');
  const systems: Array<{ key: Base; name: string; cls: string }> = [
    { key: 2, name: 'Binary (base 2)', cls: 'c-binary' },
    { key: 10, name: 'Decimal (base 10)', cls: 'c-decimal' },
    { key: 8, name: 'Octal (base 8)', cls: 'c-octal' },
    { key: 16, name: 'Hexadecimal (base 16)', cls: 'c-hex' },
  ];
  const valueEls = new Map<Base, HTMLElement>();
  systems.forEach((s) => {
    const card = div(`studio-card ${s.cls}`);
    card.appendChild(el('span', 'sys-name', s.name));
    const value = div('sys-value', '—');
    card.appendChild(value);
    valueEls.set(s.key, value);
    cards.appendChild(card);
  });
  resultsPanel.body.appendChild(cards);
  root.appendChild(resultsPanel.root);

  const bitsPanel = panel('Bit inspector — click a group or digit');
  const bitHost = div();
  bitsPanel.body.appendChild(bitHost);
  root.appendChild(bitsPanel.root);

  function run(): void {
    errorLine.textContent = '';
    try {
      const parsed = parseToDigits(text, base);
      negative = parsed.negative;
      magnitude = parsed.magnitude;
      bits = digitsToBinaryBits(magnitude, negative, 32);
      systems.forEach((s) => {
        const v = valueEls.get(s.key)!;
        const formatted = formatBigNumber(parsed, s.key);
        if (v.textContent !== formatted) {
          v.textContent = formatted;
          v.classList.remove('flash');
          void v.offsetWidth;
          v.classList.add('flash');
        }
      });
      renderBits();
      renderNote();
    } catch (e) {
      errorLine.textContent = (e as Error).message;
    }
  }

  function highestSet(): number {
    for (let i = bits.length - 1; i >= 0; i--) if (bits[i]) return i;
    return 0;
  }

  function renderBits(): void {
    clear(bitHost);
    const hi = highestSet();

    // binary row
    const bitRow = div('group-row');
    bitRow.appendChild(el('span', 'place-label', 'BIN'));
    for (let i = hi; i >= 0; i--) {
      const t = el('button', 'bit-tile' + (bits[i] ? ' on' : ''), bits[i] ? '1' : '0');
      t.title = `Bit ${i} has place value 2^${i} = ${2 ** i}`;
      t.setAttribute('aria-label', `Bit ${i}, value ${bits[i] ? 1 : 0}`);
      t.addEventListener('click', () => inspectBit(i));
      bitRow.appendChild(t);
    }
    bitHost.appendChild(bitRow);

    // octal groups (3 bits)
    const octBits = bits.slice(0, hi + 1);
    const pad = (3 - (octBits.length % 3)) % 3;
    const padded = new Array(pad).fill(false).concat(octBits);
    const groups: boolean[][] = [];
    for (let i = padded.length; i > 0; i -= 3) groups.unshift(padded.slice(Math.max(0, i - 3), i));
    const octRow = div('group-row');
    octRow.appendChild(el('span', 'place-label', 'OCT'));
    const octDigits: number[] = [];
    groups.forEach((g, gi) => {
      const d = g.reduce((acc, b, j) => acc + (b ? 2 ** (2 - j) : 0), 0);
      octDigits.push(d);
      const group = el('button', 'bit-group' + (gi === selectedGroup ? ' selected' : ''));
      group.title = `Inspect group ${gi + 1}`;
      g.forEach((b) => group.appendChild(el('span', 'bit-tile' + (b ? ' on' : ''), b ? '1' : '0')));
      group.addEventListener('click', () => { selectedGroup = gi; renderBits(); });
      octRow.appendChild(group);
      if (gi < groups.length - 1) octRow.appendChild(el('span', 'group-arrow', '|'));
    });
    bitHost.appendChild(octRow);
    const octValueRow = div('group-row');
    octValueRow.appendChild(el('span', 'place-label', ' '));
    octDigits.forEach((d, gi) => {
      const chip = el('button', 'octal-digit-chip' + (gi === selectedGroup ? ' selected' : ''), d.toString(8));
      chip.title = `bits ${groups[gi].map((b) => (b ? 1 : 0)).join('')} = ${d}`;
      chip.setAttribute('aria-label', `Octal digit ${d}`);
      chip.addEventListener('click', () => { selectedGroup = gi; renderBits(); });
      octValueRow.appendChild(chip);
      if (gi < groups.length - 1) octValueRow.appendChild(el('span', 'group-arrow', ' '));
    });
    bitHost.appendChild(octValueRow);

    // hex nibbles (4 bits)
    const hpad = (4 - (octBits.length % 4)) % 4;
    const hpadded = new Array(hpad).fill(false).concat(octBits);
    const hgroups: boolean[][] = [];
    for (let i = hpadded.length; i > 0; i -= 4) hgroups.unshift(hpadded.slice(Math.max(0, i - 4), i));
    const hexRow = div('group-row');
    hexRow.appendChild(el('span', 'place-label', 'HEX'));
    hgroups.forEach((g, gi) => {
      const group = el('button', 'bit-group' + (gi === selectedGroup ? ' selected' : ''));
      group.title = `Inspect nibble ${gi + 1}`;
      g.forEach((b) => group.appendChild(el('span', 'bit-tile' + (b ? ' on' : ''), b ? '1' : '0')));
      group.addEventListener('click', () => { selectedGroup = gi; renderBits(); });
      hexRow.appendChild(group);
      if (gi < hgroups.length - 1) hexRow.appendChild(el('span', 'group-arrow', '|'));
    });
    bitHost.appendChild(hexRow);
    const hexValueRow = div('group-row');
    hexValueRow.appendChild(el('span', 'place-label', ' '));
    hgroups.forEach((g, gi) => {
      const d = g.reduce((acc, b, j) => acc + (b ? 2 ** (3 - j) : 0), 0);
      const chip = el('button', 'octal-digit-chip' + (gi === selectedGroup ? ' selected' : ''), d.toString(16).toUpperCase());
      chip.title = `bits ${g.map((b) => (b ? 1 : 0)).join('')} = ${d}`;
      chip.setAttribute('aria-label', `Hexadecimal digit ${d.toString(16).toUpperCase()}`);
      chip.addEventListener('click', () => { selectedGroup = gi; renderBits(); });
      hexValueRow.appendChild(chip);
      if (gi < hgroups.length - 1) hexValueRow.appendChild(el('span', 'group-arrow', ' '));
    });
    bitHost.appendChild(hexValueRow);
  }

  function inspectBit(i: number): void {
    if (negative) {
      convNote.innerHTML =
        `Bit <b>${i}</b> has place value <code>2^${i} = ${2 ** i}</code>. Negative numbers use two\u2019s complement — ` +
        `the 32-bit pattern shown is the signed interpretation of the value.`;
      return;
    }
    convNote.innerHTML =
      `Bit <b>${i}</b> has place value <code>2^${i} = ${2 ** i}</code>. Flipping this bit changes the value by ±${2 ** i}. ` +
      `Current value: <b>${magnitude.toString()}</b> — signed: <b>${formatBigNumber(bitsToSignedNumber(bits), 10)}</b>.`;
  }

  function renderNote(): void {
    if (negative) {
      convNote.innerHTML =
        `Negative input: shown in every base with its sign. In <b>binary hardware</b> this value would be stored in two\u2019s complement ` +
        `<code>${bits.slice(0, 16).reverse().map((b) => (b ? '1' : '0')).join('')}</code> (16-bit pattern).`;
      return;
    }
    convNote.innerHTML =
      `Decimal <b>${formatUnsigned(magnitude, 10)}</b> = octal <code>${formatUnsigned(magnitude, 8)}</code> (divide by 8 repeatedly, read the remainders backwards) ` +
      `= hexadecimal <code>${formatUnsigned(magnitude, 16).toUpperCase()}</code> (divide by 16 repeatedly). Each octal digit packs 3 bits and each hexadecimal digit packs 4 — that is why 8 and 16 are powers of two.`;
  }

  run();
}
