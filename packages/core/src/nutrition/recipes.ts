/**
 * Starter recipes for meal planning (PLN-04): common Vietnamese home dishes, written by AuraFit.
 *
 * Nutrition is NEVER typed in per recipe: it is computed from the ingredients (raw, edible part,
 * grams) – Σ grams × value per 100 g ÷ 100 ÷ servings. Cooking changes weight (water), not energy,
 * so raw values are the right base; all listed oil is counted as eaten (conservative).
 *
 * Ingredient values per 100 g:
 * - `food`: taken from the built-in food database (foodDb.ts) when it has the same raw / ready
 *   ingredient (vegetables, egg, tofu, oil, fish sauce…): value ÷ serving grams × 100.
 * - otherwise listed here with their source: USDA FoodData Central (SR Legacy, raw items) or the
 *   Vietnamese food composition table (Viện Dinh dưỡng, Bảng thành phần thực phẩm Việt Nam, 2007).
 *   Where the Vietnamese table has no sodium, the note says which USDA item it was taken from.
 *
 * Prices are rough Vietnamese market estimates (VND per kg or litre, 2026) used only to compare
 * a plan against the user's budget; the UI always labels them as estimates.
 */
import { builtinFoodById } from './foodDb';
import type { Nutrients } from './types';

/** Grocery aisles ("quầy") of the shopping list, in display order. */
export const GROCERY_AISLES = ['produce', 'meat', 'dry', 'dairy', 'spice', 'other'] as const;
export type GroceryAisle = (typeof GROCERY_AISLES)[number];

/**
 * What a dish contains, for "Không ăn và dị ứng" and diet styles. `meat` = any animal flesh
 * (meat, poultry, fish, seafood) – vegetarian plans exclude it, eggs and dairy stay allowed.
 */
export const FOOD_TAGS = [
  'meat',
  'fish',
  'shellfish',
  'dairy',
  'egg',
  'peanut',
  'soy',
  'gluten',
  'beef',
  'pork',
  'offal',
  'cilantro',
] as const;
export type FoodTag = (typeof FOOD_TAGS)[number];

/** Market units the UI translates ("2 quả", "1 bó", "2 thìa canh"). */
export type MarketUnit =
  | 'piece'
  | 'fruit'
  | 'bulb'
  | 'clove'
  | 'stalk'
  | 'bunch'
  | 'head'
  | 'block'
  | 'carton'
  | 'tbsp'
  | 'tsp';

export interface RecipeIngredient {
  id: string;
  name: string;
  nameEn: string;
  aisle: GroceryAisle;
  /** Nutrients per 100 g (ml for liquids, taken as 1 g/ml). */
  per100: Nutrients;
  /** Where `per100` comes from. */
  source: string;
  tags: readonly FoodTag[];
  /** Typical market unit and the grams of one unit; spoons are 15 ml (tbsp) / 5 ml (tsp). */
  market: { unit: MarketUnit; grams: number } | null;
  liquid: boolean;
  /** Estimated market price, VND per kg (per litre for liquids). */
  priceVndPerKg: number;
}

const USDA = 'USDA FoodData Central (SR Legacy)';
const VN = 'Bảng thành phần thực phẩm Việt Nam (Viện Dinh dưỡng, 2007)';

/** [kcal, protein g, carb g, fat g, fiber g, sugar g, sodium mg] per 100 g – same order as foodDb. */
type Per100 = readonly [number, number, number, number, number, number, number];
type IngredientRow = {
  id: string;
  name: string;
  nameEn: string;
  aisle: GroceryAisle;
  /** Values per 100 g with their source, or a built-in food to derive them from. */
  from: { values: Per100; source: string } | { food: string };
  tags?: readonly FoodTag[];
  market?: { unit: MarketUnit; grams: number };
  liquid?: boolean;
  price: number;
};

