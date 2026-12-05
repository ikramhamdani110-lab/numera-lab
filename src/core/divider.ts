/**
 * Divider — faithful port of Divider.java.
 * Restoring shift-and-subtract division of 16-bit words, with two fractional
 * bits in the quotient (fixed-point) and an integer remainder.
 * Signed mode converts to magnitudes, then negates quotient and remainder.
 */
import { BitWord, WIDTH, type Mode } from './bitword.js';
import { halfAdder, type TraceEvent } from './gate.js';
import { subtractWithoutTrace, type NarrationEntry, type Trace } from './rippleCarryAdder.js';

export interface DivideStep {
  readonly position: number;
  readonly remainderBefore: boolean[];
  readonly shiftedBit: boolean;
  readonly partial: boolean[];
  readonly subtracted: boolean;
  readonly quotientBit: boolean;
  readonly remainderAfter: boolean[];
}

export interface DivideResult {
  readonly quotient: BitWord;
  readonly fractionalBits: string;
  readonly remainder: BitWord;
  readonly steps: DivideStep[];
  readonly overflow: boolean;
  readonly trace: Trace;
}

function magnitudeOf(word: BitWord, negative: boolean): BitWord {
  if (!negative) return word;
  const magnitudeBits = new Array(WIDTH).fill(false);
  let carry = true;
  for (let p = 0; p < WIDTH; p++) {
    const cell = halfAdder(!word.bitAt(p), carry);
    magnitudeBits[p] = cell.sum;
    carry = cell.carry;
  }
  return BitWord.fromLeastSignificantFirst(magnitudeBits);
}

function negateBits(bits: boolean[]): boolean[] {
  const result = new Array(bits.length).fill(false);
  let carry = true;
  for (let p = 0; p < bits.length; p++) {
    const cell = halfAdder(!bits[p], carry);
    result[p] = cell.sum;
    carry = cell.carry;
  }
  return result;
}

function shiftLeft(word: boolean[], lowBit: boolean): { word: boolean[]; highBit: boolean } {
  const shifted = new Array(WIDTH).fill(false);
  shifted[0] = lowBit;
  for (let p = 1; p < WIDTH; p++) shifted[p] = word[p - 1];
  return { word: shifted, highBit: word[WIDTH - 1] };
}

function subtractIfPossible(partial: boolean[], highBit: boolean, divisor: boolean[]): { remainder: boolean[]; accepted: boolean } {
  const diff = subtractWithoutTrace(BitWord.fromLeastSignificantFirst(partial), BitWord.fromLeastSignificantFirst(divisor));
  const accepted = highBit || diff.noBorrow;
  return { remainder: accepted ? diff.word.bitsLsbFirst() : partial, accepted };
}

export function divide(dividend: BitWord, divisor: BitWord, mode: Mode): DivideResult {
  if (divisor.isZero()) throw new Error('Division by zero.');

  const signed = mode === 'SIGNED';
  const negativeDividend = signed && dividend.mostSignificantBit();
  const negativeDivisor = signed && divisor.mostSignificantBit();
  const negativeQuotient = negativeDividend !== negativeDivisor;
  const dividendMagnitude = magnitudeOf(dividend, negativeDividend);
  const divisorMagnitude = magnitudeOf(divisor, negativeDivisor);
  const divisorBits = divisorMagnitude.bitsLsbFirst();

  const quotientBits = new Array(WIDTH).fill(false);
  const steps: DivideStep[] = [];
  let remainder = new Array(WIDTH).fill(false);
  for (let position = WIDTH - 1; position >= 0; position--) {
    const remainderBefore = remainder.slice();
    const shifted = shiftLeft(remainder, dividendMagnitude.bitAt(position));
    const step = subtractIfPossible(shifted.word, shifted.highBit, divisorBits);
    remainder = step.remainder;
    quotientBits[position] = step.accepted;
    steps.push({
      position,
      remainderBefore,
      shiftedBit: dividendMagnitude.bitAt(position),
      partial: shifted.word,
      subtracted: step.accepted,
      quotientBit: step.accepted,
      remainderAfter: remainder.slice(),
    });
  }

  const integerRemainder = remainder.slice();
  const fractional: boolean[] = [];
  for (let i = 0; i < 2; i++) {
    const shifted = shiftLeft(remainder, false);
    const step = subtractIfPossible(shifted.word, shifted.highBit, divisorBits);
    remainder = step.remainder;
    fractional.push(step.accepted);
  }

  let fixedPoint = new Array(WIDTH + 2).fill(false);
  fixedPoint[0] = fractional[1];
  fixedPoint[1] = fractional[0];
  for (let p = 0; p < WIDTH; p++) fixedPoint[p + 2] = quotientBits[p];
  if (negativeQuotient) fixedPoint = negateBits(fixedPoint);

  const quotient = BitWord.fromLeastSignificantFirst(fixedPoint.slice(2));
  const signedRemainder = magnitudeOf(BitWord.fromLeastSignificantFirst(integerRemainder), negativeDividend);
  const fractionalString = (fixedPoint[1] ? '1' : '0') + (fixedPoint[0] ? '1' : '0');
  const overflow = signed && !negativeQuotient && quotientBits[WIDTH - 1];

  const events: TraceEvent[] = [];
  for (let p = 0; p < WIDTH; p++) {
    events.push({ id: `input.dividend[${p}]`, gateType: 'INPUT', inputWireIds: [], outputWireId: `dividend[${p}]`, value: dividend.bitAt(p), tick: 0 });
    events.push({ id: `input.divisor[${p}]`, gateType: 'INPUT', inputWireIds: [], outputWireId: `divisor[${p}]`, value: divisor.bitAt(p), tick: 0 });
  }
  const display = `${quotient.toBinaryString()}.${fractionalString}`;
  const narration: NarrationEntry[] = [
    { tick: 0, phase: 'LOAD', text: `Loaded dividend = ${dividend.toFixedWidthBinary()} and divisor = ${divisor.toFixedWidthBinary()}.` },
    { tick: 1, phase: 'ADD', text: `Restoring shift-and-subtract: quotient ${display}, remainder ${signedRemainder.toBinaryString()}.` },
    { tick: 2, phase: 'RESULT', text: `Division result: ${display}.` },
  ];
  return { quotient, fractionalBits: fractionalString, remainder: signedRemainder, steps, overflow, trace: { events, narration } };
}
