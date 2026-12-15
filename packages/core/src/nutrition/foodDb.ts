/**
 * Built-in food database (manual logging without AI, works offline): common Vietnamese dishes,
 * drinks and gym staples with one typical serving each.
 *
 * Values are ESTIMATES per serving, consistent with the Vietnamese food composition table
 * (Viện Dinh dưỡng, Bảng thành phần thực phẩm Việt Nam) and USDA FoodData Central for single
 * ingredients; mixed dishes use typical street / home portions (a "tô phở" ≈ 550 g with broth).
 * Real portions vary ±20–30 %, so the UI labels these numbers as estimates. kcal stays close to
 * 4·P + 4·C + 9·F (+ 7·alcohol) – `foodDb.test.ts` checks every entry.
 */
import type { Nutrients } from './types';

export const FOOD_CATEGORIES = [
  'noodleSoup',
  'noodleDry',
  'rice',
  'breadSticky',
  'protein',
  'vegetable',
  'fruit',
  'drink',
  'snack',
  'dairyGym',
  'condiment',
] as const;
export type FoodCategory = (typeof FOOD_CATEGORIES)[number];

/** One serving: `qty` × `unit` ("1 tô", "100 g", "5 quả") weighing `grams` (ml for drinks). */
export interface ServingSize {
  qty: number;
  /** Vietnamese unit ("tô", "ổ", "ly", "g"). */
  unit: string;
  /** English unit, singular ("bowl", "sandwich", "glass"); falls back to `unit`. */
  unitEn?: string;
  /** Weight of one serving in grams (ml when `liquid`); null when unknown. */
  grams: number | null;
  liquid?: boolean;
}

export interface BuiltinFood extends Nutrients {
  /** Stable id (kebab-case, no diacritics) – stored in `meal_items.clarifications` marks. */
  id: string;
  /** Vietnamese name (source language). */
  name: string;
  nameEn: string;
  /** Other names people search for (regional words, brands, English variants). */
  aliases: readonly string[];
  category: FoodCategory;
  serving: ServingSize & { grams: number };
  /** Ethanol grams (beer, wine) – 7 kcal/g, only used to sanity-check kcal. */
  alcohol_g?: number;
}

type Serving = BuiltinFood['serving'];
/** [kcal, protein g, carb g, fat g, fiber g, sugar g, sodium mg] for one serving. */
type Values = readonly [number, number, number, number, number, number, number];
type Row = readonly [id: string, name: string, nameEn: string, serving: Serving, values: Values, aliases?: string, alcohol?: number];

const sv = (qty: number, unit: string, unitEn: string, grams: number, liquid = false): Serving =>
  liquid ? { qty, unit, unitEn, grams, liquid } : { qty, unit, unitEn, grams };

const TO = (g: number) => sv(1, 'tô', 'bowl', g);
const BAT = (g: number) => sv(1, 'bát', 'bowl', g);
const CHEN = (g: number) => sv(1, 'chén', 'cup', g);
const DIA = (g: number) => sv(1, 'đĩa', 'plate', g);
const PHAN = (g: number) => sv(1, 'phần', 'serving', g);
const HOP = (g: number) => sv(1, 'hộp', 'box', g);
const GOI = (g: number) => sv(1, 'gói', 'pack', g);
const CAI = (g: number) => sv(1, 'cái', 'piece', g);
const MIENG = (g: number) => sv(1, 'miếng', 'piece', g);
const CUON = (g: number) => sv(1, 'cuốn', 'roll', g);
const QUA = (g: number, n = 1) => sv(n, 'quả', 'piece', g);
const O = (g: number) => sv(1, 'ổ', 'sandwich', g);
const LAT = (g: number, n = 1) => sv(n, 'lát', 'slice', g);
const NAM = (g: number) => sv(1, 'nắm', 'handful', g);
const CAY = (g: number) => sv(1, 'cây', 'stick', g);
const THANH = (g: number) => sv(1, 'thanh', 'bar', g);
const MUONG = (g: number) => sv(1, 'muỗng', 'scoop', g);
const MCANH = (g: number, liquid = false) => sv(1, 'muỗng canh', 'tbsp', g, liquid);
const MCF = (g: number) => sv(1, 'muỗng cà phê', 'tsp', g);
const GRAM = (g = 100) => sv(g, 'g', 'g', g);
const LY = (ml: number) => sv(1, 'ly', 'glass', ml, true);
const LON = (ml: number) => sv(1, 'lon', 'can', ml, true);
const CHAI = (ml: number) => sv(1, 'chai', 'bottle', ml, true);
const HOP_ML = (ml: number) => sv(1, 'hộp', 'carton', ml, true);
const COC = (ml: number) => sv(1, 'cốc', 'glass', ml, true);
const TRAI = (ml: number) => sv(1, 'trái', 'coconut', ml, true);

