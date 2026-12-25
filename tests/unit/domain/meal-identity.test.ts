import { describe, expect, it } from 'vitest';
import {
  eatenAtText,
  instanceDateText,
  instancesHeading,
  instancesOf,
  mealIdentityKey,
  openMealLabel,
  sameFoods,
  VIEWING_MARK,
} from '../../../src/domain/meal-identity';
import { at, CHICKEN_RICE, instance, portion, runtimeShortDate } from './fixtures';

describe('meal identity', () => {
  it('ignores the order the foods were entered in', () => {
    const rice = portion('Rice', 150, 'g');
    const egg = portion('Egg', 2, 'pc');
    expect(sameFoods([rice, egg], [egg, rice])).toBe(true);
  });

  it('compares the name trimmed and without case', () => {
    expect(
      sameFoods([portion('Chicken rice', 250, 'g')], [portion('  CHICKEN RICE ', 250, 'g')]),
    ).toBe(true);
  });

  it('does not fold spacing inside a name', () => {
    expect(
      sameFoods([portion('Chicken rice', 250, 'g')], [portion('Chicken  rice', 250, 'g')]),
    ).toBe(false);
  });

  it('compares the amount and the unit exactly', () => {
    expect(sameFoods([portion('Rice', 150, 'g')], [portion('Rice', 151, 'g')])).toBe(false);
    expect(sameFoods([portion('Rice', 150, 'g')], [portion('Rice', 150, 'ml')])).toBe(false);
    expect(sameFoods([portion('Rice', 150, 'g')], [portion('Rice', 150, 'G')])).toBe(false);
    expect(sameFoods([portion('Rice', 150, 'g')], [portion('Rice', 150, null)])).toBe(false);
  });

  it('tells no amount from an amount of zero', () => {
    expect(sameFoods([portion('Tea', null, null)], [portion('Tea', 0, null)])).toBe(false);
  });

  it('leaves the food type out of identity', () => {
    expect(
      sameFoods(
        [portion('Rice', 150, 'g', 'carb-heavy')],
        [portion('Rice', 150, 'g', 'mixed dish')],
      ),
    ).toBe(true);
    expect(sameFoods([portion('Rice', 150, 'g', null)], [portion('Rice', 150, 'g', 'drink')])).toBe(
      true,
    );
  });

  it('keeps duplicates, so two slices are not one', () => {
    const bread = portion('Bread', 1, 'pc');
    expect(sameFoods([bread, bread], [bread])).toBe(false);
    expect(sameFoods([bread, bread], [bread, bread])).toBe(true);
  });

  it('holds two meals with no foods to be the same meal', () => {
    expect(sameFoods([], [])).toBe(true);
    expect(mealIdentityKey([])).toBe('');
  });
});

describe('instancesOf', () => {
  it('lists every meal with the same foods, newest first, and marks the viewed one', () => {
    const oldest = instance('2026-09-01', '19:00', { id: 'oldest' });
    const newest = instance('2026-09-10', '19:00', { id: 'newest' });
    const other = instance('2026-09-05', '19:00', {
      id: 'other',
      foods: [portion('Soup', 300, 'ml')],
    });
    const rows = instancesOf([oldest, other, newest], [CHICKEN_RICE], 'oldest');
    expect(rows.map((row) => [row.id, row.viewing])).toEqual([
      ['newest', false],
      ['oldest', true],
    ]);
  });

  it('orders by the day the meal belongs to before its clock time', () => {
    // Recorded against the 11th although its timestamp falls on the 9th.
    const belongsLater = instance('2026-09-11', '08:00', {
      id: 'belongs-later',
      eatenAt: at('2026-09-09', '08:00'),
    });
    const morning = instance('2026-09-10', '08:00', { id: 'morning' });
    const evening = instance('2026-09-10', '19:00', { id: 'evening' });
    const rows = instancesOf([morning, belongsLater, evening], [CHICKEN_RICE], 'none');
    expect(rows.map((row) => row.id)).toEqual(['belongs-later', 'evening', 'morning']);
  });

  it('reads one instance as its row', () => {
    const dinner = instance('2026-09-10', '19:05', {
      id: 'd1',
      glucoseBefore: 110,
      glucoseAfter: 142,
      insulinUnits: 6,
    });
    expect(instancesOf([dinner], [CHICKEN_RICE], 'd1')).toEqual([
      {
        id: 'd1',
        date: runtimeShortDate(at('2026-09-10')),
        slot: 'Dinner',
        dose: '6 u',
        before: '110',
        after: '142',
        change: { text: '+32', band: 'rose' },
        viewing: true,
      },
    ]);
  });

  it('draws no change for an instance with a reading missing', () => {
    const noAfter = instance('2026-09-10', '19:05', { glucoseAfter: null, insulinUnits: null });
    expect(instancesOf([noAfter], [CHICKEN_RICE], 'none')[0]).toMatchObject({
      before: '110',
      after: null,
      change: null,
      dose: null,
    });
  });

  it('does not change the order of the history it was given', () => {
    const history = [instance('2026-09-01', '19:00'), instance('2026-09-10', '19:00')];
    const before = [...history];
    instancesOf(history, [CHICKEN_RICE], 'none');
    expect(history).toEqual(before);
  });
});

describe('instance wording', () => {
  it('counts the instances in the heading, and names the way in', () => {
    expect(instancesHeading(4)).toBe('Every time you ate this · 4');
    expect(openMealLabel('dinner')).toBe('View dinner');
    expect(VIEWING_MARK).toBe('viewing');
  });

  it("writes an instance's date in the runtime's own locale", () => {
    expect(instanceDateText('2026-09-10')).toBe(runtimeShortDate(at('2026-09-10')));
  });

  it("writes when a meal was eaten as the runtime's date and the local clock", () => {
    const eaten = at('2026-09-26', '19:05');
    expect(eatenAtText(eaten)).toBe(`${runtimeShortDate(eaten)} · 19:05`);
  });
});
