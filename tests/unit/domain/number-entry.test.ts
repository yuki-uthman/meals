import { describe, expect, it } from 'vitest';
import { DOSE_STEP, stepDose } from '../../../src/domain/number-entry';

describe('stepDose', () => {
  it('moves by one unit', () => {
    expect(DOSE_STEP).toBe(1);
    expect(stepDose('2', 1)).toBe('3');
    expect(stepDose('3', -1)).toBe('2');
    expect(stepDose('2', 3)).toBe('5');
  });

  it('keeps a half unit and writes a whole dose whole', () => {
    expect(stepDose('2.5', 1)).toBe('3.5');
    expect(stepDose('2.50', 1)).toBe('3.5');
    expect(stepDose('2.0', 1)).toBe('3');
  });

  it('reads an empty or unreadable field as zero', () => {
    expect(stepDose('', 1)).toBe('1');
    expect(stepDose('abc', 1)).toBe('1');
    expect(stepDose(' 4 ', 1)).toBe('5');
  });

  it('never goes below zero', () => {
    expect(stepDose('0', -1)).toBe('0');
    expect(stepDose('', -1)).toBe('0');
    expect(stepDose('0.5', -1)).toBe('0');
  });
});
