import { describe, expect, it } from 'vitest';
import type { NightInsulin } from '../../../src/domain/entry';
import {
  MORNING_UNMEASURED,
  morningReading,
  newNightDraft,
  NIGHT_WINDOW,
  nightDraftFrom,
  nightDraftRefusal,
  nightRecording,
  nightRows,
  NO_DOSE_REFUSAL,
  shortNightDate,
  type MorningMeal,
  type NightDraft,
} from '../../../src/domain/night';
import { at, foodDraft, portion } from './fixtures';

const morning = (
  eatenOn: string,
  time: string,
  glucoseBefore: number | null,
  slot: MorningMeal['slot'] = 'breakfast',
): MorningMeal => ({ slot, eatenOn, eatenAt: at(eatenOn, time), glucoseBefore });

const night = (nightOn: string, fields: Partial<NightInsulin> = {}): NightInsulin => ({
  id: `night-${nightOn}`,
  nightOn,
  units: 18,
  takenAt: at(nightOn, '22:30'),
  bedtimeGlucose: 120,
  ...fields,
});

const draft = (fields: Partial<NightDraft> = {}): NightDraft => ({
  nightId: null,
  date: '2026-09-21',
  units: '18',
  takenAt: '22:30',
  bedtimeGlucose: '120',
  foods: [],
  ...fields,
});

describe('morningReading', () => {
  it('is the reading before breakfast on that date', () => {
    expect(morningReading([morning('2026-09-22', '07:30', 104)], '2026-09-22')).toBe(104);
  });

  it('is nothing when no breakfast on that date has a before reading', () => {
    expect(morningReading([], '2026-09-22')).toBeNull();
    expect(morningReading([morning('2026-09-22', '07:30', null)], '2026-09-22')).toBeNull();
    expect(morningReading([morning('2026-09-23', '07:30', 104)], '2026-09-22')).toBeNull();
  });

  it("never takes another slot's reading for the morning", () => {
    const mornings = [
      morning('2026-09-22', '06:00', 99, 'snack'),
      morning('2026-09-22', '12:30', 131, 'lunch'),
    ];
    expect(morningReading(mornings, '2026-09-22')).toBeNull();
  });

  it('takes the earliest breakfast that has a reading', () => {
    const mornings = [
      morning('2026-09-22', '09:00', 140),
      morning('2026-09-22', '06:30', null),
      morning('2026-09-22', '07:30', 104),
    ];
    expect(morningReading(mornings, '2026-09-22')).toBe(104);
  });

  it('goes by the date the meal belongs to, not by its timestamp', () => {
    const belongsToThe22nd: MorningMeal = {
      slot: 'breakfast',
      eatenOn: '2026-09-22',
      eatenAt: at('2026-09-21', '23:50'),
      glucoseBefore: 104,
    };
    expect(morningReading([belongsToThe22nd], '2026-09-22')).toBe(104);
    expect(morningReading([belongsToThe22nd], '2026-09-21')).toBeNull();
  });
});

describe('nightRows', () => {
  it('lists the nights newest first, each with the next morning', () => {
    const rows = nightRows({
      nights: [night('2026-09-20', { units: 16 }), night('2026-09-21')],
      mornings: [morning('2026-09-22', '07:30', 104), morning('2026-09-21', '07:10', 151)],
    });
    expect(rows).toEqual([
      {
        nightOn: '2026-09-21',
        date: 'Mon 21',
        dose: '18 u',
        morning: { text: '104', band: 'in-range' },
      },
      {
        nightOn: '2026-09-20',
        date: 'Sun 20',
        dose: '16 u',
        morning: { text: '151', band: 'elevated' },
      },
    ]);
  });

  it('leaves the morning out when nobody measured it', () => {
    const rows = nightRows({
      nights: [night('2026-09-21')],
      mornings: [morning('2026-09-21', '07:10', 151), morning('2026-09-22', '12:30', 131, 'lunch')],
    });
    expect(rows[0]?.morning).toBeNull();
  });

  it('reaches across a month end for the next morning', () => {
    const rows = nightRows({
      nights: [night('2026-09-30')],
      mornings: [morning('2026-10-01', '07:30', 66)],
    });
    expect(rows[0]).toMatchObject({ date: 'Wed 30', morning: { text: '66', band: 'low' } });
  });

  it("lists every night it is given: the window of five is the store's to apply", () => {
    const nights = ['01', '02', '03', '04', '05', '06', '07'].map((day) => night(`2026-09-${day}`));
    expect(NIGHT_WINDOW).toBe(5);
    expect(nightRows({ nights, mornings: [] })).toHaveLength(7);
  });

  it('names the dash an unmeasured morning is drawn as', () => {
    expect(MORNING_UNMEASURED).toBe('\u2014');
  });
});

