import { nutrition } from '@aurafit/core';

const base = '/device-ai/runtime/';
const scripts = new Map<string, Promise<void>>();
function load(name: string) {
  if (!scripts.has(name))
    scripts.set(
      name,
      new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = base + name;
        script.onload = () => resolve();
        script.onerror = () => {
          scripts.delete(name);
          reject(Error('runtime'));
        };
        document.head.appendChild(script);
      }),
    );
  return scripts.get(name);
}

export function parseReport(text: string) {
  function read(pattern: RegExp, min: number, max: number) {
    for (const line of text.split(/\r?\n/)) {
      const match = pattern.exec(line);
      if (!match || /\blbs?\b|target|history|ideal|control/i.test(line)) continue;
      const rest = line.slice(match.index + match[0].length).replace(/\([^)]*\)/g, '');
      const n = rest.match(/\d{1,3}(?:[.,]\d{1,2})?/g);
      if (n?.length !== 1 || /-\s*\d/.test(rest)) continue;
      const value = Number(n[0]!.replace(',', '.'));
      if (value >= min && value <= max) return value;
    }
    return null;
  }
  return {
    weightKg: read(/^\s*(?:body\s*)?weight\b|^\s*c[aâ]n n[aặ]ng/i, 25, 350),
    muscleKg: read(/\bSMM\b|skeletal muscle mass/i, 1, 180),
    fatPercent: read(/\bPBF\b|percent body fat|body fat percentage/i, 1, 100),
  };
}

export async function readReport(uri: string) {
  await load('tesseract.min.js');
  const api = (window as unknown as { Tesseract: typeof import('tesseract.js') }).Tesseract;
  const worker = await api.createWorker('eng', 1, {
    workerPath: base + 'worker.min.js',
    workerBlobURL: false,
    corePath: base,
    langPath: base,
    errorHandler: () => undefined,
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: api.PSM.SPARSE_TEXT });
    const { data } = await worker.recognize(uri);
    const report = parseReport(data.text);
    if (Object.values(report).every((v) => v == null)) throw Error('unclear');
    return report;
  } finally {
    await worker.terminate();
  }
}

// MobileNet V2 Food-101, Apache 2.0, AlexKoff88/mobilenet_v2_food101 revision 7d05d38.
// Torchvision ImageFolder class order. A class identifies a dish, never a measured portion.
export const labels =
  'apple_pie baby_back_ribs baklava beef_carpaccio beef_tartare beet_salad beignets bibimbap bread_pudding breakfast_burrito bruschetta caesar_salad cannoli caprese_salad carrot_cake ceviche cheesecake cheese_plate chicken_curry chicken_quesadilla chicken_wings chocolate_cake chocolate_mousse churros clam_chowder club_sandwich crab_cakes creme_brulee croque_madame cup_cakes deviled_eggs donuts dumplings edamame eggs_benedict escargots falafel filet_mignon fish_and_chips foie_gras french_fries french_onion_soup french_toast fried_calamari fried_rice frozen_yogurt garlic_bread gnocchi greek_salad grilled_cheese_sandwich grilled_salmon guacamole gyoza hamburger hot_and_sour_soup hot_dog huevos_rancheros hummus ice_cream lasagna lobster_bisque lobster_roll_sandwich macaroni_and_cheese macarons miso_soup mussels nachos omelette onion_rings oysters pad_thai paella pancakes panna_cotta peking_duck pho pizza pork_chop poutine prime_rib pulled_pork_sandwich ramen ravioli red_velvet_cake risotto samosa sashimi scallops seaweed_salad shrimp_and_grits spaghetti_bolognese spaghetti_carbonara spring_rolls steak strawberry_shortcake sushi tacos takoyaki tiramisu tuna_tartare waffles'.split(
    ' ',
  );

// Food-101 always chooses a food class, even for a scanned form. Reject
// near-white monochrome pages before local inference or remote upload.
export function looksLikePage(pixels: Uint8ClampedArray) {
  let white = 0;
  let colorful = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i]!,
      g = pixels[i + 1]!,
      b = pixels[i + 2]!;
    const low = Math.min(r, g, b);
    if (low >= 224) white++;
    if (Math.max(r, g, b) - low > 28) colorful++;
  }
  const count = pixels.length / 4;
  return white > count * 0.72 && colorful < count * 0.025;
}

export async function checkFoodPhoto(uri: string) {
  const image = new Image();
  image.src = uri;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0, 112, 112);
  if (looksLikePage(ctx.getImageData(0, 0, 112, 112).data)) throw Error('document');
  return image;
}

export async function identify(uri: string) {
  const image = await checkFoodPhoto(uri);
  await load('ort.wasm.min.js');
  const ort = (window as unknown as { ort: typeof import('onnxruntime-web') }).ort;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = location.origin + base;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 224;
  const ctx = canvas.getContext('2d')!;
  const side = (Math.min(image.width, image.height) * 224) / 256;
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 224, 224);
  const pixels = ctx.getImageData(0, 0, 224, 224).data;
  const n = 224 * 224;
  const data = new Float32Array(n * 3);
  for (let c = 0; c < 3; c++) {
    const mean = [0.485, 0.456, 0.406][c]!;
    const sd = [0.229, 0.224, 0.225][c]!;
    for (let i = 0; i < n; i++) data[c * n + i] = (pixels[i * 4 + c]! / 255 - mean) / sd;
  }
  const session = await ort.InferenceSession.create('/device-ai/food.onnx?v=2', { executionProviders: ['wasm'] });
  try {
    const output = await session.run({ input: new ort.Tensor('float32', data, [1, 3, 224, 224]) });
    const logits = output.output1!.data as Float32Array;
    const names: Record<string, string> = {
      pho: 'phở',
      fried_rice: 'cơm chiên',
      grilled_salmon: 'cá hồi',
      omelette: 'trứng chiên',
      spaghetti_bolognese: 'spaghetti',
      spring_rolls: 'gỏi cuốn',
      steak: 'bò bít tết',
    };
    return labels
      .map((label, i) => ({ label, score: logits[i]! }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ label }) => names[label] ?? label.replaceAll('_', ' '));
  } finally {
    await session.release();
  }
}

export function topicOf(question: string) {
  const q = nutrition.foldText(question);
  if (/protein|dam|muscle/.test(q)) return 'protein';
  if (/carb|tinh bot/.test(q)) return 'carbs';
  if (/chat beo|fat/.test(q)) return 'fat';
  if (/chat xo|fiber|rau/.test(q)) return 'fiber';
  return 'meal';
}

export function suggestions(remaining: nutrition.Nutrients, topic: string) {
  return nutrition.FOOD_DB.filter(
    (f) =>
      f.kcal >= 90 && f.kcal <= remaining.kcal && !['drink', 'condiment'].includes(f.category) && !f.alcohol_g,
  )
    .map((f) => ({
      f,
      score:
        topic === 'protein'
          ? f.protein_g / f.kcal
          : topic === 'carbs'
            ? f.carb_g / f.kcal
            : topic === 'fat'
              ? f.fat_g / f.kcal
              : topic === 'fiber'
                ? (f.fiber_g ?? 0) / f.kcal
                : -Math.abs(f.kcal - Math.min(550, remaining.kcal)) -
                  3 * Math.abs(f.protein_g - remaining.protein_g),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.f);
}
