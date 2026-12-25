import { describe, expect, it } from 'vitest';
import { changeBand, levelBand } from '../../../src/domain/band';

describe('changeBand', () => {
  it.each([
    [-120, 'dropped'],
    [-41, 'dropped'],
    [-40, 'dropped'],
    [-39, 'stable'],
    [0, 'stable'],
    [30, 'stable'],
    [31, 'rose'],
    [60, 'rose'],
    [61, 'rose-high'],
    [300, 'rose-high'],
  ] as const)('a change of %d is %s', (change, band) => {
    expect(changeBand(change)).toBe(band);
  });

  it('closes each boundary on the band below, so a fraction past it is the band above', () => {
    expect(changeBand(-39.5)).toBe('stable');
    expect(changeBand(30.5)).toBe('rose');
    expect(changeBand(60.5)).toBe('rose-high');
  });

  it('puts a value that is not a number in the top band', () => {
    expect(changeBand(Number.NaN)).toBe('rose-high');
  });
});

describe('levelBand', () => {
  it.each([
    [0, 'low'],
    [69, 'low'],
    [70, 'in-range'],
    [140, 'in-range'],
    [141, 'elevated'],
    [180, 'elevated'],
    [181, 'high'],
    [260, 'high'],
    [2000, 'high'],
  ] as const)('a reading of %d is %s', (reading, band) => {
    expect(levelBand(reading)).toBe(band);
  });

  it('closes each boundary on the band below, so a fraction past it is the band above', () => {
    expect(levelBand(69.9)).toBe('low');
    expect(levelBand(140.5)).toBe('elevated');
    expect(levelBand(180.5)).toBe('high');
  });

  it('puts a value that is not a number in the top band', () => {
    expect(levelBand(Number.NaN)).toBe('high');
  });
});
