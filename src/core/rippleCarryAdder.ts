/**
 * Ripple-carry adder — faithful port of RippleCarryAdder.java.
 * Adds two 16-bit words through 16 chained full-adder cells, least significant
 * bit first. Subtraction is A + NOT(B) + 1 (two's complement) through the same
 * cells, exactly as in the Java implementation.
 */
import { BitWord, WIDTH, type Mode, type Flags } from './bitword.js';
import { fullAdder, fullAdderTraced, evaluateAndTrace, type TraceEvent, type GateType } from './gate.js';

export interface NarrationEntry {
  readonly tick: number;
  readonly phase: 'LOAD' | 'INVERT' | 'ADD' | 'RESULT';
  readonly text: string;
}

export interface Trace {
  readonly events: TraceEvent[];
  readonly narration: NarrationEntry[];
}

export interface AdderCell {
  readonly position: number;
  readonly a: boolean;
  readonly b: boolean; // possibly the inverted-B bit
  readonly carryIn: boolean;
  readonly sum: boolean;
  readonly carryOut: boolean;
}

export interface AdderResult {
  readonly word: BitWord;
  readonly carryIntoMostSignificantBit: boolean;
  readonly carryOut: boolean;
  readonly trace: Trace;
  readonly cells: AdderCell[];
}

function inputEvents(a: BitWord, b: BitWord, carryIn: boolean, bPrefix: string): TraceEvent[] {
  const events: TraceEvent[] = [];
  for (let p = 0; p < WIDTH; p++) {
    events.push({ id: `input.a[${p}]`, gateType: 'INPUT' as GateType, inputWireIds: [], outputWireId: `a[${p}]`, value: a.bitAt(p), tick: 0 });
    events.push({ id: `input.${bPrefix}[${p}]`, gateType: 'INPUT' as GateType, inputWireIds: [], outputWireId: `${bPrefix}[${p}]`, value: b.bitAt(p), tick: 0 });
  }
  events.push({ id: 'input.carry[0]', gateType: 'INPUT' as GateType, inputWireIds: [], outputWireId: 'carry[0]', value: carryIn, tick: 0 });
  return events;
}

function loadNarration(a: BitWord, b: BitWord, carryIn: boolean, bLabel: string): NarrationEntry {
  const bit = (v: boolean) => (v ? '1' : '0');
  return {
    tick: 0, phase: 'LOAD',
    text: `Loaded A = ${a.toFixedWidthBinary()}, ${bLabel} = ${b.toFixedWidthBinary()}, carry-in = ${bit(carryIn)}.`,
  };
}

function additionNarration(a: boolean, b: boolean, carryIn: boolean, sum: boolean, carryOut: boolean): string {
  const bit = (v: boolean) => (v ? '1' : '0');
  const total = carryOut ? `1${bit(sum)}` : bit(sum);
  return `${bit(a)} + ${bit(b)}${carryIn ? ' + 1' : ''} = ${total} → write ${bit(sum)}, carry out ${bit(carryOut)}.`;
}

function addTraced(
  a: BitWord, b: BitWord, carryIn: boolean,
  bWirePrefix: string, parallelGateTick: number, tickOffset: number,
  events: TraceEvent[], narration: NarrationEntry[],
): AdderResult {
  const sumBits = new Array(WIDTH).fill(false);
  const cells: AdderCell[] = [];
  let carry = carryIn;
  let carryIntoMSB = false;
  for (let position = 0; position < WIDTH; position++) {
    if (position === WIDTH - 1) carryIntoMSB = carry;
    const cell = fullAdderTraced(
      a.bitAt(position), b.bitAt(position), carry,
      `fa[${position}]`,
      `a[${position}]`, `${bWirePrefix}[${position}]`, `carry[${position}]`,
      `sum[${position}]`, `carry[${position + 1}]`,
      parallelGateTick, tickOffset + position + 1, events,
    );
    sumBits[position] = cell.sum;
    cells.push({ position, a: a.bitAt(position), b: b.bitAt(position), carryIn: carry, sum: cell.sum, carryOut: cell.carry });
    carry = cell.carry;
    narration.push({
      tick: tickOffset + position + 1, phase: 'ADD',
      text: additionNarration(a.bitAt(position), b.bitAt(position), carry, cell.sum, cell.carry),
    });
  }
  const word = BitWord.fromLeastSignificantFirst(sumBits);
  narration.push({
    tick: tickOffset + WIDTH, phase: 'RESULT',
    text: `Final result: ${word.toFixedWidthBinary()}, final carry ${carry ? '1' : '0'}.`,
  });
  return { word, carryIntoMostSignificantBit: carryIntoMSB, carryOut: carry, trace: { events, narration }, cells };
}

/** Adds two words from least significant bit to most significant bit. */
export function add(a: BitWord, b: BitWord, carryIn = false): AdderResult {
  const events = inputEvents(a, b, carryIn, 'b');
  const narration: NarrationEntry[] = [loadNarration(a, b, carryIn, 'B')];
  return addTraced(a, b, carryIn, 'b', 1, 0, events, narration);
}

/** Subtracts B from A as A + NOT(B) + 1 through the same ripple-carry cells. */
export function subtract(a: BitWord, b: BitWord): AdderResult {
  const events = inputEvents(a, b, true, 'b');
  const narration: NarrationEntry[] = [loadNarration(a, b, true, 'B')];
  const invertedBits = new Array(WIDTH).fill(false);
  for (let position = 0; position < WIDTH; position++) {
    const inversion = evaluateAndTrace(`invert-b[${position}]`, 'NOT', [`b[${position}]`], `not-b[${position}]`, 1, b.bitAt(position));
    invertedBits[position] = inversion.value;
    events.push(inversion);
  }
  narration.push({
    tick: 1, phase: 'INVERT',
    text: 'Inverted all 16 bits of B with NOT gates, then added 1 through the ripple-carry adder (two\u2019s complement).',
  });
  return addTraced(a, BitWord.fromLeastSignificantFirst(invertedBits), true, 'not-b', 2, 1, events, narration);
}

export function flagsFor(result: AdderResult, mode: Mode, subtraction: boolean): Flags {
  const overflow = mode === 'UNSIGNED'
    ? (subtraction ? !result.carryOut : result.carryOut)
    : result.carryIntoMostSignificantBit !== result.carryOut;
  return {
    carry: result.carryOut,
    overflow,
    zero: result.word.isZero(),
    negative: result.word.mostSignificantBit(),
  };
}

/** Untraced subtraction helper (port of subtractWithoutTrace). */
export function subtractWithoutTrace(a: BitWord, b: BitWord): { word: BitWord; noBorrow: boolean } {
  const difference = new Array(WIDTH).fill(false);
  let carry = true;
  for (let position = 0; position < WIDTH; position++) {
    const cell = fullAdder(a.bitAt(position), !b.bitAt(position), carry);
    difference[position] = cell.sum;
    carry = cell.carry;
  }
  return { word: BitWord.fromLeastSignificantFirst(difference), noBorrow: carry };
}