const NOODLE_SOUP: readonly Row[] = [
  ['pho-bo', 'Phở bò', 'Beef pho', TO(550), [450, 28, 55, 12, 2, 3, 1600], 'phở tái|phở chín|phở bò tái|beef noodle soup|pho'],
  ['pho-ga', 'Phở gà', 'Chicken pho', TO(550), [420, 30, 55, 8, 2, 3, 1500], 'chicken noodle soup'],
  ['pho-tai-nam-gau', 'Phở tái nạm gầu', 'Pho with brisket & fatty flank', TO(600), [530, 31, 56, 19, 2, 3, 1750], 'phở đặc biệt|phở nạm|phở gầu'],
  ['bun-bo-hue', 'Bún bò Huế', 'Hue spicy beef noodle soup', TO(650), [550, 30, 62, 19, 3, 4, 1900], 'bún bò|bun bo hue'],
  ['bun-rieu', 'Bún riêu cua', 'Crab noodle soup', TO(600), [480, 24, 60, 15, 3, 5, 1700], 'bún riêu|riêu cua'],
  ['hu-tieu-nam-vang', 'Hủ tiếu Nam Vang', 'Phnom Penh noodle soup', TO(550), [480, 26, 60, 14, 2, 4, 1600], 'hủ tiếu|hủ tíu|hu tieu'],
  ['mi-quang', 'Mì Quảng', 'Quang-style turmeric noodles', TO(450), [540, 28, 65, 18, 3, 4, 1300], 'mì quảng gà|mì quảng tôm thịt'],
  ['banh-canh-cua', 'Bánh canh cua', 'Crab thick noodle soup', TO(550), [500, 24, 66, 15, 2, 3, 1700], 'bánh canh'],
  ['banh-canh-gio-heo', 'Bánh canh giò heo', 'Thick noodle soup with pork hock', TO(600), [560, 28, 62, 22, 2, 3, 1700], 'bánh canh giò'],
  ['bun-moc', 'Bún mọc', 'Pork meatball noodle soup', TO(550), [450, 24, 58, 13, 2, 3, 1600], 'bún mọc sườn'],
  ['bun-ca', 'Bún cá', 'Fish noodle soup', TO(550), [420, 25, 58, 9, 3, 4, 1500], 'bún chả cá|bún cá rô'],
  ['mien-ga', 'Miến gà', 'Chicken glass noodle soup', TO(500), [380, 22, 55, 7, 1, 2, 1400], 'miến|miến lươn'],
  ['mi-hoanh-thanh', 'Mì hoành thánh', 'Wonton noodle soup', TO(500), [470, 24, 58, 15, 2, 3, 1600], 'mì vằn thắn|wonton'],
  ['mi-goi', 'Mì gói (mì tôm)', 'Instant noodles', GOI(75), [350, 7, 48, 14, 2, 2, 1500], 'mì tôm|hảo hảo|mì ăn liền|ramen'],
  ['mi-goi-trung', 'Mì gói nấu trứng', 'Instant noodles with egg', TO(400), [430, 13, 48, 19, 2, 2, 1570], 'mì tôm trứng|mì trứng'],
  ['chao-ga', 'Cháo gà', 'Chicken congee', TO(450), [300, 20, 40, 6, 1, 1, 1000], 'cháo|congee|rice porridge'],
  ['chao-long', 'Cháo lòng', 'Pork offal congee', TO(450), [380, 22, 38, 15, 1, 1, 1200], 'cháo lòng heo'],
  ['chao-trang', 'Cháo trắng', 'Plain rice porridge', BAT(300), [140, 3, 31, 0.3, 0.3, 0, 5], 'cháo hoa'],
  ['sup-cua', 'Súp cua', 'Crab soup', CHEN(250), [150, 9, 16, 5, 0.5, 1, 800], 'súp|soup'],
  ['canh-chua-ca', 'Canh chua cá', 'Sour fish soup', BAT(300), [150, 14, 12, 5, 2, 6, 900], 'canh chua'],
  ['canh-rau-ngot-thit', 'Canh rau ngót thịt băm', 'Katuk soup with minced pork', BAT(300), [90, 7, 5, 4.5, 2, 1, 600], 'canh rau|canh rau muống|canh cải'],
  ['canh-bi-dao-tom', 'Canh bí đao nấu tôm', 'Winter melon & shrimp soup', BAT(300), [70, 6, 6, 2.5, 1.5, 3, 600], 'canh bí|canh bầu'],
  ['canh-trung-ca-chua', 'Canh trứng cà chua', 'Egg & tomato soup', BAT(300), [100, 6, 6, 6, 1, 4, 600], 'canh cà chua trứng'],
];

const NOODLE_DRY: readonly Row[] = [
  ['bun-cha', 'Bún chả', 'Grilled pork with rice vermicelli', PHAN(450), [620, 28, 70, 25, 2, 14, 1500], 'bún chả hà nội'],
  ['bun-thit-nuong', 'Bún thịt nướng', 'Grilled pork vermicelli bowl', TO(400), [550, 25, 65, 20, 3, 10, 1100], 'bún thịt'],
  ['bun-thit-nuong-cha-gio', 'Bún thịt nướng chả giò', 'Grilled pork & spring roll vermicelli', TO(450), [680, 28, 75, 29, 3, 10, 1400], 'bún chả giò'],
  ['bun-dau-mam-tom', 'Bún đậu mắm tôm', 'Vermicelli with fried tofu & shrimp paste', PHAN(500), [750, 32, 70, 38, 3, 3, 1800], 'bún đậu'],
  ['bun-bo-nam-bo', 'Bún bò Nam Bộ', 'Southern beef vermicelli salad', TO(400), [520, 27, 60, 19, 3, 9, 1100], 'bún bò xào|bún trộn'],
  ['mi-xao-bo', 'Mì xào bò', 'Stir-fried noodles with beef', DIA(400), [650, 28, 75, 26, 3, 5, 1500], 'mì xào|mì xào giòn|hủ tiếu xào'],
  ['pho-xao', 'Phở xào bò', 'Stir-fried flat rice noodles with beef', DIA(400), [600, 28, 70, 22, 2, 5, 1300], 'phở áp chảo'],
  ['mi-tron', 'Mì trộn (gói)', 'Dry instant noodles (mi goreng)', GOI(85), [400, 8, 53, 17, 2, 6, 1300], 'indomie|mì xào gói'],
  ['mi-y-bo-bam', 'Mì Ý sốt bò bằm', 'Spaghetti bolognese', DIA(350), [560, 25, 75, 17, 5, 10, 900], 'spaghetti|mì spaghetti|pasta'],
  ['banh-cuon', 'Bánh cuốn', 'Steamed rice rolls', DIA(300), [400, 14, 60, 11, 1.5, 6, 1000], 'bánh cuốn chả|bánh ướt'],
  ['goi-cuon', 'Gỏi cuốn', 'Fresh spring roll', CUON(70), [70, 4.5, 10, 1.2, 0.5, 1, 120], 'cuốn|summer roll|fresh roll'],
  ['cha-gio', 'Chả giò', 'Fried spring roll', CUON(40), [110, 4, 8, 7, 0.5, 0.5, 180], 'nem rán|ram|spring roll'],
  ['nem-nuong-cuon', 'Nem nướng cuốn', 'Grilled pork sausage roll', CUON(90), [140, 7, 15, 5.5, 0.7, 3, 300], 'nem nướng'],
  ['bo-bia', 'Bò bía', 'Jicama & sausage roll', CUON(70), [80, 3, 12, 2, 1, 3, 200], 'popiah'],
  ['banh-xeo', 'Bánh xèo', 'Sizzling crepe', CAI(200), [420, 14, 40, 23, 2, 3, 600], 'bánh khọt|vietnamese pancake'],
];

