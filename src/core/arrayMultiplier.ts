/**
 * Array multiplier — faithful port of ArrayMultiplier.java.
 * Multiplies 16-bit operands with an AND matrix and shifted ripple-adder rows.
 * Signed mode converts to magnitude with NOT + increment, XORs the sign bits,
 * then negates the 32-bit product — exactly as in the Java implementation.
 */
import { BitWord, WIDTH, type Mode } from './bitword.js';
import { halfAdder, fullAdderTraced, evaluateAndTrace, type TraceEvent } from './gate.js';
import type { NarrationEntry, Trace } from './rippleCarryAdder.js';

export const PRODUCT_WIDTH = 32;

export interface MultiplyResult {
  readonly word: BitWord;          // low 16 bits
  readonly fullProduct: boolean[]; // 32 bits, LSB-first
  readonly carryOut: boolean;
  readonly overflow: boolean;
  readonly trace: Trace;
  readonly partialRows: boolean[][]; // 16 rows × 32 positions, LSB-first
}

function inputEvents(a: BitWord, b: BitWord): TraceEvent[] {
  const events: TraceEvent[] = [];
  for (let p = 0; p < WIDTH; p++) {
    events.push({ id: `input.a[${p}]`, gateType: 'INPUT', inputWireIds: [], outputWireId: `a[${p}]`, value: a.bitAt(p), tick: 0 });
    events.push({ id: `input.b[${p}]`, gateType: 'INPUT', inputWireIds: [], outputWireId: `b[${p}]`, value: b.bitAt(p), tick: 0 });
  }
  events.push({ id: 'constant.zero', gateType: 'INPUT', inputWireIds: [], outputWireId: 'zero', value: false, tick: 0 });
  return events;
}

function magnitude(operand: BitWord, name: string, events: TraceEvent[]): { word: BitWord; wirePrefix: string } {
  const invertedBits = new Array(WIDTH).fill(false);
  for (let p = 0; p < WIDTH; p++) {
    const inversion = evaluateAndTrace(
      `magnitude-${name}.not[${p}]`, 'NOT', [`${name}[${p}]`], `not-${name}[${p}]`, 1, operand.bitAt(p));
    invertedBits[p] = inversion.value;
    events.push(inversion);
  }
  const magnitudeBits = new Array(WIDTH).fill(false);
  let carry = true;
  for (let p = 0; p < WIDTH; p++) {
    const carryInWireId = p === 0 ? `${name}[15]` : `magnitude-${name}.carry[${p}]`;
    const cell = halfAdder(invertedBits[p], carry);
    events.push(evaluateAndTrace(
      `magnitude-${name}.increment[${p}]`, 'AND', [`not-${name}[${p}]`, carryInWireId],
      `magnitude-${name}[${p}]`, p + 2, invertedBits[p], carry));
    magnitudeBits[p] = cell.sum;
    carry = cell.carry;
  }
  return { word: BitWord.fromLeastSignificantFirst(magnitudeBits), wirePrefix: `magnitude-${name}` };
}

function partialProducts(
  a: { word: BitWord; wirePrefix: string },
  b: { word: BitWord; wirePrefix: string },
  tick: number, events: TraceEvent[],
): boolean[][] {
  const rows: boolean[][] = [];
  for (let row = 0; row < WIDTH; row++) {
    const r = new Array(PRODUCT_WIDTH).fill(false);
    for (let column = 0; column < WIDTH; column++) {
      const position = row + column;
      const partial = evaluateAndTrace(
        `partial-product[${row}][${column}]`, 'AND',
        [`${a.wirePrefix}[${column}]`, `${b.wirePrefix}[${row}]`],
        `partial[${row}][${position}]`, tick,
        a.word.bitAt(column), b.word.bitAt(row));
      events.push(partial);
      r[position] = partial.value;
    }
    rows.push(r);
  }
  return rows;
}

function negateProduct(
  magnitudeBits: boolean[], magnitudeWires: string[], startTick: number,
  events: TraceEvent[], narration: NarrationEntry[],
): boolean[] {
  const invertedBits = new Array(PRODUCT_WIDTH).fill(false);
  for (let p = 0; p < PRODUCT_WIDTH; p++) {
    const inversion = evaluateAndTrace(
      `negative-product.not[${p}]`, 'NOT', [magnitudeWires[p]], `not-product[${p}]`, startTick + 1, magnitudeBits[p]);
    invertedBits[p] = inversion.value;
    events.push(inversion);
  }
  narration.push({ tick: startTick + 1, phase: 'INVERT', text: 'Inverted the 32-bit magnitude product.' });

  const product = new Array(PRODUCT_WIDTH).fill(false);
  let carry = true;
  for (let p = 0; p < PRODUCT_WIDTH; p++) {
    const carryInWireId = p === 0 ? 'product-sign' : `negative-product.carry[${p}]`;
    const cell = halfAdder(invertedBits[p], carry);
    events.push(evaluateAndTrace(
      `negative-product.increment[${p}]`, 'AND', [`not-product[${p}]`, carryInWireId],
      `signed-product[${p}]`, startTick + p + 2, invertedBits[p], carry));
    product[p] = cell.sum;
    carry = cell.carry;
  }
  narration.push({ tick: startTick + 2, phase: 'ADD', text: 'Added 1 through a half-adder carry chain.' });
  return product;
}

