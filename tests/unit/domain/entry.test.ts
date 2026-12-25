import { describe, expect, it } from 'vitest';
import {
  changeText,
  clockTime,
  dayCards,
  doseText,
  editMealLabel,
  exerciseContextLabel,
  foodText,
  foodsText,
  foodTypeLabel,
  glucoseChange,
  localToday,
  logSlotLabel,
  nightInsulinLine,
  shiftDate,
  slotLabel,
  type DayLog,
  type NightInsulin,
} from '../../../src/domain/entry';
import { at, meal, portion } from './fixtures';

describe('labels', () => {
  it('names a slot, its two controls, a food type and an exercise context', () => {
    expect(slotLabel('dinner')).toBe('Dinner');
    expect(logSlotLabel('dinner')).toBe('Log dinner');
    expect(editMealLabel('dinner')).toBe('Edit dinner');
    expect(foodTypeLabel('mixed dish')).toBe('Mixed dish');
    expect(foodTypeLabel('carb-heavy')).toBe('Carb-heavy');
    expect(exerciseContextLabel('before')).toBe('Before meal');
    expect(exerciseContextLabel('none')).toBe('None');
  });
});

describe('clockTime', () => {
  it('pads the local hours and minutes to two digits', () => {
    expect(clockTime(at('2026-09-10', '07:05'))).toBe('07:05');
    expect(clockTime(at('2026-09-10', '22:30'))).toBe('22:30');
    expect(clockTime(at('2026-09-10', '00:00'))).toBe('00:00');
  });
});

describe('food and dose text', () => {
  it('writes a food with its amount and unit', () => {
    expect(foodText(portion('Oats', 60, 'g'))).toBe('Oats 60 g');
    expect(foodText(portion('Oats', 60, null))).toBe('Oats 60');
    expect(foodText(portion('Oats'))).toBe('Oats');
  });

  it('writes a whole number whole and keeps at most two decimals', () => {
    expect(foodText(portion('Oil', 1.5, 'tbsp'))).toBe('Oil 1.5 tbsp');
    expect(foodText(portion('Oil', 0.333, 'tbsp'))).toBe('Oil 0.33 tbsp');
    expect(foodText(portion('Oats', 60.004, 'g'))).toBe('Oats 60 g');
  });

  it('joins the foods of a meal with a middle dot, and says nothing for none', () => {
    expect(foodsText([portion('Oats', 60, 'g'), portion('Milk', 200, 'ml')])).toBe(
      'Oats 60 g · Milk 200 ml',
    );
    expect(foodsText([])).toBeNull();
  });

  it('writes a dose with its unit, and nothing when none was recorded', () => {
    expect(doseText(5)).toBe('5 u');
    expect(doseText(2.5)).toBe('2.5 u');
    expect(doseText(0)).toBe('0 u');
    expect(doseText(null)).toBeNull();
  });

  it('writes the night dose with its time when one was recorded', () => {
    const night: NightInsulin = {
      id: 'n1',
      nightOn: '2026-09-10',
      units: 18,
      takenAt: at('2026-09-10', '22:30'),
      bedtimeGlucose: null,
    };
    expect(nightInsulinLine(night)).toBe('18 u at 22:30');
    expect(nightInsulinLine({ ...night, takenAt: null })).toBe('18 u');
  });
});

describe('glucoseChange and changeText', () => {
  it('is after minus before, and nothing when either reading is missing', () => {
    const eaten = at('2026-09-10', '19:05');
    expect(glucoseChange(meal('dinner', eaten, { glucoseBefore: 110, glucoseAfter: 192 }))).toBe(
      82,
    );
    expect(glucoseChange(meal('dinner', eaten, { glucoseBefore: 110, glucoseAfter: 92 }))).toBe(
      -18,
    );
    expect(glucoseChange(meal('dinner', eaten, { glucoseAfter: null }))).toBeNull();
    expect(glucoseChange(meal('dinner', eaten, { glucoseBefore: null }))).toBeNull();
  });

  it('always writes the sign, with the true minus sign for a fall', () => {
    expect(changeText(82)).toBe('+82');
    expect(changeText(-18)).toBe('\u221218');
    expect(changeText(0)).toBe('0');
    expect(changeText(0.5)).toBe('+0.5');
  });
});

