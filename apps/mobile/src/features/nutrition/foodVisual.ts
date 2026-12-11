/**
 * A visual for a food without its own photo: an emoji picked from the dish name (most specific
 * first), else from its database category, else a plate. Emoji come from the system font, so no
 * image licence is involved; the user's own meal photo always wins where there is one.
 */
import { nutrition } from '@aurafit/core';

export type FoodCategory = nutrition.FoodCategory;

export const CATEGORY_EMOJI: Readonly<Record<FoodCategory, string>> = {
  noodleSoup: '🍜',
  noodleDry: '🍝',
  rice: '🍚',
  breadSticky: '🥖',
  protein: '🍗',
  vegetable: '🥬',
  fruit: '🍉',
  drink: '🧋',
  snack: '🍰',
  dairyGym: '🥛',
  condiment: '🧂',
};

export const DEFAULT_FOOD_EMOJI = '🍽️';

/**
 * Keyword → emoji, checked in order on the accent-free lower-case name (`foldText`). Whole-word
 * matches only, so "ca" (fish) does not match "cafe".
 */
const KEYWORDS: readonly (readonly [readonly string[], string])[] = [
  [['ca phe', 'cafe', 'coffee', 'bac xiu', 'espresso', 'latte', 'cappuccino'], '☕'],
  [['tra sua', 'milk tea', 'tran chau', 'boba'], '🧋'],
  [['matcha', 'tra xanh', 'tra da', 'tra dao', 'tra chanh', 'green tea', 'tea', 'tra'], '🍵'],
  [['bia', 'beer'], '🍺'],
  [['ruou vang', 'wine'], '🍷'],
  [['ruou', 'soju', 'whisky', 'vodka'], '🥃'],
  [['coca', 'cola', 'pepsi', 'nuoc ngot', 'soda', 'sting', 'red bull', 'nuoc tang luc', 'energy drink'], '🥤'],
  [['nuoc ep', 'sinh to', 'smoothie', 'juice', 'nuoc mia', 'nuoc cam'], '🧃'],
  [['sua chua', 'yogurt', 'yaourt'], '🥣'],
  [['whey', 'protein shake', 'mass gainer'], '💪'],
  [['sua', 'milk'], '🥛'],
  [['pho', 'bun bo', 'bun rieu', 'hu tieu', 'mi quang', 'banh canh', 'mien', 'mi nuoc', 'ramen', 'noodle soup'], '🍜'],
  [['mi xao', 'mi tron', 'spaghetti', 'pasta', 'mi y'], '🍝'],
  [['bun cha', 'bun thit nuong', 'bun', 'vermicelli'], '🍜'],
  [['chao', 'porridge', 'yen mach', 'oat', 'oatmeal', 'congee'], '🥣'],
  [['com tam', 'com chien', 'com', 'rice'], '🍚'],
  [['xoi', 'sticky rice', 'onigiri'], '🍙'],
  [['banh mi', 'bread', 'sandwich', 'baguette', 'toast'], '🥖'],
  [['banh xeo', 'pancake'], '🥞'],
  [['goi cuon', 'cha gio', 'nem ran', 'spring roll', 'nem'], '🌯'],
  [['pizza'], '🍕'],
  [['burger', 'hamburger'], '🍔'],
  [['khoai tay chien', 'fries', 'snack', 'chips', 'bim bim'], '🍟'],
  [['trung', 'egg', 'hot vit lon', 'balut'], '🥚'],
  [['tom', 'shrimp', 'prawn'], '🦐'],
  [['cua', 'ghe', 'crab'], '🦀'],
  [['muc', 'squid', 'bach tuoc', 'octopus'], '🦑'],
  [['ca chua', 'tomato'], '🍅'],
  [['ca hoi', 'salmon', 'ca ngu', 'tuna', 'ca', 'fish'], '🐟'],
  [['ga', 'chicken', 'vit', 'duck'], '🍗'],
  [['trai bo', 'sinh to bo', 'avocado'], '🥑'],
  [['bo', 'beef', 'steak', 'bit tet'], '🥩'],
  [['suon', 'heo', 'lon', 'thit', 'pork', 'xuc xich', 'lap xuong', 'sausage', 'gio', 'cha lua', 'pate'], '🍖'],
  [['dau phu', 'dau hu', 'tofu'], '🧈'],
  [['dau phong', 'lac', 'peanut', 'hat dieu', 'cashew', 'hanh nhan', 'almond', 'hat', 'nuts', 'seeds'], '🥜'],
  [['salad', 'goi'], '🥗'],
  [['canh', 'soup', 'lau', 'hotpot'], '🍲'],
  [['rau', 'cai', 'bong cai', 'broccoli', 'vegetable', 'muong', 'dua leo', 'cucumber'], '🥬'],
  [['khoai lang', 'sweet potato', 'khoai'], '🍠'],
  [['bap', 'ngo', 'corn'], '🌽'],
  [['chuoi', 'banana'], '🍌'],
  [['tao', 'apple'], '🍎'],
  [['cam', 'quyt', 'orange'], '🍊'],
  [['xoai', 'mango'], '🥭'],
  [['dua hau', 'watermelon'], '🍉'],
  [['nho xanh', 'nho do', 'nho tim', 'grape'], '🍇'],
  [['dau tay', 'strawberry'], '🍓'],
  [['thom', 'khom', 'pineapple'], '🍍'],
  [['le', 'pear'], '🍐'],
  [['dao', 'peach'], '🍑'],
  [['chanh', 'lemon', 'lime'], '🍋'],
  [['nuoc dua', 'dua tuoi', 'coconut'], '🥥'],
  [['kem', 'ice cream'], '🍨'],
  [['che', 'dessert'], '🍧'],
  [['socola', 'chocolate'], '🍫'],
  [['banh ngot', 'banh kem', 'cake', 'banh bong lan', 'flan', 'banh flan'], '🍰'],
  [['banh quy', 'cookie', 'biscuit'], '🍪'],
  [['keo', 'candy'], '🍬'],
  [['banh bao', 'dumpling', 'ha cao', 'sui cao'], '🥟'],
  [['banh'], '🥮'],
  [['nuoc mam', 'nuoc cham', 'xi dau', 'soy sauce', 'tuong', 'muoi', 'salt', 'gia vi'], '🧂'],
  [['dau an', 'oil', 'mo', 'lard', 'bo thuc vat', 'butter'], '🫒'],
  [['mat ong', 'honey', 'duong', 'sugar'], '🍯'],
];

