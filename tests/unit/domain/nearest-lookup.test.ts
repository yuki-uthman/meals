import { describe, expect, it } from 'vitest';
import {
  CHANGE_INVITATION,
  CHANGE_WINDOWS,
  changeWindowLabel,
  DEFAULT_CHANGE_WINDOW,
  DEFAULT_START_WINDOW,
  distanceText,
  nearestByChange,
  nearestByStart,
  nearestView,
  NO_CHANGE_MATCHES,
  NO_START_MATCHES,
  parseChangeTarget,
  parseStartTarget,
  START_INVITATION,
  START_WINDOWS,
  startView,
  startWindowLabel,
} from '../../../src/domain/nearest-lookup';
import { instance } from './fixtures';

/** A meal whose change is exactly this, starting from 100. */
const changed = (id: string, eatenOn: string, time: string, change: number) =>
  instance(eatenOn, time, { id, glucoseBefore: 100, glucoseAfter: 100 + change });

/** A meal that started on exactly this reading. */
const started = (id: string, eatenOn: string, time: string, before: number | null) =>
  instance(eatenOn, time, { id, glucoseBefore: before, glucoseAfter: 150 });

describe('windows', () => {
  it('offers three change windows and three coarser start windows', () => {
    expect(CHANGE_WINDOWS).toEqual([2, 5, 10]);
    expect(DEFAULT_CHANGE_WINDOW).toBe(5);
    expect(START_WINDOWS).toEqual([5, 10, 20]);
    expect(DEFAULT_START_WINDOW).toBe(10);
    expect(changeWindowLabel(5)).toBe('±5');
    expect(startWindowLabel(20)).toBe('±20');
  });

  it('says a distance in words', () => {
    expect(distanceText(0)).toBe('exact');
    expect(distanceText(3)).toBe('3 off');
  });
});

describe('parseChangeTarget', () => {
  it('reads a signed whole number', () => {
    expect(parseChangeTarget('40')).toBe(40);
    expect(parseChangeTarget('+40')).toBe(40);
    expect(parseChangeTarget('-20')).toBe(-20);
    expect(parseChangeTarget(' 5 ')).toBe(5);
    expect(parseChangeTarget('0')).toBe(0);
  });

  it('reads anything else as nothing, never as zero', () => {
    expect(parseChangeTarget('')).toBeNull();
    expect(parseChangeTarget('-')).toBeNull();
    expect(parseChangeTarget('4.5')).toBeNull();
    expect(parseChangeTarget('abc')).toBeNull();
    expect(parseChangeTarget('1e2')).toBeNull();
  });

  it('refuses the true minus sign the app itself writes a fall with', () => {
    expect(parseChangeTarget('\u221220')).toBeNull();
  });
});

describe('nearestByChange', () => {
  it('admits a meal at the edge of the window and refuses one past it', () => {
    const history = [
      changed('exact', '2026-09-01', '19:00', 40),
      changed('edge', '2026-09-02', '19:00', 45),
      changed('edge-below', '2026-09-03', '19:00', 35),
      changed('outside', '2026-09-04', '19:00', 46),
    ];
    expect(nearestByChange(history, 40, 5).map((found) => found.id)).toEqual([
      'exact',
      'edge-below',
      'edge',
    ]);
    expect(nearestByChange(history, 40, 2).map((found) => found.id)).toEqual(['exact']);
  });

  it('leaves out a meal with a reading missing', () => {
    const history = [
      instance('2026-09-01', '19:00', { glucoseBefore: 100, glucoseAfter: null }),
      instance('2026-09-02', '19:00', { glucoseBefore: null, glucoseAfter: 140 }),
    ];
    expect(nearestByChange(history, 40, 10)).toEqual([]);
  });

  it('orders by distance, then by the newer day, then by the later clock', () => {
    const history = [
      changed('far', '2026-09-09', '19:00', 43),
      changed('old', '2026-09-01', '19:00', 41),
      changed('morning', '2026-09-05', '08:00', 39),
      changed('evening', '2026-09-05', '19:00', 41),
    ];
    expect(nearestByChange(history, 40, 5).map((found) => found.id)).toEqual([
      'evening',
      'morning',
      'old',
      'far',
    ]);
  });

  it('matches a fall as readily as a rise', () => {
    const history = [
      changed('fell', '2026-09-01', '19:00', -22),
      changed('rose', '2026-09-02', '19:00', 22),
    ];
    expect(nearestByChange(history, -20, 2).map((found) => found.id)).toEqual(['fell']);
  });
});

