// The keying rule behind the dose stepper, as a pure function from the value in
// a field to the value that replaces it. No DOM here, so what a key does is one
// statement rather than an event handler.

/** One unit, the amount a dose control moves by. It never moves by more. */
export const DOSE_STEP = 1;

const asDose = (value: string): number => {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Whole doses read whole: 2, never 2.0, and 2.5 keeps its half. */
const doseText = (units: number): string =>
  Number.isInteger(units) ? String(units) : String(Number(units.toFixed(2)));

/**
 * The dose one step away. A dose never goes below zero, so decreasing at zero
 * does nothing: a negative dose is not a thing that can be taken. An empty field
 * counts as zero, so the first increase reads 1.
 *
 * This moves a number the person is choosing. It does not propose one.
 */
export const stepDose = (value: string, steps: number): string => {
  const next = asDose(value) + steps * DOSE_STEP;
  return doseText(next < 0 ? 0 : next);
};
