import { describe, expect, it } from 'vitest';
import {
  EXPECTED_AFTER_LABEL,
  expectedAfterView,
  NO_DOSE_REASON,
  NO_READING_REASON,
} from '../../../src/domain/expected-after';
import { at, foodDraft, instance, mealDraft, portion, runtimeShortDate } from './fixtures';

const reason = (message: string) => ({ kind: 'reason', message });

describe('expectedAfterView: the reasons there is no number', () => {
  it('asks for the before reading first', () => {
    const history = [instance('2026-09-10', '19:00')];
    expect(expectedAfterView(mealDraft({ glucoseBefore: '' }), history)).toEqual(
      reason(NO_READING_REASON),
    );
    expect(expectedAfterView(mealDraft({ glucoseBefore: '   ' }), history)).toEqual(
      reason('Type your reading before eating to see an estimate.'),
    );
    expect(expectedAfterView(mealDraft({ glucoseBefore: 'abc' }), history)).toEqual(
      reason(NO_READING_REASON),
    );
  });

  it('then asks for the dose', () => {
    const history = [instance('2026-09-10', '19:00')];
    expect(expectedAfterView(mealDraft({ insulinUnits: '' }), history)).toEqual(
      reason(NO_DOSE_REASON),
    );
    expect(NO_DOSE_REASON).toBe('Enter the dose to see an estimate.');
  });

  it('says when no meal in this slot has these foods', () => {
    expect(expectedAfterView(mealDraft(), [])).toEqual(
      reason('No dinner on record with these foods.'),
    );
    const lunch = instance('2026-09-10', '12:00', { slot: 'lunch' });
    expect(expectedAfterView(mealDraft(), [lunch])).toEqual(
      reason('No dinner on record with these foods.'),
    );
    const otherFoods = instance('2026-09-10', '19:00', { foods: [portion('Soup', 300, 'ml')] });
    expect(expectedAfterView(mealDraft(), [otherFoods])).toEqual(
      reason('No dinner on record with these foods.'),
    );
  });

  it("does not count the draft's own row as an occasion", () => {
    const own = instance('2026-09-10', '19:00', { id: 'own' });
    expect(expectedAfterView(mealDraft({ mealId: 'own' }), [own])).toEqual(
      reason('No dinner on record with these foods.'),
    );
  });

  it('skips an occasion with a reading missing, as though it did not match', () => {
    const unmeasured = instance('2026-09-10', '19:00', { glucoseAfter: null });
    const noStart = instance('2026-09-09', '19:00', { glucoseBefore: null });
    expect(expectedAfterView(mealDraft(), [unmeasured, noStart])).toEqual(
      reason('No dinner on record with these foods.'),
    );
  });

  it('names the most recent occasion when none was at this dose', () => {
    const history = [
      instance('2026-09-01', '19:00', { insulinUnits: 5, glucoseBefore: 100, glucoseAfter: 150 }),
      instance('2026-09-10', '19:00', { insulinUnits: 6, glucoseBefore: 110, glucoseAfter: 142 }),
    ];
    expect(expectedAfterView(mealDraft({ insulinUnits: '7' }), history)).toEqual(
      reason('No dinner at 7 u. Most recent was 6 u (+32).'),
    );
  });

  it('says so when the most recent occasion recorded no dose', () => {
    const history = [instance('2026-09-10', '19:00', { insulinUnits: null })];
    expect(expectedAfterView(mealDraft({ insulinUnits: '7' }), history)).toEqual(
      reason('No dinner at 7 u. Most recent had no dose recorded (+32).'),
    );
  });
});

