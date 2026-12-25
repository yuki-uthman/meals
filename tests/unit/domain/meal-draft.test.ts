import { describe, expect, it } from 'vitest';
import {
  emptyFoodDraft,
  foodDraftFrom,
  mealDraftFrom,
  mealDraftRefusal,
  mealRecording,
  newMealDraft,
  NO_FOOD_NAME_REFUSAL,
  NO_TIME_REFUSAL,
  recordedFoods,
  repeatMealDraft,
  repeatSourceText,
  withFood,
  withFoodAt,
  withoutFood,
} from '../../../src/domain/meal-draft';
import { at, foodDraft, meal, mealDraft, portion, runtimeShortDate } from './fixtures';

describe('opening a draft', () => {
  it('opens a new meal on the current clock time with nothing else filled in', () => {
    expect(newMealDraft('2026-09-20', 'dinner', at('2026-09-20', '19:07'))).toEqual({
      mealId: null,
      copiedFrom: null,
      date: '2026-09-20',
      slot: 'dinner',
      time: '19:07',
      glucoseBefore: '',
      glucoseAfter: '',
      insulinUnits: '',
      exerciseContext: 'none',
      note: '',
      foods: [],
    });
  });

  it('opens a new food on grams with no type chosen', () => {
    expect(emptyFoodDraft).toEqual({ name: '', foodType: null, amount: '', unit: 'g' });
  });

  it('reopens a recorded meal as text, keeping its id', () => {
    const recorded = meal('dinner', at('2026-09-10', '19:05'), {
      id: 'd1',
      glucoseBefore: 110,
      glucoseAfter: null,
      insulinUnits: 2.5,
      exerciseContext: 'after',
      note: null,
      foods: [portion('Chicken rice', 250, 'g', 'mixed dish'), portion('Tea', null, null, 'drink')],
    });
    expect(mealDraftFrom(recorded, '2026-09-10')).toEqual({
      mealId: 'd1',
      copiedFrom: null,
      date: '2026-09-10',
      slot: 'dinner',
      time: '19:05',
      glucoseBefore: '110',
      glucoseAfter: '',
      insulinUnits: '2.5',
      exerciseContext: 'after',
      note: '',
      foods: [
        { name: 'Chicken rice', foodType: 'mixed dish', amount: '250', unit: 'g' },
        { name: 'Tea', foodType: 'drink', amount: '', unit: 'g' },
      ],
    });
  });

  it('takes the date it is given, not the date of the timestamp', () => {
    const recorded = meal('dinner', at('2026-09-10', '19:05'));
    expect(mealDraftFrom(recorded, '2026-09-12').date).toBe('2026-09-12');
  });

  it('writes a recorded amount whole, and falls back to grams for a unit it does not know', () => {
    expect(foodDraftFrom(portion('Oats', 60, 'g'))).toMatchObject({ amount: '60', unit: 'g' });
    expect(foodDraftFrom(portion('Oil', 1.5, 'tbsp'))).toMatchObject({
      amount: '1.5',
      unit: 'tbsp',
    });
    expect(foodDraftFrom(portion('Oats', 60.004, 'g'))).toMatchObject({ amount: '60' });
    expect(foodDraftFrom(portion('Rice', 1, 'bowl'))).toMatchObject({ amount: '1', unit: 'g' });
    expect(foodDraftFrom(portion('Egg', 2, null))).toMatchObject({ amount: '2', unit: 'g' });
  });
});

describe('repeating a meal', () => {
  const source = meal('dinner', at('2026-09-10', '19:05'), {
    id: 'd1',
    glucoseBefore: 110,
    glucoseAfter: 142,
    insulinUnits: 6,
    exerciseContext: 'after',
    note: 'Walked after',
    foods: [portion('Chicken rice', 250, 'g', 'mixed dish')],
  });

  it('copies the foods and the slot, and nothing that was measured or chosen', () => {
    expect(repeatMealDraft(source, '2026-09-20', at('2026-09-20', '18:40'))).toEqual({
      mealId: null,
      copiedFrom: { slot: 'dinner', eatenAt: at('2026-09-10', '19:05') },
      date: '2026-09-20',
      slot: 'dinner',
      time: '18:40',
      glucoseBefore: '',
      glucoseAfter: '',
      insulinUnits: '',
      exerciseContext: 'none',
      note: '',
      foods: [{ name: 'Chicken rice', foodType: 'mixed dish', amount: '250', unit: 'g' }],
    });
  });

  it("names the meal it is a repeat of, in the runtime's own date", () => {
    expect(repeatSourceText({ slot: 'dinner', eatenAt: at('2026-09-10', '19:05') })).toBe(
      `same foods as ${runtimeShortDate(at('2026-09-10'))} · Dinner`,
    );
  });
});

describe('the food list of a draft', () => {
  const rice = foodDraft({ name: 'Rice' });
  const egg = foodDraft({ name: 'Egg' });
  const tea = foodDraft({ name: 'Tea' });
  const draft = mealDraft({ foods: [rice, egg] });

  it('adds a food at the end', () => {
    expect(withFood(draft, tea).foods).toEqual([rice, egg, tea]);
    expect(draft.foods).toEqual([rice, egg]);
  });

  it('replaces the food at a position, keeping its place', () => {
    expect(withFoodAt(draft, 0, tea).foods).toEqual([tea, egg]);
    expect(withFoodAt(draft, 5, tea).foods).toEqual([rice, egg]);
  });

  it('removes the food at a position', () => {
    expect(withoutFood(draft, 0).foods).toEqual([egg]);
    expect(withoutFood(draft, 5).foods).toEqual([rice, egg]);
  });

  it('leaves the rest of the draft as it was', () => {
    expect(withFood(draft, tea)).toMatchObject({
      slot: 'dinner',
      time: '19:05',
      glucoseBefore: '120',
    });
  });
});