const RICE: readonly Row[] = [
  ['com-trang', 'Cơm trắng', 'Steamed white rice', BAT(150), [195, 4, 43, 0.4, 0.6, 0, 2], 'cơm|chén cơm|bát cơm|rice'],
  ['com-gao-lut', 'Cơm gạo lứt', 'Brown rice', BAT(150), [185, 4, 39, 1.5, 2.7, 0.5, 5], 'gạo lứt|brown rice'],
  ['com-tam-suon', 'Cơm tấm sườn', 'Broken rice with grilled pork chop', DIA(400), [650, 32, 75, 24, 1.5, 9, 1300], 'cơm sườn|cơm tấm|broken rice'],
  ['com-tam-suon-bi-cha', 'Cơm tấm sườn bì chả', 'Broken rice with pork chop, skin & egg meatloaf', DIA(500), [850, 40, 85, 38, 2, 10, 1800], 'cơm tấm đặc biệt|sườn bì chả'],
  ['com-ga-xoi-mo', 'Cơm gà xối mỡ', 'Crispy fried chicken rice', DIA(400), [750, 35, 75, 34, 1, 3, 1200], 'cơm gà chiên|cơm gà'],
  ['com-ga-hai-nam', 'Cơm gà Hải Nam', 'Hainanese chicken rice', DIA(400), [620, 33, 72, 21, 1, 2, 1100], 'cơm gà luộc|cơm gà hội an'],
  ['com-chien-trung', 'Cơm chiên trứng', 'Egg fried rice', DIA(350), [600, 15, 80, 24, 2, 2, 1000], 'cơm rang trứng|cơm chiên'],
  ['com-chien-duong-chau', 'Cơm chiên Dương Châu', 'Yangzhou fried rice', DIA(350), [640, 20, 80, 26, 2, 3, 1200], 'cơm rang thập cẩm|fried rice'],
  ['com-bo-luc-lac', 'Cơm bò lúc lắc', 'Shaking beef with rice', DIA(400), [700, 35, 70, 30, 2, 6, 1200], 'bò lúc lắc'],
  ['com-binh-dan', 'Cơm phần (bình dân)', 'Set rice plate (rice, meat, vegetables)', PHAN(450), [650, 25, 80, 25, 3, 6, 1400], 'cơm văn phòng|cơm bụi|cơm phần|cơm hộp'],
  ['com-thit-kho-trung', 'Cơm thịt kho trứng', 'Rice with braised pork & egg', DIA(400), [700, 28, 70, 34, 1, 8, 1400], 'thịt kho tàu'],
  ['com-ca-kho', 'Cơm cá kho', 'Rice with braised fish', PHAN(400), [560, 28, 68, 19, 1, 6, 1300], 'cá kho tộ'],
  ['com-uc-ga', 'Cơm ức gà (meal prep)', 'Chicken breast rice box (meal prep)', HOP(400), [464, 50, 48, 8, 3, 2, 300], 'cơm gym|meal prep|cơm eat clean'],
  ['kimbap', 'Kimbap', 'Kimbap roll', CUON(230), [400, 12, 65, 10, 2, 6, 800], 'cơm cuộn|gimbap'],
  ['com-nam', 'Cơm nắm muối mè', 'Rice ball with sesame salt', CAI(150), [230, 4.5, 45, 3.5, 1, 0, 300], 'cơm nắm|onigiri'],
];

const BREAD_STICKY: readonly Row[] = [
  ['banh-mi-thit', 'Bánh mì thịt', 'Banh mi with cold cuts & pâté', O(200), [450, 18, 55, 17, 2.5, 5, 1100], 'bánh mì pate|bánh mì thịt nguội|bánh mì đặc biệt|banh mi'],
  ['banh-mi-trung', 'Bánh mì trứng', 'Egg banh mi', O(180), [420, 17, 50, 16, 2, 3, 800], 'bánh mì ốp la|bánh mì trứng ốp'],
  ['banh-mi-ga', 'Bánh mì gà', 'Chicken banh mi', O(200), [430, 25, 52, 12, 2, 4, 900], 'bánh mì gà xé'],
  ['banh-mi-xiu-mai', 'Bánh mì xíu mại', 'Meatball banh mi', O(220), [480, 18, 58, 19, 2.5, 7, 1000], 'xíu mại'],
  ['banh-mi-op-la-dia', 'Bánh mì chảo (ốp la, pate)', 'Pan banh mi with eggs & pâté', PHAN(350), [600, 24, 55, 31, 2, 4, 1300], 'bánh mì chảo|bánh mì ốp la'],
  ['banh-mi-bo-kho', 'Bánh mì bò kho', 'Beef stew with baguette', PHAN(450), [600, 32, 55, 27, 3, 6, 1400], 'bò kho|hủ tiếu bò kho'],
  ['banh-mi-khong', 'Bánh mì không', 'Plain Vietnamese baguette', O(80), [220, 7, 44, 1.5, 2, 3, 450], 'bánh mì trắng|baguette'],
  ['banh-mi-sandwich', 'Bánh mì sandwich (lát)', 'White sandwich bread', LAT(30), [80, 2.7, 15, 1, 0.7, 1.5, 150], 'bánh mì gối|sandwich|toast'],
  ['banh-mi-den', 'Bánh mì đen nguyên cám (lát)', 'Whole wheat bread', LAT(30), [75, 3.6, 12.5, 1, 2, 1.7, 140], 'bánh mì nguyên cám|whole grain bread'],
  ['banh-mi-que', 'Bánh mì que', 'Pâté breadstick', CAI(60), [180, 5, 28, 5.5, 1, 2, 400], 'bánh mì que pate'],
  ['croissant', 'Bánh sừng bò', 'Croissant', CAI(60), [240, 5, 27, 12.5, 1.5, 6, 280], 'croissant'],
  ['banh-bao', 'Bánh bao nhân thịt', 'Steamed pork bun', CAI(150), [330, 12, 48, 10, 2, 8, 600], 'bánh bao|bao'],
  ['xoi-xeo', 'Xôi xéo', 'Sticky rice with mung bean & fried shallots', GOI(200), [420, 9, 68, 12, 3, 1, 350], 'xôi'],
  ['xoi-ga', 'Xôi gà', 'Sticky rice with chicken', HOP(250), [500, 20, 70, 15, 1.5, 2, 700], 'xôi gà xé'],
  ['xoi-man', 'Xôi mặn thập cẩm', 'Savory sticky rice', HOP(250), [520, 17, 72, 18, 1.5, 4, 900], 'xôi thập cẩm|xôi pate'],
  ['xoi-dau-xanh', 'Xôi đậu xanh', 'Sticky rice with mung beans', GOI(200), [380, 10, 70, 6, 4, 2, 300], 'xôi đậu'],
  ['xoi-lac', 'Xôi lạc', 'Sticky rice with peanuts', GOI(200), [420, 12, 66, 12, 4, 1, 300], 'xôi đậu phộng'],
  ['banh-chung', 'Bánh chưng (¼ chiếc)', 'Square sticky rice cake (¼)', PHAN(250), [450, 13, 65, 15, 3, 1, 600], 'bánh tét'],
  ['banh-gio', 'Bánh giò', 'Pyramid rice dumpling', CAI(180), [290, 9, 40, 10.5, 1, 1, 500], 'bánh giò nóng'],
];