const fold = (s: string) =>
  ` ${nutrition
    .foldText(s)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

const COMPILED = KEYWORDS.map(([words, emoji]) => ({ words: words.map((w) => ` ${w} `), emoji }));

/** Emoji for a dish name, or null when no keyword matches. */
export function emojiForName(name: string): string | null {
  const text = fold(name);
  for (const k of COMPILED) if (k.words.some((w) => text.includes(w))) return k.emoji;
  return null;
}

const CATEGORY_BY_ID = new Map(nutrition.FOOD_DB.map((f) => [f.id, f.category]));

export function categoryOfBuiltin(id: string | null | undefined): FoodCategory | null {
  return id ? (CATEGORY_BY_ID.get(id) ?? null) : null;
}

export interface FoodVisual {
  emoji: string;
  category: FoodCategory | null;
}

/** The emoji and category to draw for a food (name first, then its database category). */
export function foodVisual(input: { name: string; builtinId?: string | null; category?: FoodCategory | null }): FoodVisual {
  const category = input.category ?? categoryOfBuiltin(input.builtinId);
  const emoji = emojiForName(input.name) ?? (category ? CATEGORY_EMOJI[category] : DEFAULT_FOOD_EMOJI);
  return { emoji, category };
}

/** The dish to picture for a whole meal: the item with the most kcal. */
export function mainItemOf<T extends { name: string; kcal: number }>(items: readonly T[]): T | null {
  return items.reduce<T | null>((best, i) => (best == null || i.kcal > best.kcal ? i : best), null);
}
