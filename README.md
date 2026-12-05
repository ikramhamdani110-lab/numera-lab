# NUMERA LAB

**Explore the Logic Behind Numbers.**

A fully browser-based, English-language interactive arithmetic laboratory covering four
number systems — Binary, Decimal, Octal and Hexadecimal — each with its own distinctive
visualization, plus a cross-base Conversion Studio.

The binary module is a faithful TypeScript port of the gate-level arithmetic core of
[Rayane-cs/Binary-Calculator-With-Maven](https://github.com/Rayane-cs/Binary-Calculator-With-Maven):
every binary result is produced by real Boolean gates (AND, OR, XOR, NOT), half adders,
full adders and a restoring shift-and-subtract divider — never by ordinary JavaScript arithmetic.

## Live features

| Module | Identity | Signature visualization |
|---|---|---|
| **Binary** | Inside the computer | Ripple-carry circuit of 16 full adders, 16 × 16 AND-matrix multiplier, restoring divider, ALU flags, two's-complement subtraction |
| **Decimal** | Human arithmetic made visible | Rotating digit wheels (0–9) with animated carry ratchets and borrowing, multiplication grid, long division, place-value decomposition |
| **Octal** | The power of grouping | Base-8 column machine + interactive 3-bit grouping tiles (click a group ↔ its octal digit) |
| **Hexadecimal** | The language of memory | Base-16 column machine + Nibble Transformation Machine (4 bits ↔ digit), Memory Explorer grid, RGB Color Laboratory |
| **Convert** | All systems together | Conversion Studio: enter any base, see all four; click bits to highlight octal groups and hex nibbles |

Shared across all modules:

- **Calculation Time Machine** — Previous / Next / Auto Play / Pause / Reset with progress
- **Predict Before Execution** — forecast the next carry, borrow or quotient digit before it is revealed
- **Mistake Detector** — identify the false statement in each module's final quiz
- Copy result, clear inputs, input validation with clear English error messages,
  light/dark themes, per-module accent colors, keyboard-accessible controls with
  English accessibility labels

## Architecture

```
src/
  core/                    # arithmetic engine — UI-independent
    bitword.ts             # fixed-width 16-bit word (port of BitWord.java)
    gate.ts                # AND/OR/XOR/NOT + traced half/full adders (port of Gate/FullAdder.java)
    rippleCarryAdder.ts    # 16 chained full adders; subtraction = A + NOT(B) + 1
    arrayMultiplier.ts     # 16 × 16 AND matrix + shifted ripple-adder rows (port of ArrayMultiplier.java)
    divider.ts             # restoring shift-and-subtract division, 2 fractional bits (port of Divider.java)
    alu.ts                 # operation dispatch + carry/overflow/zero/negative flags
    baseNumber.ts          # BigInt-based base conversion & exact studio arithmetic
  ui/
    playback.ts            # Calculation Time Machine (step player)
    shared.ts              # DOM helpers, quiz builder (predict + mistake detector)
    binary.ts  decimal.ts  octal.ts  hex.ts  studio.ts
  main.ts  styles.css      # design system: dark navy, per-module accents, light/dark themes
tests/core.test.ts         # engine tests: every operation, steps, overflow, division by zero
```

**Semantics** (inherited from the Java original):

- 16-bit fixed width, signed (two's complement) and unsigned modes
- Subtraction through NOT gates plus carry-in 1; signed overflow = `carryIntoMSB ⊕ carryOut`
- Multiplication keeps the 32-bit product and reports overflow when the result exceeds 16 bits
- Division returns quotient **and** remainder, plus two fractional bits; division by zero
  is an explicit error, never silent truncation
- Studio arithmetic is exact BigInt — no floating-point anywhere

## Run locally

```bash
npm install
npm run dev        # development server
npm test           # engine test suite (Vitest)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
```

No backend and no environment variables. Runtime dependencies: none
(Vite, TypeScript and Vitest are dev tooling only).

## Testing

`npm test` covers:

- Logic gate truth tables (half adder, full adder, every primitive)
- Ripple-carry addition, carry propagation, two's-complement subtraction
- Consistency between displayed intermediate steps and the final result
- Signed and unsigned overflow detection
- Multiplication (unsigned, signed negatives, zero, overflow)
- Division (even, remainder, division by zero, signed, step consistency)
- ALU dispatch for all operations
- Base conversion round trips (binary ↔ decimal ↔ octal ↔ hex), BigInt add/mul/div,
  invalid digits, negative values, two's-complement patterns
- The reference examples: `110101011₂ = 653₈` and `101011111100₂ = AFC₁₆`

Browser-level integration was verified end-to-end (21/21 checks, zero console errors):
all four operations in every module, signed mode, time-machine playback and quizzes,
grouping machines, memory explorer, RGB lab, studio conversion, overflow flags,
division by zero, and a mobile-viewport layout check.

## Deployment

The build output is fully static (`dist/`). Any static host works.

### Vercel

1. Push this repository to GitHub.
2. On [vercel.com](https://vercel.com) → *Add New Project* → import the repository.
3. Framework preset: **Vite**. Build command `npm run build`, output directory `dist`.
4. Deploy — done.

### GitHub Pages

```bash
npm run build
# publish dist/ to the gh-pages branch, e.g. with npx gh-pages -d dist
```

`vite.config.ts` uses a relative `base: './'` so the site works under any path
(subdirectory hosting included).

## Credits

Arithmetic algorithms ported from
[Rayane-cs/Binary-Calculator-With-Maven](https://github.com/Rayane-cs/Binary-Calculator-With-Maven)
(the original Java/Maven academic project): the gate network, ripple-carry adder,
two's-complement subtraction, array multiplier and restoring divider semantics are preserved.
