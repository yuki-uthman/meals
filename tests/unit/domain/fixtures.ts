import type { FoodPortion, FoodType, Meal, MealSlot } from '../../../src/domain/entry';
import type { FoodDraft, MealDraft } from '../../../src/domain/meal-draft';
import type { MealInstance } from '../../../src/domain/meal-identity';

// Builders for the unit tests. Every date is built from local calendar parts, so
// a test reads the same in any timezone the suite runs in.

/** A local instant on a calendar date: at('2026-09-10', '19:05'). */
export const at = (date: string, time = '12:00'): Date => {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
};

export const portion = (
  name: string,
  amount: number | null = null,
  unit: string | null = null,
  foodType: FoodType | null = 'mixed dish',
): FoodPortion => ({ name, foodType, amount, unit });

export const CHICKEN_RICE = portion('Chicken rice', 250, 'g');

let nextId = 0;

/** A recorded meal as the lookups read it. Its day and its clock agree unless told otherwise. */
export const instance = (
  eatenOn: string,
  time: string,
  fields: Partial<MealInstance> = {},
): MealInstance => {
  nextId += 1;
  return {
    id: `meal-${nextId}`,
    slot: 'dinner',
    eatenOn,
    eatenAt: at(eatenOn, time),
    glucoseBefore: 110,
    glucoseAfter: 142,
    insulinUnits: 6,
    foods: [CHICKEN_RICE],
    ...fields,
  };
};

/** A recorded meal as Today and the meal form read it. */
export const meal = (slot: MealSlot, eatenAt: Date, fields: Partial<Meal> = {}): Meal => {
  nextId += 1;
  return {
    id: `meal-${nextId}`,
    slot,
    eatenAt,
    glucoseBefore: 110,
    glucoseAfter: 142,
    insulinUnits: 6,
    exerciseContext: 'none',
    note: null,
    foods: [CHICKEN_RICE],
    ...fields,
  };
};

export const foodDraft = (fields: Partial<FoodDraft> = {}): FoodDraft => ({
  name: 'Chicken rice',
  foodType: 'mixed dish',
  amount: '250',
  unit: 'g',
  ...fields,
});

export const mealDraft = (fields: Partial<MealDraft> = {}): MealDraft => ({
  mealId: null,
  copiedFrom: null,
  date: '2026-09-20',
  slot: 'dinner',
  time: '19:05',
  glucoseBefore: '120',
  glucoseAfter: '',
  insulinUnits: '6',
  exerciseContext: 'none',
  note: '',
  foods: [foodDraft()],
  ...fields,
});

/** The runtime's own short date, which is how three domain functions write one today. */
export const runtimeShortDate = (date: Date): string =>
  date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
