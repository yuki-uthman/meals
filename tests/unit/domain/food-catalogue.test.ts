import { describe, expect, it } from 'vitest';
import {
  ALREADY_OWNED,
  CHOOSE_OR_CREATE,
  catalogueFoodLabel,
  createFoodLabel,
  exactlyNamedFood,
  MATCH_LIMIT,
  matchingFoods,
  NEEDS_TYPE,
  normalisedName,
  ownedFood,
  withCatalogueFood,
  type CatalogueFood,
} from '../../../src/domain/food-catalogue';
import { at } from './fixtures';

const food = (name: string, fields: Partial<CatalogueFood> = {}): CatalogueFood => ({
  id: `food-${name}`,
  name,
  foodType: 'mixed dish',
  addedAt: at('2026-09-01'),
  lastEatenAt: null,
  ...fields,
});

describe('normalisedName', () => {
  it('trims and lower-cases, and leaves spacing inside the name alone', () => {
    expect(normalisedName('  Oats ')).toBe('oats');
    expect(normalisedName('CHICKEN RICE')).toBe('chicken rice');
    expect(normalisedName('Chicken  rice')).toBe('chicken  rice');
  });
});

describe('matchingFoods', () => {
  const rice = food('Chicken rice', { lastEatenAt: at('2026-09-05') });
  const fried = food('Fried rice', { lastEatenAt: at('2026-09-08') });
  const oats = food('Oats', { addedAt: at('2026-09-09') });

  it('offers the foods whose name contains the text, most recently used first', () => {
    expect(matchingFoods([rice, oats, fried], ' RICE ')).toEqual([fried, rice]);
  });

  it('orders a food never eaten by when it was added', () => {
    expect(matchingFoods([rice, fried, oats], '')).toEqual([oats, fried, rice]);
  });

  it('offers no more than eight', () => {
    const many = Array.from({ length: 12 }, (_unused, index) =>
      food(`Rice ${index}`, { addedAt: at('2026-09-01', `10:${String(index).padStart(2, '0')}`) }),
    );
    expect(MATCH_LIMIT).toBe(8);
    expect(matchingFoods(many, 'rice').map((found) => found.name)).toEqual([
      'Rice 11',
      'Rice 10',
      'Rice 9',
      'Rice 8',
      'Rice 7',
      'Rice 6',
      'Rice 5',
      'Rice 4',
    ]);
  });

  it('does not reorder the catalogue it was given', () => {
    const catalogue = [rice, oats, fried];
    matchingFoods(catalogue, '');
    expect(catalogue).toEqual([rice, oats, fried]);
  });
});

describe('which food a typed name already is', () => {
  const catalogue = [food('Chicken rice'), food('Oats')];

  it('is exactly named only character for character, once trimmed', () => {
    expect(exactlyNamedFood(catalogue, ' Chicken rice ')?.name).toBe('Chicken rice');
    expect(exactlyNamedFood(catalogue, 'CHICKEN RICE')).toBeNull();
    expect(exactlyNamedFood(catalogue, 'Chicken')).toBeNull();
  });

  it('is owned when it differs only in case or outer spacing', () => {
    expect(ownedFood(catalogue, ' CHICKEN RICE ')?.name).toBe('Chicken rice');
    expect(ownedFood(catalogue, 'Chicken  rice')).toBeNull();
    expect(ownedFood(catalogue, 'Noodles')).toBeNull();
  });
});

describe('catalogue wording', () => {
  it('names a food with its type, and the offer to create one', () => {
    expect(catalogueFoodLabel(food('Chicken rice'))).toBe('Chicken rice · Mixed dish');
    expect(createFoodLabel('  Chicken rice ')).toBe('Create "Chicken rice"');
  });

  it('keeps the three refusals', () => {
    expect(ALREADY_OWNED).toBe('You already have that food.');
    expect(NEEDS_TYPE).toBe('Choose a type for this food.');
    expect(CHOOSE_OR_CREATE).toBe('Choose one of your foods, or create this one.');
  });
});

describe('withCatalogueFood', () => {
  it('adds the new food at the end and leaves the catalogue it was given alone', () => {
    const catalogue = [food('Oats')];
    const added = food('Banana');
    expect(withCatalogueFood(catalogue, added)).toEqual([food('Oats'), added]);
    expect(catalogue).toHaveLength(1);
  });
});
