/**
 * An immutable, fixed-width 16-bit word stored least-significant bit first.
 * Faithful port of calculator-core BitWord.java.
 */
export const WIDTH = 16;

export class BitWord {
  private readonly bits: boolean[];

  private constructor(bits: boolean[]) {
    this.bits = bits.slice();
  }

  static zero(): BitWord {
    return new BitWord(new Array(WIDTH).fill(false));
  }

  /** Parses up to 16 binary digits; an empty string represents zero. */
  static fromBinary(binary: string): BitWord {
    if (binary.length > WIDTH) throw new Error('A binary word cannot exceed 16 bits.');
    const bits = new Array(WIDTH).fill(false);
    for (let i = 0; i < binary.length; i++) {
      const digit = binary[binary.length - 1 - i];
      if (digit === '1') bits[i] = true;
      else if (digit !== '0') throw new Error('Binary input can contain only 0 and 1.');
    }
    return new BitWord(bits);
  }

  static fromLeastSignificantFirst(bits: boolean[]): BitWord {
    if (bits.length !== WIDTH) throw new Error('A bit word must contain exactly 16 bits.');
    return new BitWord(bits);
  }

  bitAt(position: number): boolean {
    if (position < 0 || position >= WIDTH) throw new Error('Bit position must be between 0 and 15.');
    return this.bits[position];
  }

  isZero(): boolean {
    return this.bits.every((b) => !b);
  }

  mostSignificantBit(): boolean {
    return this.bits[WIDTH - 1];
  }

  /** All 16 bits, least-significant first. */
  bitsLsbFirst(): boolean[] {
    return this.bits.slice();
  }

  toUnsigned(): number {
    let v = 0;
    for (let p = 0; p < WIDTH; p++) if (this.bits[p]) v += 2 ** p;
    return v;
  }

  /** Signed two's-complement value. */
  toSigned(): number {
    const u = this.toUnsigned();
    return this.bits[WIDTH - 1] ? u - 2 ** WIDTH : u;
  }

  toFixedWidthBinary(): string {
    let s = '';
    for (let p = WIDTH - 1; p >= 0; p--) s += this.bits[p] ? '1' : '0';
    return s;
  }

  /** Binary with leading zeros trimmed; zero stays "0". */
  toBinaryString(): string {
    let hi = WIDTH - 1;
    while (hi >= 0 && !this.bits[hi]) hi--;
    if (hi < 0) return '0';
    let s = '';
    for (let p = hi; p >= 0; p--) s += this.bits[p] ? '1' : '0';
    return s;
  }

  equals(other: BitWord): boolean {
    return this.toFixedWidthBinary() === other.toFixedWidthBinary();
  }

  toString(): string {
    return this.toFixedWidthBinary();
  }
}

export type Mode = 'SIGNED' | 'UNSIGNED';

/** ALU status flags (port of Flags.java). */
export interface Flags {
  readonly carry: boolean;
  readonly overflow: boolean;
  readonly zero: boolean;
  readonly negative: boolean;
}
