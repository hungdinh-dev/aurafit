/**
 * Saturated fat, cholesterol and caffeine for the built-in foods (foodDb.ts), estimated from typical
 * recipes: each food lists the grams of the ingredients that carry them, and every ingredient's
 * values per 100 g come from the source named next to it. Recipes are AuraFit estimates (±30 %).
 *
 * Drinks: USDA values are per 100 g; 1 ml of a watery drink is taken as 1 g.
 */
export type IngredientRef = {
  label: string;
  source: string;
  url: string;
  per100: { fat_g: number; sat_fat_g: number; cholesterol_mg: number; caffeine_mg?: number };
};

const fdc = (id: number) => `https://fdc.nal.usda.gov/food-details/${id}/nutrients`;
const SR = 'USDA FoodData Central SR Legacy #';

export const INGREDIENT_REFS = {
  // Eggs
  egg_whole: {
    label: 'Egg, whole, raw, fresh',
    source: `${SR}171287`,
    url: fdc(171287),
    per100: { fat_g: 9.51, sat_fat_g: 3.13, cholesterol_mg: 372 },
  },
  egg_yolk: {
    label: 'Egg, yolk, raw, fresh',
    source: `${SR}172184`,
    url: fdc(172184),
    per100: { fat_g: 26.5, sat_fat_g: 9.55, cholesterol_mg: 1080 },
  },
  egg_duck: {
    label: 'Egg, duck, whole, fresh, raw',
    source: `${SR}172189`,
    url: fdc(172189),
    per100: { fat_g: 13.8, sat_fat_g: 3.68, cholesterol_mg: 884 },
  },
  egg_quail: {
    label: 'Egg, quail, whole, fresh, raw',
    source: `${SR}172191`,
    url: fdc(172191),
    per100: { fat_g: 11.1, sat_fat_g: 3.56, cholesterol_mg: 844 },
  },

  // Beef
  beef_lean: {
    label: 'Beef, round, eye of round roast, boneless, separable lean only, trimmed to 0" fat, choice, cooked, roasted',
    source: `${SR}170634`,
    url: fdc(170634),
    per100: { fat_g: 4.26, sat_fat_g: 1.44, cholesterol_mg: 74 },
  },
  beef_brisket: {
    label: 'Beef, brisket, whole, separable lean and fat, trimmed to 0" fat, all grades, cooked, braised',
    source: `${SR}170611`,
    url: fdc(170611),
    per100: { fat_g: 19.5, sat_fat_g: 7.53, cholesterol_mg: 93 },
  },
  beef_ground: {
    label: 'Beef, ground, 80% lean meat / 20% fat, patty, cooked, broiled',
    source: `${SR}171797`,
    url: fdc(171797),
    per100: { fat_g: 17.8, sat_fat_g: 6.76, cholesterol_mg: 88 },
  },

  // Pork
  pork_lean: {
    label: 'Pork, fresh, loin, tenderloin, separable lean only, cooked, roasted',
    source: `${SR}168250`,
    url: fdc(168250),
    per100: { fat_g: 3.51, sat_fat_g: 1.2, cholesterol_mg: 73 },
  },
  pork_ground: {
    label: 'Pork, fresh, ground, cooked',
    source: `${SR}167903`,
    url: fdc(167903),
    per100: { fat_g: 20.8, sat_fat_g: 7.72, cholesterol_mg: 94 },
  },
  pork_belly: {
    label: 'Pork, fresh, belly, raw',
    source: `${SR}167812`,
    url: fdc(167812),
    per100: { fat_g: 53.0, sat_fat_g: 19.3, cholesterol_mg: 72 },
  },
  pork_feet: {
    label: 'Pork, fresh, variety meats and by-products, feet, cooked, simmered',
    source: `${SR}168290`,
    url: fdc(168290),
    per100: { fat_g: 16.0, sat_fat_g: 4.34, cholesterol_mg: 107 },
  },
  pork_liver: {
    label: 'Pork, fresh, variety meats and by-products, liver, cooked, braised',
    source: `${SR}167863`,
    url: fdc(167863),
    per100: { fat_g: 4.4, sat_fat_g: 1.41, cholesterol_mg: 355 },
  },
  pork_intestine: {
    label: 'Pork, fresh, variety meats and by-products, chitterlings, cooked, simmered',
    source: `${SR}167856`,
    url: fdc(167856),
    per100: { fat_g: 20.3, sat_fat_g: 9.52, cholesterol_mg: 277 },
  },
  liver_pate: {
    label: 'Pate, liver, not specified, canned',
    source: `${SR}172930`,
    url: fdc(172930),
    per100: { fat_g: 28.0, sat_fat_g: 9.57, cholesterol_mg: 255 },
  },
  frankfurter: {
    label: 'Frankfurter, beef, unheated',
    source: `${SR}173862`,
    url: fdc(173862),
    per100: { fat_g: 28.1, sat_fat_g: 11.5, cholesterol_mg: 58 },
  },

  // Poultry
  chicken_breast: {
    label: 'Chicken, broilers or fryers, breast, meat only, cooked, roasted',
    source: `${SR}171477`,
    url: fdc(171477),
    per100: { fat_g: 3.57, sat_fat_g: 1.01, cholesterol_mg: 85 },
  },
  chicken_skin_on: {
    label: 'Chicken, broilers or fryers, meat and skin, cooked, roasted',
    source: `${SR}171450`,
    url: fdc(171450),
    per100: { fat_g: 13.6, sat_fat_g: 3.79, cholesterol_mg: 88 },
  },
  duck_skin_on: {
    label: 'Duck, domesticated, meat and skin, cooked, roasted',
    source: `${SR}172409`,
    url: fdc(172409),
    per100: { fat_g: 28.4, sat_fat_g: 9.67, cholesterol_mg: 84 },
  },

  // Seafood
  shrimp: {
    label: 'Crustaceans, shrimp, cooked',
    source: `${SR}175180`,
    url: fdc(175180),
    per100: { fat_g: 0.28, sat_fat_g: 0.056, cholesterol_mg: 189 },
  },
  crab: {
    label: 'Crustaceans, crab, blue, cooked, moist heat',
    source: `${SR}174205`,
    url: fdc(174205),
    per100: { fat_g: 0.74, sat_fat_g: 0.201, cholesterol_mg: 97 },
  },
  squid: {
    label: 'Mollusks, squid, mixed species, raw',
    source: `${SR}174223`,
    url: fdc(174223),
    per100: { fat_g: 1.38, sat_fat_g: 0.358, cholesterol_mg: 233 },
  },
  fish_lean: {
    label: 'Fish, tilapia, cooked, dry heat',
    source: `${SR}175177`,
    url: fdc(175177),
    per100: { fat_g: 2.65, sat_fat_g: 0.94, cholesterol_mg: 57 },
  },
  salmon: {
    label: 'Fish, salmon, Atlantic, farmed, cooked, dry heat',
    source: `${SR}175168`,
    url: fdc(175168),
    per100: { fat_g: 12.4, sat_fat_g: 2.4, cholesterol_mg: 63 },
  },
  mackerel: {
    label: 'Fish, mackerel, Atlantic, cooked, dry heat',
    source: `${SR}175120`,
    url: fdc(175120),
    per100: { fat_g: 17.8, sat_fat_g: 4.18, cholesterol_mg: 75 },
  },
  tuna_water: {
    label: 'Fish, tuna, light, canned in water, drained solids',
    source: `${SR}173709`,
    url: fdc(173709),
    per100: { fat_g: 0.96, sat_fat_g: 0.211, cholesterol_mg: 36 },
  },

  // Dairy
  butter: {
    label: 'Butter, salted',
    source: `${SR}173410`,
    url: fdc(173410),
    per100: { fat_g: 81.1, sat_fat_g: 51.4, cholesterol_mg: 215 },
  },
  milk_whole: {
    label: 'Milk, whole, 3.25% milkfat, with added vitamin D',
    source: `${SR}171265`,
    url: fdc(171265),
    per100: { fat_g: 3.25, sat_fat_g: 1.86, cholesterol_mg: 10 },
  },
  milk_skim: {
    label: 'Milk, nonfat, fluid, with added vitamin A and vitamin D (fat free or skim)',
    source: `${SR}171269`,
    url: fdc(171269),
    per100: { fat_g: 0.08, sat_fat_g: 0.056, cholesterol_mg: 2 },
  },
  condensed_milk: {
    label: 'Milk, canned, condensed, sweetened',
    source: `${SR}171275`,
    url: fdc(171275),
    per100: { fat_g: 8.7, sat_fat_g: 5.49, cholesterol_mg: 34 },
  },
  cream_heavy: {
    label: 'Cream, fluid, heavy whipping',
    source: `${SR}170859`,
    url: fdc(170859),
    per100: { fat_g: 36.1, sat_fat_g: 23.0, cholesterol_mg: 113 },
  },
  creamer_powder: {
    label: 'Cream substitute, powdered',
    source: `${SR}171263`,
    url: fdc(171263),
    per100: { fat_g: 32.9, sat_fat_g: 19.1, cholesterol_mg: 0 },
  },
  cheese_processed: {
    label: 'Cheese, pasteurized process, American, fortified with vitamin D',
    source: `${SR}170853`,
    url: fdc(170853),
    per100: { fat_g: 30.7, sat_fat_g: 18.1, cholesterol_mg: 100 },
  },
  cheese_spread: {
    label: 'Cheese spread, pasteurized process, American',
    source: `${SR}171254`,
    url: fdc(171254),
    per100: { fat_g: 21.2, sat_fat_g: 13.3, cholesterol_mg: 55 },
  },
  mozzarella: {
    label: 'Cheese, mozzarella, whole milk',
    source: `${SR}170845`,
    url: fdc(170845),
    per100: { fat_g: 22.1, sat_fat_g: 13.9, cholesterol_mg: 79 },
  },
  yogurt_whole: {
    label: 'Yogurt, plain, whole milk',
    source: `${SR}171284`,
    url: fdc(171284),
    per100: { fat_g: 3.25, sat_fat_g: 2.1, cholesterol_mg: 13 },
  },
  yogurt_greek_nonfat: {
    label: 'Yogurt, Greek, plain, nonfat',
    source: `${SR}170894`,
    url: fdc(170894),
    per100: { fat_g: 0.39, sat_fat_g: 0.117, cholesterol_mg: 5 },
  },
  whey: {
    label: 'Beverages, Protein powder whey based',
    source: `${SR}173180`,
    url: fdc(173180),
    per100: { fat_g: 1.56, sat_fat_g: 0.781, cholesterol_mg: 16 },
  },
  ice_cream: {
    label: 'Ice creams, vanilla',
    source: `${SR}167575`,
    url: fdc(167575),
    per100: { fat_g: 11.0, sat_fat_g: 6.79, cholesterol_mg: 44 },
  },
  milk_chocolate: {
    label: 'Candies, milk chocolate',
    source: `${SR}167587`,
    url: fdc(167587),
    per100: { fat_g: 29.7, sat_fat_g: 18.5, cholesterol_mg: 23, caffeine_mg: 20 },
  },

  // Fats & oils
  lard: { label: 'Lard', source: `${SR}171401`, url: fdc(171401), per100: { fat_g: 100, sat_fat_g: 39.2, cholesterol_mg: 95 } },
  oil_soybean: {
    label: 'Oil, soybean, salad or cooking',
    source: `${SR}171411`,
    url: fdc(171411),
    per100: { fat_g: 100, sat_fat_g: 15.6, cholesterol_mg: 0 },
  },
  oil_palm: {
    label: 'Oil, palm',
    source: `${SR}171015`,
    url: fdc(171015),
    per100: { fat_g: 100, sat_fat_g: 49.3, cholesterol_mg: 0 },
  },
  coconut_milk: {
    label: 'Nuts, coconut milk, raw (liquid expressed from grated meat and water)',
    source: `${SR}170172`,
    url: fdc(170172),
    per100: { fat_g: 23.8, sat_fat_g: 21.1, cholesterol_mg: 0 },
  },

  // Nuts, seeds, plant foods
  peanuts: {
    label: 'Peanuts, all types, raw',
    source: `${SR}172430`,
    url: fdc(172430),
    per100: { fat_g: 49.2, sat_fat_g: 6.28, cholesterol_mg: 0 },
  },
  cashews: {
    label: 'Nuts, cashew nuts, raw',
    source: `${SR}170162`,
    url: fdc(170162),
    per100: { fat_g: 43.8, sat_fat_g: 7.78, cholesterol_mg: 0 },
  },
  almonds: {
    label: 'Nuts, almonds',
    source: `${SR}170567`,
    url: fdc(170567),
    per100: { fat_g: 49.9, sat_fat_g: 3.8, cholesterol_mg: 0 },
  },
  sunflower_seeds: {
    label: 'Seeds, sunflower seed kernels, dry roasted, without salt',
    source: `${SR}170563`,
    url: fdc(170563),
    per100: { fat_g: 49.8, sat_fat_g: 5.22, cholesterol_mg: 0 },
  },
  sesame: {
    label: 'Seeds, sesame seeds, whole, dried',
    source: `${SR}170150`,
    url: fdc(170150),
    per100: { fat_g: 49.7, sat_fat_g: 6.96, cholesterol_mg: 0 },
  },
  chia: {
    label: 'Seeds, chia seeds, dried',
    source: `${SR}170554`,
    url: fdc(170554),
    per100: { fat_g: 30.7, sat_fat_g: 3.33, cholesterol_mg: 0 },
  },
  avocado: {
    label: 'Avocados, raw, all commercial varieties',
    source: `${SR}171705`,
    url: fdc(171705),
    per100: { fat_g: 14.7, sat_fat_g: 2.13, cholesterol_mg: 0 },
  },
  tofu: {
    label: 'Tofu, raw, firm, prepared with calcium sulfate',
    source: `${SR}172475`,
    url: fdc(172475),
    per100: { fat_g: 8.72, sat_fat_g: 1.26, cholesterol_mg: 0 },
  },
  soymilk: {
    label: 'Soymilk, original and vanilla, unfortified',
    source: `${SR}172446`,
    url: fdc(172446),
    per100: { fat_g: 1.75, sat_fat_g: 0.205, cholesterol_mg: 0 },
  },
  oats: {
    label: 'Cereals, oats, regular and quick, not fortified, dry',
    source: `${SR}173904`,
    url: fdc(173904),
    per100: { fat_g: 6.52, sat_fat_g: 1.11, cholesterol_mg: 0 },
  },

  // Caffeinated drinks
  espresso: {
    label: 'Beverages, coffee, brewed, espresso, restaurant-prepared',
    source: `${SR}171891`,
    url: fdc(171891),
    per100: { fat_g: 0.18, sat_fat_g: 0.092, cholesterol_mg: 0, caffeine_mg: 212 },
  },
  tea_black: {
    label: 'Beverages, tea, black, brewed, prepared with tap water',
    source: `${SR}173227`,
    url: fdc(173227),
    per100: { fat_g: 0, sat_fat_g: 0.002, cholesterol_mg: 0, caffeine_mg: 20 },
  },
  tea_green: {
    label: 'Beverages, tea, green, brewed, regular',
    source: `${SR}171917`,
    url: fdc(171917),
    per100: { fat_g: 0, sat_fat_g: 0, cholesterol_mg: 0, caffeine_mg: 12 },
  },
  cola: {
    label: 'Beverages, carbonated, cola, regular',
    source: `${SR}174852`,
    url: fdc(174852),
    per100: { fat_g: 0.25, sat_fat_g: 0, cholesterol_mg: 0, caffeine_mg: 9 },
  },
  energy_drink: {
    label: 'Beverages, Energy drink, RED BULL',
    source: `${SR}173210`,
    url: fdc(173210),
    per100: { fat_g: 0, sat_fat_g: 0, cholesterol_mg: 0, caffeine_mg: 29 },
  },
} as const satisfies Record<string, IngredientRef>;