const ROWS: readonly IngredientRow[] = [
  // Meat, fish, eggs, tofu
  { id: 'uc-ga', name: 'Ức gà phi lê', nameEn: 'Chicken breast fillet', aisle: 'meat', from: { values: [120, 22.5, 0, 2.6, 0, 0, 45], source: `${USDA}: Chicken, broilers or fryers, breast, meat only, raw` }, tags: ['meat'], market: { unit: 'piece', grams: 150 }, price: 95_000 },
  { id: 'dui-ga', name: 'Má đùi gà bỏ da', nameEn: 'Skinless chicken thigh', aisle: 'meat', from: { values: [121, 19.7, 0, 4.1, 0, 0, 95], source: `${USDA}: Chicken, broilers or fryers, thigh, meat only, raw` }, tags: ['meat'], price: 100_000 },
  { id: 'heo-nac', name: 'Thịt heo nạc', nameEn: 'Lean pork', aisle: 'meat', from: { values: [139, 19, 0, 7, 0, 0, 60], source: `${VN}: Thịt lợn nạc; natri theo ${USDA}: Pork, fresh, loin, separable lean only, raw` }, tags: ['meat', 'pork'], price: 140_000 },
  { id: 'bo-nac', name: 'Thịt bò nạc', nameEn: 'Lean beef', aisle: 'meat', from: { values: [118, 21, 0, 3.8, 0, 0, 55], source: `${VN}: Thịt bò loại I; natri theo ${USDA}: Beef, round, lean only, raw` }, tags: ['meat', 'beef'], price: 280_000 },
  { id: 'ca-loc', name: 'Cá lóc (phi lê, khúc)', nameEn: 'Snakehead fish', aisle: 'meat', from: { values: [97, 18.2, 0, 2.7, 0, 0, 52], source: `${VN}: Cá quả; natri theo ${USDA}: Fish, tilapia, raw` }, tags: ['meat', 'fish'], price: 90_000 },
  { id: 'tom', name: 'Tôm (bóc vỏ)', nameEn: 'Shrimp, peeled', aisle: 'meat', from: { values: [85, 20.1, 0, 0.5, 0, 0, 119], source: `${USDA}: Crustaceans, shrimp, raw` }, tags: ['meat', 'shellfish'], price: 220_000 },
  { id: 'trung-ga', name: 'Trứng gà', nameEn: 'Eggs', aisle: 'dairy', from: { food: 'trung-luoc' }, tags: ['egg'], market: { unit: 'fruit', grams: 50 }, price: 70_000 },
  { id: 'dau-phu', name: 'Đậu phụ', nameEn: 'Tofu', aisle: 'dairy', from: { food: 'dau-phu' }, tags: ['soy'], market: { unit: 'block', grams: 150 }, price: 30_000 },
  // Staples
  { id: 'gao-trang', name: 'Gạo trắng', nameEn: 'White rice', aisle: 'dry', from: { values: [365, 7.1, 80, 0.7, 1.3, 0.1, 5], source: `${USDA}: Rice, white, long-grain, regular, raw, enriched` }, price: 20_000 },
  { id: 'gao-lut', name: 'Gạo lứt', nameEn: 'Brown rice', aisle: 'dry', from: { values: [367, 7.5, 76, 3.2, 3.6, 0.9, 7], source: `${USDA}: Rice, brown, long-grain, raw` }, price: 35_000 },
  { id: 'bun-tuoi', name: 'Bún tươi', nameEn: 'Fresh rice vermicelli', aisle: 'dry', from: { values: [110, 1.7, 25.7, 0, 0.5, 0, 0], source: `${VN}: Bún (không có natri trong bảng; bún gạo gần như không muối)` }, price: 20_000 },
  { id: 'yen-mach', name: 'Yến mạch cán dẹt', nameEn: 'Rolled oats', aisle: 'dry', from: { food: 'yen-mach' }, tags: ['gluten'], price: 100_000 },
  { id: 'me-rang', name: 'Mè rang', nameEn: 'Toasted sesame seeds', aisle: 'dry', from: { values: [573, 17.7, 23.5, 49.7, 11.8, 0.3, 11], source: `${USDA}: Seeds, sesame seeds, whole, dried` }, market: { unit: 'tbsp', grams: 9 }, price: 120_000 },
  // Dairy
  { id: 'sua-tuoi', name: 'Sữa tươi không đường', nameEn: 'Unsweetened milk', aisle: 'dairy', from: { food: 'sua-tuoi-khong-duong' }, tags: ['dairy'], market: { unit: 'carton', grams: 180 }, liquid: true, price: 35_000 },
  // Vegetables and fruit
  { id: 'rau-muong', name: 'Rau muống', nameEn: 'Water spinach', aisle: 'produce', from: { values: [19, 2.6, 3.1, 0.2, 2.1, 0, 113], source: `${USDA}: Swamp cabbage (skunk cabbage), raw` }, market: { unit: 'bunch', grams: 400 }, price: 25_000 },
  { id: 'bap-cai', name: 'Bắp cải', nameEn: 'Cabbage', aisle: 'produce', from: { values: [25, 1.3, 5.8, 0.1, 2.5, 3.2, 18], source: `${USDA}: Cabbage, raw` }, market: { unit: 'head', grams: 800 }, price: 18_000 },
  { id: 'cai-thia', name: 'Cải thìa', nameEn: 'Bok choy', aisle: 'produce', from: { values: [13, 1.5, 2.2, 0.2, 1, 1.2, 65], source: `${USDA}: Cabbage, chinese (pak-choi), raw` }, price: 25_000 },
  { id: 'bong-cai', name: 'Bông cải xanh', nameEn: 'Broccoli', aisle: 'produce', from: { food: 'bong-cai-xanh' }, market: { unit: 'head', grams: 350 }, price: 50_000 },
  { id: 'rau-ngot', name: 'Rau ngót', nameEn: 'Katuk leaves', aisle: 'produce', from: { values: [35, 5.3, 3.4, 0, 2.5, 0, 0], source: `${VN}: Rau ngót (không có natri trong bảng)` }, market: { unit: 'bunch', grams: 300 }, price: 30_000 },
  { id: 'bi-do', name: 'Bí đỏ', nameEn: 'Pumpkin', aisle: 'produce', from: { values: [26, 1, 6.5, 0.1, 0.5, 2.8, 1], source: `${USDA}: Pumpkin, raw` }, price: 20_000 },
  { id: 'ca-chua', name: 'Cà chua', nameEn: 'Tomatoes', aisle: 'produce', from: { food: 'ca-chua' }, market: { unit: 'fruit', grams: 120 }, price: 25_000 },
  { id: 'dua-leo', name: 'Dưa leo', nameEn: 'Cucumber', aisle: 'produce', from: { food: 'dua-leo' }, market: { unit: 'fruit', grams: 200 }, price: 20_000 },
  { id: 'ca-rot', name: 'Cà rốt', nameEn: 'Carrot', aisle: 'produce', from: { food: 'ca-rot' }, market: { unit: 'bulb', grams: 80 }, price: 20_000 },
  { id: 'gia-do', name: 'Giá đỗ', nameEn: 'Bean sprouts', aisle: 'produce', from: { food: 'gia-do' }, price: 20_000 },
  { id: 'xa-lach', name: 'Xà lách, rau sống', nameEn: 'Lettuce & herbs', aisle: 'produce', from: { food: 'rau-song' }, price: 40_000 },
  { id: 'can-tay', name: 'Cần tây', nameEn: 'Celery', aisle: 'produce', from: { values: [14, 0.7, 3, 0.2, 1.6, 1.3, 80], source: `${USDA}: Celery, raw` }, price: 40_000 },
  { id: 'dau-bap', name: 'Đậu bắp', nameEn: 'Okra', aisle: 'produce', from: { values: [33, 1.9, 7.5, 0.2, 3.2, 1.5, 7], source: `${USDA}: Okra, raw` }, market: { unit: 'fruit', grams: 15 }, price: 30_000 },
  { id: 'nam', name: 'Nấm (nấm rơm, nấm mỡ)', nameEn: 'Mushrooms', aisle: 'produce', from: { values: [22, 3.1, 3.3, 0.3, 1, 2, 5], source: `${USDA}: Mushrooms, white, raw` }, price: 60_000 },
  { id: 'dua', name: 'Dứa (thơm)', nameEn: 'Pineapple', aisle: 'produce', from: { food: 'dua' }, market: { unit: 'fruit', grams: 600 }, price: 20_000 },
  { id: 'chuoi', name: 'Chuối', nameEn: 'Banana', aisle: 'produce', from: { food: 'chuoi' }, market: { unit: 'fruit', grams: 118 }, price: 25_000 },
  { id: 'chanh', name: 'Chanh (nước cốt)', nameEn: 'Lime juice', aisle: 'produce', from: { values: [25, 0.4, 8.4, 0.1, 0.4, 1.7, 2], source: `${USDA}: Lime juice, raw` }, market: { unit: 'fruit', grams: 20 }, liquid: true, price: 30_000 },
  // Aromatics and spices
  { id: 'hanh-tay', name: 'Hành tây, hành tím', nameEn: 'Onion, shallot', aisle: 'spice', from: { values: [40, 1.1, 9.3, 0.1, 1.7, 4.2, 4], source: `${USDA}: Onions, raw` }, market: { unit: 'bulb', grams: 100 }, price: 25_000 },
  { id: 'toi', name: 'Tỏi', nameEn: 'Garlic', aisle: 'spice', from: { values: [149, 6.4, 33.1, 0.5, 2.1, 1, 17], source: `${USDA}: Garlic, raw` }, market: { unit: 'clove', grams: 5 }, price: 60_000 },
  { id: 'sa', name: 'Sả', nameEn: 'Lemongrass', aisle: 'spice', from: { values: [99, 1.8, 25.3, 0.5, 0, 0, 6], source: `${USDA}: Lemon grass (citronella), raw` }, market: { unit: 'stalk', grams: 15 }, price: 30_000 },
  { id: 'gung', name: 'Gừng', nameEn: 'Ginger', aisle: 'spice', from: { values: [80, 1.8, 17.8, 0.8, 2, 1.7, 13], source: `${USDA}: Ginger root, raw` }, price: 50_000 },
  { id: 'hanh-la', name: 'Hành lá', nameEn: 'Spring onions', aisle: 'spice', from: { values: [32, 1.8, 7.3, 0.2, 2.6, 2.3, 16], source: `${USDA}: Onions, spring or scallions (includes tops and bulb), raw` }, price: 40_000 },
  { id: 'ot', name: 'Ớt', nameEn: 'Chili', aisle: 'spice', from: { values: [40, 1.9, 8.8, 0.4, 1.5, 5.3, 9], source: `${USDA}: Peppers, hot chili, red, raw` }, market: { unit: 'fruit', grams: 5 }, price: 60_000 },
  { id: 'rau-thom', name: 'Ngò, rau om', nameEn: 'Cilantro & herbs', aisle: 'spice', from: { values: [23, 2.1, 3.7, 0.5, 2.8, 0.9, 46], source: `${USDA}: Coriander (cilantro) leaves, raw` }, tags: ['cilantro'], price: 60_000 },
  { id: 'me', name: 'Me chua', nameEn: 'Tamarind', aisle: 'spice', from: { values: [239, 2.8, 62.5, 0.6, 5.1, 57.4, 28], source: `${USDA}: Tamarinds, raw` }, price: 60_000 },
  { id: 'tieu', name: 'Tiêu xay', nameEn: 'Ground black pepper', aisle: 'spice', from: { values: [251, 10.4, 64, 3.3, 25.3, 0.6, 20], source: `${USDA}: Spices, pepper, black` }, price: 250_000 },
  { id: 'nuoc-mam', name: 'Nước mắm', nameEn: 'Fish sauce', aisle: 'spice', from: { food: 'nuoc-mam' }, tags: ['fish'], market: { unit: 'tbsp', grams: 15 }, liquid: true, price: 70_000 },
  { id: 'nuoc-tuong', name: 'Nước tương', nameEn: 'Soy sauce', aisle: 'spice', from: { food: 'nuoc-tuong' }, tags: ['soy', 'gluten'], market: { unit: 'tbsp', grams: 15 }, liquid: true, price: 40_000 },
  { id: 'dau-an', name: 'Dầu ăn', nameEn: 'Cooking oil', aisle: 'spice', from: { food: 'dau-an' }, market: { unit: 'tsp', grams: 5 }, liquid: true, price: 50_000 },
  { id: 'duong', name: 'Đường', nameEn: 'Sugar', aisle: 'spice', from: { food: 'duong' }, market: { unit: 'tsp', grams: 5 }, price: 25_000 },
];

