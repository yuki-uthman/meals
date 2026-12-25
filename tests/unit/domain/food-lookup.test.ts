import { describe, expect, it } from 'vitest';
import {
  foodMatches,
  LOOKUP_INVITATION,
  lookupDateText,
  lookupView,
  matchingMeals,
  mealCountText,
  mealMatches,
  meanOf,
  median,
  NO_LOOKUP_MATCHES,
  summaryHeading,
  type LookupView,
} from '../../../src/domain/food-lookup';
import { instance, portion } from './fixtures';

describe('median', () => {
  it('is nothing over an empty list', () => {
    expect(median([])).toBeNull();
  });

  it('is the middle value of an odd count, whatever order the values arrive in', () => {
    expect(median([5])).toBe(5);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([10, 2, 33, 4, 5])).toBe(5);
  });

  it('is the mean of the two middle values of an even count', () => {
    expect(median([4, 6])).toBe(5);
    expect(median([1, 2, 3, 5])).toBe(3);
  });

  it('rounds that mean to a whole number, halves away from zero', () => {
    expect(median([1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(3);
    expect(median([-1, -2])).toBe(-2);
    expect(median([-3, -2])).toBe(-3);
    expect(median([1.2, 1.4])).toBe(1);
  });

  it('rounds an even count and not an odd one, so half values survive only an odd count', () => {
    expect(median([2.5])).toBe(2.5);
    expect(median([2.5, 2.5, 2.5])).toBe(2.5);
    expect(median([2.5, 2.5])).toBe(3);
    expect(median([0.5, 0.5])).toBe(1);
  });

  it('does not reorder the list it was given', () => {
    const values = [3, 1, 2];
    median(values);
    expect(values).toEqual([3, 1, 2]);
  });
});

describe('meanOf', () => {
  it('is nothing over an empty list', () => {
    expect(meanOf([])).toBeNull();
  });

  it('is the arithmetic mean, rounded to a whole number, halves away from zero', () => {
    expect(meanOf([40])).toBe(40);
    expect(meanOf([10, 20, 31])).toBe(20);
    expect(meanOf([1, 2])).toBe(2);
    expect(meanOf([-1, -2])).toBe(-2);
    expect(meanOf([30, 50, -20])).toBe(20);
  });
});

describe('matching', () => {
  it('matches a food whose name contains the typed text, trimmed and without case', () => {
    expect(foodMatches(portion('Chicken rice'), 'rice')).toBe(true);
    expect(foodMatches(portion('Chicken rice'), '  RICE ')).toBe(true);
    expect(foodMatches(portion('Chicken rice'), 'noodle')).toBe(false);
  });

  it('matches every food on an empty text', () => {
    expect(foodMatches(portion('Chicken rice'), '')).toBe(true);
  });

  it('matches a meal when any of its foods does', () => {
    const dinner = instance('2026-09-10', '19:00', {
      foods: [portion('Soup', 300, 'ml'), portion('Chicken rice', 250, 'g')],
    });
    expect(mealMatches(dinner, 'rice')).toBe(true);
    expect(mealMatches(dinner, 'bread')).toBe(false);
  });

  it('returns the matching meals newest first, by day and then by clock', () => {
    const history = [
      instance('2026-09-01', '19:00', { id: 'old' }),
      instance('2026-09-10', '08:00', { id: 'morning' }),
      instance('2026-09-10', '19:00', { id: 'evening' }),
      instance('2026-09-12', '19:00', { id: 'soup', foods: [portion('Soup', 300, 'ml')] }),
    ];
    expect(matchingMeals(history, 'rice').map((found) => found.id)).toEqual([
      'evening',
      'morning',
      'old',
    ]);
  });
});

describe('lookup wording', () => {
  it('writes a date from the fixed vocabulary, day before month', () => {
    expect(lookupDateText('2026-09-10')).toBe('Thu 10 Sep');
    expect(lookupDateText('2026-01-01')).toBe('Thu 1 Jan');
    expect(lookupDateText('2024-02-29')).toBe('Thu 29 Feb');
    expect(lookupDateText('2026-12-27')).toBe('Sun 27 Dec');
  });

  it('counts meals in words', () => {
    expect(mealCountText(1)).toBe('1 meal');
    expect(mealCountText(4)).toBe('4 meals');
    expect(mealCountText(0)).toBe('0 meals');
    expect(summaryHeading('Chicken rice', 4)).toBe('Chicken rice · 4 meals');
  });
});

const found = (view: LookupView) => {
  if (view.kind !== 'found') throw new Error(`expected a found view, got ${view.kind}`);
  return view;
};

const figure = (view: LookupView, name: string) =>
  found(view).summary.figures.find((candidate) => candidate.name === name);

describe('lookupView', () => {
  const history = [
    instance('2026-09-01', '19:00', {
      id: 'first',
      insulinUnits: 5,
      glucoseBefore: 100,
      glucoseAfter: 150,
      foods: [portion('Chicken rice', 200, 'g')],
    }),
    instance('2026-09-05', '12:30', {
      id: 'second',
      slot: 'lunch',
      insulinUnits: null,
      glucoseBefore: 120,
      glucoseAfter: null,
      foods: [portion('chicken rice', 300, 'g'), portion('Tea')],
    }),
    instance('2026-09-10', '19:05', {
      id: 'third',
      insulinUnits: 7,
      glucoseBefore: 110,
      glucoseAfter: 142,
      foods: [portion('Chicken rice', 250, 'g')],
    }),
    instance('2026-09-11', '08:00', {
      id: 'oats',
      slot: 'breakfast',
      foods: [portion('Oats', 60, 'g')],
    }),
  ];

  it('invites a search while the box is empty', () => {
    expect(lookupView(history, '')).toEqual({ kind: 'inviting', message: LOOKUP_INVITATION });
    expect(lookupView(history, '   ')).toEqual({
      kind: 'inviting',
      message: 'Type a food to find the meals you ate it in.',
    });
  });

  it('says so when nothing matched, with no summary', () => {
    expect(lookupView(history, 'noodle')).toEqual({ kind: 'none', message: NO_LOOKUP_MATCHES });
    expect(NO_LOOKUP_MATCHES).toBe('No meals with that food yet.');
  });

  it('summarises the matching meals and lists them newest first', () => {
    const view = found(lookupView(history, 'rice'));
    expect(view.summary).toEqual({
      heading: 'Chicken rice · 3 meals',
      figures: [
        { name: 'Typical amount', value: '250 g', meals: 3 },
        { name: 'Typical dose', value: '6 u', meals: 2 },
        { name: 'Average change', value: '+41', meals: 2 },
      ],
    });
    expect(view.results.map((result) => result.id)).toEqual(['third', 'second', 'first']);
  });

  it('reads one result as its row', () => {
    expect(found(lookupView(history, 'rice')).results[0]).toEqual({
      id: 'third',
      date: 'Thu 10 Sep',
      slot: 'Dinner',
      dose: '7 u',
      foods: 'Chicken rice 250 g',
      before: '110',
      after: '142',
      change: { text: '+32', band: 'rose' },
      openLabel: 'View dinner on Thu 10 Sep',
    });
  });

  it('lists a meal with no after reading and draws no change for it', () => {
    expect(found(lookupView(history, 'rice')).results[1]).toMatchObject({
      id: 'second',
      dose: null,
      before: '120',
      after: null,
      change: null,
      foods: 'chicken rice 300 g · Tea',
    });
  });

  it('narrows the summary and the list to one slot together', () => {
    const view = found(lookupView(history, 'rice', 'dinner'));
    expect(view.summary.heading).toBe('Chicken rice · 2 meals');
    expect(view.results.map((result) => result.id)).toEqual(['third', 'first']);
    expect(figure(view, 'Typical amount')).toEqual({
      name: 'Typical amount',
      value: '225 g',
      meals: 2,
    });
    expect(lookupView(history, 'rice', 'snack')).toEqual({
      kind: 'none',
      message: NO_LOOKUP_MATCHES,
    });
  });
});

describe('lookupView: the typical amount', () => {
  it('takes the median inside the commonest unit and says which', () => {
    const history = [
      instance('2026-09-03', '19:00', { foods: [portion('Milk', 1, 'cup')] }),
      instance('2026-09-02', '19:00', { foods: [portion('Milk', 200, 'ml')] }),
      instance('2026-09-01', '19:00', { foods: [portion('Milk', 300, 'ml')] }),
    ];
    expect(figure(lookupView(history, 'milk'), 'Typical amount')).toEqual({
      name: 'Typical amount',
      value: '250 ml',
      meals: 2,
      note: 'measured in ml',
    });
  });

  it('settles a tie between units by the most recent meal', () => {
    const history = [
      instance('2026-09-02', '19:00', { foods: [portion('Milk', 1, 'cup')] }),
      instance('2026-09-01', '19:00', { foods: [portion('Milk', 200, 'ml')] }),
    ];
    expect(figure(lookupView(history, 'milk'), 'Typical amount')).toEqual({
      name: 'Typical amount',
      value: '1 cup',
      meals: 1,
      note: 'measured in cup',
    });
  });

  it('writes an amount recorded with no unit as the number alone', () => {
    const history = [instance('2026-09-01', '19:00', { foods: [portion('Egg', 2, null)] })];
    expect(figure(lookupView(history, 'egg'), 'Typical amount')).toEqual({
      name: 'Typical amount',
      value: '2',
      meals: 1,
    });
  });

  it('has no value when no matching food recorded an amount', () => {
    const history = [instance('2026-09-01', '19:00', { foods: [portion('Tea')] })];
    const view = lookupView(history, 'tea');
    expect(figure(view, 'Typical amount')).toEqual({
      name: 'Typical amount',
      value: null,
      meals: 0,
    });
    expect(found(view).summary.heading).toBe('Tea · 1 meal');
  });

  it('rounds an even count of half amounts to a whole number', () => {
    const history = [
      instance('2026-09-02', '19:00', { foods: [portion('Rice', 0.5, 'cup')] }),
      instance('2026-09-01', '19:00', { foods: [portion('Rice', 0.5, 'cup')] }),
    ];
    expect(figure(lookupView(history, 'rice'), 'Typical amount')?.value).toBe('1 cup');
  });
});

describe('lookupView: the typical dose and the average change', () => {
  it('rounds an even count of half-unit doses to a whole unit', () => {
    const history = [
      instance('2026-09-02', '19:00', { insulinUnits: 2.5 }),
      instance('2026-09-01', '19:00', { insulinUnits: 2.5 }),
    ];
    expect(figure(lookupView(history, 'rice'), 'Typical dose')).toEqual({
      name: 'Typical dose',
      value: '3 u',
      meals: 2,
    });
    expect(figure(lookupView(history.slice(0, 1), 'rice'), 'Typical dose')?.value).toBe('2.5 u');
  });

  it('has no value, over no meals, when nothing recorded a dose or both readings', () => {
    const history = [instance('2026-09-01', '19:00', { insulinUnits: null, glucoseAfter: null })];
    const view = lookupView(history, 'rice');
    expect(figure(view, 'Typical dose')).toEqual({ name: 'Typical dose', value: null, meals: 0 });
    expect(figure(view, 'Average change')).toEqual({
      name: 'Average change',
      value: null,
      meals: 0,
    });
  });

  it('writes the average change with its sign', () => {
    const fall = [
      instance('2026-09-02', '19:00', { glucoseBefore: 200, glucoseAfter: 150 }),
      instance('2026-09-01', '19:00', { glucoseBefore: 200, glucoseAfter: 175 }),
    ];
    expect(figure(lookupView(fall, 'rice'), 'Average change')?.value).toBe('\u221238');
    const level = [instance('2026-09-01', '19:00', { glucoseBefore: 120, glucoseAfter: 120 })];
    expect(figure(lookupView(level, 'rice'), 'Average change')?.value).toBe('0');
  });
});

describe('lookupView: the food the summary names', () => {
  it('names the commonest matched food, and the most recent on a tie', () => {
    const history = [
      instance('2026-09-03', '19:00', { foods: [portion('Fried rice', 200, 'g')] }),
      instance('2026-09-02', '19:00', { foods: [portion('Chicken rice', 250, 'g')] }),
      instance('2026-09-01', '19:00', { foods: [portion('Chicken rice', 250, 'g')] }),
    ];
    expect(found(lookupView(history, 'rice')).summary.heading).toBe('Chicken rice · 3 meals');
    expect(found(lookupView(history.slice(0, 2), 'rice')).summary.heading).toBe(
      'Fried rice · 2 meals',
    );
  });

  it('counts spellings that differ in case as different names', () => {
    const history = [
      instance('2026-09-03', '19:00', { foods: [portion('chicken rice', 250, 'g')] }),
      instance('2026-09-02', '19:00', { foods: [portion('Chicken rice', 250, 'g')] }),
    ];
    expect(found(lookupView(history, 'rice')).summary.heading).toBe('chicken rice · 2 meals');
  });
});
