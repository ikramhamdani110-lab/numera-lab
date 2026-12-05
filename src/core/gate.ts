/**
 * Primitive Boolean logic gates — faithful port of calculator-core Gate.java,
 * HalfAdder.java and FullAdder.java. Every evaluation is a real Boolean
 * operation; no arithmetic shortcuts are ever used.
 */
export type GateType = 'AND' | 'OR' | 'XOR' | 'NOT' | 'INPUT';

export function gateEvaluate(type: Exclude<GateType, 'INPUT'>, inputs: boolean[]): boolean {
  switch (type) {
    case 'AND': return inputs[0] && inputs[1];
    case 'OR': return inputs[0] || inputs[1];
    case 'XOR': return inputs[0] !== inputs[1];
    case 'NOT': return !inputs[0];
  }
}

/** One deterministic signal event produced by a gate or input wire (port of TraceEvent.java). */
export interface TraceEvent {
  readonly id: string;
  readonly gateType: GateType;
  readonly inputWireIds: readonly string[];
  readonly outputWireId: string;
  readonly value: boolean;
  readonly tick: number;
}

export function traceEvent(
  id: string, gateType: GateType, inputWireIds: string[],
  outputWireId: string, value: boolean, tick: number,
): TraceEvent {
  if (tick < 0) throw new Error('A trace tick cannot be negative.');
  return { id, gateType, inputWireIds: [...inputWireIds], outputWireId, value, tick };
}

/** Evaluate a gate and record its input/output wires. */
export function evaluateAndTrace(
  id: string, gateType: Exclude<GateType, 'INPUT'>, inputWireIds: string[],
  outputWireId: string, tick: number, ...inputs: boolean[]
): TraceEvent {
  return traceEvent(id, gateType, inputWireIds, outputWireId, gateEvaluate(gateType, inputs), tick);
}

/** Half adder: sum = a XOR b, carry = a AND b. */
export function halfAdder(a: boolean, b: boolean): { sum: boolean; carry: boolean } {
  return { sum: a !== b, carry: a && b };
}

/** Full adder built from two half adders and an OR gate (port of FullAdder.java). */
export function fullAdder(a: boolean, b: boolean, carryIn: boolean): { sum: boolean; carry: boolean } {
  const first = halfAdder(a, b);
  const second = halfAdder(first.sum, carryIn);
  return { sum: second.sum, carry: first.carry || second.carry };
}

export interface AdderResult { readonly sum: boolean; readonly carry: boolean }

/** Traced full adder: emits the same gate events as FullAdder.addTraced in Java. */
export function fullAdderTraced(
  a: boolean, b: boolean, carryIn: boolean,
  prefix: string,
  aWireId: string, bWireId: string, carryInWireId: string,
  sumWireId: string, carryOutWireId: string,
  parallelGateTick: number, tick: number,
  events: TraceEvent[],
): AdderResult {
  const propagateWireId = `${prefix}.propagate`;
  const generateWireId = `${prefix}.generate`;
  const carryTermWireId = `${prefix}.carry-term`;

  const first = halfAdder(a, b);
  events.push(evaluateAndTrace(`${prefix}.propagate-xor`, 'XOR', [aWireId, bWireId], propagateWireId, parallelGateTick, a, b));
  events.push(evaluateAndTrace(`${prefix}.generate-and`, 'AND', [aWireId, bWireId], generateWireId, parallelGateTick, a, b));
  const second = halfAdder(first.sum, carryIn);
  events.push(evaluateAndTrace(`${prefix}.sum-xor`, 'XOR', [propagateWireId, carryInWireId], sumWireId, tick, first.sum, carryIn));
  events.push(evaluateAndTrace(`${prefix}.carry-term-and`, 'AND', [propagateWireId, carryInWireId], carryTermWireId, tick, first.sum, carryIn));
  const carry = first.carry || second.carry;
  events.push(evaluateAndTrace(`${prefix}.carry-or`, 'OR', [generateWireId, carryTermWireId], carryOutWireId, tick, first.carry, second.carry));
  return { sum: second.sum, carry };
}