function per100Of(row: IngredientRow): { per100: Nutrients; source: string } {
  if ('values' in row.from) {
    const v = row.from.values;
    return {
      per100: { kcal: v[0], protein_g: v[1], carb_g: v[2], fat_g: v[3], fiber_g: v[4], sugar_g: v[5], sodium_mg: v[6] },
      source: row.from.source,
    };
  }
  const food = builtinFoodById(row.from.food);
  if (!food) throw new Error(`recipe ingredient ${row.id}: unknown built-in food ${row.from.food}`);
  const f = 100 / food.serving.grams;
  return {
    per100: {
      kcal: food.kcal * f,
      protein_g: food.protein_g * f,
      carb_g: food.carb_g * f,
      fat_g: food.fat_g * f,
      fiber_g: food.fiber_g * f,
      sugar_g: food.sugar_g * f,
      sodium_mg: food.sodium_mg * f,
    },
    source: `AuraFit foodDb: ${food.id}`,
  };
}

export const RECIPE_INGREDIENTS: readonly RecipeIngredient[] = ROWS.map((row) => ({
  id: row.id,
  name: row.name,
  nameEn: row.nameEn,
  aisle: row.aisle,
  ...per100Of(row),
  tags: row.tags ?? [],
  market: row.market ?? null,
  liquid: row.liquid ?? false,
  priceVndPerKg: row.price,
}));