const PROTEIN: readonly Row[] = [
  ['uc-ga', 'Ức gà luộc / nướng', 'Chicken breast, cooked (skinless)', GRAM(100), [165, 31, 0, 3.6, 0, 0, 74], 'ức gà|thịt gà nạc|chicken breast'],
  ['uc-ga-ap-chao', 'Ức gà áp chảo', 'Pan-fried chicken breast', GRAM(100), [195, 30, 0.5, 8, 0, 0, 300], 'gà áp chảo'],
  ['dui-ga', 'Đùi gà (cả da)', 'Chicken thigh with skin, roasted', GRAM(100), [230, 24, 0, 15, 0, 0, 85], 'má đùi gà|chicken thigh'],
  ['thit-ga-luoc', 'Thịt gà luộc (cả da)', 'Boiled chicken with skin', GRAM(100), [200, 25, 0, 11, 0, 0, 70], 'gà luộc'],
  ['ga-ran', 'Gà rán', 'Fried chicken', MIENG(130), [340, 25, 12, 21, 0.5, 0, 700], 'gà chiên|kfc|gà giòn'],
  ['canh-ga-chien-nuoc-mam', 'Cánh gà chiên nước mắm', 'Fish sauce chicken wings', PHAN(150), [400, 27, 10, 28, 0, 7, 900], 'cánh gà'],
  ['vit-quay', 'Vịt quay', 'Roast duck', GRAM(100), [337, 19, 0, 28, 0, 0, 60], 'thịt vịt|vịt luộc'],
  ['thit-bo', 'Thịt bò nạc (chín)', 'Lean beef, cooked', GRAM(100), [200, 28, 0, 9.5, 0, 0, 60], 'bò|beef'],
  ['bo-xao', 'Bò xào rau', 'Beef stir-fry with vegetables', DIA(200), [300, 24, 8, 19, 2, 4, 700], 'bò xào|bò xào hành tây'],
  ['bo-bit-tet', 'Bò bít tết', 'Beefsteak with fries & egg', PHAN(350), [650, 40, 35, 38, 3, 4, 900], 'beefsteak|steak'],
  ['bo-vien', 'Bò viên', 'Beef balls', GRAM(100), [200, 13, 7, 13.5, 0, 1, 900], 'bò viên|meatball'],
  ['thit-heo-nac', 'Thịt heo nạc (chín)', 'Lean pork, cooked', GRAM(100), [190, 28, 0, 8.5, 0, 0, 60], 'thịt lợn nạc|thịt nạc|pork'],
  ['thit-ba-chi', 'Thịt ba chỉ luộc', 'Boiled pork belly', GRAM(100), [420, 13, 0, 41, 0, 0, 50], 'ba rọi|thịt luộc|pork belly'],
  ['suon-nuong', 'Sườn nướng', 'Grilled pork chop', MIENG(120), [300, 26, 6, 19, 0, 5, 600], 'sườn cốt lết|cốt lết'],
  ['thit-kho-trung', 'Thịt kho trứng', 'Braised pork with egg', PHAN(200), [450, 25, 8, 35, 0, 7, 1000], 'thịt kho|thịt kho tàu'],
  ['heo-quay', 'Heo quay', 'Crispy roast pork', GRAM(100), [380, 22, 1, 32, 0, 0, 700], 'thịt quay|lợn quay'],
  ['gio-lua', 'Giò lụa (chả lụa)', 'Vietnamese pork roll', GRAM(100), [136, 21.5, 0, 5.5, 0, 0, 800], 'chả lụa|giò'],
  ['xuc-xich', 'Xúc xích', 'Sausage', CAY(50), [140, 6, 3, 11.5, 0, 1, 450], 'xúc xích nướng|hotdog'],
  ['pate', 'Pa tê', 'Liver pâté', MCANH(20), [65, 2.5, 1, 5.7, 0, 0, 150], 'pate'],
  ['trung-luoc', 'Trứng gà luộc', 'Boiled egg', QUA(50), [78, 6.3, 0.6, 5.3, 0, 0.6, 62], 'trứng|trứng gà|egg'],
  ['trung-op-la', 'Trứng ốp la', 'Fried egg', QUA(50), [95, 6.3, 0.4, 7.5, 0, 0.4, 95], 'trứng chiên|trứng rán|fried egg'],
  ['trung-chien', 'Trứng chiên (2 quả)', 'Omelette (2 eggs)', PHAN(110), [200, 13, 1, 16, 0, 1, 300], 'trứng tráng|omelette|trứng đúc thịt'],
  ['long-trang-trung', 'Lòng trắng trứng', 'Egg white', QUA(33), [17, 3.6, 0.2, 0.1, 0, 0.2, 55], 'egg white'],
  // Trứng vịt: USDA FoodData Central SR Legacy #172189 (Egg, duck, whole, fresh, raw) × 70 g (1 quả theo USDA).
  ['trung-vit-luoc', 'Trứng vịt luộc', 'Boiled duck egg', QUA(70), [130, 9, 1, 9.6, 0, 0.7, 102], 'trứng vịt|hột vịt|hột vịt luộc|duck egg'],
  ['trung-vit-lon', 'Trứng vịt lộn', 'Balut', QUA(70), [130, 10, 3, 8.5, 0, 0, 100], 'hột vịt lộn|balut'],
  ['trung-cut', 'Trứng cút luộc', 'Quail eggs', QUA(50, 5), [80, 6.5, 0.2, 5.5, 0, 0.2, 70], 'hột gà cút|quail egg'],
  ['ca-hoi', 'Cá hồi (chín)', 'Salmon, cooked', GRAM(100), [206, 22, 0, 12.4, 0, 0, 60], 'salmon'],
  ['ca-ngu-hop', 'Cá ngừ hộp (ngâm nước)', 'Canned tuna in water', HOP(100), [116, 26, 0, 1, 0, 0, 300], 'cá ngừ|tuna'],
  ['ca-basa', 'Cá basa (chín)', 'Pangasius fillet, cooked', GRAM(100), [140, 18, 0, 7.5, 0, 0, 70], 'cá tra|cá diêu hồng|cá phi lê'],
  ['ca-thu', 'Cá thu (chín)', 'Mackerel, cooked', GRAM(100), [230, 21, 0, 16, 0, 0, 85], 'cá thu sốt cà|mackerel'],
  ['ca-kho', 'Cá kho tộ', 'Caramelized braised fish', PHAN(150), [260, 24, 8, 14.5, 0, 7, 1100], 'cá kho'],
  ['ca-chien', 'Cá chiên', 'Fried fish', PHAN(150), [300, 30, 3, 19, 0, 0, 300], 'cá rán|cá rô phi chiên'],
  ['tom-luoc', 'Tôm luộc', 'Boiled shrimp', GRAM(100), [99, 24, 0.2, 0.3, 0, 0, 110], 'tôm hấp|tôm|shrimp'],
  ['muc-xao', 'Mực xào', 'Stir-fried squid', DIA(200), [250, 28, 8, 12, 1, 4, 800], 'mực|squid'],
  ['dau-phu', 'Đậu phụ', 'Tofu', GRAM(100), [95, 10.9, 0.7, 5.4, 0.4, 0, 7], 'đậu hũ|đậu hủ|tofu'],
  ['dau-phu-chien', 'Đậu phụ chiên', 'Fried tofu', GRAM(100), [200, 13, 4, 15, 0.5, 0, 15], 'đậu rán|đậu hũ chiên'],
  ['dau-sot-ca-chua', 'Đậu sốt cà chua', 'Tofu in tomato sauce', PHAN(200), [220, 15, 9, 14, 2, 5, 600], 'đậu phụ sốt cà'],
  ['dau-nhoi-thit', 'Đậu phụ nhồi thịt', 'Tofu stuffed with pork', PHAN(200), [330, 22, 8, 23, 1, 4, 700], 'đậu nhồi thịt'],
];