describe('expectedAfterView: the estimate', () => {
  it('adds the change of the one matching occasion to the before reading', () => {
    const basis = instance('2026-09-10', '19:00', {
      insulinUnits: 6,
      glucoseBefore: 110,
      glucoseAfter: 142,
    });
    expect(
      expectedAfterView(mealDraft({ glucoseBefore: '120', insulinUnits: '6' }), [basis]),
    ).toEqual({
      kind: 'estimate',
      reading: '152',
      band: 'rose',
      source: `Last dinner like this, ${runtimeShortDate(at('2026-09-10'))} · 6 u · 110 → 142 · +32`,
    });
  });

  it('uses the most recent occasion at this dose, and never an average', () => {
    const history = [
      instance('2026-09-01', '19:00', { glucoseBefore: 100, glucoseAfter: 150 }),
      instance('2026-09-10', '19:00', { glucoseBefore: 110, glucoseAfter: 142 }),
    ];
    expect(expectedAfterView(mealDraft(), history)).toMatchObject({ reading: '152', band: 'rose' });
  });

  it('reaches past a more recent occasion at another dose', () => {
    const history = [
      instance('2026-09-01', '19:00', { insulinUnits: 6, glucoseBefore: 100, glucoseAfter: 150 }),
      instance('2026-09-10', '19:00', { insulinUnits: 5, glucoseBefore: 110, glucoseAfter: 142 }),
    ];
    expect(expectedAfterView(mealDraft({ insulinUnits: '6' }), history)).toMatchObject({
      reading: '170',
      band: 'rose',
    });
  });

  it('takes the band from the change, never from the estimated reading', () => {
    const fall = instance('2026-09-10', '19:00', { glucoseBefore: 200, glucoseAfter: 150 });
    expect(expectedAfterView(mealDraft({ glucoseBefore: '260' }), [fall])).toMatchObject({
      reading: '210',
      band: 'dropped',
    });
  });

  it('compares doses as numbers and reads a typed decimal reading as whole mg/dL', () => {
    const basis = instance('2026-09-10', '19:00');
    expect(
      expectedAfterView(mealDraft({ glucoseBefore: '120.6', insulinUnits: '6.00' }), [basis]),
    ).toMatchObject({ reading: '153' });
  });

  it('matches a dose of zero as a dose, and writes it in the source line', () => {
    const basis = instance('2026-09-10', '19:00', { insulinUnits: 0 });
    const view = expectedAfterView(mealDraft({ insulinUnits: '0' }), [basis]);
    expect(view).toMatchObject({ kind: 'estimate' });
    expect(view.kind === 'estimate' && view.source).toBe(
      `Last dinner like this, ${runtimeShortDate(at('2026-09-10'))} · 0 u · 110 → 142 · +32`,
    );
  });
});

describe("expectedAfterView: the draft's foods as identity sees them", () => {
  const basis = instance('2026-09-10', '19:00', {
    foods: [portion('Chicken rice', 250, 'g'), portion('Tea')],
  });

  it('ignores a food with no name yet, and counts a food with no type', () => {
    const draft = mealDraft({
      foods: [
        foodDraft({ foodType: null }),
        foodDraft({ name: 'Tea', amount: '', foodType: null }),
        foodDraft({ name: '  ', amount: '5' }),
      ],
    });
    expect(expectedAfterView(draft, [basis])).toMatchObject({ kind: 'estimate', reading: '152' });
  });

  it('gives a food with no amount no unit, whatever unit the field shows', () => {
    const draft = mealDraft({
      foods: [foodDraft(), foodDraft({ name: 'Tea', amount: '', unit: 'cup' })],
    });
    expect(expectedAfterView(draft, [basis])).toMatchObject({ kind: 'estimate' });
  });

  it('stops matching when an amount differs', () => {
    const draft = mealDraft({
      foods: [foodDraft({ amount: '200' }), foodDraft({ name: 'Tea', amount: '' })],
    });
    expect(expectedAfterView(draft, [basis])).toEqual(
      reason('No dinner on record with these foods.'),
    );
  });
});

describe('the panel', () => {
  it('is named for what it reports', () => {
    expect(EXPECTED_AFTER_LABEL).toBe('Expected after');
  });
});