const INGREDIENT_BY_ID = new Map(RECIPE_INGREDIENTS.map((i) => [i.id, i]));

export function recipeIngredientById(id: string | null | undefined): RecipeIngredient | null {
  return (id && INGREDIENT_BY_ID.get(id)) || null;
}

// ---------------------------------------------------------------------------------------------
// Recipes

/** Where a recipe sits in a meal: món mặn, canh, rau, a one-dish meal, or breakfast. */
export type RecipeRole = 'main' | 'soup' | 'veg' | 'dish' | 'breakfast';

export interface LocalizedText {
  vi: string;
  en: string;
}

export interface Recipe {
  id: string;
  name: string;
  nameEn: string;
  role: RecipeRole;
  /** The ingredient amounts below make this many servings. */
  servings: number;
  prepMin: number;
  cookMin: number;
  difficulty: 'easy' | 'medium';
  /** Days it keeps in the fridge (≥ 2 = good for batch cooking / leftovers), 0 = eat fresh. */
  keepsDays: number;
  /** Pan- or deep-fried (left out by the "Ăn sạch" style). */
  fried?: boolean;
  ingredients: readonly { id: string; grams: number }[];
  steps: readonly (LocalizedText & { timerMin?: number })[];
  tip?: LocalizedText;
}

const R = (r: Recipe): Recipe => r;

