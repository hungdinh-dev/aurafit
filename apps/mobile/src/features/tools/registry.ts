import type { Href } from 'expo-router';

import type { SFSymbol } from '@/ui';

/**
 * Tools hub (ToolsHub mockup): sections and the calculators in them. Add a calculator by adding
 * an entry here plus its `tools:hub.tools.<id>` strings. Body index, macro, water and 1RM tools
 * from the mockup are not built yet, so they are not listed.
 */
export type ToolSection = 'energy' | 'training';
export type ToolId = 'tdee' | 'plates';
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

export const TOOL_SECTIONS: readonly ToolSection[] = ['energy', 'training'];

export const TOOLS: readonly ToolEntry[] = [
  { id: 'tdee', section: 'energy', icon: 'flame.fill', color: 'orange', href: '/tools/tdee' as Href, public: true },
  // Plate calculator inside "Kho dụng cụ" (GymProfile mockup, WRK-18) – reads the saved gym profile.
  { id: 'plates', section: 'training', icon: 'dumbbell.fill', color: 'indigo', href: '/workout/gym' as Href, public: false },
];

/** Tools of a section shown to this user. */
export function toolsIn(section: ToolSection, signedIn: boolean): ToolEntry[] {
  return TOOLS.filter((tool) => tool.section === section && (signedIn || tool.public));
}
