import { describe, expect, it } from 'vitest';
import type { NightInsulin } from '../../../src/domain/entry';
import {
  CHANGE_CAPTION,
  cellHasFood,
  FOOD_SUGGESTION_LIMIT,
  HISTORY_ROW_FLOOR,
  HISTORY_SEARCH_LABEL,
  historyCaption,
  historyDates,
  historyFoodNames,
  historyHeaders,
  historyLegend,
  historyMonthLabel,
  historyRows,
  historyViewLabel,
  LEVEL_CAPTION,
  searchHistoryRows,
  spokenHistoryDate,
  suggestedFoods,
  type HistoryView,
  type HistoryWindow,
} from '../../../src/domain/history';
import type { RecentMeal } from '../../../src/domain/recent-readings';
import { at } from './fixtures';

const TODAY = '2026-09-10';

let nextId = 0;

const recent = (eatenOn: string, time: string, fields: Partial<RecentMeal> = {}): RecentMeal => {
  nextId += 1;
  return {
    id: `meal-${nextId}`,
    slot: 'breakfast',
    eatenOn,
    eatenAt: at(eatenOn, time),
    glucoseBefore: 110,
    glucoseAfter: 192,
    foods: ['Oats'],
    ...fields,
  };
};

const night = (nightOn: string, bedtimeGlucose: number | null = 120): NightInsulin => ({
  id: `night-${nightOn}`,
  nightOn,
  units: 18,
  takenAt: null,
  bedtimeGlucose,
});

const windowOf = (
  meals: readonly RecentMeal[] = [],
  nights: readonly NightInsulin[] = [],
): HistoryWindow => ({ meals, nights });

/** The one row for a date, in a view. */
const rowFor = (window: HistoryWindow, date: string, view: HistoryView) => {
  const [row] = historyRows(window, [date], view);
  if (row === undefined) throw new Error('expected one row');
  return row;
};

const cellsFor = (window: HistoryWindow, date: string, view: HistoryView) =>
  rowFor(window, date, view).cells;

describe('historyDates', () => {
  it('runs ninety days back from today when nothing is recorded', () => {
    const dates = historyDates(TODAY, windowOf());
    expect(HISTORY_ROW_FLOOR).toBe(90);
    expect(dates).toHaveLength(90);
    expect(dates[0]).toBe('2026-09-10');
    expect(dates[1]).toBe('2026-09-09');
    expect(dates.at(-1)).toBe('2026-06-13');
  });

  it('keeps the floor when the record starts inside it', () => {
    const dates = historyDates(TODAY, windowOf([recent('2026-09-01', '07:30')]));
    expect(dates).toHaveLength(90);
  });

  it('runs back to the oldest meal when the record is longer than the floor', () => {
    const dates = historyDates(TODAY, windowOf([recent('2026-05-01', '07:30')]));
    expect(dates.at(-1)).toBe('2026-05-01');
    expect(dates).toHaveLength(133);
  });

  it('counts a night as a row of its own date', () => {
    const dates = historyDates(
      TODAY,
      windowOf([recent('2026-08-01', '07:30')], [night('2026-04-30')]),
    );
    expect(dates.at(-1)).toBe('2026-04-30');
  });

  it('starts at today even when an entry is dated after it', () => {
    const dates = historyDates(TODAY, windowOf([recent('2026-09-15', '07:30')]));
    expect(dates[0]).toBe('2026-09-10');
    expect(dates).toHaveLength(90);
  });

  it('is one date per day with none skipped or repeated across a year of days', () => {
    const dates = historyDates(TODAY, windowOf([recent('2025-09-10', '07:30')]));
    expect(dates).toHaveLength(366);
    expect(new Set(dates).size).toBe(366);
    expect(dates.at(-1)).toBe('2025-09-10');
  });
});