function overflows(product: boolean[], mode: Mode): boolean {
  const expectedHighBit = mode === 'SIGNED' && product[WIDTH - 1];
  for (let p = WIDTH; p < PRODUCT_WIDTH; p++) {
    if (product[p] !== expectedHighBit) return true;
  }
  return false;
}

export function multiply(a: BitWord, b: BitWord, mode: Mode): MultiplyResult {
  const events = inputEvents(a, b);
  const narration: NarrationEntry[] = [{
    tick: 0, phase: 'LOAD',
    text: `Loaded A = ${a.toFixedWidthBinary()} and B = ${b.toFixedWidthBinary()}.`,
  }];

  const signed = mode === 'SIGNED';
  const negativeA = signed && a.mostSignificantBit();
  const negativeB = signed && b.mostSignificantBit();
  let negativeProduct = false;
  if (signed) {
    const sign = evaluateAndTrace('product-sign.xor', 'XOR', ['a[15]', 'b[15]'], 'product-sign', 1, a.mostSignificantBit(), b.mostSignificantBit());
    events.push(sign);
    negativeProduct = sign.value;
  }

  const magnitudeA = negativeA ? magnitude(a, 'a', events) : { word: a, wirePrefix: 'a' };
  const magnitudeB = negativeB ? magnitude(b, 'b', events) : { word: b, wirePrefix: 'b' };
  if (negativeA || negativeB) {
    narration.push({ tick: 1, phase: 'INVERT', text: 'Inverted each negative operand with NOT gates.' });
    if (negativeA) narration.push({ tick: 2, phase: 'ADD', text: 'Added 1 to inverted A through a half-adder carry chain.' });
    if (negativeB) narration.push({ tick: 2, phase: 'ADD', text: 'Added 1 to inverted B through a half-adder carry chain.' });
  }

  const partialProductsTick = negativeA || negativeB ? WIDTH + 2 : 1;
  const partialRows = partialProducts(magnitudeA, magnitudeB, partialProductsTick, events);
  narration.push({
    tick: partialProductsTick, phase: 'ADD',
    text: 'Evaluated the 16 × 16 AND matrix to form all partial products.',
  });

  let productBits = partialRows[0].slice();
  let productWires: string[] = [];
  for (let p = 0; p < PRODUCT_WIDTH; p++) productWires[p] = p < WIDTH ? `partial[0][${p}]` : 'zero';

  let rowStartTick = partialProductsTick;
  for (let row = 1; row < WIDTH; row++) {
    narration.push({
      tick: rowStartTick, phase: 'ADD',
      text: `Added shifted partial-product row ${row} to the running product.`,
    });
    const rowSum = productBits.slice();
    let carry = false;
    for (let position = row; position < PRODUCT_WIDTH; position++) {
      const left = productBits[position];
      const right = partialRows[row][position];
      const carryInWireId = position === row ? 'zero' : `sum-row[${row}].carry[${position}]`;
      const sumWireId = `product[${row}][${position}]`;
      const carryOutWireId = `sum-row[${row}].carry[${position + 1}]`;
      const cell = fullAdderTraced(
        left, right, carry,
        `sum-row[${row}].fa[${position}]`,
        productWires[position], `partial[${row}][${position}]`, carryInWireId,
        sumWireId, carryOutWireId,
        rowStartTick + 1, rowStartTick + position - row + 1, events);
      rowSum[position] = cell.sum;
      productWires[position] = sumWireId;
      carry = cell.carry;
    }
    productBits = rowSum;
    rowStartTick += PRODUCT_WIDTH - row;
  }

  let productReadyTick = rowStartTick;
  if (negativeProduct) {
    productBits = negateProduct(productBits, productWires, productReadyTick, events, narration);
    productWires = productWires.map((_, p) => `signed-product[${p}]`);
    productReadyTick += PRODUCT_WIDTH + 1;
  }

  const overflow = overflows(productBits, mode);
  const carryOut = productBits[WIDTH];
  const word = BitWord.fromLeastSignificantFirst(productBits.slice(0, WIDTH));
  narration.push({
    tick: productReadyTick, phase: 'RESULT',
    text: `Low 16-bit result: ${word.toFixedWidthBinary()}, overflow ${overflow ? '1' : '0'}.`,
  });
  return { word, fullProduct: productBits, carryOut, overflow, trace: { events, narration }, partialRows };
}