const VEGETABLE: readonly Row[] = [
  ['rau-muong-xao-toi', 'Rau muống xào tỏi', 'Stir-fried morning glory with garlic', DIA(200), [150, 6, 8, 11, 4, 2, 600], 'rau muống xào|rau xào'],
  ['rau-luoc', 'Rau luộc', 'Boiled greens', DIA(200), [50, 5, 6, 0.5, 4, 1, 100], 'rau muống luộc|rau cải luộc'],
  ['cai-xao', 'Cải xào', 'Stir-fried bok choy', DIA(200), [110, 3.5, 7, 8, 3, 3, 500], 'cải thìa xào|cải ngọt xào'],
  ['bong-cai-xanh', 'Bông cải xanh luộc', 'Broccoli, boiled', GRAM(100), [35, 2.4, 7, 0.4, 3.3, 1.4, 41], 'súp lơ xanh|broccoli'],
  ['salad-dau-giam', 'Salad trộn dầu giấm', 'Green salad with vinaigrette', DIA(150), [120, 2, 8, 9, 2.5, 5, 250], 'salad|xà lách trộn'],
  ['rau-song', 'Rau sống, rau thơm', 'Fresh lettuce & herbs', DIA(100), [18, 1.5, 3, 0.2, 1.8, 1, 20], 'xà lách|rau thơm|herbs'],
  ['dua-leo', 'Dưa leo', 'Cucumber', QUA(200), [30, 1.3, 7, 0.2, 1, 3.3, 4], 'dưa chuột|cucumber'],
  ['ca-chua', 'Cà chua', 'Tomato', QUA(120), [22, 1, 4.7, 0.2, 1.4, 3.2, 6], 'tomato'],
  ['ca-rot', 'Cà rốt', 'Carrot', sv(1, 'củ', 'carrot', 80), [33, 0.7, 7.7, 0.2, 2.2, 3.8, 55], 'carrot'],
  ['khoai-lang', 'Khoai lang luộc', 'Sweet potato, boiled', sv(1, 'củ', 'potato', 150), [130, 2.3, 30, 0.2, 4.5, 9, 50], 'khoai lang|khoai lang nướng|sweet potato'],
  ['khoai-tay', 'Khoai tây luộc', 'Potato, boiled', sv(1, 'củ', 'potato', 150), [130, 2.8, 30, 0.2, 2.7, 1.3, 8], 'khoai tây|potato'],
  ['bap-luoc', 'Bắp luộc', 'Corn on the cob', sv(1, 'trái', 'cob', 100), [96, 3.4, 21, 1.5, 2.4, 4.5, 1], 'ngô luộc|bắp|corn'],
  ['gia-do', 'Giá đỗ', 'Bean sprouts', GRAM(100), [31, 3, 6, 0.2, 1.8, 4, 6], 'giá|bean sprouts'],
  ['nam-xao', 'Nấm xào', 'Stir-fried mushrooms', DIA(150), [110, 4, 7, 7.5, 3, 2, 450], 'nấm|mushroom'],
  ['dau-que-xao', 'Đậu que xào', 'Stir-fried green beans', DIA(150), [120, 3.5, 10, 7.5, 4, 3, 450], 'đậu cô ve|green beans'],
  ['su-su-luoc', 'Su su luộc', 'Chayote, boiled', GRAM(100), [20, 0.8, 4.5, 0.1, 2, 1.7, 1], 'su su'],
  ['ca-tim-mo-hanh', 'Cà tím nướng mỡ hành', 'Grilled eggplant with scallion oil', DIA(200), [160, 2.5, 14, 11, 5, 7, 400], 'cà tím|eggplant'],
  ['kim-chi', 'Kim chi', 'Kimchi', DIA(50), [12, 0.8, 1.2, 0.3, 0.8, 0.6, 330], 'kimchi'],
  ['dua-chua', 'Dưa cải chua', 'Pickled mustard greens', DIA(50), [10, 0.7, 1.5, 0.1, 1, 1, 450], 'dưa muối|đồ chua|pickles'],
];

const FRUIT: readonly Row[] = [
  ['chuoi', 'Chuối', 'Banana', QUA(118), [105, 1.3, 27, 0.4, 3.1, 14, 1], 'chuối tiêu|chuối sứ|banana'],
  ['tao', 'Táo', 'Apple', QUA(180), [95, 0.5, 25, 0.3, 4.4, 19, 2], 'bom|apple'],
  ['cam', 'Cam', 'Orange', QUA(150), [70, 1.4, 17.6, 0.2, 3.6, 14, 0], 'orange'],
  ['quyt', 'Quýt', 'Mandarin', QUA(90), [48, 0.7, 12, 0.3, 1.6, 9.5, 2], 'mandarin|tangerine'],
  ['xoai', 'Xoài chín', 'Ripe mango', QUA(200), [120, 1.6, 30, 0.8, 3.2, 27, 2], 'xoài|mango'],
  ['du-du', 'Đu đủ', 'Papaya', DIA(200), [86, 0.9, 22, 0.5, 3.4, 16, 16], 'papaya'],
  ['dua-hau', 'Dưa hấu', 'Watermelon', DIA(300), [90, 1.8, 22.6, 0.5, 1.2, 18.6, 3], 'watermelon'],
  ['thanh-long', 'Thanh long (½ quả)', 'Dragon fruit (½)', PHAN(200), [110, 2.2, 25, 0.6, 6, 16, 0], 'dragon fruit|pitaya'],
  ['oi', 'Ổi', 'Guava', QUA(150), [100, 3.8, 21, 1.4, 8, 13, 3], 'guava'],
  ['buoi', 'Bưởi', 'Pomelo', DIA(200), [76, 1.5, 19, 0.1, 2, 15, 2], 'pomelo|grapefruit'],
  ['nho', 'Nho', 'Grapes', CHEN(150), [104, 1.1, 27, 0.2, 1.4, 23, 3], 'grapes'],
  ['dua', 'Dứa (thơm)', 'Pineapple', DIA(150), [75, 0.8, 20, 0.2, 2.1, 15, 1], 'thơm|khóm|pineapple'],
  ['bo', 'Bơ (½ quả)', 'Avocado (½)', PHAN(100), [160, 2, 8.5, 14.7, 6.7, 0.7, 7], 'trái bơ|avocado'],
  ['sau-rieng', 'Sầu riêng', 'Durian', GRAM(100), [147, 1.5, 27, 5.3, 3.8, 20, 2], 'durian'],
  ['mit', 'Mít', 'Jackfruit', GRAM(100), [95, 1.7, 23, 0.6, 1.5, 19, 2], 'jackfruit'],
  ['chom-chom', 'Chôm chôm', 'Rambutan', GRAM(100), [82, 0.7, 21, 0.2, 0.9, 16, 11], 'rambutan'],
  ['nhan', 'Nhãn', 'Longan', GRAM(100), [60, 1.3, 15, 0.1, 1.1, 13, 0], 'longan'],
  ['vai', 'Vải', 'Lychee', GRAM(100), [66, 0.8, 16.5, 0.4, 1.3, 15, 1], 'vải thiều|lychee'],
  ['mang-cut', 'Măng cụt', 'Mangosteen', GRAM(100), [73, 0.4, 18, 0.6, 1.8, 16, 7], 'mangosteen'],
  ['le', 'Lê', 'Pear', QUA(180), [103, 0.7, 27, 0.2, 5.5, 17, 2], 'pear'],
  ['dau-tay', 'Dâu tây', 'Strawberries', CHEN(150), [48, 1, 11.5, 0.5, 3, 7.3, 2], 'strawberry'],
  ['kiwi', 'Kiwi', 'Kiwi', QUA(75), [46, 0.9, 11, 0.4, 2.3, 6.8, 2], 'kiwi'],
];