describe('shortNightDate', () => {
  it('writes the weekday and the day from the fixed vocabulary', () => {
    expect(shortNightDate('2026-09-21')).toBe('Mon 21');
    expect(shortNightDate('2026-09-01')).toBe('Tue 1');
    expect(shortNightDate('2026-12-27')).toBe('Sun 27');
  });
});

describe('night drafts', () => {
  it('opens a new draft on the current clock time, with nothing else filled in', () => {
    expect(newNightDraft('2026-09-21', at('2026-09-21', '22:07'))).toEqual({
      nightId: null,
      date: '2026-09-21',
      units: '',
      takenAt: '22:07',
      bedtimeGlucose: '',
      foods: [],
    });
  });

  it('reopens a recorded night as text, keeping its id', () => {
    const recorded = night('2026-09-21', {
      id: 'n1',
      units: 18,
      bedtimeGlucose: 96,
      foods: [portion('Biscuit', 2, 'pc', 'carb-heavy')],
    });
    expect(nightDraftFrom(recorded, '2026-09-21')).toEqual({
      nightId: 'n1',
      date: '2026-09-21',
      units: '18',
      takenAt: '22:30',
      bedtimeGlucose: '96',
      foods: [{ name: 'Biscuit', foodType: 'carb-heavy', amount: '2', unit: 'pc' }],
    });
  });

  it('reads a night with no time, no reading and no foods as empty fields', () => {
    const recorded = night('2026-09-21', { units: 17.5, takenAt: null, bedtimeGlucose: null });
    expect(nightDraftFrom(recorded, '2026-09-21')).toMatchObject({
      units: '17.5',
      takenAt: '',
      bedtimeGlucose: '',
      foods: [],
    });
  });

  it('takes the date it is given, not the date of the night', () => {
    expect(nightDraftFrom(night('2026-09-21'), '2026-09-25').date).toBe('2026-09-25');
  });
});

describe('nightDraftRefusal', () => {
  it('requires a dose above zero and nothing else', () => {
    expect(nightDraftRefusal(draft({ units: '' }))).toBe(NO_DOSE_REFUSAL);
    expect(nightDraftRefusal(draft({ units: '0' }))).toBe('Enter the dose.');
    expect(nightDraftRefusal(draft({ units: '-1' }))).toBe(NO_DOSE_REFUSAL);
    expect(nightDraftRefusal(draft({ units: 'abc' }))).toBe(NO_DOSE_REFUSAL);
    expect(nightDraftRefusal(draft({ units: '0.5' }))).toBeNull();
    expect(nightDraftRefusal(draft({ takenAt: '', bedtimeGlucose: '' }))).toBeNull();
  });
});

describe('nightRecording', () => {
  it('is nothing for a refused draft', () => {
    expect(nightRecording(draft({ units: '' }))).toBeNull();
  });

  it('turns the text into numbers and the time into a local instant on the draft date', () => {
    expect(
      nightRecording(
        draft({ nightId: 'n1', units: '17.5', bedtimeGlucose: '104.6', foods: [foodDraft()] }),
      ),
    ).toEqual({
      id: 'n1',
      nightOn: '2026-09-21',
      units: 17.5,
      takenAt: at('2026-09-21', '22:30'),
      bedtimeGlucose: 105,
      foods: [{ name: 'Chicken rice', foodType: 'mixed dish', amount: 250, unit: 'g' }],
    });
  });

  it('leaves a time or a reading that was not entered unrecorded', () => {
    expect(nightRecording(draft({ takenAt: '', bedtimeGlucose: '' }))).toMatchObject({
      takenAt: null,
      bedtimeGlucose: null,
    });
    expect(nightRecording(draft({ takenAt: '2230' }))?.takenAt).toBeNull();
    expect(nightRecording(draft({ bedtimeGlucose: 'abc' }))?.bedtimeGlucose).toBeNull();
  });

  it('takes a clock time that does not exist and rolls it into the next day', () => {
    expect(nightRecording(draft({ takenAt: '25:99' }))?.takenAt).toEqual(at('2026-09-22', '02:39'));
  });
});
