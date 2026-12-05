/**
 * ALU — faithful port of Alu.java. Executes supported 16-bit operations
 * using the gate network only. Supports SIGNED/UNSIGNED modes and reports
 * carry, overflow, zero and negative flags.
 */
import { BitWord, type Mode, type Flags } from './bitword.js';
import { add, subtract, flagsFor, type AdderResult, type Trace } from './rippleCarryAdder.js';
import { multiply, type MultiplyResult } from './arrayMultiplier.js';
import { divide, type DivideResult } from './divider.js';

export type Operator = '+' | '-' | '*' | '/' | '%';

export interface AluResult {
  readonly word: BitWord;
  readonly carryOut: boolean;
  readonly flags: Flags;
  readonly trace: Trace;
  readonly kind: 'add' | 'sub' | 'mul' | 'div' | 'mod';
  readonly adder?: AdderResult;
  readonly multiplier?: MultiplyResult;
  readonly divider?: DivideResult;
}

export function execute(a: BitWord, b: BitWord, operator: Operator, mode: Mode): AluResult {
  if (operator === '*') {
    const product = multiply(a, b, mode);
    const flags: Flags = {
      carry: product.carryOut,
      overflow: product.overflow,
      zero: product.word.isZero(),
      negative: product.word.mostSignificantBit(),
    };
    return { word: product.word, carryOut: product.carryOut, flags, trace: product.trace, kind: 'mul', multiplier: product };
  }
  if (operator === '/' || operator === '%') {
    const division = divide(a, b, mode);
    const modulo = operator === '%';
    const word = modulo ? division.remainder : division.quotient;
    const flags: Flags = {
      carry: false,
      overflow: !modulo && division.overflow,
      zero: word.isZero(),
      negative: word.mostSignificantBit(),
    };
    return { word, carryOut: false, flags, trace: division.trace, kind: modulo ? 'mod' : 'div', divider: division };
  }
  if (operator !== '+' && operator !== '-') {
    throw new Error('Only addition (+), subtraction (-), multiplication (*), division (/), and modulo (%) are supported.');
  }
  const subtraction = operator === '-';
  const result = subtraction ? subtract(a, b) : add(a, b, false);
  return {
    word: result.word,
    carryOut: result.carryOut,
    flags: flagsFor(result, mode, subtraction),
    trace: result.trace,
    kind: subtraction ? 'sub' : 'add',
    adder: result,
  };
}
