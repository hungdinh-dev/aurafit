import type { Href } from 'expo-router';

import type { SFSymbol } from '@/ui';

/**
 * Tools hub (ToolsHub mockup): sections and the calculators in them. Add a calculator by adding
 * an entry here plus its `tools:hub.tools.<id>` strings. The 1RM row of the mockup is not built
 * yet, so it is not listed.
 */
export type ToolSection = 'energy' | 'nutrition' | 'training';
export type ToolId = 'tdee' | 'body' | 'macro' | 'water' | 'mealplan' | 'recipes' | 'plates';
export type IconColor = 'blue' | 'indigo' | 'green' | 'orange' | 'red' | 'pink' | 'teal' | 'gray' | 'mint';

export type ToolEntry = {
  id: ToolId;
  section: ToolSection;
  icon: SFSymbol;
  color: IconColor;
  href: Href;
  /** Works without an account (listed on the hub when signed out). */
  public: boolean;
};

export const TOOL_SECTIONS: readonly ToolSection[] = ['energy', 'nutrition', 'training'];

export const TOOLS: readonly ToolEntry[] = [
  { id: 'tdee', section: 'energy', icon: 'flame.fill', color: 'orange', href: '/tools/tdee' as Href, public: true },
  // CAL-04: BMI (Asian cut-offs), body fat by tape (US Navy), healthy weight range.
  { id: 'body', section: 'energy', icon: 'figure.arms.open', color: 'teal', href: '/tools/body' as Href, public: true },
  // CAL-03: kcal → protein / carb / fat, per meal.
  { id: 'macro', section: 'nutrition', icon: 'chart.bar.fill', color: 'indigo', href: '/tools/macro' as Href, public: true },
  // CAL-05: water, protein and fiber per day.
  { id: 'water', section: 'nutrition', icon: 'drop.fill', color: 'blue', href: '/tools/water' as Href, public: true },
  // PLN-01…03, 05: weekly meal plan and grocery list (needs an account: the plan is stored).
  { id: 'mealplan', section: 'nutrition', icon: 'calendar', color: 'green', href: '/meal-plan' as Href, public: false },
  // PLN-04: recipes (static content, readable without an account).
  { id: 'recipes', section: 'nutrition', icon: 'fork.knife', color: 'orange', href: '/recipes' as Href, public: true },
  // Plate calculator inside "Kho dụng cụ" (GymProfile mockup, WRK-18) – reads the saved gym profile.
  { id: 'plates', section: 'training', icon: 'dumbbell.fill', color: 'indigo', href: '/workout/gym' as Href, public: false },
];

/** Tools of a section shown to this user. */
export function toolsIn(section: ToolSection, signedIn: boolean): ToolEntry[] {
  return TOOLS.filter((tool) => tool.section === section && (signedIn || tool.public));
}