describe('headers and captions', () => {
  it('names the four columns the same in every view', () => {
    expect(historyHeaders()).toEqual(['Breakfast', 'Lunch', 'Dinner', 'Night']);
  });

  it('names the three views and says what the colour is in each', () => {
    expect(historyViewLabel('before')).toBe('Before');
    expect(historyViewLabel('change')).toBe('Change');
    expect(historyViewLabel('both')).toBe('Both');
    expect(historyCaption('before')).toBe(LEVEL_CAPTION);
    expect(historyCaption('change')).toBe(CHANGE_CAPTION);
    expect(historyCaption('both')).toBe(CHANGE_CAPTION);
    expect(LEVEL_CAPTION).toBe(
      'Colour is the level of that reading. Tap a cell to open that meal.',
    );
    expect(CHANGE_CAPTION).toBe(
      'Colour is the change, not the level. Tap a cell to open that meal.',
    );
    expect(HISTORY_SEARCH_LABEL).toBe('Search history by food');
  });
});

describe('historyRows: the row', () => {
  it('has four cells, a short label and a spoken date', () => {
    const row = rowFor(windowOf(), '2026-09-10', 'before');
    expect(row.date).toBe('2026-09-10');
    expect(row.label).toBe('Thu 10');
    expect(row.spokenLabel).toBe('Thursday 10 September');
    expect(row.cells).toHaveLength(4);
  });

  it('names a month on the first row that reaches it, and on no other', () => {
    const rows = historyRows(
      windowOf(),
      ['2026-09-02', '2026-09-01', '2026-08-31', '2026-08-30'],
      'before',
    );
    expect(rows.map((row) => row.monthLabel)).toEqual([
      historyMonthLabel('2026-09-02'),
      null,
      historyMonthLabel('2026-08-31'),
      null,
    ]);
  });

  it("writes the spoken date from the fixed vocabulary and the month in the runtime's locale", () => {
    expect(spokenHistoryDate('2025-09-25')).toBe('Thursday 25 September');
    expect(spokenHistoryDate('2026-01-04')).toBe('Sunday 4 January');
    expect(historyMonthLabel('2026-09-10')).toBe(
      at('2026-09-10').toLocaleDateString(undefined, { month: 'long' }),
    );
  });
});