export type IngredientKey = keyof typeof INGREDIENT_REFS;
export type FoodExtrasRecipe = { parts: readonly (readonly [IngredientKey, number])[]; note?: string };

export const FOOD_EXTRAS: Readonly<Record<string, FoodExtrasRecipe>> = {
  // Noodle soups
  'pho-bo': {
    parts: [
      ['beef_lean', 70],
      ['beef_brisket', 35],
    ],
    note: 'Bò tái/chín ~70 g, phần mỡ nước dùng tính như nạm bò.',
  },
  'pho-ga': {
    parts: [
      ['chicken_breast', 50],
      ['chicken_skin_on', 40],
    ],
  },
  'pho-tai-nam-gau': {
    parts: [
      ['beef_lean', 50],
      ['beef_brisket', 80],
    ],
    note: 'Nạm, gầu tính như ức bò (brisket) cả mỡ.',
  },
  'bun-bo-hue': {
    parts: [
      ['beef_brisket', 60],
      ['pork_feet', 30],
      ['oil_soybean', 3],
    ],
    note: 'Bắp bò, giò heo, dầu điều; chả cua và huyết không tính.',
  },
  'bun-rieu': {
    parts: [
      ['crab', 40],
      ['egg_whole', 25],
      ['pork_ground', 15],
      ['tofu', 40],
      ['oil_soybean', 5],
    ],
    note: 'Riêu cua (cua + trứng), thịt băm, đậu chiên.',
  },
  'hu-tieu-nam-vang': {
    parts: [
      ['pork_lean', 40],
      ['pork_ground', 20],
      ['pork_liver', 20],
      ['shrimp', 30],
      ['egg_quail', 20],
      ['lard', 4],
    ],
  },
  'mi-quang': {
    parts: [
      ['pork_belly', 20],
      ['shrimp', 30],
      ['egg_quail', 20],
      ['peanuts', 6],
      ['oil_soybean', 2],
    ],
  },
  'banh-canh-cua': {
    parts: [
      ['crab', 40],
      ['shrimp', 20],
      ['egg_quail', 20],
      ['pork_feet', 30],
      ['oil_soybean', 5],
    ],
  },
  'banh-canh-gio-heo': {
    parts: [
      ['pork_feet', 120],
      ['oil_soybean', 2],
    ],
    note: 'Giò heo ~120 g phần ăn được.',
  },
  'bun-moc': {
    parts: [
      ['pork_lean', 40],
      ['pork_ground', 30],
      ['lard', 3],
    ],
  },
  'bun-ca': {
    parts: [
      ['fish_lean', 80],
      ['oil_soybean', 5],
    ],
    note: 'Cá/chả cá chiên.',
  },
  'mien-ga': {
    parts: [
      ['chicken_breast', 40],
      ['chicken_skin_on', 30],
    ],
  },
  'mi-hoanh-thanh': {
    parts: [
      ['pork_ground', 40],
      ['pork_lean', 30],
      ['shrimp', 20],
      ['egg_whole', 15],
      ['lard', 3],
    ],
    note: 'Hoành thánh thịt tôm, xá xíu, mì trứng.',
  },
  'mi-goi': { parts: [['oil_palm', 14]], note: 'Vắt mì chiên dầu cọ.' },
  'mi-goi-trung': {
    parts: [
      ['oil_palm', 14],
      ['egg_whole', 50],
    ],
  },
  'chao-ga': { parts: [['chicken_skin_on', 40]] },
  'chao-long': {
    parts: [
      ['pork_intestine', 40],
      ['pork_liver', 25],
      ['pork_lean', 20],
      ['lard', 3],
    ],
    note: 'Lòng (ruột, gan, tim); dồi và huyết không tính.',
  },
  'chao-trang': { parts: [] },
  'sup-cua': {
    parts: [
      ['crab', 30],
      ['egg_whole', 20],
      ['chicken_breast', 15],
      ['oil_soybean', 2],
    ],
  },
  'canh-chua-ca': {
    parts: [
      ['fish_lean', 80],
      ['oil_soybean', 2],
    ],
  },
  'canh-rau-ngot-thit': { parts: [['pork_ground', 20]] },
  'canh-bi-dao-tom': {
    parts: [
      ['shrimp', 30],
      ['oil_soybean', 2],
    ],
  },
  'canh-trung-ca-chua': {
    parts: [
      ['egg_whole', 50],
      ['oil_soybean', 1],
    ],
  },

  // Dry noodles, rolls
  'bun-cha': {
    parts: [
      ['pork_belly', 30],
      ['pork_ground', 40],
    ],
    note: 'Chả miếng ba chỉ + chả viên thịt xay.',
  },
  'bun-thit-nuong': {
    parts: [
      ['pork_lean', 50],
      ['pork_belly', 20],
      ['peanuts', 5],
      ['oil_soybean', 5],
    ],
    note: 'Mỡ hành, đậu phộng rang.',
  },
  'bun-thit-nuong-cha-gio': {
    parts: [
      ['pork_lean', 50],
      ['pork_belly', 20],
      ['pork_ground', 10],
      ['peanuts', 5],
      ['oil_soybean', 10],
    ],
    note: 'Gồm 1 cuốn chả giò chiên.',
  },
  'bun-dau-mam-tom': {
    parts: [
      ['tofu', 150],
      ['oil_soybean', 15],
      ['pork_belly', 20],
    ],
    note: 'Đậu rán (tính dầu thấm) + thịt luộc ba chỉ.',
  },
  'bun-bo-nam-bo': {
    parts: [
      ['beef_lean', 50],
      ['beef_brisket', 20],
      ['peanuts', 10],
      ['oil_soybean', 8],
    ],
  },
  'mi-xao-bo': {
    parts: [
      ['beef_lean', 60],
      ['egg_whole', 15],
      ['oil_soybean', 20],
    ],
  },
  'pho-xao': {
    parts: [
      ['beef_lean', 60],
      ['oil_soybean', 18],
    ],
  },
  'mi-tron': { parts: [['oil_palm', 17]], note: 'Mì gói và gói dầu, chủ yếu dầu cọ.' },
  'mi-y-bo-bam': {
    parts: [
      ['beef_ground', 70],
      ['oil_soybean', 4],
    ],
  },
  'banh-cuon': {
    parts: [
      ['pork_ground', 30],
      ['pork_lean', 30],
      ['oil_soybean', 4],
    ],
    note: 'Nhân thịt xay, chả lụa, hành phi.',
  },
  'goi-cuon': {
    parts: [
      ['shrimp', 15],
      ['pork_lean', 15],
    ],
  },
  'cha-gio': {
    parts: [
      ['pork_ground', 12],
      ['egg_whole', 3],
      ['oil_soybean', 4],
    ],
    note: 'Gồm dầu chiên thấm vào.',
  },
  'nem-nuong-cuon': { parts: [['pork_ground', 25]] },
  'bo-bia': {
    parts: [
      ['frankfurter', 5],
      ['egg_whole', 5],
      ['shrimp', 5],
    ],
    note: 'Lạp xưởng tính như xúc xích.',
  },
  'banh-xeo': {
    parts: [
      ['pork_belly', 20],
      ['shrimp', 25],
      ['coconut_milk', 10],
      ['oil_soybean', 10],
    ],
  },

  // Rice
  'com-trang': { parts: [] },
  'com-gao-lut': { parts: [] },
  'com-tam-suon': {
    parts: [
      ['pork_ground', 70],
      ['oil_soybean', 6],
    ],
    note: 'Sườn cốt lết tính như thịt heo nửa nạc nửa mỡ; mỡ hành.',
  },
  'com-tam-suon-bi-cha': {
    parts: [
      ['pork_ground', 95],
      ['egg_whole', 30],
      ['pork_feet', 25],
      ['oil_soybean', 8],
    ],
    note: 'Sườn + chả trứng (thịt xay, trứng); bì heo tính như chân giò.',
  },
  'com-ga-xoi-mo': {
    parts: [
      ['chicken_skin_on', 150],
      ['oil_soybean', 12],
    ],
  },
  'com-ga-hai-nam': {
    parts: [
      ['chicken_skin_on', 120],
      ['oil_soybean', 4],
    ],
    note: 'Mỡ gà nấu cơm tính như dầu ăn.',
  },
  'com-chien-trung': {
    parts: [
      ['egg_whole', 100],
      ['oil_soybean', 14],
    ],
  },
  'com-chien-duong-chau': {
    parts: [
      ['egg_whole', 50],
      ['frankfurter', 20],
      ['shrimp', 20],
      ['pork_lean', 20],
      ['oil_soybean', 14],
    ],
    note: 'Lạp xưởng tính như xúc xích.',
  },
  'com-bo-luc-lac': {
    parts: [
      ['beef_lean', 60],
      ['beef_brisket', 40],
      ['butter', 5],
      ['oil_soybean', 14],
    ],
  },
  'com-binh-dan': {
    parts: [
      ['pork_ground', 60],
      ['egg_whole', 25],
      ['oil_soybean', 8],
    ],
    note: 'Phần mặn trung bình: thịt heo + ít trứng + rau xào.',
  },
  'com-thit-kho-trung': {
    parts: [
      ['pork_belly', 55],
      ['egg_whole', 50],
    ],
  },
  'com-ca-kho': {
    parts: [
      ['fish_lean', 100],
      ['pork_belly', 20],
      ['oil_soybean', 4],
    ],
    note: 'Cá kho với tóp mỡ/ba chỉ.',
  },
  'com-uc-ga': {
    parts: [
      ['chicken_breast', 150],
      ['oil_soybean', 2],
    ],
  },
  kimbap: {
    parts: [
      ['egg_whole', 30],
      ['frankfurter', 15],
      ['oil_soybean', 3],
    ],
    note: 'Trứng, xúc xích/chả, dầu mè (tính như dầu thực vật).',
  },
  'com-nam': { parts: [['sesame', 5]] },

  // Bread, sticky rice
  'banh-mi-thit': {
    parts: [
      ['liver_pate', 20],
      ['pork_lean', 30],
      ['pork_belly', 10],
      ['butter', 4],
      ['egg_yolk', 1],
      ['oil_soybean', 2],
    ],
    note: 'Pate, thịt nguội, bơ và sốt trứng.',
  },
  'banh-mi-trung': {
    parts: [
      ['egg_whole', 100],
      ['oil_soybean', 5],
    ],
    note: '2 trứng ốp la.',
  },
  'banh-mi-ga': {
    parts: [
      ['chicken_breast', 60],
      ['chicken_skin_on', 20],
      ['liver_pate', 10],
      ['butter', 3],
    ],
  },
  'banh-mi-xiu-mai': {
    parts: [
      ['pork_ground', 70],
      ['oil_soybean', 2],
    ],
  },
  'banh-mi-op-la-dia': {
    parts: [
      ['egg_whole', 100],
      ['liver_pate', 30],
      ['frankfurter', 25],
      ['butter', 2],
      ['oil_soybean', 4],
    ],
  },
  'banh-mi-bo-kho': {
    parts: [
      ['beef_brisket', 110],
      ['oil_soybean', 4],
    ],
  },
  'banh-mi-khong': { parts: [] },
  'banh-mi-sandwich': { parts: [] },
  'banh-mi-den': { parts: [] },
  'banh-mi-que': {
    parts: [
      ['liver_pate', 10],
      ['butter', 2],
    ],
  },
  croissant: {
    parts: [
      ['butter', 13],
      ['egg_whole', 5],
    ],
  },
  'banh-bao': {
    parts: [
      ['pork_ground', 30],
      ['egg_quail', 10],
      ['frankfurter', 8],
    ],
    note: 'Thịt xay, trứng cút, lạp xưởng.',
  },
  'xoi-xeo': { parts: [['oil_soybean', 10]], note: 'Hành phi/mỡ hành tính như dầu ăn.' },
  'xoi-ga': {
    parts: [
      ['chicken_skin_on', 60],
      ['oil_soybean', 5],
    ],
  },
  'xoi-man': {
    parts: [
      ['frankfurter', 15],
      ['liver_pate', 15],
      ['egg_quail', 10],
      ['pork_lean', 20],
      ['oil_soybean', 6],
    ],
    note: 'Lạp xưởng, pate, trứng cút, chả lụa, mỡ hành.',
  },
  'xoi-dau-xanh': {
    parts: [
      ['coconut_milk', 10],
      ['oil_soybean', 2],
    ],
    note: 'Nước cốt dừa và hành phi tuỳ nơi.',
  },
  'xoi-lac': { parts: [['peanuts', 25]] },
  'banh-chung': { parts: [['pork_belly', 25]] },
  'banh-gio': {
    parts: [
      ['pork_ground', 35],
      ['egg_quail', 10],
    ],
  },

  // Protein
  'uc-ga': { parts: [['chicken_breast', 100]] },
  'uc-ga-ap-chao': {
    parts: [
      ['chicken_breast', 100],
      ['oil_soybean', 4],
    ],
  },
  'dui-ga': { parts: [['chicken_skin_on', 100]], note: 'Tính như thịt gà cả da (trung bình), đùi có thể béo hơn.' },
  'thit-ga-luoc': { parts: [['chicken_skin_on', 90]] },
  'ga-ran': {
    parts: [
      ['chicken_skin_on', 100],
      ['oil_soybean', 7],
    ],
  },
  'canh-ga-chien-nuoc-mam': {
    parts: [
      ['chicken_skin_on', 120],
      ['oil_soybean', 10],
    ],
  },
  'vit-quay': { parts: [['duck_skin_on', 100]] },
  'thit-bo': {
    parts: [
      ['beef_lean', 60],
      ['beef_brisket', 40],
    ],
  },
  'bo-xao': {
    parts: [
      ['beef_lean', 80],
      ['beef_brisket', 20],
      ['oil_soybean', 12],
    ],
  },
  'bo-bit-tet': {
    parts: [
      ['beef_lean', 80],
      ['beef_brisket', 40],
      ['egg_whole', 50],
      ['butter', 6],
      ['oil_soybean', 13],
    ],
    note: 'Bò, 1 trứng ốp la, bơ và dầu chiên khoai.',
  },
  'bo-vien': { parts: [['beef_ground', 70]] },
  'thit-heo-nac': {
    parts: [
      ['pork_lean', 70],
      ['pork_ground', 30],
    ],
  },
  'thit-ba-chi': { parts: [['pork_belly', 78]], note: 'Quy theo ba chỉ sống, khớp lượng béo đã luộc.' },
  'suon-nuong': { parts: [['pork_ground', 90]], note: 'Sườn cốt lết tính như thịt heo nửa nạc nửa mỡ.' },
  'thit-kho-trung': {
    parts: [
      ['pork_belly', 55],
      ['egg_whole', 50],
    ],
  },
  'heo-quay': { parts: [['pork_belly', 60]] },
  'gio-lua': {
    parts: [
      ['pork_lean', 80],
      ['pork_ground', 12],
    ],
    note: 'Chưa có nguồn riêng cho giò lụa; tính như thịt heo nạc giã.',
  },
  'xuc-xich': { parts: [['frankfurter', 40]] },
  pate: { parts: [['liver_pate', 20]] },
  'trung-luoc': { parts: [['egg_whole', 50]] },
  'trung-op-la': {
    parts: [
      ['egg_whole', 50],
      ['oil_soybean', 2.5],
    ],
  },
  'trung-chien': {
    parts: [
      ['egg_whole', 100],
      ['oil_soybean', 6],
    ],
  },
  'long-trang-trung': { parts: [], note: 'Lòng trắng không có cholesterol, gần như không béo.' },
  'trung-vit-luoc': { parts: [['egg_duck', 70]], note: 'USDA chỉ có số liệu trứng vịt tươi; luộc chín gần như không đổi kcal và chất béo.' },
  'trung-vit-lon': { parts: [['egg_duck', 60]], note: 'Tính như trứng vịt tươi (chưa có nguồn riêng cho hột vịt lộn).' },
  'trung-cut': { parts: [['egg_quail', 50]] },
  'ca-hoi': { parts: [['salmon', 100]] },
  'ca-ngu-hop': { parts: [['tuna_water', 100]] },
  'ca-basa': { parts: [['fish_lean', 100]], note: 'Tính như cá rô phi; cá tra/basa béo hơn nên có thể thấp hơn thực tế.' },
  'ca-thu': { parts: [['mackerel', 100]] },
  'ca-kho': {
    parts: [
      ['fish_lean', 110],
      ['pork_belly', 18],
      ['oil_soybean', 2],
    ],
    note: 'Cá kho với tóp mỡ/ba chỉ.',
  },
  'ca-chien': {
    parts: [
      ['fish_lean', 150],
      ['oil_soybean', 14],
    ],
  },
  'tom-luoc': { parts: [['shrimp', 100]] },
  'muc-xao': {
    parts: [
      ['squid', 120],
      ['oil_soybean', 10],
    ],
  },
  'dau-phu': { parts: [['tofu', 62]], note: 'Đậu phụ VN mềm, ít béo hơn đậu cứng USDA; quy theo lượng béo.' },
  'dau-phu-chien': {
    parts: [
      ['tofu', 70],
      ['oil_soybean', 8],
    ],
  },
  'dau-sot-ca-chua': {
    parts: [
      ['tofu', 100],
      ['oil_soybean', 5],
    ],
  },
  'dau-nhoi-thit': {
    parts: [
      ['tofu', 100],
      ['pork_ground', 40],
      ['oil_soybean', 6],
    ],
  },

  // Vegetables
  'rau-muong-xao-toi': { parts: [['oil_soybean', 10]] },
  'rau-luoc': { parts: [] },
  'cai-xao': { parts: [['oil_soybean', 7]] },
  'bong-cai-xanh': { parts: [] },
  'salad-dau-giam': { parts: [['oil_soybean', 8]] },
  'rau-song': { parts: [] },
  'dua-leo': { parts: [] },
  'ca-chua': { parts: [] },
  'ca-rot': { parts: [] },
  'khoai-lang': { parts: [] },
  'khoai-tay': { parts: [] },
  'bap-luoc': { parts: [] },
  'gia-do': { parts: [] },
  'nam-xao': { parts: [['oil_soybean', 7]] },
  'dau-que-xao': { parts: [['oil_soybean', 7]] },
  'su-su-luoc': { parts: [] },
  'ca-tim-mo-hanh': {
    parts: [
      ['oil_soybean', 6],
      ['lard', 4],
    ],
    note: 'Mỡ hành: nửa dầu nửa mỡ heo.',
  },
  'kim-chi': { parts: [] },
  'dua-chua': { parts: [] },

  // Fruit
  chuoi: { parts: [] },
  tao: { parts: [] },
  cam: { parts: [] },
  quyt: { parts: [] },
  xoai: { parts: [] },
  'du-du': { parts: [] },
  'dua-hau': { parts: [] },
  'thanh-long': { parts: [] },
  oi: { parts: [] },
  buoi: { parts: [] },
  nho: { parts: [] },
  dua: { parts: [] },
  bo: { parts: [['avocado', 100]] },
  'sau-rieng': { parts: [], note: 'USDA không có số liệu chất béo bão hoà cho sầu riêng; bỏ trống.' },
  mit: { parts: [] },
  'chom-chom': { parts: [] },
  nhan: { parts: [] },
  vai: { parts: [] },
  'mang-cut': { parts: [] },
  le: { parts: [] },
  'dau-tay': { parts: [] },
  kiwi: { parts: [] },

  // Drinks
  'ca-phe-sua-da': {
    parts: [
      ['espresso', 40],
      ['condensed_milk', 35],
    ],
    note: 'Cà phê phin ~40 ml tính như espresso; robusta có thể nhiều caffeine hơn.',
  },
  'ca-phe-den': { parts: [['espresso', 45]], note: 'Cà phê phin ~45 ml (tính như espresso) pha thêm nước/đá.' },
  'ca-phe-den-duong': { parts: [['espresso', 40]], note: 'Cà phê phin ~40 ml tính như espresso.' },
  'bac-xiu': {
    parts: [
      ['espresso', 20],
      ['condensed_milk', 35],
      ['milk_whole', 100],
    ],
  },
  'ca-phe-muoi': {
    parts: [
      ['espresso', 40],
      ['cream_heavy', 25],
      ['condensed_milk', 30],
    ],
    note: 'Kem muối tính như kem tươi (whipping cream).',
  },
  'ca-phe-trung': {
    parts: [
      ['espresso', 30],
      ['egg_yolk', 30],
      ['condensed_milk', 30],
    ],
    note: '2 lòng đỏ đánh với sữa đặc.',
  },
  latte: {
    parts: [
      ['espresso', 60],
      ['milk_whole', 280],
    ],
    note: '2 shot espresso.',
  },
  'matcha-latte': {
    parts: [
      ['tea_green', 100],
      ['milk_whole', 250],
    ],
    note: 'Chưa có nguồn cho bột matcha; caffeine tính như trà xanh pha nên có thể thấp hơn thực tế.',
  },
  'tra-sua-tran-chau': {
    parts: [
      ['tea_black', 250],
      ['creamer_powder', 35],
    ],
    note: 'Bột kem béo thực vật (creamer).',
  },
  'tra-sua-duong-den': {
    parts: [
      ['tea_black', 100],
      ['milk_whole', 250],
      ['creamer_powder', 15],
    ],
  },
  'tra-sua-khong-topping': {
    parts: [
      ['tea_black', 300],
      ['creamer_powder', 30],
    ],
    note: 'Bột kem béo thực vật (creamer).',
  },
  'tra-dao': { parts: [['tea_black', 250]] },
  'tra-chanh': { parts: [['tea_green', 250]], note: 'Trà xanh/nhài pha loãng.' },
  'tra-da': { parts: [['tea_green', 250]], note: 'Trà xanh pha loãng với đá.' },
  'nuoc-mia': { parts: [] },
  'nuoc-cam': { parts: [] },
  'sinh-to-bo': {
    parts: [
      ['avocado', 100],
      ['condensed_milk', 30],
      ['milk_whole', 60],
    ],
  },
  'sinh-to-xoai': {
    parts: [
      ['condensed_milk', 20],
      ['milk_whole', 30],
    ],
  },
  'nuoc-dua': { parts: [] },
  'sua-dau-nanh': { parts: [['soymilk', 250]] },
  'nuoc-ngot': { parts: [['cola', 330]], note: 'Tính như cola; 7Up, Sprite không có caffeine.' },
  'nuoc-tang-luc': { parts: [['energy_drink', 330]], note: 'Caffeine tính theo Red Bull; các hãng khác có thể khác.' },
  bia: { parts: [] },
  'bia-hoi': { parts: [] },
  'ruou-vang': { parts: [] },

  // Snacks, desserts
  'banh-trang-tron': {
    parts: [
      ['egg_quail', 20],
      ['peanuts', 6],
      ['oil_soybean', 6],
    ],
    note: 'Trứng cút, đậu phộng, mỡ hành; khô bò không tính.',
  },
  'banh-trang-nuong': {
    parts: [
      ['egg_whole', 30],
      ['frankfurter', 10],
      ['egg_yolk', 1],
      ['oil_soybean', 6],
    ],
    note: 'Trứng, xúc xích, mỡ hành, sốt mayonnaise.',
  },
  'bot-chien': {
    parts: [
      ['egg_whole', 50],
      ['oil_soybean', 18],
    ],
  },
  'ca-vien-chien': {
    parts: [
      ['fish_lean', 30],
      ['oil_soybean', 5],
    ],
  },
  'goi-du-du': {
    parts: [
      ['shrimp', 15],
      ['pork_lean', 20],
      ['peanuts', 8],
    ],
  },
  'bap-xao': {
    parts: [
      ['butter', 8],
      ['oil_soybean', 3],
    ],
  },
  'che-ba-mau': { parts: [['coconut_milk', 20]] },
  'che-thai': {
    parts: [
      ['coconut_milk', 30],
      ['condensed_milk', 20],
    ],
  },
  'che-chuoi': {
    parts: [
      ['coconut_milk', 35],
      ['peanuts', 3],
    ],
  },
  'tao-pho': { parts: [['soymilk', 140]], note: 'Tào phớ tính như sữa đậu nành đã đông.' },
  'banh-flan': {
    parts: [
      ['egg_whole', 30],
      ['milk_whole', 30],
      ['condensed_milk', 10],
    ],
  },
  kem: { parts: [['ice_cream', 70]] },
  'banh-quy': {
    parts: [
      ['butter', 3],
      ['oil_palm', 3],
      ['egg_whole', 2],
    ],
    note: 'Bánh quy công nghiệp: bơ + shortening (tính như dầu cọ).',
  },
  chocopie: {
    parts: [
      ['oil_palm', 5],
      ['egg_whole', 2],
    ],
    note: 'Lớp phủ sô cô la công nghiệp chủ yếu dầu cọ.',
  },
  'banh-bong-lan': {
    parts: [
      ['egg_whole', 20],
      ['butter', 1],
      ['oil_soybean', 4],
    ],
  },
  'banh-su-kem': {
    parts: [
      ['egg_whole', 12],
      ['butter', 4],
      ['milk_whole', 15],
      ['cream_heavy', 3],
    ],
  },
  'banh-tieu': {
    parts: [
      ['oil_soybean', 9],
      ['sesame', 2],
    ],
  },
  'banh-ran': {
    parts: [
      ['oil_soybean', 7],
      ['sesame', 3],
    ],
  },
  'banh-pia': {
    parts: [
      ['lard', 6],
      ['egg_yolk', 5],
      ['oil_soybean', 3],
    ],
    note: 'Vỏ bánh dùng mỡ heo, nhân có trứng muối.',
  },
  socola: { parts: [['milk_chocolate', 40]] },
  'snack-khoai-tay': { parts: [['oil_palm', 12]], note: 'Chiên dầu cọ (phổ biến ở snack VN).' },
  'khoai-tay-chien': { parts: [['oil_soybean', 16]] },
  pizza: {
    parts: [
      ['mozzarella', 30],
      ['frankfurter', 10],
      ['oil_soybean', 2],
    ],
    note: 'Phô mai mozzarella + xúc xích/pepperoni.',
  },
  hamburger: {
    parts: [
      ['beef_ground', 100],
      ['cheese_processed', 15],
      ['egg_yolk', 1],
      ['oil_soybean', 4],
    ],
  },
  'nem-chua': {
    parts: [
      ['pork_lean', 18],
      ['pork_feet', 4],
    ],
    note: 'Thịt nạc + bì heo (tính như chân giò).',
  },
  'hat-dieu': { parts: [['cashews', 30]] },
  'dau-phong': { parts: [['peanuts', 30]] },
  'hanh-nhan': { parts: [['almonds', 28]] },
  'hat-huong-duong': { parts: [['sunflower_seeds', 25]] },

  // Dairy & gym
  whey: { parts: [['whey', 30]] },
  'whey-isolate': { parts: [['whey', 30]], note: 'Tính như whey thường; isolate thường ít béo, ít cholesterol hơn.' },
  'mass-gainer': { parts: [['whey', 30]], note: 'Phần đạm whey; phần còn lại chủ yếu tinh bột.' },
  'protein-bar': {
    parts: [
      ['whey', 25],
      ['milk_chocolate', 15],
      ['oil_palm', 2],
    ],
  },
  'sua-tuoi-co-duong': { parts: [['milk_whole', 170]] },
  'sua-tuoi-khong-duong': { parts: [['milk_whole', 180]] },
  'sua-tach-beo': { parts: [['milk_skim', 250]] },
  'sua-hanh-nhan': { parts: [['almonds', 5]] },
  'sua-chua': { parts: [['yogurt_whole', 90]] },
  'sua-chua-khong-duong': { parts: [['yogurt_whole', 100]] },
  'sua-chua-hy-lap': { parts: [['yogurt_greek_nonfat', 170]] },
  'sua-chua-uong': { parts: [['yogurt_whole', 15]], note: 'Sữa chua uống ít béo; quy theo lượng béo.' },
  'pho-mai-lat': { parts: [['cheese_processed', 15]] },
  'pho-mai-con-bo-cuoi': { parts: [['cheese_spread', 15.5]] },
  'yen-mach': { parts: [['oats', 40]] },
  'yen-mach-sua': {
    parts: [
      ['oats', 40],
      ['milk_whole', 200],
    ],
  },
  granola: {
    parts: [
      ['oats', 35],
      ['almonds', 5],
      ['oil_soybean', 4],
    ],
  },
  'bo-dau-phong': { parts: [['peanuts', 16]] },
  'hat-chia': { parts: [['chia', 12]] },
  'banh-gao-lut': { parts: [] },

  // Condiments
  'dau-an': { parts: [['oil_soybean', 14]], note: 'Tính như dầu đậu nành; dầu cọ/dừa có nhiều béo bão hoà hơn.' },
  'mo-heo': { parts: [['lard', 13]] },
  'mo-hanh': {
    parts: [
      ['oil_soybean', 6],
      ['lard', 6],
    ],
    note: 'Nửa dầu nửa mỡ heo.',
  },
  'bo-lat': { parts: [['butter', 14]] },
  'nuoc-mam': { parts: [] },
  'nuoc-mam-pha': { parts: [] },
  'nuoc-tuong': { parts: [] },
  'tuong-ot': { parts: [] },
  'tuong-ca': { parts: [] },
  'tuong-den': { parts: [] },
  mayonnaise: {
    parts: [
      ['oil_soybean', 9],
      ['egg_yolk', 3],
    ],
  },
  'mam-tom': { parts: [['shrimp', 8]], note: 'Ước tính cholesterol theo tôm; chưa có nguồn riêng cho mắm tôm.' },
  'sua-dac': { parts: [['condensed_milk', 20]] },
  duong: { parts: [] },
  'mat-ong': { parts: [] },
};