const DRINK: readonly Row[] = [
  ['ca-phe-sua-da', 'Cà phê sữa đá', 'Iced coffee with condensed milk', LY(200), [150, 3.2, 25, 4, 0, 25, 50], 'cafe sữa|cà phê sữa|cà phê sữa nóng|coffee'],
  ['ca-phe-den', 'Cà phê đen không đường', 'Black coffee, no sugar', LY(150), [5, 0.3, 0, 0, 0, 0, 5], 'cà phê đen|americano|espresso|black coffee'],
  ['ca-phe-den-duong', 'Cà phê đen đá có đường', 'Iced black coffee with sugar', LY(200), [45, 0.3, 10, 0, 0, 10, 5], 'cafe đen đá|cà phê đá'],
  ['bac-xiu', 'Bạc xỉu', 'White coffee (bac xiu)', LY(250), [190, 5, 28, 6.5, 0, 28, 80], 'bạc sỉu|white coffee'],
  ['ca-phe-muoi', 'Cà phê muối', 'Salted cream coffee', LY(250), [230, 3, 26, 13, 0, 25, 200], 'cafe muối|salt coffee'],
  ['ca-phe-trung', 'Cà phê trứng', 'Egg coffee', LY(150), [250, 6, 30, 12, 0, 28, 60], 'egg coffee'],
  ['latte', 'Cà phê latte', 'Caffè latte', LY(350), [190, 10, 15, 10, 0, 15, 150], 'latte|cappuccino|cà phê sữa tươi'],
  ['matcha-latte', 'Matcha latte', 'Matcha latte', LY(350), [240, 8, 32, 8.5, 0.5, 30, 120], 'trà xanh sữa|matcha'],
  ['tra-sua-tran-chau', 'Trà sữa trân châu', 'Bubble milk tea', LY(500), [380, 3, 65, 12, 0, 45, 120], 'trà sữa|milk tea|boba|bubble tea'],
  ['tra-sua-duong-den', 'Trà sữa trân châu đường đen', 'Brown sugar boba milk tea', LY(500), [450, 4, 75, 14, 0, 55, 130], 'sữa tươi trân châu đường đen|brown sugar boba'],
  ['tra-sua-khong-topping', 'Trà sữa (không topping)', 'Milk tea, no toppings', LY(500), [250, 2.5, 38, 10, 0, 35, 100], 'trà sữa không trân châu'],
  ['tra-dao', 'Trà đào', 'Peach tea', LY(500), [180, 0.5, 45, 0, 0.5, 42, 20], 'trà đào cam sả|peach tea'],
  ['tra-chanh', 'Trà chanh', 'Lemon iced tea', LY(400), [90, 0, 23, 0, 0, 22, 10], 'trà tắc|lemon tea'],
  ['tra-da', 'Trà đá', 'Iced tea, unsweetened', LY(300), [2, 0, 0.5, 0, 0, 0, 5], 'trà|chè xanh|green tea'],
  ['nuoc-mia', 'Nước mía', 'Sugarcane juice', LY(300), [180, 0.3, 45, 0.1, 0, 43, 30], 'sugarcane juice'],
  ['nuoc-cam', 'Nước cam vắt', 'Fresh orange juice', LY(250), [112, 1.7, 26, 0.5, 0.5, 21, 2], 'nước cam|orange juice'],
  ['sinh-to-bo', 'Sinh tố bơ', 'Avocado smoothie', LY(350), [360, 5, 40, 20, 5, 34, 80], 'avocado smoothie'],
  ['sinh-to-xoai', 'Sinh tố xoài', 'Mango smoothie', LY(350), [260, 3, 55, 3.5, 2.5, 50, 50], 'sinh tố|smoothie'],
  ['nuoc-dua', 'Nước dừa', 'Coconut water', TRAI(300), [57, 2.1, 11, 0.6, 0, 8, 250], 'dừa tươi|coconut water'],
  ['sua-dau-nanh', 'Sữa đậu nành', 'Soy milk, sweetened', LY(250), [130, 7, 15, 4.5, 1.5, 12, 90], 'đậu nành|soy milk|fami'],
  ['nuoc-ngot', 'Nước ngọt có ga', 'Soft drink (cola)', LON(330), [140, 0, 35, 0, 0, 35, 15], 'coca|pepsi|cola|soda|7up'],
  ['nuoc-tang-luc', 'Nước tăng lực', 'Energy drink', CHAI(330), [150, 0, 37, 0, 0, 37, 100], 'sting|redbull|bò húc|energy drink'],
  ['bia', 'Bia (lon)', 'Beer (can)', LON(330), [145, 1.5, 12, 0, 0, 0, 15], 'beer|bia lon|bia chai|tiger|heineken|333', 13],
  ['bia-hoi', 'Bia hơi', 'Draft beer', COC(400), [120, 1.2, 12, 0, 0, 0, 15], 'bia tươi|draft beer', 9.5],
  ['ruou-vang', 'Rượu vang', 'Wine', LY(150), [125, 0.1, 4, 0, 0, 1, 7], 'vang đỏ|wine', 15],
];

