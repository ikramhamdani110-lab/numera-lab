import { describe, it, expect } from 'vitest';
import { BitWord, WIDTH } from '../src/core/bitword.js';
import { add, subtract, flagsFor, subtractWithoutTrace } from '../src/core/rippleCarryAdder.js';
import { multiply } from '../src/core/arrayMultiplier.js';
import { divide } from '../src/core/divider.js';
import { execute } from '../src/core/alu.js';
import {
  parseToDigits, formatBigNumber, formatUnsigned,
  addBig, mulBig, divModBig, digitsToBinaryBits, bitsToSignedNumber,
} from '../src/core/baseNumber.js';
import { fullAdder, halfAdder, gateEvaluate } from '../src/core/gate.js';

const W = (s: string) => BitWord.fromBinary(s);
const u = (w: BitWord) => w.toUnsigned();
const sgn = (w: BitWord) => w.toSigned();

describe('logic gates', () => {
  it('evaluates every primitive correctly', () => {
    expect(gateEvaluate('AND', [true, true])).toBe(true);
    expect(gateEvaluate('AND', [true, false])).toBe(false);
    expect(gateEvaluate('OR', [false, true])).toBe(true);
    expect(gateEvaluate('XOR', [true, true])).toBe(false);
    expect(gateEvaluate('NOT', [false])).toBe(true);
  });
  it('half adder matches the Boolean truth table', () => {
    expect(halfAdder(false, false)).toEqual({ sum: false, carry: false });
    expect(halfAdder(false, true)).toEqual({ sum: true, carry: false });
    expect(halfAdder(true, false)).toEqual({ sum: true, carry: false });
    expect(halfAdder(true, true)).toEqual({ sum: false, carry: true });
  });
  it('full adder truth table', () => {
    for (const a of [false, true]) for (const b of [false, true]) for (const c of [false, true]) {
      const r = fullAdder(a, b, c);
      const total = (a ? 1 : 0) + (b ? 1 : 0) + (c ? 1 : 0);
      expect(r.sum).toBe(total % 2 === 1);
      expect(r.carry).toBe(total >= 2);
    }
  });
});

describe('ripple-carry adder', () => {
  it('adds unsigned values', () => {
    const r = add(W('1010'), W('0110'));
    expect(u(r.word)).toBe(16);
    expect(r.carryOut).toBe(false);
  });
  it('propagates carry and reports carry-out', () => {
    const r = add(W('1111111111111111'), W('1'));
    expect(u(r.word)).toBe(0);
    expect(r.carryOut).toBe(true);
  });
  it('produces one narration entry per full adder', () => {
    const r = add(W('1'), W('1'));
    expect(r.trace.narration.length).toBe(WIDTH + 2); // load + 16 cells + result
  });
  it('intermediate steps agree with the final result', () => {
    const r = add(W('1010'), W('0110'));
    const sumFromCells = r.cells.reduce((acc, c) => acc + (c.sum ? 2 ** c.position : 0), 0)
      + (r.carryOut ? 2 ** WIDTH : 0);
    expect(sumFromCells).toBe(u(r.word));
  });
  it('subtraction is two\u2019s complement A + NOT(B) + 1', () => {
    const r = subtract(W('1000'), W('0011'));
    expect(u(r.word)).toBe(5);
    expect(r.carryOut).toBe(true);
  });
  it('subtractWithoutTrace helper', () => {
    const d = subtractWithoutTrace(W('1010'), W('110'));
    expect(u(d.word)).toBe(4);
    expect(d.noBorrow).toBe(true);
  });
  it('unsigned overflow detection', () => {
    const r = add(W('1111111111111111'), W('1'));
    expect(flagsFor(r, 'UNSIGNED', false).overflow).toBe(true);
  });
  it('signed overflow detection', () => {
    const r = add(W('0111111111111111'), W('1'));
    expect(flagsFor(r, 'SIGNED', false).overflow).toBe(true);
  });
  it('negative signed subtraction', () => {
    const r = subtract(W('100'), W('1000')); // 4 - 8 = -4
    expect(sgn(r.word)).toBe(-4);
  });
});

describe('array multiplier', () => {
  it('multiplies unsigned', () => {
    const r = multiply(W('101'), W('11'), 'UNSIGNED');
    expect(u(r.word)).toBe(15);
  });
  it('multiplies zero', () => {
    const r = multiply(W('0'), W('1011'), 'UNSIGNED');
    expect(r.word.isZero()).toBe(true);
  });
  it('multiplies larger operands with overflow', () => {
    const r = multiply(W('1111111111111111'), W('11'), 'UNSIGNED');
    expect(r.overflow).toBe(true);
    expect(u(r.word)).toBe((65535 * 3) % 65536);
  });
  it('partial products come from AND gates', () => {
    const r = multiply(W('1010'), W('1010'), 'UNSIGNED');
    expect(r.partialRows.length).toBe(16);
    expect(u(r.word)).toBe(100);
  });
  it('signed multiplication handles negatives', () => {
    const r = multiply(W('1111111111111011'), W('11'), 'SIGNED'); // -5 × 3
    expect(sgn(r.word)).toBe(-15);
  });
  it('signed × signed positive', () => {
    const r = multiply(W('1111111111111011'), W('1111111111111101'), 'SIGNED'); // -5 × -3
    expect(sgn(r.word)).toBe(15);
  });
});