export const RECIPES: readonly Recipe[] = [
  R({
    id: 'ga-ap-chao-sa',
    name: 'Ức gà áp chảo sả',
    nameEn: 'Lemongrass pan-seared chicken breast',
    role: 'main',
    servings: 2,
    prepMin: 15,
    cookMin: 15,
    difficulty: 'easy',
    keepsDays: 1,
    ingredients: [
      { id: 'uc-ga', grams: 300 },
      { id: 'sa', grams: 30 },
      { id: 'toi', grams: 10 },
      { id: 'ot', grams: 5 },
      { id: 'nuoc-mam', grams: 10 },
      { id: 'dau-an', grams: 10 },
      { id: 'tieu', grams: 1 },
    ],
    steps: [
      { vi: 'Rửa ức gà, thấm thật khô, khứa nhẹ hai mặt. Sả, tỏi, ớt băm nhỏ.', en: 'Rinse the chicken, pat it very dry and score both sides. Mince lemongrass, garlic and chili.' },
      { vi: 'Ướp gà với sả, tỏi, ớt, nước mắm và tiêu cho thấm.', en: 'Marinate the chicken with lemongrass, garlic, chili, fish sauce and pepper.', timerMin: 10 },
      { vi: 'Làm nóng chảo chống dính ở lửa vừa, quét mỏng dầu, áp chảo mỗi mặt đến khi vàng.', en: 'Heat a non-stick pan over medium heat, brush with oil and sear each side until golden.', timerMin: 5 },
      { vi: 'Hạ lửa nhỏ, đậy nắp cho chín đều (lõi đạt 74 °C).', en: 'Lower the heat and cover until cooked through (74 °C inside).', timerMin: 3 },
      { vi: 'Để nghỉ một chút rồi thái lát.', en: 'Rest briefly, then slice.' },
    ],
    tip: {
      vi: 'Quét dầu bằng cọ thay vì đổ: mỗi thìa canh dầu bớt được khoảng 120 kcal.',
      en: 'Brush the oil on instead of pouring it: every tablespoon left out saves about 120 kcal.',
    },
  }),
  R({
    id: 'ga-kho-gung',
    name: 'Gà kho gừng',
    nameEn: 'Ginger braised chicken',
    role: 'main',
    servings: 4,
    prepMin: 10,
    cookMin: 30,
    difficulty: 'easy',
    keepsDays: 3,
    ingredients: [
      { id: 'dui-ga', grams: 600 },
      { id: 'gung', grams: 30 },
      { id: 'hanh-tay', grams: 20 },
      { id: 'toi', grams: 10 },
      { id: 'nuoc-mam', grams: 30 },
      { id: 'duong', grams: 10 },
      { id: 'dau-an', grams: 10 },
      { id: 'tieu', grams: 1 },
    ],
    steps: [
      { vi: 'Gà cắt miếng vừa ăn, ướp với nước mắm, đường, hành tím, tỏi băm và tiêu.', en: 'Cut the chicken into pieces and marinate with fish sauce, sugar, shallot, garlic and pepper.', timerMin: 15 },
      { vi: 'Phi thơm gừng thái sợi với dầu, cho gà vào đảo săn.', en: 'Fry the ginger strips in the oil until fragrant, add the chicken and stir until firm.' },
      { vi: 'Thêm một ít nước, kho lửa nhỏ đến khi nước sánh lại.', en: 'Add a splash of water and simmer until the sauce thickens.', timerMin: 20 },
    ],
  }),
  R({
    id: 'ca-kho-to',
    name: 'Cá kho tộ',
    nameEn: 'Caramelised braised fish',
    role: 'main',
    servings: 4,
    prepMin: 10,
    cookMin: 35,
    difficulty: 'medium',
    keepsDays: 2,
    ingredients: [
      { id: 'ca-loc', grams: 600 },
      { id: 'nuoc-mam', grams: 30 },
      { id: 'duong', grams: 15 },
      { id: 'hanh-la', grams: 10 },
      { id: 'toi', grams: 10 },
      { id: 'ot', grams: 5 },
      { id: 'tieu', grams: 2 },
      { id: 'dau-an', grams: 10 },
    ],
    steps: [
      { vi: 'Cá làm sạch, cắt khúc, ướp với nước mắm, một nửa đường, tỏi và tiêu.', en: 'Clean and cut the fish, marinate with fish sauce, half the sugar, garlic and pepper.', timerMin: 15 },
      { vi: 'Thắng phần đường còn lại với dầu thành nước màu, xếp cá vào nồi đất.', en: 'Caramelise the rest of the sugar in the oil, then lay the fish in a clay pot.' },
      { vi: 'Thêm nước ngập nửa cá, kho lửa nhỏ, trở mặt một lần. Rắc hành lá, ớt, tiêu.', en: 'Add water halfway up the fish and simmer, turning once. Finish with spring onion, chili and pepper.', timerMin: 25 },
    ],
  }),
  R({
    id: 'thit-heo-luoc',
    name: 'Thịt heo nạc luộc',
    nameEn: 'Boiled lean pork',
    role: 'main',
    servings: 4,
    prepMin: 5,
    cookMin: 25,
    difficulty: 'easy',
    keepsDays: 2,
    ingredients: [
      { id: 'heo-nac', grams: 500 },
      { id: 'gung', grams: 10 },
      { id: 'hanh-tay', grams: 20 },
      { id: 'nuoc-mam', grams: 15 },
    ],
    steps: [
      { vi: 'Rửa thịt, chần qua nước sôi rồi đổ nước đầu.', en: 'Rinse the pork, blanch it in boiling water and discard that water.' },
      { vi: 'Luộc thịt với gừng và hành tím, lửa vừa.', en: 'Simmer the pork with ginger and shallot over medium heat.', timerMin: 20 },
      { vi: 'Ngâm thịt vào nước lạnh cho trắng, thái mỏng, chấm nước mắm.', en: 'Cool the pork in cold water, slice thinly and serve with fish sauce.' },
    ],
  }),
  R({
    id: 'bo-xao-can-tay',
    name: 'Bò xào cần tây',
    nameEn: 'Beef stir-fried with celery',
    role: 'main',
    servings: 2,
    prepMin: 10,
    cookMin: 5,
    difficulty: 'easy',
    keepsDays: 0,
    ingredients: [
      { id: 'bo-nac', grams: 250 },
      { id: 'can-tay', grams: 150 },
      { id: 'toi', grams: 10 },
      { id: 'dau-an', grams: 10 },
      { id: 'nuoc-mam', grams: 10 },
      { id: 'tieu', grams: 1 },
    ],
    steps: [
      { vi: 'Bò thái mỏng ngang thớ, ướp nước mắm, tiêu, một nửa tỏi. Cần tây cắt khúc.', en: 'Slice the beef thinly across the grain; season with fish sauce, pepper and half the garlic. Cut the celery.' },
      { vi: 'Phi tỏi, xào bò lửa lớn đến khi vừa tái thì trút ra.', en: 'Fry the garlic, stir-fry the beef over high heat until just pink, then take it out.' },
      { vi: 'Xào cần tây vừa chín, cho bò vào đảo đều rồi tắt bếp.', en: 'Stir-fry the celery until just tender, return the beef, toss and turn off the heat.' },
    ],
  }),
  R({
    id: 'trung-chien-thit',
    name: 'Trứng chiên thịt bằm',
    nameEn: 'Omelette with minced pork',
    role: 'main',
    servings: 2,
    prepMin: 5,
    cookMin: 5,
    difficulty: 'easy',
    keepsDays: 0,
    fried: true,
    ingredients: [
      { id: 'trung-ga', grams: 200 },
      { id: 'heo-nac', grams: 80 },
      { id: 'hanh-la', grams: 10 },
      { id: 'nuoc-mam', grams: 5 },
      { id: 'dau-an', grams: 10 },
    ],
    steps: [
      { vi: 'Đánh trứng với thịt bằm, hành lá thái nhỏ và nước mắm.', en: 'Beat the eggs with the minced pork, chopped spring onion and fish sauce.' },
      { vi: 'Chiên chảo chống dính lửa vừa, đậy nắp cho chín thịt rồi lật mặt.', en: 'Cook in a non-stick pan over medium heat, covered so the pork cooks through, then flip.', timerMin: 5 },
    ],
  }),
  R({
    id: 'trung-chien-hanh',
    name: 'Trứng chiên hành lá',
    nameEn: 'Spring onion omelette',
    role: 'main',
    servings: 2,
    prepMin: 3,
    cookMin: 5,
    difficulty: 'easy',
    keepsDays: 0,
    fried: true,
    ingredients: [
      { id: 'trung-ga', grams: 200 },
      { id: 'hanh-la', grams: 20 },
      { id: 'nuoc-tuong', grams: 5 },
      { id: 'dau-an', grams: 5 },
    ],
    steps: [
      { vi: 'Đánh trứng với hành lá và nước tương.', en: 'Beat the eggs with spring onion and soy sauce.' },
      { vi: 'Chiên lửa vừa đến khi mặt dưới vàng, lật và chiên thêm một phút.', en: 'Cook over medium heat until golden underneath, flip and cook one more minute.', timerMin: 4 },
    ],
  }),
  R({
    id: 'dau-hu-sot-ca-chua',
    name: 'Đậu hũ sốt cà chua',
    nameEn: 'Tofu in tomato sauce',
    role: 'main',
    servings: 2,
    prepMin: 5,
    cookMin: 10,
    difficulty: 'easy',
    keepsDays: 1,
    ingredients: [
      { id: 'dau-phu', grams: 400 },
      { id: 'ca-chua', grams: 240 },
      { id: 'hanh-la', grams: 10 },
      { id: 'nuoc-tuong', grams: 10 },
      { id: 'duong', grams: 5 },
      { id: 'dau-an', grams: 10 },
    ],
    steps: [
      { vi: 'Đậu cắt miếng, áp chảo ít dầu cho se mặt.', en: 'Cut the tofu and sear it in a little oil until the sides firm up.' },
      { vi: 'Xào cà chua băm đến khi nhừ, nêm nước tương và đường.', en: 'Cook the chopped tomatoes until soft; season with soy sauce and sugar.' },
      { vi: 'Cho đậu vào, rim lửa nhỏ cho thấm, rắc hành lá.', en: 'Add the tofu, simmer gently so it soaks up the sauce, top with spring onion.', timerMin: 5 },
    ],
  }),
  R({
    id: 'canh-chua-ca-loc',
    name: 'Canh chua cá lóc',
    nameEn: 'Sour snakehead fish soup',
    role: 'soup',
    servings: 4,
    prepMin: 15,
    cookMin: 15,
    difficulty: 'medium',
    keepsDays: 1,
    ingredients: [
      { id: 'ca-loc', grams: 400 },
      { id: 'dua', grams: 150 },
      { id: 'ca-chua', grams: 200 },
      { id: 'dau-bap', grams: 100 },
      { id: 'gia-do', grams: 100 },
      { id: 'me', grams: 20 },
      { id: 'duong', grams: 15 },
      { id: 'nuoc-mam', grams: 30 },
      { id: 'rau-thom', grams: 10 },
      { id: 'ot', grams: 5 },
    ],
    steps: [
      { vi: 'Me ngâm nước nóng, lọc lấy nước. Cá cắt khúc, ướp chút nước mắm.', en: 'Soak the tamarind in hot water and strain. Cut the fish and season with a little fish sauce.' },
      { vi: 'Đun sôi khoảng 1 lít nước với nước me, thả cá vào nấu chín.', en: 'Bring about 1 litre of water with the tamarind water to a boil and cook the fish in it.', timerMin: 8 },
      { vi: 'Cho dứa, cà chua, đậu bắp, nêm đường và nước mắm; sôi lại thì cho giá, tắt bếp, thêm rau thơm.', en: 'Add pineapple, tomato and okra, season with sugar and fish sauce; when it boils again add the sprouts, turn off the heat and add herbs.', timerMin: 4 },
    ],
  }),
  R({
    id: 'canh-bi-do-tom',
    name: 'Canh bí đỏ nấu tôm',
    nameEn: 'Pumpkin and shrimp soup',
    role: 'soup',
    servings: 4,
    prepMin: 10,
    cookMin: 15,
    difficulty: 'easy',
    keepsDays: 1,
    ingredients: [
      { id: 'bi-do', grams: 400 },
      { id: 'tom', grams: 150 },
      { id: 'hanh-la', grams: 10 },
      { id: 'nuoc-mam', grams: 20 },
      { id: 'tieu', grams: 1 },
    ],
    steps: [
      { vi: 'Tôm bóc vỏ, băm sơ. Bí đỏ gọt vỏ, cắt miếng.', en: 'Peel and roughly chop the shrimp. Peel and cube the pumpkin.' },
      { vi: 'Đun sôi khoảng 1 lít nước, cho tôm vào, nêm nước mắm.', en: 'Bring about 1 litre of water to a boil, add the shrimp and the fish sauce.' },
      { vi: 'Cho bí đỏ vào nấu đến khi mềm, rắc hành lá và tiêu.', en: 'Add the pumpkin and cook until tender; finish with spring onion and pepper.', timerMin: 12 },
    ],
  }),
  R({
    id: 'canh-rau-ngot-thit',
    name: 'Canh rau ngót thịt bằm',
    nameEn: 'Katuk soup with minced pork',
    role: 'soup',
    servings: 4,
    prepMin: 10,
    cookMin: 10,
    difficulty: 'easy',
    keepsDays: 1,
    ingredients: [
      { id: 'rau-ngot', grams: 300 },
      { id: 'heo-nac', grams: 150 },
      { id: 'nuoc-mam', grams: 20 },
    ],
    steps: [
      { vi: 'Rau ngót tuốt lá, rửa sạch, vò nhẹ. Thịt bằm ướp chút nước mắm.', en: 'Strip, wash and lightly crush the katuk leaves. Season the minced pork with a little fish sauce.' },
      { vi: 'Xào sơ thịt, thêm khoảng 1 lít nước, đun sôi và hớt bọt.', en: 'Briefly stir-fry the pork, add about 1 litre of water, boil and skim.' },
      { vi: 'Cho rau ngót vào, nêm vừa ăn, sôi lại khoảng 3 phút là được.', en: 'Add the katuk, season, and cook about 3 minutes after it boils again.', timerMin: 3 },
    ],
  }),
  R({
    id: 'canh-nam-dau-hu',
    name: 'Canh nấm đậu hũ',
    nameEn: 'Mushroom and tofu soup',
    role: 'soup',
    servings: 4,
    prepMin: 5,
    cookMin: 10,
    difficulty: 'easy',
    keepsDays: 1,
    ingredients: [
      { id: 'nam', grams: 200 },
      { id: 'dau-phu', grams: 300 },
      { id: 'hanh-la', grams: 20 },
      { id: 'nuoc-tuong', grams: 20 },
      { id: 'dau-an', grams: 5 },
    ],
    steps: [
      { vi: 'Nấm rửa sạch, cắt miếng. Đậu cắt khối nhỏ.', en: 'Clean and slice the mushrooms. Cube the tofu.' },
      { vi: 'Xào sơ nấm với dầu, thêm khoảng 1 lít nước và đậu, nêm nước tương.', en: 'Briefly sauté the mushrooms, add about 1 litre of water and the tofu, season with soy sauce.', timerMin: 6 },
      { vi: 'Tắt bếp, rắc hành lá.', en: 'Turn off the heat and add spring onion.' },
    ],
  }),
  R({
    id: 'rau-muong-xao-toi',
    name: 'Rau muống xào tỏi',
    nameEn: 'Water spinach with garlic',
    role: 'veg',
    servings: 2,
    prepMin: 10,
    cookMin: 5,
    difficulty: 'easy',
    keepsDays: 0,
    ingredients: [
      { id: 'rau-muong', grams: 300 },
      { id: 'toi', grams: 15 },
      { id: 'dau-an', grams: 10 },
      { id: 'nuoc-mam', grams: 10 },
    ],
    steps: [
      { vi: 'Rau muống nhặt, rửa, chần nhanh qua nước sôi rồi để ráo.', en: 'Trim, wash and quickly blanch the water spinach; drain.' },
      { vi: 'Phi tỏi với dầu, cho rau vào xào lửa lớn, nêm nước mắm.', en: 'Fry the garlic in the oil, add the greens over high heat and season with fish sauce.', timerMin: 2 },
    ],
  }),
  R({
    id: 'bap-cai-xao-ca-chua',
    name: 'Bắp cải xào cà chua',
    nameEn: 'Cabbage with tomato',
    role: 'veg',
    servings: 2,
    prepMin: 5,
    cookMin: 8,
    difficulty: 'easy',
    keepsDays: 1,
    ingredients: [
      { id: 'bap-cai', grams: 300 },
      { id: 'ca-chua', grams: 120 },
      { id: 'dau-an', grams: 10 },
      { id: 'nuoc-mam', grams: 10 },
      { id: 'hanh-la', grams: 10 },
    ],
    steps: [
      { vi: 'Bắp cải thái sợi, cà chua bổ múi cau.', en: 'Shred the cabbage and cut the tomato into wedges.' },
      { vi: 'Xào cà chua với dầu cho ra màu, cho bắp cải vào xào chín tới, nêm nước mắm, rắc hành.', en: 'Fry the tomato in the oil, add the cabbage and cook until just tender; season and add spring onion.', timerMin: 5 },
    ],
  }),
  R({
    id: 'bong-cai-luoc',
    name: 'Bông cải xanh luộc',
    nameEn: 'Boiled broccoli',
    role: 'veg',
    servings: 2,
    prepMin: 5,
    cookMin: 5,
    difficulty: 'easy',
    keepsDays: 1,
    ingredients: [{ id: 'bong-cai', grams: 300 }],
    steps: [
      { vi: 'Bông cải cắt nhánh nhỏ, ngâm nước muối loãng rồi rửa lại.', en: 'Cut the broccoli into florets, soak in lightly salted water and rinse.' },
      { vi: 'Luộc trong nước sôi đến khi xanh và vừa mềm.', en: 'Boil until bright green and just tender.', timerMin: 3 },
    ],
  }),
  R({
    id: 'cai-thia-xao-nam',
    name: 'Cải thìa xào nấm',
    nameEn: 'Bok choy with mushrooms',
    role: 'veg',
    servings: 2,
    prepMin: 5,
    cookMin: 5,
    difficulty: 'easy',
    keepsDays: 0,
    ingredients: [
      { id: 'cai-thia', grams: 300 },
      { id: 'nam', grams: 150 },
      { id: 'toi', grams: 10 },
      { id: 'dau-an', grams: 10 },
      { id: 'nuoc-tuong', grams: 10 },
    ],
    steps: [
      { vi: 'Cải thìa bổ dọc, nấm cắt miếng.', en: 'Halve the bok choy lengthwise and slice the mushrooms.' },
      { vi: 'Phi tỏi, xào nấm trước rồi cho cải vào, nêm nước tương, xào chín tới.', en: 'Fry the garlic, cook the mushrooms first, then the bok choy; season with soy sauce.', timerMin: 4 },
    ],
  }),
  R({
    id: 'bun-tron-ga',
    name: 'Bún trộn gà',
    nameEn: 'Chicken vermicelli salad',
    role: 'dish',
    servings: 2,
    prepMin: 10,
    cookMin: 15,
    difficulty: 'easy',
    keepsDays: 0,
    ingredients: [
      { id: 'bun-tuoi', grams: 400 },
      { id: 'uc-ga', grams: 250 },
      { id: 'xa-lach', grams: 100 },
      { id: 'dua-leo', grams: 100 },
      { id: 'ca-rot', grams: 50 },
      { id: 'nuoc-mam', grams: 20 },
      { id: 'duong', grams: 10 },
      { id: 'chanh', grams: 20 },
      { id: 'toi', grams: 5 },
      { id: 'ot', grams: 5 },
      { id: 'dau-an', grams: 5 },
    ],
    steps: [
      { vi: 'Luộc ức gà với chút muối đến khi chín, để nguội rồi xé sợi.', en: 'Poach the chicken breast until cooked, let it cool and shred it.', timerMin: 12 },
      { vi: 'Pha nước mắm với đường, nước cốt chanh, tỏi, ớt và một ít nước.', en: 'Mix fish sauce with sugar, lime juice, garlic, chili and a little water.' },
      { vi: 'Xếp bún, rau, dưa leo, cà rốt bào và gà vào tô, rưới nước mắm, trộn đều.', en: 'Put vermicelli, greens, cucumber, grated carrot and chicken in a bowl, pour over the dressing and toss.' },
    ],
  }),
  R({
    id: 'salad-uc-ga-me',
    name: 'Salad ức gà sốt mè',
    nameEn: 'Chicken salad with sesame dressing',
    role: 'dish',
    servings: 2,
    prepMin: 10,
    cookMin: 10,
    difficulty: 'easy',
    keepsDays: 0,
    ingredients: [
      { id: 'uc-ga', grams: 250 },
      { id: 'xa-lach', grams: 150 },
      { id: 'ca-chua', grams: 120 },
      { id: 'dua-leo', grams: 100 },
      { id: 'me-rang', grams: 10 },
      { id: 'chanh', grams: 20 },
      { id: 'nuoc-tuong', grams: 10 },
      { id: 'dau-an', grams: 10 },
      { id: 'duong', grams: 5 },
    ],
    steps: [
      { vi: 'Áp chảo hoặc luộc ức gà đến khi chín, để nguội và thái lát.', en: 'Sear or poach the chicken until cooked, cool and slice.', timerMin: 10 },
      { vi: 'Giã mè rang, trộn với nước cốt chanh, nước tương, dầu và đường thành sốt.', en: 'Crush the sesame and whisk with lime juice, soy sauce, oil and sugar.' },
      { vi: 'Trộn rau, cà chua, dưa leo với gà, rưới sốt ngay khi ăn.', en: 'Toss greens, tomato and cucumber with the chicken; dress just before eating.' },
    ],
  }),
  R({
    id: 'yen-mach-chuoi',
    name: 'Yến mạch nấu sữa chuối',
    nameEn: 'Oatmeal with milk and banana',
    role: 'breakfast',
    servings: 1,
    prepMin: 2,
    cookMin: 5,
    difficulty: 'easy',
    keepsDays: 0,
    ingredients: [
      { id: 'yen-mach', grams: 40 },
      { id: 'sua-tuoi', grams: 200 },
      { id: 'chuoi', grams: 60 },
    ],
    steps: [
      { vi: 'Nấu yến mạch với sữa lửa nhỏ, khuấy đều đến khi sánh.', en: 'Cook the oats in the milk over low heat, stirring, until creamy.', timerMin: 4 },
      { vi: 'Cắt chuối lát, xếp lên trên.', en: 'Top with sliced banana.' },
    ],
  }),
];

