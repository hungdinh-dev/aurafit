/**
 * Nutrition logic (NUT-01, 03, 09, 10, 11): BMR/TDEE, targets with safety floor, macros,
 * weekly budget, free-day quote, goal ETA, "what to eat now", meal totals, clarifying
 * question adjustments, and manual logging (built-in food database, search, servings, quick
 * add / custom foods), and meal planning (PLN-01…05: recipes, weekly plan, swaps, grocery list).
 * Pure functions, no I/O.
 */
export * from './types';
export * from './energy';
export * from './activityBonus';
export * from './moveTarget';
export * from './targets';
export * from './plan';
export * from './nutrients';
export * from './clarifications';
export * from './weeklyBudget';
export * from './freeDay';
export * from './eta';
export * from './suggest';
export * from './calculator';
export * from './bodyIndices';
export * from './macroCalculator';
export * from './dailyNeeds';
export * from './foodDb';
export * from './foodSearch';
export * from './servings';
export * from './portionEstimate';
export * from './foodScore';
export * from './micros';
export * from './manualFood';
export * from './extras';
export * from './foodExtras';
export * from './builtinExtras';
export * from './recipes';
export * from './mealPlan';
export * from './grocery';