describe('divider', () => {
  it('divides evenly', () => {
    const r = divide(W('1010'), W('10'), 'UNSIGNED');
    expect(u(r.quotient)).toBe(5);
    expect(r.remainder.isZero()).toBe(true);
  });
  it('keeps quotient and remainder', () => {
    const r = divide(W('1011'), W('10'), 'UNSIGNED');
    expect(u(r.quotient)).toBe(5);
    expect(u(r.remainder)).toBe(1);
  });
  it('rejects division by zero', () => {
    expect(() => divide(W('1'), W('0'), 'UNSIGNED')).toThrow('Division by zero.');
  });
  it('signed division', () => {
    const r = divide(W('1111111111110110'), W('10'), 'SIGNED'); // -10 / 2
    expect(sgn(r.quotient)).toBe(-5);
  });
  it('step records stay consistent with the quotient', () => {
    const r = divide(W('11011'), W('101'), 'UNSIGNED'); // 27 / 5
    const q = r.steps.reduce((acc, s) => acc + (s.quotientBit ? 2 ** s.position : 0), 0);
    expect(q).toBe(u(r.quotient));
  });
});

describe('ALU', () => {
  it('executes all operations', () => {
    expect(u(execute(W('1010'), W('110'), '+', 'UNSIGNED').word)).toBe(16);
    expect(u(execute(W('1010'), W('110'), '-', 'UNSIGNED').word)).toBe(4);
    expect(u(execute(W('1010'), W('110'), '*', 'UNSIGNED').word)).toBe(60);
    expect(u(execute(W('1010'), W('110'), '/', 'UNSIGNED').word)).toBe(1); // floor(10 / 6)
    expect(u(execute(W('1010'), W('110'), '%', 'UNSIGNED').word)).toBe(4); // remainder
  });
  it('rejects unsupported operators', () => {
    expect(() => execute(W('1'), W('1'), '^' as '+', 'UNSIGNED')).toThrow(/supported/);
  });
});

describe('base conversion', () => {
  it('binary to decimal and back', () => {
    expect(formatUnsigned(parseToDigits('1101011', 2).magnitude, 10)).toBe('107');
    expect(formatUnsigned(parseToDigits('107', 10).magnitude, 2)).toBe('1101011');
  });
  it('hex to octal round trip', () => {
    expect(formatUnsigned(parseToDigits('AFC', 16).magnitude, 8)).toBe('5374');
    expect(formatUnsigned(parseToDigits('5374', 8).magnitude, 16)).toBe('AFC');
  });
  it('big-integer addition', () => {
    const a = parseToDigits('99999999999999999999', 10);
    const b = parseToDigits('1', 10);
    expect(formatBigNumber(addBig(a, b), 10)).toBe('100000000000000000000');
  });
  it('big-integer multiplication', () => {
    const a = parseToDigits('123456789', 10);
    const b = parseToDigits('987654321', 10);
    expect(formatBigNumber(mulBig(a, b), 10)).toBe('121932631112635269');
  });
  it('big-integer division with remainder', () => {
    const { quotient, remainder } = divModBig(1000003n, 7n);
    expect(formatUnsigned(quotient, 10)).toBe('142857');
    expect(formatUnsigned(remainder, 10)).toBe('4');
  });
  it('negative parsing and formatting', () => {
    const parsed = parseToDigits('-42', 10);
    expect(parsed.negative).toBe(true);
    expect(formatBigNumber(parsed, 10)).toBe('-42');
    expect(formatBigNumber(parsed, 16)).toBe('-2A');
  });
  it('octal example from the spec: 110101011₂ = 653₈', () => {
    expect(formatUnsigned(parseToDigits('110101011', 2).magnitude, 8)).toBe('653');
  });
  it('hex example from the spec: 101011111100₂ = AFC₁₆', () => {
    expect(formatUnsigned(parseToDigits('101011111100', 2).magnitude, 16)).toBe('AFC');
  });
  it('rejects invalid digits for the base', () => {
    expect(() => parseToDigits('129', 8)).toThrow(/not valid in base 8/);
    expect(() => parseToDigits('2', 2)).toThrow(/not valid in base 2/);
    expect(() => parseToDigits('GG', 16)).toThrow(/Invalid digit/);
    expect(() => parseToDigits('', 10)).toThrow(/enter a number/);
  });
  it('rejects division by zero', () => {
    expect(() => divModBig(1n, 0n)).toThrow('Division by zero.');
  });
  it('two\u2019s complement bit patterns', () => {
    const neg = digitsToBinaryBits(1n, true, 16);
    expect(formatBigNumber(bitsToSignedNumber(neg), 10)).toBe('-1');
    const negFive = digitsToBinaryBits(5n, true, 16);
    expect(formatBigNumber(bitsToSignedNumber(negFive), 10)).toBe('-5');
    const pos = digitsToBinaryBits(42n, false, 16);
    expect(bitsToSignedNumber(pos).magnitude).toBe(42n);
  });
});