describe('dayCards', () => {
  const log = (fields: Partial<DayLog> = {}): DayLog => ({
    date: '2026-09-10',
    meals: [],
    nightInsulin: [],
    ...fields,
  });

  it('shows the three fixed slots as placeholders and one night card on an empty day', () => {
    expect(dayCards(log())).toEqual([
      { kind: 'empty-slot', slot: 'breakfast', label: 'Breakfast' },
      { kind: 'empty-slot', slot: 'lunch', label: 'Lunch' },
      { kind: 'empty-slot', slot: 'dinner', label: 'Dinner' },
      { kind: 'night', label: 'Night insulin', doses: [], foods: null },
    ]);
  });

  it('reads a logged meal as its card', () => {
    const dinner = meal('dinner', at('2026-09-10', '19:05'), {
      id: 'd1',
      glucoseBefore: 110,
      glucoseAfter: 192,
      insulinUnits: 6,
      foods: [portion('Chicken rice', 250, 'g'), portion('Tea')],
    });
    expect(dayCards(log({ meals: [dinner] }))[2]).toEqual({
      kind: 'meal',
      id: 'd1',
      slot: 'dinner',
      label: 'Dinner',
      time: '19:05',
      foods: 'Chicken rice 250 g · Tea',
      dose: '6 u',
      before: '110',
      after: '192',
      change: { text: '+82', band: 'rose-high' },
    });
  });

  it('draws no change, and no zero, for a meal with no after reading', () => {
    const dinner = meal('dinner', at('2026-09-10', '19:05'), {
      glucoseAfter: null,
      insulinUnits: null,
      foods: [],
    });
    expect(dayCards(log({ meals: [dinner] }))[2]).toMatchObject({
      before: '110',
      after: null,
      change: null,
      dose: null,
      foods: null,
    });
  });

  it('puts two meals of one slot in clock order, and snacks after dinner', () => {
    const late = meal('breakfast', at('2026-09-10', '09:30'), { id: 'late' });
    const early = meal('breakfast', at('2026-09-10', '07:00'), { id: 'early' });
    const snack = meal('snack', at('2026-09-10', '06:00'), { id: 'snack' });
    const cards = dayCards(log({ meals: [late, snack, early] }));
    expect(cards.map((card) => (card.kind === 'meal' ? card.id : card.kind))).toEqual([
      'early',
      'late',
      'empty-slot',
      'empty-slot',
      'snack',
      'night',
    ]);
  });

  it('reads every night dose of the day into the one night card, with what was eaten', () => {
    const night: NightInsulin = {
      id: 'n1',
      nightOn: '2026-09-10',
      units: 18,
      takenAt: at('2026-09-10', '22:30'),
      bedtimeGlucose: 96,
      foods: [portion('Biscuit', 2, 'pc')],
    };
    const cards = dayCards(log({ nightInsulin: [night, { ...night, id: 'n2', takenAt: null }] }));
    expect(cards.at(-1)).toEqual({
      kind: 'night',
      label: 'Night insulin',
      doses: ['18 u at 22:30', '18 u'],
      foods: 'Biscuit 2 pc · Biscuit 2 pc',
    });
  });
});

describe('localToday and shiftDate', () => {
  it("writes the reader's own calendar date", () => {
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localToday(new Date(2026, 11, 25, 0, 0))).toBe('2026-12-25');
  });

  it('shifts through the calendar, across a month end, a leap day and a year end', () => {
    expect(shiftDate('2026-09-10', 0)).toBe('2026-09-10');
    expect(shiftDate('2026-01-31', 1)).toBe('2026-02-01');
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDate('2024-03-01', -1)).toBe('2024-02-29');
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDate('2026-09-10', -89)).toBe('2026-06-13');
  });
});