const SNACK: readonly Row[] = [
  ['banh-trang-tron', 'Bánh tráng trộn', 'Rice paper salad', PHAN(150), [330, 8, 45, 13, 2, 8, 1100], 'bánh tráng'],
  ['banh-trang-nuong', 'Bánh tráng nướng', 'Grilled rice paper', CAI(120), [250, 9, 25, 12.5, 1, 3, 600], 'pizza việt nam'],
  ['bot-chien', 'Bột chiên', 'Fried rice-flour cake with egg', DIA(250), [480, 12, 55, 24, 1, 6, 900], 'bột chiên trứng'],
  ['ca-vien-chien', 'Cá viên chiên', 'Fried fish balls', sv(1, 'xiên', 'skewer', 75), [150, 7, 15, 7, 0, 3, 500], 'bò viên chiên|đồ chiên'],
  ['goi-du-du', 'Gỏi đu đủ', 'Green papaya salad', DIA(200), [180, 8, 25, 5.5, 4, 15, 900], 'nộm đu đủ|papaya salad'],
  ['bap-xao', 'Bắp xào', 'Stir-fried corn with butter', LY(150), [260, 5, 35, 11.5, 3, 8, 300], 'ngô xào'],
  ['che-ba-mau', 'Chè ba màu', 'Three-color bean dessert', LY(300), [330, 6, 65, 5, 4, 40, 60], 'chè đậu|chè đậu đỏ|chè đậu xanh|chè'],
  ['che-thai', 'Chè Thái', 'Thai fruit dessert', LY(300), [380, 3, 68, 11, 2, 50, 50], 'chè sầu|chè trái cây'],
  ['che-chuoi', 'Chè chuối', 'Banana coconut dessert', CHEN(250), [300, 2.5, 52, 10, 3, 30, 40], 'chè chuối nước cốt dừa'],
  ['tao-pho', 'Tào phớ', 'Silken tofu in syrup', CHEN(300), [180, 6, 33, 2.5, 0.5, 28, 20], 'đậu hũ nước đường|tàu hũ'],
  ['banh-flan', 'Bánh flan', 'Crème caramel', CAI(100), [140, 4.5, 21, 4.2, 0, 20, 60], 'flan|caramen'],
  ['kem', 'Kem', 'Ice cream', sv(1, 'viên', 'scoop', 70), [145, 2.5, 17, 7.5, 0.5, 15, 55], 'kem que|kem ốc quế|ice cream'],
  ['banh-quy', 'Bánh quy (2 cái)', 'Cookies (2)', PHAN(25), [120, 1.5, 16.5, 5.5, 0.5, 7, 90], 'cookie|biscuit'],
  ['chocopie', 'Bánh Chocopie', 'Choco Pie', CAI(33), [140, 1.5, 20, 6, 0.5, 12, 60], 'choco pie|bánh custas'],
  ['banh-bong-lan', 'Bánh bông lan', 'Sponge cake', MIENG(50), [180, 3.5, 26, 7, 0.5, 16, 120], 'bánh ngọt|cake|bánh kem'],
  ['banh-su-kem', 'Bánh su kem', 'Cream puff', CAI(40), [110, 2.5, 11, 6.3, 0.2, 6, 50], 'choux'],
  ['banh-tieu', 'Bánh tiêu', 'Hollow sesame donut', CAI(60), [230, 4, 30, 10.5, 1, 6, 150], 'bánh tiêu mè'],
  ['banh-ran', 'Bánh rán (bánh cam)', 'Fried sesame ball', CAI(60), [220, 3.5, 32, 9, 1.5, 12, 50], 'bánh cam|bánh rán đường'],
  ['banh-pia', 'Bánh pía', 'Pia cake', CAI(75), [300, 5, 45, 11, 2, 22, 80], 'bánh pía sầu riêng|bánh trung thu'],
  ['socola', 'Sô cô la sữa', 'Milk chocolate', THANH(40), [215, 3, 24, 12, 1.4, 21, 35], 'chocolate|socola'],
  ['snack-khoai-tay', 'Snack khoai tây', 'Potato chips', GOI(35), [190, 2.3, 18, 12, 1.5, 0.5, 200], 'bim bim|lays|poca|chips'],
  ['khoai-tay-chien', 'Khoai tây chiên', 'French fries', PHAN(115), [365, 4, 48, 17, 4.5, 0.3, 250], 'french fries|khoai chiên'],
  ['pizza', 'Pizza', 'Pizza', MIENG(110), [290, 12, 33, 12, 2, 4, 650], 'pizza'],
  ['hamburger', 'Hamburger bò', 'Beef burger', CAI(220), [540, 28, 42, 28, 2, 8, 1000], 'burger|hamburger'],
  ['nem-chua', 'Nem chua', 'Fermented pork roll', CAI(25), [40, 4, 1.5, 2, 0, 0.5, 250], 'nem chua rán'],
  ['hat-dieu', 'Hạt điều', 'Cashews', NAM(30), [165, 5.4, 9, 13, 1, 1.7, 90], 'điều|cashew'],
  ['dau-phong', 'Đậu phộng rang', 'Roasted peanuts', NAM(30), [175, 7.5, 5, 14.8, 2.5, 1.3, 100], 'lạc rang|đậu phộng|peanuts'],
  ['hanh-nhan', 'Hạnh nhân', 'Almonds', NAM(28), [164, 6, 6, 14, 3.5, 1.2, 0], 'almond'],
  ['hat-huong-duong', 'Hạt hướng dương', 'Sunflower seeds (kernels)', NAM(25), [150, 5, 5, 13, 2.3, 0.7, 100], 'hướng dương|sunflower seeds'],
];

const DAIRY_GYM: readonly Row[] = [
  ['whey', 'Whey protein', 'Whey protein', MUONG(30), [120, 24, 3, 1.5, 0, 2, 60], 'whey|protein|sữa whey|bột protein'],
  ['whey-isolate', 'Whey isolate', 'Whey protein isolate', MUONG(30), [110, 25, 1, 0.5, 0, 0.5, 50], 'iso|isolate'],
  ['mass-gainer', 'Sữa tăng cân (mass)', 'Mass gainer', PHAN(100), [380, 15, 75, 2, 1, 12, 150], 'mass gainer|sữa tăng cân'],
  ['protein-bar', 'Thanh protein', 'Protein bar', THANH(60), [220, 20, 22, 7, 5, 4, 200], 'protein bar|bánh protein'],
  ['sua-tuoi-co-duong', 'Sữa tươi có đường', 'Sweetened milk', HOP_ML(180), [140, 5.4, 18, 5.4, 0, 17, 90], 'sữa tươi|sữa hộp|vinamilk|th true milk|milk'],
  ['sua-tuoi-khong-duong', 'Sữa tươi không đường', 'Unsweetened whole milk', HOP_ML(180), [115, 5.6, 8.5, 6.3, 0, 8.5, 90], 'sữa không đường|whole milk'],
  ['sua-tach-beo', 'Sữa tươi tách béo', 'Skim milk', LY(250), [85, 8.3, 12.3, 0.2, 0, 12.3, 105], 'sữa gầy|skim milk'],
  ['sua-hanh-nhan', 'Sữa hạnh nhân không đường', 'Unsweetened almond milk', HOP_ML(180), [30, 1, 1, 2.5, 0.5, 0, 120], 'sữa hạt|almond milk|sữa óc chó'],
  ['sua-chua', 'Sữa chua có đường', 'Sweetened yogurt', HOP(100), [100, 3.5, 15, 3, 0, 14, 50], 'yaourt|da ua|yogurt'],
  ['sua-chua-khong-duong', 'Sữa chua không đường', 'Plain yogurt', HOP(100), [65, 4, 5, 3.2, 0, 5, 50], 'sữa chua ít đường'],
  ['sua-chua-hy-lap', 'Sữa chua Hy Lạp', 'Greek yogurt, plain nonfat', HOP(170), [100, 17, 6, 0.7, 0, 6, 60], 'greek yogurt'],
  ['sua-chua-uong', 'Sữa chua uống', 'Drinkable yogurt', CHAI(65), [50, 1, 10.5, 0.5, 0, 10, 20], 'probi|yakult'],
  ['pho-mai-lat', 'Phô mai lát', 'Cheese slice', LAT(20), [60, 3.6, 1.5, 4.5, 0, 1, 250], 'phô mai|cheese'],
  ['pho-mai-con-bo-cuoi', 'Phô mai Con Bò Cười', 'Laughing Cow cheese wedge', MIENG(17.5), [42, 1.8, 1.2, 3.3, 0, 1, 190], 'con bò cười|laughing cow'],
  ['yen-mach', 'Yến mạch (khô)', 'Rolled oats, dry', CHEN(40), [150, 5.3, 27, 2.7, 4, 0.4, 2], 'oats|oatmeal|yến mạch cán'],
  ['yen-mach-sua', 'Yến mạch nấu sữa', 'Oatmeal with milk', CHEN(240), [280, 11.5, 36.5, 9.7, 4, 9.4, 100], 'cháo yến mạch|overnight oats'],
  ['granola', 'Granola', 'Granola', CHEN(50), [230, 5, 32, 9.5, 3, 12, 30], 'ngũ cốc|cereal|muesli'],
  ['bo-dau-phong', 'Bơ đậu phộng', 'Peanut butter', MCANH(16), [95, 3.5, 3.5, 8, 1, 1.5, 70], 'peanut butter'],
  ['hat-chia', 'Hạt chia', 'Chia seeds', MCANH(12), [58, 2, 5, 3.7, 4.1, 0, 2], 'chia'],
  ['banh-gao-lut', 'Bánh gạo lứt', 'Brown rice cake', CAI(9), [35, 0.7, 7.3, 0.3, 0.4, 0, 20], 'bánh gạo|rice cake'],
];