const RECIPE_BY_ID = new Map(RECIPES.map((r) => [r.id, r]));

export function recipeById(id: string | null | undefined): Recipe | null {
  return (id && RECIPE_BY_ID.get(id)) || null;
}

const zero = (): Nutrients => ({ kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0, sugar_g: 0, fiber_g: 0, sodium_mg: 0 });
const round1 = (x: number) => Math.round(x * 10) / 10;

function roundN(n: Nutrients): Nutrients {
  return {
    kcal: Math.round(n.kcal),
    protein_g: round1(n.protein_g),
    carb_g: round1(n.carb_g),
    fat_g: round1(n.fat_g),
    sugar_g: round1(n.sugar_g),
    fiber_g: round1(n.fiber_g),
    sodium_mg: Math.round(n.sodium_mg),
  };
}

/** Nutrients of `grams` g of an ingredient (unrounded). */
export function ingredientNutrients(ingredient: RecipeIngredient, grams: number): Nutrients {
  const f = grams / 100;
  const p = ingredient.per100;
  return {
    kcal: p.kcal * f,
    protein_g: p.protein_g * f,
    carb_g: p.carb_g * f,
    fat_g: p.fat_g * f,
    sugar_g: p.sugar_g * f,
    fiber_g: p.fiber_g * f,
    sodium_mg: p.sodium_mg * f,
  };
}