describe('nearestView', () => {
  const history = [
    changed('near', '2026-09-10', '19:05', 43),
    changed('exact', '2026-09-01', '19:00', 40),
  ];

  it('invites a target while none is typed', () => {
    expect(nearestView(history, '', 5)).toEqual({ kind: 'inviting', message: CHANGE_INVITATION });
    expect(nearestView(history, '-', 5)).toEqual({
      kind: 'inviting',
      message: 'Enter a change to find the meals nearest to it.',
    });
  });

  it('names the window when it admits nothing', () => {
    expect(nearestView(history, '80', 5)).toEqual({ kind: 'none', message: NO_CHANGE_MATCHES });
    expect(NO_CHANGE_MATCHES).toBe('No meals within that window.');
  });

  it('lists the meals in the window, nearest first, each with how far off it was', () => {
    expect(nearestView(history, '40', 5)).toEqual({
      kind: 'found',
      results: [
        {
          id: 'exact',
          date: 'Tue 1 Sep',
          slot: 'Dinner',
          dose: '6 u',
          foods: 'Chicken rice 250 g',
          before: '100',
          after: '140',
          change: { text: '+40', band: 'rose' },
          openLabel: 'View dinner on Tue 1 Sep',
          distance: 'exact',
        },
        {
          id: 'near',
          date: 'Thu 10 Sep',
          slot: 'Dinner',
          dose: '6 u',
          foods: 'Chicken rice 250 g',
          before: '100',
          after: '143',
          change: { text: '+43', band: 'rose' },
          openLabel: 'View dinner on Thu 10 Sep',
          distance: '3 off',
        },
      ],
    });
  });
});

describe('parseStartTarget', () => {
  it('reads an unsigned whole number above zero', () => {
    expect(parseStartTarget('110')).toBe(110);
    expect(parseStartTarget(' 110 ')).toBe(110);
  });

  it('reads anything else as nothing', () => {
    expect(parseStartTarget('')).toBeNull();
    expect(parseStartTarget('0')).toBeNull();
    expect(parseStartTarget('+110')).toBeNull();
    expect(parseStartTarget('-5')).toBeNull();
    expect(parseStartTarget('110.5')).toBeNull();
    expect(parseStartTarget('abc')).toBeNull();
  });
});

describe('nearestByStart', () => {
  it('matches on the before reading, edge included, in the same total order', () => {
    const history = [
      started('outside', '2026-09-09', '19:00', 121),
      started('edge', '2026-09-02', '19:00', 120),
      started('exact-old', '2026-09-01', '19:00', 110),
      started('exact-new', '2026-09-08', '19:00', 110),
      started('below', '2026-09-03', '19:00', 104),
    ];
    expect(nearestByStart(history, 110, 10).map((found) => found.id)).toEqual([
      'exact-new',
      'exact-old',
      'below',
      'edge',
    ]);
  });

  it('leaves out a meal with no before reading and keeps one with no after reading', () => {
    const history = [
      started('no-start', '2026-09-01', '19:00', null),
      instance('2026-09-02', '19:00', { id: 'no-end', glucoseBefore: 112, glucoseAfter: null }),
    ];
    expect(nearestByStart(history, 110, 5).map((found) => found.id)).toEqual(['no-end']);
  });
});

describe('startView', () => {
  const history = [
    instance('2026-09-10', '19:05', { id: 'no-end', glucoseBefore: 112, glucoseAfter: null }),
    instance('2026-09-01', '19:00', { id: 'exact', glucoseBefore: 110, glucoseAfter: 142 }),
  ];

  it('invites a reading while none is typed', () => {
    expect(startView(history, '', 10)).toEqual({ kind: 'inviting', message: START_INVITATION });
    expect(START_INVITATION).toBe('Enter a starting reading to find the meals nearest to it.');
  });

  it('names the window when it admits nothing', () => {
    expect(startView(history, '200', 10)).toEqual({ kind: 'none', message: NO_START_MATCHES });
    expect(NO_START_MATCHES).toBe('No meals within that window.');
  });

  it('lists a meal with no after reading, and draws no change for it', () => {
    const view = startView(history, '110', 10);
    expect(view.kind === 'found' && view.results).toMatchObject([
      {
        id: 'exact',
        before: '110',
        after: '142',
        change: { text: '+32', band: 'rose' },
        distance: 'exact',
      },
      { id: 'no-end', before: '112', after: null, change: null, distance: '2 off' },
    ]);
  });
});