describe('recordedFoods', () => {
  it('records a complete food with its name trimmed', () => {
    expect(recordedFoods([foodDraft({ name: '  Chicken rice ' })])).toEqual([
      { name: 'Chicken rice', foodType: 'mixed dish', amount: 250, unit: 'g' },
    ]);
  });

  it('leaves out a food with no name or no type', () => {
    expect(
      recordedFoods([foodDraft({ name: '   ' }), foodDraft({ foodType: null }), foodDraft()]),
    ).toHaveLength(1);
  });

  it('records no unit for a food with no amount, or an amount it cannot read', () => {
    expect(recordedFoods([foodDraft({ amount: '', unit: 'cup' })])).toMatchObject([
      { amount: null, unit: null },
    ]);
    expect(recordedFoods([foodDraft({ amount: 'abc', unit: 'cup' })])).toMatchObject([
      { amount: null, unit: null },
    ]);
  });

  it('keeps an amount of zero as an amount', () => {
    expect(recordedFoods([foodDraft({ amount: '0' })])).toMatchObject([{ amount: 0, unit: 'g' }]);
    expect(recordedFoods([foodDraft({ amount: ' 1.5 ', unit: 'tbsp' })])).toMatchObject([
      { amount: 1.5, unit: 'tbsp' },
    ]);
  });
});

describe('mealDraftRefusal', () => {
  it('requires a time', () => {
    expect(mealDraftRefusal(mealDraft({ time: '' }))).toBe(NO_TIME_REFUSAL);
    expect(mealDraftRefusal(mealDraft({ time: '1905' }))).toBe('Enter a time.');
    expect(mealDraftRefusal(mealDraft({ time: ' 7:05 ' }))).toBeNull();
  });

  it('requires no food: a meal saves with none, or with only an incomplete one', () => {
    expect(mealDraftRefusal(mealDraft({ foods: [] }))).toBeNull();
    expect(mealDraftRefusal(mealDraft({ foods: [foodDraft({ foodType: null })] }))).toBeNull();
  });

  it('still requires a time when there are no foods', () => {
    expect(mealDraftRefusal(mealDraft({ time: '', foods: [] }))).toBe(NO_TIME_REFUSAL);
  });

  it('requires no reading, no dose and no note', () => {
    expect(
      mealDraftRefusal(
        mealDraft({ glucoseBefore: '', glucoseAfter: '', insulinUnits: '', note: '' }),
      ),
    ).toBeNull();
  });

  it('keeps the wording a food with no name is refused with', () => {
    expect(NO_FOOD_NAME_REFUSAL).toBe('Name the food.');
  });
});

describe('mealRecording', () => {
  it('is nothing for a refused draft', () => {
    expect(mealRecording(mealDraft({ time: '' }))).toBeNull();
  });

  it('records a meal with no foods, and leaves an incomplete food out of it', () => {
    expect(mealRecording(mealDraft({ foods: [] }))).toMatchObject({ foods: [] });
    expect(mealRecording(mealDraft({ foods: [foodDraft({ foodType: null })] }))).toMatchObject({
      glucoseBefore: 120,
      foods: [],
    });
  });

  it('turns the text into numbers once, against the date of the draft', () => {
    const draft = mealDraft({
      mealId: 'd1',
      date: '2026-09-20',
      slot: 'dinner',
      time: '19:05',
      glucoseBefore: '120',
      glucoseAfter: '152',
      insulinUnits: '2.5',
      exerciseContext: 'after',
      note: '  Walked after  ',
      foods: [foodDraft(), foodDraft({ name: 'Tea', foodType: null })],
    });
    expect(mealRecording(draft)).toEqual({
      id: 'd1',
      slot: 'dinner',
      eatenOn: '2026-09-20',
      eatenAt: at('2026-09-20', '19:05'),
      glucoseBefore: 120,
      glucoseAfter: 152,
      insulinUnits: 2.5,
      exerciseContext: 'after',
      note: 'Walked after',
      foods: [{ name: 'Chicken rice', foodType: 'mixed dish', amount: 250, unit: 'g' }],
    });
  });

  it('records a reading, a dose or a note that was not entered as nothing', () => {
    expect(
      mealRecording(
        mealDraft({ glucoseBefore: '', glucoseAfter: ' ', insulinUnits: '', note: '  ' }),
      ),
    ).toMatchObject({ glucoseBefore: null, glucoseAfter: null, insulinUnits: null, note: null });
    expect(
      mealRecording(mealDraft({ glucoseBefore: 'abc', insulinUnits: 'Infinity' })),
    ).toMatchObject({
      glucoseBefore: null,
      insulinUnits: null,
    });
  });

  it('reads a typed decimal reading as whole mg/dL and keeps a decimal dose', () => {
    expect(
      mealRecording(
        mealDraft({ glucoseBefore: '110.5', glucoseAfter: '110.4', insulinUnits: '0.5' }),
      ),
    ).toMatchObject({ glucoseBefore: 111, glucoseAfter: 110, insulinUnits: 0.5 });
  });

  it('takes a clock time that does not exist and rolls it into the next day', () => {
    const recording = mealRecording(mealDraft({ date: '2026-09-20', time: '25:99' }));
    expect(recording?.eatenOn).toBe('2026-09-20');
    expect(recording?.eatenAt).toEqual(at('2026-09-21', '02:39'));
  });
});