function ingredientOf(recipe: Recipe, id: string): RecipeIngredient {
  const ing = INGREDIENT_BY_ID.get(id);
  if (!ing) throw new Error(`recipe ${recipe.id}: unknown ingredient ${id}`);
  return ing;
}

const perServingCache = new Map<string, Nutrients>();

/** Nutrients of ONE serving, computed from the ingredients (rounded to storage precision). */
export function recipeNutrition(recipe: Recipe): Nutrients {
  const hit = perServingCache.get(recipe.id);
  if (hit) return hit;
  const total = zero();
  for (const { id, grams } of recipe.ingredients) {
    const n = ingredientNutrients(ingredientOf(recipe, id), grams);
    for (const k of Object.keys(total) as (keyof Nutrients)[]) total[k] += n[k];
  }
  for (const k of Object.keys(total) as (keyof Nutrients)[]) total[k] /= recipe.servings;
  const out = roundN(total);
  perServingCache.set(recipe.id, out);
  return out;
}

/** Union of the ingredients' tags (fish sauce makes a dish `fish`, soy sauce `soy` + `gluten`…). */
export function recipeTags(recipe: Recipe): FoodTag[] {
  const tags = new Set<FoodTag>();
  for (const { id } of recipe.ingredients) for (const t of ingredientOf(recipe, id).tags) tags.add(t);
  return FOOD_TAGS.filter((t) => tags.has(t));
}