const CONDIMENT: readonly Row[] = [
  ['dau-an', 'Dầu ăn', 'Cooking oil', MCANH(14), [124, 0, 0, 14, 0, 0, 0], 'dầu|dầu oliu|dầu thực vật|olive oil|oil'],
  ['mo-heo', 'Mỡ heo', 'Lard', MCANH(13), [115, 0, 0, 12.8, 0, 0, 0], 'mỡ lợn|lard'],
  ['mo-hanh', 'Mỡ hành', 'Scallion oil', MCANH(15), [110, 0.1, 0.5, 12, 0.1, 0.2, 5], 'hành phi|scallion oil'],
  ['bo-lat', 'Bơ (lạt/mặn)', 'Butter', MCANH(14), [100, 0.1, 0, 11.3, 0, 0, 90], 'butter'],
  ['nuoc-mam', 'Nước mắm nguyên chất', 'Fish sauce', MCANH(18, true), [6, 0.9, 0.7, 0, 0, 0.7, 1400], 'fish sauce'],
  ['nuoc-mam-pha', 'Nước mắm pha (chén nhỏ)', 'Dipping fish sauce', sv(1, 'chén nhỏ', 'small bowl', 50, true), [45, 0.8, 10, 0, 0, 9, 900], 'nước chấm|nuoc cham'],
  ['nuoc-tuong', 'Nước tương', 'Soy sauce', MCANH(16, true), [9, 1.3, 0.8, 0, 0.1, 0.1, 900], 'xì dầu|soy sauce'],
  ['tuong-ot', 'Tương ớt', 'Chili sauce', MCANH(17), [20, 0.3, 4.5, 0.1, 0.3, 3.5, 300], 'sriracha|chili sauce'],
  ['tuong-ca', 'Tương cà', 'Ketchup', MCANH(17), [17, 0.2, 4.5, 0, 0.1, 3.7, 150], 'ketchup'],
  ['tuong-den', 'Tương đen (hoisin)', 'Hoisin sauce', MCANH(20), [45, 1, 7, 1.5, 0.5, 5, 250], 'hoisin|tương đậu'],
  ['mayonnaise', 'Sốt mayonnaise', 'Mayonnaise', MCANH(14), [95, 0.1, 0.1, 10.3, 0, 0.1, 90], 'mayo|xốt mayonnaise'],
  ['mam-tom', 'Mắm tôm (đã pha)', 'Fermented shrimp paste (mixed)', MCANH(20), [20, 2.5, 1.5, 0.3, 0, 1, 1200], 'mắm tôm|shrimp paste'],
  ['sua-dac', 'Sữa đặc', 'Sweetened condensed milk', MCANH(20), [64, 1.6, 11, 1.7, 0, 11, 25], 'sữa ông thọ|condensed milk'],
  ['duong', 'Đường', 'Sugar', MCF(5), [20, 0, 5, 0, 0, 5, 0], 'đường cát|sugar'],
  ['mat-ong', 'Mật ong', 'Honey', MCANH(21), [64, 0.1, 17, 0, 0, 17, 1], 'honey'],
];

const GROUPS: readonly (readonly [FoodCategory, readonly Row[]])[] = [
  ['noodleSoup', NOODLE_SOUP],
  ['noodleDry', NOODLE_DRY],
  ['rice', RICE],
  ['breadSticky', BREAD_STICKY],
  ['protein', PROTEIN],
  ['vegetable', VEGETABLE],
  ['fruit', FRUIT],
  ['drink', DRINK],
  ['snack', SNACK],
  ['dairyGym', DAIRY_GYM],
  ['condiment', CONDIMENT],
];

function toFood(category: FoodCategory, [id, name, nameEn, serving, v, aliases, alcohol]: Row): BuiltinFood {
  const food: BuiltinFood = {
    id,
    name,
    nameEn,
    aliases: aliases ? aliases.split('|') : [],
    category,
    serving,
    kcal: v[0],
    protein_g: v[1],
    carb_g: v[2],
    fat_g: v[3],
    fiber_g: v[4],
    sugar_g: v[5],
    sodium_mg: v[6],
  };
  if (alcohol != null) food.alcohol_g = alcohol;
  return food;
}

/** Every built-in food, grouped by category in `FOOD_CATEGORIES` order (most common first). */
export const FOOD_DB: readonly BuiltinFood[] = GROUPS.flatMap(([category, rows]) => rows.map((r) => toFood(category, r)));

const BY_ID = new Map(FOOD_DB.map((f) => [f.id, f]));

export function builtinFoodById(id: string | null | undefined): BuiltinFood | null {
  return (id && BY_ID.get(id)) || null;
}

/** Foods of one category in database order. */
export function foodsInCategory(category: FoodCategory): BuiltinFood[] {
  return FOOD_DB.filter((f) => f.category === category);
}

export function isFoodCategory(value: unknown): value is FoodCategory {
  return typeof value === 'string' && (FOOD_CATEGORIES as readonly string[]).includes(value);
}