describe('historyRows: a meal cell', () => {
  it('is an empty cell that opens a new meal for its own date and slot', () => {
    expect(cellsFor(windowOf(), '2026-09-10', 'before').slice(0, 3)).toEqual([
      {
        kind: 'empty',
        name: 'Thu 10 Breakfast nothing recorded',
        target: { kind: 'new-meal', date: '2026-09-10', slot: 'breakfast' },
        foods: [],
        dimmed: false,
      },
      {
        kind: 'empty',
        name: 'Thu 10 Lunch nothing recorded',
        target: { kind: 'new-meal', date: '2026-09-10', slot: 'lunch' },
        foods: [],
        dimmed: false,
      },
      {
        kind: 'empty',
        name: 'Thu 10 Dinner nothing recorded',
        target: { kind: 'new-meal', date: '2026-09-10', slot: 'dinner' },
        foods: [],
        dimmed: false,
      },
    ]);
  });

  const breakfast = recent('2026-09-10', '07:30', {
    id: 'b1',
    glucoseBefore: 110,
    glucoseAfter: 192,
    foods: ['Oats', 'Milk'],
  });

  it('shows the before reading in the Before view, banded by its level', () => {
    expect(cellsFor(windowOf([breakfast]), '2026-09-10', 'before')[0]).toEqual({
      kind: 'filled',
      readings: ['110'],
      band: 'in-range',
      bandKind: 'level',
      name: 'Thu 10 Breakfast 110',
      target: { kind: 'meal', id: 'b1', eatenOn: '2026-09-10' },
      foods: ['Oats', 'Milk'],
      dimmed: false,
    });
  });

  it('shows the change in the Change view, banded by the change', () => {
    expect(cellsFor(windowOf([breakfast]), '2026-09-10', 'change')[0]).toEqual({
      kind: 'filled',
      readings: ['+82'],
      band: 'rose-high',
      bandKind: 'change',
      name: 'Thu 10 Breakfast +82',
      target: { kind: 'meal', id: 'b1', eatenOn: '2026-09-10' },
      foods: ['Oats', 'Milk'],
      dimmed: false,
    });
  });

  it('shows both readings in the Both view, banded by the change', () => {
    expect(cellsFor(windowOf([breakfast]), '2026-09-10', 'both')[0]).toMatchObject({
      kind: 'filled',
      readings: ['110', '192'],
      band: 'rose-high',
      bandKind: 'change',
      name: 'Thu 10 Breakfast 110 to 192',
    });
  });

  const awaitingMeal = (readings: readonly string[], said: string) => ({
    kind: 'awaiting',
    readings,
    name: `Thu 10 Breakfast ${said}`,
    target: { kind: 'meal', id: 'b2', eatenOn: '2026-09-10' },
    foods: ['Oats'],
    dimmed: false,
  });

  it('is awaiting with the half that is recorded, beside a dash, when the after reading is missing', () => {
    const noAfter = recent('2026-09-10', '07:30', { id: 'b2', glucoseAfter: null });
    const half = awaitingMeal(['110', '\u2014'], 'before 110, after no reading yet');
    expect(cellsFor(windowOf([noAfter]), '2026-09-10', 'before')[0]).toMatchObject({
      kind: 'filled',
      readings: ['110'],
    });
    expect(cellsFor(windowOf([noAfter]), '2026-09-10', 'change')[0]).toEqual(half);
    expect(cellsFor(windowOf([noAfter]), '2026-09-10', 'both')[0]).toEqual(half);
  });

  it('is awaiting when the before reading is missing, and shows the after reading only outside Before', () => {
    const noBefore = recent('2026-09-10', '07:30', { id: 'b2', glucoseBefore: null });
    expect(cellsFor(windowOf([noBefore]), '2026-09-10', 'before')[0]).toEqual(
      awaitingMeal([], 'recorded, no reading yet'),
    );
    expect(cellsFor(windowOf([noBefore]), '2026-09-10', 'change')[0]).toEqual(
      awaitingMeal(['\u2014', '192'], 'before no reading yet, after 192'),
    );
  });

  it('is awaiting with no readings at all when neither half is recorded', () => {
    const neither = recent('2026-09-10', '07:30', {
      id: 'b2',
      glucoseBefore: null,
      glucoseAfter: null,
    });
    const bare = awaitingMeal([], 'recorded, no reading yet');
    expect(cellsFor(windowOf([neither]), '2026-09-10', 'before')[0]).toEqual(bare);
    expect(cellsFor(windowOf([neither]), '2026-09-10', 'both')[0]).toEqual(bare);
  });

  it('puts each meal in the column of its slot and the row of its own date', () => {
    const lunch = recent('2026-09-10', '12:30', { id: 'l1', slot: 'lunch' });
    const dinner = recent('2026-09-09', '19:00', { id: 'd1', slot: 'dinner' });
    const kinds = cellsFor(windowOf([lunch, dinner]), '2026-09-10', 'before').map(
      (cell) => cell.kind,
    );
    expect(kinds).toEqual(['empty', 'filled', 'empty', 'empty']);
  });

  it('goes by the date the meal belongs to, not by its timestamp', () => {
    const lateEntry = recent('2026-09-10', '07:30', {
      id: 'b3',
      eatenAt: at('2026-09-11', '00:10'),
    });
    expect(cellsFor(windowOf([lateEntry]), '2026-09-10', 'before')[0]?.kind).toBe('filled');
    expect(cellsFor(windowOf([lateEntry]), '2026-09-11', 'before')[0]?.kind).toBe('empty');
  });

  it('shows the earliest meal when a day holds two in one slot', () => {
    const second = recent('2026-09-10', '09:30', { id: 'second', glucoseBefore: 150 });
    const first = recent('2026-09-10', '07:00', { id: 'first', glucoseBefore: 95 });
    expect(cellsFor(windowOf([second, first]), '2026-09-10', 'before')[0]).toMatchObject({
      readings: ['95'],
      target: { kind: 'meal', id: 'first' },
    });
  });

  it('has no column for a snack', () => {
    const snack = recent('2026-09-10', '15:00', { slot: 'snack' });
    const kinds = cellsFor(windowOf([snack]), '2026-09-10', 'before').map((cell) => cell.kind);
    expect(kinds).toEqual(['empty', 'empty', 'empty', 'empty']);
  });
});

