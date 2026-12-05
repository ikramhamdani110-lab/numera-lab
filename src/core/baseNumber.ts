/**
 * Base conversion engine — exact arithmetic for bases 2, 8, 10, 16.
 * Uses native BigInt, so all conversions and studio arithmetic are exact
 * with no floating-point precision loss, whatever the operand size.
 */

export const DIGITS = '0123456789ABCDEF';
export type Base = 2 | 8 | 10 | 16;
export const MAX_INPUT_CHARS = 40;

export function digitValue(ch: string): number {
  const v = DIGITS.indexOf(ch.toUpperCase());
  if (v < 0) throw new Error(`Invalid digit '${ch}'.`);
  return v;
}

export interface BigNumber {
  readonly negative: boolean;
  readonly magnitude: bigint;
}

/** Parses a signed string in the given base. Throws with a clear message on bad input. */
export function parseToDigits(text: string, base: Base): BigNumber {
  const trimmed = text.trim().toUpperCase().replace(/[\s_]/g, '');
  if (trimmed.length > MAX_INPUT_CHARS) {
    throw new Error(`Input is too long (maximum ${MAX_INPUT_CHARS} digits).`);
  }
  let negative = false;
  let body = trimmed;
  if (body.startsWith('-')) { negative = true; body = body.slice(1); }
  else if (body.startsWith('+')) { body = body.slice(1); }
  if (body.length === 0) throw new Error('Please enter a number.');
  if (body.startsWith('0X') || body.startsWith('0B') || body.startsWith('0O')) body = body.slice(2);

  let value = 0n;
  for (const ch of body) {
    const d = digitValue(ch);
    if (d >= base) throw new Error(`Digit '${ch}' is not valid in base ${base}.`);
    value = value * BigInt(base) + BigInt(d);
  }
  return { negative: negative && value !== 0n, magnitude: value };
}

/** Formats a magnitude in the given base (repeated division). */
export function formatUnsigned(value: bigint, base: Base): string {
  if (value === 0n) return '0';
  const b = BigInt(base);
  let out = '';
  let v = value;
  while (v > 0n) {
    out = DIGITS[Number(v % b)] + out;
    v /= b;
  }
  return out;
}

/** Formats a signed BigNumber in the given base. */
export function formatBigNumber(n: BigNumber, base: Base): string {
  const magnitude = formatUnsigned(n.magnitude, base);
  return (n.negative && magnitude !== '0' ? '-' : '') + magnitude;
}

export function negateBig(a: BigNumber): BigNumber {
  return { negative: a.magnitude !== 0n ? !a.negative : false, magnitude: a.magnitude };
}

export function addBig(a: BigNumber, b: BigNumber): BigNumber {
  if (a.negative === b.negative) {
    return { negative: a.negative, magnitude: a.magnitude + b.magnitude };
  }
  if (a.magnitude >= b.magnitude) return { negative: a.negative, magnitude: a.magnitude - b.magnitude };
  return { negative: b.negative, magnitude: b.magnitude - a.magnitude };
}

export function subtractBig(a: BigNumber, b: BigNumber): BigNumber {
  return addBig(a, negateBig(b));
}

export function mulBig(a: BigNumber, b: BigNumber): BigNumber {
  const magnitude = a.magnitude * b.magnitude;
  return { negative: magnitude !== 0n && a.negative !== b.negative, magnitude };
}

/** Divides magnitude a by magnitude b — throws on division by zero. */
export function divModBig(a: bigint, b: bigint): { quotient: bigint; remainder: bigint } {
  if (b === 0n) throw new Error('Division by zero.');
  return { quotient: a / b, remainder: a % b };
}

/** Converts a magnitude + sign into a fixed-width two's-complement bit pattern (LSB-first). */
export function digitsToBinaryBits(magnitude: bigint, negative: boolean, width: number): boolean[] {
  const bits: boolean[] = [];
  let v = magnitude;
  while (v > 0n) {
    bits.push((v & 1n) === 1n);
    v >>= 1n;
  }
  while (bits.length < width) bits.push(false);
  const trimmed = bits.slice(0, width);
  if (!negative) return trimmed;
  const inverted = trimmed.map((b) => !b);
  let carry = true;
  for (let i = 0; i < width && carry; i++) {
    if (inverted[i]) { inverted[i] = false; }
    else { inverted[i] = true; carry = false; }
  }
  return inverted;
}

/** Unsigned magnitude from a bit pattern. */
export function bitsToUnsigned(bits: boolean[]): bigint {
  let v = 0n;
  for (let i = 0; i < bits.length; i++) {
    if (bits[i]) v |= 1n << BigInt(i);
  }
  return v;
}

/** Signed BigNumber from a fixed-width two's-complement bit pattern. */
export function bitsToSignedNumber(bits: boolean[]): BigNumber {
  const unsigned = bitsToUnsigned(bits);
  if (!bits[bits.length - 1]) return { negative: false, magnitude: unsigned };
  return { negative: true, magnitude: (1n << BigInt(bits.length)) - unsigned };
}

/** Parses a binary string of at most `width` bits into its bit array (LSB-first). */
export function parseBits(binary: string, width: number): boolean[] {
  if (binary.length > width) throw new Error(`Input cannot exceed ${width} bits.`);
  const bits = new Array(width).fill(false);
  for (let i = 0; i < binary.length; i++) {
    const ch = binary[binary.length - 1 - i];
    if (ch !== '0' && ch !== '1') throw new Error('Binary input can contain only 0 and 1.');
    bits[i] = ch === '1';
  }
  return bits;
}
