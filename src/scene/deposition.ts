type SubstanceAmount = { substanceId: string; amountMol: number; phase?: string };
type Reaction = { vesselId: string; products: readonly SubstanceAmount[] };

/** Determine visibility from the actual produced mass. A copper starting sample
 * in acid has no plated layer. A retained iron surface can carry the deposit
 * into the following operation without replaying nucleation. */
export function copperAmount(vesselId: string, contents: readonly SubstanceAmount[], reactions: readonly Reaction[]) {
  const solid = (a: SubstanceAmount) => a.phase === 'solid' && a.amountMol > 1e-9;
  const copper = (a: SubstanceAmount) => a.substanceId === 'copper' && solid(a);
  const produced = reactions.filter(r => r.vesselId === vesselId).reduce((total, r) => total +
    r.products.filter(copper).reduce((sum, c) => sum + c.amountMol, 0), 0);
  const retained = contents.some(c => solid(c) && c.substanceId === 'iron')
    ? contents.filter(copper).reduce((sum, c) => sum + c.amountMol, 0) : 0;
  return { produced, retained };
}

export function coatingScale(age: number, amountMol: number, seed: number) {
  if (amountMol <= 1e-9 || age <= 0) return 0;
  const u = Math.min(1, Math.max(0, (age - .06 - seed * .64) / 1.43));
  return Math.sqrt(Math.min(1, amountMol / .002)) * u * u * (3 - 2*u);
}