/** Estimated ingredient cost of ONE serving, VND (rounded to 100 ₫). */
export function recipeCostVnd(recipe: Recipe): number {
  let total = 0;
  for (const { id, grams } of recipe.ingredients) total += (ingredientOf(recipe, id).priceVndPerKg * grams) / 1000;
  return Math.round(total / recipe.servings / 100) * 100;
}

export function recipeTotalMin(recipe: Pick<Recipe, 'prepMin' | 'cookMin'>): number {
  return recipe.prepMin + recipe.cookMin;
}

/** An amount in market units ("2 quả", "1½ bó", "2 thìa canh"); null when grams read better. */
export interface MarketAmount {
  qty: number;
  unit: MarketUnit;
}

const roundHalf = (x: number) => Math.round(x * 2) / 2;

/**
 * Market amount for `grams` of an ingredient, rounded to ½ unit (at least ½). Spoons: tablespoons
 * from 15 ml, below that teaspoons. Units over 20 (e.g. 40 cloves) fall back to grams (null).
 */
export function marketAmount(ingredient: RecipeIngredient, grams: number): MarketAmount | null {
  const m = ingredient.market;
  if (!m || !(grams > 0)) return null;
  if (m.unit === 'tbsp' || m.unit === 'tsp') {
    if (ingredient.liquid || m.unit === 'tbsp') {
      if (grams >= 15) return { qty: roundHalf(grams / 15), unit: 'tbsp' };
      return { qty: Math.max(0.5, roundHalf(grams / 5)), unit: 'tsp' };
    }
    return { qty: Math.max(0.5, roundHalf(grams / m.grams)), unit: m.unit };
  }
  const qty = Math.max(0.5, roundHalf(grams / m.grams));
  return qty > 20 ? null : { qty, unit: m.unit };
}

export interface ScaledIngredient {
  ingredient: RecipeIngredient;
  grams: number;
  market: MarketAmount | null;
}

/** Ingredient amounts for `servings` servings (grams rounded to 1 g, at least 1 g). */
export function scaleRecipe(recipe: Recipe, servings: number): ScaledIngredient[] {
  const f = servings / recipe.servings;
  return recipe.ingredients.map(({ id, grams }) => {
    const ingredient = ingredientOf(recipe, id);
    const g = Math.max(1, Math.round(grams * f));
    return { ingredient, grams: g, market: marketAmount(ingredient, g) };
  });
}