describe('historyRows: the night cell', () => {
  const nextMorning = recent('2026-09-11', '07:30', { glucoseBefore: 104 });

  it('is an empty cell that opens the night of its own date', () => {
    expect(cellsFor(windowOf(), '2026-09-10', 'change')[3]).toEqual({
      kind: 'empty',
      name: 'Thu 10 Night nothing recorded',
      target: { kind: 'night', nightOn: '2026-09-10' },
      foods: [],
      dimmed: false,
    });
  });

  it('shows the bedtime reading in the Before view, banded by its level', () => {
    expect(cellsFor(windowOf([], [night('2026-09-10', 185)]), '2026-09-10', 'before')[3]).toEqual({
      kind: 'filled',
      readings: ['185'],
      band: 'high',
      bandKind: 'level',
      name: 'Thu 10 Night 185',
      target: { kind: 'night', nightOn: '2026-09-10' },
      foods: [],
      dimmed: false,
    });
  });

  it("shows bedtime to the next day's breakfast in Change and Both, banded by the change", () => {
    const window = windowOf([nextMorning], [night('2026-09-10', 120)]);
    expect(cellsFor(window, '2026-09-10', 'change')[3]).toMatchObject({
      kind: 'filled',
      readings: ['\u221216'],
      band: 'stable',
      bandKind: 'change',
      name: 'Thu 10 Night \u221216',
    });
    expect(cellsFor(window, '2026-09-10', 'both')[3]).toMatchObject({
      readings: ['120', '104'],
      name: 'Thu 10 Night 120 to 104',
    });
  });

  const awaitingNight = (readings: readonly string[], said: string) => ({
    kind: 'awaiting',
    readings,
    name: `Thu 10 Night ${said}`,
    target: { kind: 'night', nightOn: '2026-09-10' },
    foods: [],
    dimmed: false,
  });

  it('is awaiting with the morning beside a dash when the bedtime reading is missing', () => {
    const noBedtime = windowOf([nextMorning], [night('2026-09-10', null)]);
    expect(cellsFor(noBedtime, '2026-09-10', 'before')[3]).toEqual(
      awaitingNight([], 'recorded, no reading yet'),
    );
    expect(cellsFor(noBedtime, '2026-09-10', 'change')[3]).toEqual(
      awaitingNight(['\u2014', '104'], 'bedtime no reading yet, morning 104'),
    );
  });

  it('is awaiting with the bedtime beside a dash until the next breakfast is measured', () => {
    const noMorning = windowOf([], [night('2026-09-10', 120)]);
    const half = awaitingNight(['120', '\u2014'], 'bedtime 120, morning no reading yet');
    expect(cellsFor(noMorning, '2026-09-10', 'change')[3]).toEqual(half);
    expect(cellsFor(noMorning, '2026-09-10', 'both')[3]).toEqual(half);
    expect(cellsFor(noMorning, '2026-09-10', 'before')[3]?.kind).toBe('filled');
  });

  it('is awaiting with no readings at all when neither half is recorded', () => {
    const neither = windowOf([], [night('2026-09-10', null)]);
    expect(cellsFor(neither, '2026-09-10', 'change')[3]).toEqual(
      awaitingNight([], 'recorded, no reading yet'),
    );
  });

  it("does not take a lunch for the next morning's reading", () => {
    const lunch = recent('2026-09-11', '12:30', { slot: 'lunch', glucoseBefore: 104 });
    const window = windowOf([lunch], [night('2026-09-10', 120)]);
    expect(cellsFor(window, '2026-09-10', 'change')[3]?.kind).toBe('awaiting');
  });
});

describe('food search', () => {
  const window = windowOf(
    [
      recent('2026-09-10', '07:30', { foods: ['Oats', 'Milk'] }),
      recent('2026-09-10', '12:30', { slot: 'lunch', foods: ['Chicken rice'] }),
    ],
    [night('2026-09-10')],
  );
  const rows = historyRows(window, ['2026-09-10'], 'before');

  it('finds a cell by a food whose name contains the text, trimmed and without case', () => {
    const [oats, rice] = cellsFor(window, '2026-09-10', 'before');
    if (oats === undefined || rice === undefined) throw new Error('expected two cells');
    expect(cellHasFood(oats, ' MILK ')).toBe(true);
    expect(cellHasFood(oats, 'rice')).toBe(false);
    expect(cellHasFood(rice, 'ric')).toBe(true);
  });

  it('greys out every cell that does not hold the food, and removes none', () => {
    const [searched] = searchHistoryRows(rows, 'rice');
    expect(searched?.cells.map((cell) => [cell.kind, cell.dimmed])).toEqual([
      ['filled', true],
      ['filled', false],
      ['empty', true],
      ['filled', true],
    ]);
  });

  it('hands the same rows back for an empty search', () => {
    expect(searchHistoryRows(rows, '')).toBe(rows);
    expect(searchHistoryRows(rows, '   ')).toBe(rows);
  });
});

describe('the foods a search offers', () => {
  it('lists each food once, most recently eaten first, under its latest spelling', () => {
    const window = windowOf([
      recent('2026-09-01', '07:30', { foods: ['oats', 'Milk'] }),
      recent('2026-09-10', '07:30', { foods: [' Oats ', '', 'Banana'] }),
      recent('2026-09-05', '12:30', { foods: ['Chicken rice', 'MILK'] }),
    ]);
    expect(historyFoodNames(window)).toEqual(['Oats', 'Banana', 'Chicken rice', 'MILK']);
  });

  it('offers nothing before anything is typed', () => {
    expect(suggestedFoods(['Oats', 'Milk'], '')).toEqual([]);
    expect(suggestedFoods(['Oats', 'Milk'], '  ')).toEqual([]);
  });

  it('offers the names that contain the text, in the order given', () => {
    expect(suggestedFoods(['Chicken rice', 'Oats', 'Fried rice'], 'RICE')).toEqual([
      'Chicken rice',
      'Fried rice',
    ]);
  });

  it('offers nothing once the text is the one food left', () => {
    expect(suggestedFoods(['Oats', 'Milk'], 'oats')).toEqual([]);
    expect(suggestedFoods(['Oats', 'Oatmeal'], 'oats')).toEqual([]);
    expect(suggestedFoods(['Oats', 'Oatmeal'], 'oat')).toEqual(['Oats', 'Oatmeal']);
  });

  it('offers no more than eight', () => {
    const names = Array.from({ length: 12 }, (_unused, index) => `Rice ${index}`);
    expect(FOOD_SUGGESTION_LIMIT).toBe(8);
    expect(suggestedFoods(names, 'rice')).toEqual(names.slice(0, 8));
  });
});

describe('historyLegend', () => {
  it('reads the level bands in the Before view', () => {
    expect(historyLegend('before')).toEqual([
      { band: 'low', bandKind: 'level', range: 'under 70', words: 'Low, under 70' },
      { band: 'in-range', bandKind: 'level', range: '70 ~ 140', words: 'In range, 70 to 140' },
      { band: 'elevated', bandKind: 'level', range: '141 ~ 180', words: 'Elevated, 141 to 180' },
      { band: 'high', bandKind: 'level', range: 'above 181', words: 'High, 181 and above' },
    ]);
  });

  it('reads the change bands in the Change and Both views', () => {
    const change = [
      {
        band: 'dropped',
        bandKind: 'change',
        range: '\u221240 or less',
        words: 'Dropped, \u221240 or less',
      },
      {
        band: 'stable',
        bandKind: 'change',
        range: '\u221239 ~ +30',
        words: 'Stable, \u221239 to +30',
      },
      { band: 'rose', bandKind: 'change', range: '+31 ~ +60', words: 'Rose, +31 to +60' },
      {
        band: 'rose-high',
        bandKind: 'change',
        range: 'above +60',
        words: 'Rose sharply, above +60',
      },
    ];
    expect(historyLegend('change')).toEqual(change);
    expect(historyLegend('both')).toEqual(change);
  });
});
