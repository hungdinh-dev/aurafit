/**
 * Cẩm nang (KNW-01 → KNW-03, canvas K1–K3): topics and the first articles.
 *
 * Content lives in code for now (no CMS yet – who writes and reviews articles is an open PO question).
 * Each article is short, practical and ends with its sources. Numbers that depend on the reader
 * (protein range, water, TDEE) are worked out in the "Với bạn" box from the profile, not written here.
 * Keep claims conservative; when a source is updated, update `updated`.
 */
import type { Href } from 'expo-router';

import type { SFSymbol } from '@/ui';

export type Lang = 'vi' | 'en';
export type L = Record<Lang, string>;

export type TopicId = 'exercises' | 'sports-nutrition' | 'foods' | 'basics';
export type ArticleTopic = Extract<TopicId, 'sports-nutrition' | 'basics'>;
export type Category = 'protein' | 'supplements' | 'water' | 'energy' | 'body' | 'recovery';
/** Which personal box (KNW-03) the article shows. */
export type Personal = 'protein' | 'water' | 'energy' | null;

export type Topic = {
  id: TopicId;
  title: L;
  /** One line under the title on the topic card; `{{count}}` = number of articles. */
  meta: L;
  description: L;
  /** Card background (dark in both themes, like a photo) and decorative icon. */
  gradient: readonly [string, string];
  icon: SFSymbol;
  /** Topics with articles open /handbook/[topic]; the others open an existing screen. */
  href?: Href;
};

export type Article = {
  slug: string;
  topic: ArticleTopic;
  category: Category;
  minutes: number;
  /** YYYY-MM of the last content review. */
  updated: string;
  title: L;
  summary: readonly L[];
  sections: readonly { heading: L; body: readonly L[] }[];
  /** Protein sources table (built-in food names) for the protein articles. */
  foods?: readonly { name: L; grams: L; protein: number }[];
  personal: Personal;
  sources: readonly string[];
  related: readonly string[];
};

export const TOPICS: readonly Topic[] = [
  {
    id: 'exercises',
    title: { vi: 'Bài tập', en: 'Exercises' },
    meta: {
      vi: 'Thư viện bài tập theo nhóm cơ, có ảnh động',
      en: 'Exercise library by muscle group, with animations',
    },
    description: { vi: '', en: '' },
    gradient: ['#10243D', '#24507F'],
    icon: 'dumbbell.fill',
    href: '/exercises' as Href,
  },
  {
    id: 'sports-nutrition',
    title: { vi: 'Dinh dưỡng thể thao', en: 'Sports nutrition' },
    meta: {
      vi: '{{count}} bài · đạm, creatine, cà phê, nước',
      en: '{{count}} articles · protein, creatine, caffeine, water',
    },
    description: {
      vi: 'Cần bao nhiêu đạm, ăn gì quanh buổi tập, thực phẩm bổ sung nào có bằng chứng.',
      en: 'How much protein you need, what to eat around training, which supplements have evidence.',
    },
    gradient: ['#3A170D', '#8A3B1C'],
    icon: 'pills.fill',
  },
  {
    id: 'foods',
    title: { vi: 'Thực phẩm & calo', en: 'Foods & calories' },
    meta: {
      vi: 'Món Việt: kcal, đạm, khẩu phần',
      en: 'Vietnamese dishes: kcal, protein, portions',
    },
    description: { vi: '', en: '' },
    gradient: ['#0E2716', '#2C6B3D'],
    icon: 'fork.knife',
    href: '/food/add' as Href,
  },
  {
    id: 'basics',
    title: { vi: 'Kiến thức nền', en: 'The basics' },
    meta: {
      vi: '{{count}} bài · TDEE, thâm hụt, cân nặng, giấc ngủ',
      en: '{{count}} articles · TDEE, deficit, weight, sleep',
    },
    description: {
      vi: 'Những điều nên biết để hiểu con số trong app và đi đường dài.',
      en: 'What helps you read the numbers in the app and keep going for the long run.',
    },
    gradient: ['#1C1433', '#4D3A86'],
    icon: 'books.vertical.fill',
  },
];

export const ARTICLES: readonly Article[] = [
  {
    slug: 'protein-per-day',
    topic: 'sports-nutrition',
    category: 'protein',
    minutes: 4,
    updated: '2026-12',
    title: {
      vi: 'Đạm: cần bao nhiêu mỗi ngày?',
      en: 'Protein: how much per day?',
    },
    summary: [
      {
        vi: 'Người tập tạ: khoảng 1,6 g đạm cho mỗi kg cân nặng mỗi ngày là đủ với phần lớn người. Ăn tới 2,2 g/kg không hại và có thể giúp thêm chút ít.',
        en: 'If you lift: about 1.6 g of protein per kg of body weight a day is enough for most people. Up to 2.2 g/kg is safe and may help a little more.',
      },
      {
        vi: 'Khi đang giảm cân, ăn ở mức cao của khoảng này giúp giữ cơ.',
        en: 'While losing weight, the top of that range helps you keep muscle.',
      },
      {
        vi: 'Chia đều 3–5 bữa, mỗi bữa khoảng 0,4 g/kg (thường 20–40 g).',
        en: 'Spread it over 3–5 meals, about 0.4 g/kg each (usually 20–40 g).',
      },
    ],
    sections: [
      {
        heading: {
          vi: 'Vì sao người tập cần nhiều hơn',
          en: 'Why people who train need more',
        },
        body: [
          {
            vi: 'Sau buổi tập tạ, cơ cần đạm để sửa và lớn lên. Người không tập chỉ cần khoảng 0,8 g/kg. Với người tập đều, các tổng hợp nghiên cứu thấy cơ tăng thêm khi ăn tới khoảng 1,6 g/kg; ăn nhiều hơn thì lợi ích nhỏ dần.',
            en: 'After lifting, muscle uses protein to repair and grow. People who do not train need about 0.8 g/kg. In people who train, pooled studies find extra muscle gain up to about 1.6 g/kg; above that the benefit gets small.',
          },
          {
            vi: 'Khi ăn ít hơn mức tiêu hao, cơ thể dễ lấy cả cơ làm năng lượng. Ăn đủ đạm và vẫn tập tạ là hai cách chính để giữ cơ khi giảm mỡ.',
            en: 'When you eat less than you burn, the body may also use muscle for energy. Enough protein plus continued lifting are the two main ways to keep muscle while losing fat.',
          },
        ],
      },
      {
        heading: { vi: 'Khi nào cần cẩn thận', en: 'When to be careful' },
        body: [
          {
            vi: 'Người có bệnh thận, đang mang thai hoặc có bệnh mạn tính nên hỏi bác sĩ trước khi tăng đạm. Với người khoẻ mạnh, mức tới 2,2 g/kg chưa thấy gây hại trong các nghiên cứu.',
            en: 'If you have kidney disease, are pregnant or have a chronic condition, ask your doctor before raising protein. In healthy people, up to 2.2 g/kg has not shown harm in studies.',
          },
        ],
      },
    ],
    foods: [
      {
        name: { vi: 'Ức gà', en: 'Chicken breast' },
        grams: { vi: '100 g chín', en: '100 g cooked' },
        protein: 31,
      },
      {
        name: { vi: 'Thịt bò nạc', en: 'Lean beef' },
        grams: { vi: '100 g chín', en: '100 g cooked' },
        protein: 26,
      },
      {
        name: { vi: 'Sữa chua Hy Lạp', en: 'Greek yoghurt' },
        grams: { vi: '100 g', en: '100 g' },
        protein: 10,
      },
      {
        name: { vi: 'Đậu phụ', en: 'Tofu' },
        grams: { vi: '100 g', en: '100 g' },
        protein: 8,
      },
      {
        name: { vi: 'Trứng gà', en: 'Egg' },
        grams: { vi: '1 quả', en: '1 large' },
        protein: 6,
      },
    ],
    personal: 'protein',
    sources: [
      'Morton RW et al. (2018). A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength. British Journal of Sports Medicine 52:376–384.',
      'Jäger R et al. (2017). International Society of Sports Nutrition Position Stand: protein and exercise. JISSN 14:20.',
      'Helms ER et al. (2014). A systematic review of dietary protein during caloric restriction in resistance trained lean athletes. IJSNEM 24:127–138.',
    ],
    related: ['protein-per-meal', 'creatine'],
  },
  {
    slug: 'protein-per-meal',
    topic: 'sports-nutrition',
    category: 'protein',
    minutes: 3,
    updated: '2026-12',
    title: {
      vi: 'Chia đạm theo bữa: mỗi bữa bao nhiêu là vừa',
      en: 'Protein per meal: how much is right',
    },
    summary: [
      {
        vi: 'Mỗi bữa khoảng 0,4 g đạm cho mỗi kg cân nặng (người 70 kg: khoảng 28 g).',
        en: 'Each meal: about 0.4 g of protein per kg of body weight (28 g for a 70 kg person).',
      },
      {
        vi: 'Ăn 3–5 bữa có đạm trong ngày tốt hơn dồn hết vào một bữa.',
        en: '3–5 protein meals a day work better than one big one.',
      },
      {
        vi: 'Tổng đạm cả ngày vẫn quan trọng nhất; chia bữa chỉ là phần tối ưu thêm.',
        en: 'The daily total still matters most; spreading it out is the fine-tuning.',
      },
    ],
    sections: [
      {
        heading: { vi: 'Bữa ăn kiểu Việt', en: 'With Vietnamese meals' },
        body: [
          {
            vi: 'Bữa sáng thường ít đạm nhất (xôi, bánh mì, phở ít thịt). Thêm một quả trứng, hộp sữa chua hoặc ly sữa là cách dễ nhất để cân lại.',
            en: 'Breakfast is often the lowest in protein (sticky rice, bread, pho with little meat). Adding an egg, a yoghurt or a glass of milk is the easiest fix.',
          },
          {
            vi: 'Bữa trưa và tối có thịt, cá, đậu phụ thường đã đủ 25–40 g nếu phần thịt cỡ lòng bàn tay.',
            en: 'Lunch and dinner with meat, fish or tofu usually reach 25–40 g if the protein portion is about the size of your palm.',
          },
        ],
      },
    ],
    personal: 'protein',
    sources: [
      'Schoenfeld BJ, Aragon AA (2018). How much protein can the body use in a single meal for muscle-building? JISSN 15:10.',
      'Jäger R et al. (2017). ISSN Position Stand: protein and exercise. JISSN 14:20.',
    ],
    related: ['protein-per-day'],
  },
  {
    slug: 'creatine',
    topic: 'sports-nutrition',
    category: 'supplements',
    minutes: 4,
    updated: '2026-12',
    title: {
      vi: 'Creatine: ai nên dùng, dùng thế nào',
      en: 'Creatine: who should take it and how',
    },
    summary: [
      {
        vi: 'Creatine monohydrate là thực phẩm bổ sung có nhiều bằng chứng nhất cho sức mạnh và cơ khi tập tạ.',
        en: 'Creatine monohydrate is the best-supported supplement for strength and muscle when lifting.',
      },
      {
        vi: '3–5 g mỗi ngày, lúc nào cũng được. Không cần giai đoạn nạp.',
        en: '3–5 g a day, any time of day. A loading phase is optional.',
      },
      {
        vi: 'Cân có thể tăng 1–2 kg trong vài tuần đầu do cơ giữ thêm nước, không phải mỡ.',
        en: 'Weight may go up 1–2 kg in the first weeks because muscle holds more water, not fat.',
      },
    ],
    sections: [
      {
        heading: { vi: 'Cách dùng', en: 'How to take it' },
        body: [
          {
            vi: 'Dạng monohydrate là đủ, các dạng đắt tiền hơn không cho thấy lợi ích thêm. Uống đều mỗi ngày, cả ngày nghỉ; hiệu quả đến sau 3–4 tuần.',
            en: 'Monohydrate is enough; pricier forms have not shown extra benefit. Take it every day, rest days too; the effect builds over 3–4 weeks.',
          },
          {
            vi: 'Nếu muốn nhanh hơn: 20 g/ngày chia 4 lần trong 5–7 ngày, sau đó 3–5 g/ngày.',
            en: 'For a faster start: 20 g a day in 4 doses for 5–7 days, then 3–5 g a day.',
          },
        ],
      },
      {
        heading: { vi: 'An toàn', en: 'Safety' },
        body: [
          {
            vi: 'Ở người khoẻ mạnh, dùng nhiều năm ở liều trên chưa thấy hại thận. Người có bệnh thận nên hỏi bác sĩ. Chọn sản phẩm có kiểm định bên thứ ba.',
            en: 'In healthy people, years of use at these doses have not shown kidney harm. If you have kidney disease, ask your doctor. Choose third-party tested products.',
          },
        ],
      },
    ],
    personal: null,
    sources: [
      'Kreider RB et al. (2017). International Society of Sports Nutrition position stand: safety and efficacy of creatine supplementation in exercise, sport, and medicine. JISSN 14:18.',
      'Antonio J et al. (2021). Common questions and misconceptions about creatine supplementation. JISSN 18:13.',
    ],
    related: ['caffeine', 'protein-per-day'],
  },
  {
    slug: 'caffeine',
    topic: 'sports-nutrition',
    category: 'supplements',
    minutes: 3,
    updated: '2026-12',
    title: { vi: 'Cà phê trước buổi tập', en: 'Coffee before training' },
    summary: [
      {
        vi: 'Caffeine giúp tập bền và khoẻ hơn một chút ở liều 3–6 mg cho mỗi kg cân nặng, 30–60 phút trước khi tập.',
        en: 'Caffeine improves endurance and strength a little at 3–6 mg per kg of body weight, 30–60 minutes before training.',
      },
      {
        vi: 'Người lớn khoẻ mạnh: không quá khoảng 400 mg caffeine mỗi ngày.',
        en: 'Healthy adults: up to about 400 mg of caffeine a day.',
      },
      {
        vi: 'Tránh caffeine 6–8 giờ trước giờ ngủ – ngủ kém làm hỏng phục hồi.',
        en: 'Avoid caffeine 6–8 hours before bed – poor sleep undoes recovery.',
      },
    ],
    sections: [
      {
        heading: {
          vi: 'Một ly cà phê có bao nhiêu caffeine?',
          en: 'How much caffeine is in a coffee?',
        },
        body: [
          {
            vi: 'Rất khác nhau: một ly cà phê phin đậm có thể từ khoảng 100 đến hơn 200 mg, tuỳ lượng bột và loại hạt (robusta nhiều caffeine hơn arabica). Nếu dễ hồi hộp, mất ngủ, bắt đầu với nửa ly.',
            en: 'It varies a lot: a strong Vietnamese phin coffee can range from about 100 to over 200 mg, depending on the amount and the bean (robusta has more caffeine than arabica). If you get jittery or sleep badly, start with half a cup.',
          },
        ],
      },
    ],
    personal: null,
    sources: [
      'Guest NS et al. (2021). International Society of Sports Nutrition position stand: caffeine and exercise performance. JISSN 18:1.',
      'EFSA NDA Panel (2015). Scientific Opinion on the safety of caffeine. EFSA Journal 13(5):4102.',
    ],
    related: ['creatine', 'sleep-recovery'],
  },
  {
    slug: 'hydration',
    topic: 'sports-nutrition',
    category: 'water',
    minutes: 3,
    updated: '2026-12',
    title: {
      vi: 'Uống bao nhiêu nước khi tập',
      en: 'How much to drink when you train',
    },
    summary: [
      {
        vi: 'Hằng ngày: phụ nữ khoảng 2,0 lít, nam khoảng 2,5 lít nước tổng cộng (cả nước trong thức ăn); phần lớn đến từ đồ uống.',
        en: 'Daily: about 2.0 L of total water for women and 2.5 L for men (food included); most of it comes from drinks.',
      },
      {
        vi: 'Khi tập: uống theo cơn khát là đủ với buổi dưới 1 giờ.',
        en: 'During training: drinking to thirst is enough for sessions under an hour.',
      },
      {
        vi: 'Sau buổi ra nhiều mồ hôi: cân trước và sau, mỗi kg mất đi uống bù khoảng 1,25–1,5 lít.',
        en: 'After a sweaty session: weigh before and after; for each kg lost drink about 1.25–1.5 L.',
      },
    ],
    sections: [
      {
        heading: { vi: 'Trời nóng ở Việt Nam', en: 'Hot weather' },
        body: [
          {
            vi: 'Trời nóng ẩm làm ra mồ hôi nhiều hơn. Nước tiểu vàng nhạt là dấu hiệu đủ nước. Buổi dài trên 1 giờ hoặc ra rất nhiều mồ hôi thì nên có thêm muối (nước điện giải, bữa ăn có muối).',
            en: 'Hot, humid weather means more sweat. Pale yellow urine is a good sign. For sessions over an hour or very heavy sweating, add some salt (electrolyte drink, a salted meal).',
          },
          {
            vi: 'Không cần ép uống thật nhiều: uống quá nhiều nước lọc trong buổi rất dài có thể làm loãng natri máu.',
            en: 'Do not force large amounts: too much plain water during very long sessions can dilute blood sodium.',
          },
        ],
      },
    ],
    personal: 'water',
    sources: [
      'EFSA NDA Panel (2010). Scientific Opinion on Dietary Reference Values for water. EFSA Journal 8(3):1459.',
      'American College of Sports Medicine, Sawka MN et al. (2007). Exercise and fluid replacement. Medicine & Science in Sports & Exercise 39:377–390.',
    ],
    related: ['caffeine'],
  },
  {
    slug: 'energy-balance',
    topic: 'basics',
    category: 'energy',
    minutes: 4,
    updated: '2026-12',
    title: {
      vi: 'TDEE và thâm hụt calo, nói ngắn gọn',
      en: 'TDEE and calorie deficit, in short',
    },
    summary: [
      {
        vi: 'TDEE là năng lượng bạn đốt mỗi ngày: chuyển hoá cơ bản (BMR) nhân với mức vận động.',
        en: 'TDEE is the energy you burn each day: basal metabolism (BMR) times your activity level.',
      },
      {
        vi: 'Ăn ít hơn TDEE thì giảm cân. Tốc độ an toàn và dễ giữ: khoảng 0,5–1 % cân nặng mỗi tuần.',
        en: 'Eat below TDEE and you lose weight. A safe, sustainable pace is about 0.5–1 % of body weight a week.',
      },
      {
        vi: 'Mọi con số đều là ước tính; cân nặng xu hướng sau 2–3 tuần mới là câu trả lời thật.',
        en: 'Every number is an estimate; your trend weight after 2–3 weeks is the real answer.',
      },
    ],
    sections: [
      {
        heading: {
          vi: 'Vì sao không chỉ ăn thật ít',
          en: 'Why not just eat very little',
        },
        body: [
          {
            vi: 'Thâm hụt quá lớn làm mất cơ, đói, mệt và khó giữ lâu. Cơ thể cũng tự giảm tiêu hao một phần khi cân giảm, nên mục tiêu kcal cần được chỉnh lại theo thời gian – AuraFit xem lại mỗi tuần từ cân nặng và nhật ký ăn, đề nghị mức mới khi cần và bạn quyết định.',
            en: 'A very large deficit costs muscle, makes you hungry and tired, and is hard to keep up. The body also burns a little less as weight drops, so the kcal target needs adjusting over time – AuraFit reviews it every week from your weight and food log, suggests a new target when needed, and you decide.',
          },
          {
            vi: 'Quy đổi "7.700 kcal = 1 kg mỡ" chỉ đúng gần đúng cho vài tuần đầu; về lâu dài tốc độ giảm chậm lại.',
            en: 'The "7,700 kcal = 1 kg of fat" rule only roughly holds for the first weeks; over time the pace slows down.',
          },
        ],
      },
    ],
    personal: 'energy',
    sources: [
      'Mifflin MD et al. (1990). A new predictive equation for resting energy expenditure in healthy individuals. American Journal of Clinical Nutrition 51:241–247.',
      'Hall KD et al. (2011). Quantification of the effect of energy imbalance on bodyweight. The Lancet 378:826–837.',
    ],
    related: ['weight-fluctuation', 'incline-walk'],
  },
  {
    slug: 'weight-fluctuation',
    topic: 'basics',
    category: 'body',
    minutes: 3,
    updated: '2026-12',
    title: {
      vi: 'Cân lên xuống mỗi ngày: vì sao không đáng lo',
      en: 'Daily weight swings: why they are fine',
    },
    summary: [
      {
        vi: 'Cân có thể lệch 1–2 kg giữa các ngày vì nước, muối, tinh bột và thức ăn trong ruột – không phải mỡ.',
        en: 'Weight can move 1–2 kg day to day because of water, salt, carbs and food in the gut – not fat.',
      },
      {
        vi: 'Cân cùng giờ (sáng, sau khi đi vệ sinh) và nhìn cân nặng xu hướng, không nhìn từng ngày.',
        en: 'Weigh at the same time (morning, after the bathroom) and follow the trend, not single days.',
      },
    ],
    sections: [
      {
        heading: {
          vi: 'Những gì làm cân nhảy',
          en: 'What makes the scale jump',
        },
        body: [
          {
            vi: 'Mỗi gam glycogen (tinh bột dự trữ trong cơ và gan) giữ kèm khoảng 3 g nước. Một bữa nhiều tinh bột hoặc mặn có thể làm cân tăng qua đêm; ngày ăn ít tinh bột thì cân tụt nhanh – cả hai đều chủ yếu là nước.',
            en: 'Each gram of glycogen (carbs stored in muscle and liver) holds about 3 g of water. A carb-heavy or salty meal can push weight up overnight; a low-carb day drops it fast – both are mostly water.',
          },
          {
            vi: 'Cân cũng thường cao hơn sau cuối tuần và sau buổi tập nặng (cơ giữ nước để phục hồi).',
            en: 'Weight is also often higher after weekends and after hard sessions (muscle holds water while it recovers).',
          },
        ],
      },
    ],
    personal: null,
    sources: [
      'Kreitzman SN et al. (1992). Glycogen storage: illusions of easy weight loss, excessive weight regain, and distortions in estimates of body composition. American Journal of Clinical Nutrition 56:292S–293S.',
      'Turicchi J et al. (2020). Weekly, seasonal and holiday body weight fluctuation patterns among individuals engaged in a European multi-centre behavioural weight loss maintenance intervention. PLOS ONE 15:e0232152.',
    ],
    related: ['energy-balance'],
  },
  {
    slug: 'incline-walk',
    topic: 'basics',
    category: 'energy',
    minutes: 3,
    updated: '2026-12',
    title: {
      vi: 'Đi bộ dốc đốt bao nhiêu kcal?',
      en: 'How many kcal does incline walking burn?',
    },
    summary: [
      {
        vi: 'Độ dốc làm tăng tiêu hao nhiều hơn tăng tốc độ: ở 5 km/h, dốc 10 % đốt hơn gấp đôi đi đường bằng.',
        en: 'Incline raises the burn more than speed: at 5 km/h, a 10 % grade burns more than twice as much as flat walking.',
      },
      {
        vi: 'Người 70 kg đi 5 km/h dốc 10 % đốt thêm khoảng 8 kcal mỗi phút, tức khoảng 240 kcal cho 30 phút.',
        en: 'A 70 kg person at 5 km/h and 10 % grade burns about 8 extra kcal a minute – around 240 kcal in 30 minutes.',
      },
    ],
    sections: [
      {
        heading: { vi: 'AuraFit tính thế nào', en: 'How AuraFit works it out' },
        body: [
          {
            vi: 'App dùng công thức đi bộ của ACSM: oxy tiêu thụ = 0,1 × tốc độ (m/phút) + 1,8 × tốc độ × độ dốc + 3,5. Sau đó trừ phần cơ thể vẫn đốt khi ngồi yên, để chỉ cộng phần thật sự do đi bộ.',
            en: 'The app uses the ACSM walking equation: oxygen use = 0.1 × speed (m/min) + 1.8 × speed × grade + 3.5. It then subtracts what your body burns at rest, so only the walking itself is counted.',
          },
          {
            vi: 'Không bám tay vịn: bám tay làm giảm đáng kể phần đốt thật so với con số trên máy.',
            en: 'Do not hold the handrails: holding on cuts the real burn well below the number on the machine.',
          },
        ],
      },
    ],
    personal: 'energy',
    sources: [
      "American College of Sports Medicine (2021). ACSM's Guidelines for Exercise Testing and Prescription, 11th ed. – metabolic equations for walking.",
    ],
    related: ['energy-balance'],
  },
  {
    slug: 'sleep-recovery',
    topic: 'basics',
    category: 'recovery',
    minutes: 3,
    updated: '2026-12',
    title: {
      vi: 'Ngủ đủ để giảm mỡ và giữ cơ',
      en: 'Sleep enough to lose fat and keep muscle',
    },
    summary: [
      {
        vi: 'Người lớn nên ngủ từ 7 giờ mỗi đêm trở lên.',
        en: 'Adults should sleep 7 hours or more a night.',
      },
      {
        vi: 'Khi đang ăn thâm hụt, ngủ ít làm phần cân giảm đi có nhiều cơ hơn và ít mỡ hơn.',
        en: 'While dieting, short sleep makes more of the weight lost come from muscle and less from fat.',
      },
    ],
    sections: [
      {
        heading: { vi: 'Mẹo dễ làm', en: 'Easy wins' },
        body: [
          {
            vi: 'Giờ đi ngủ và thức dậy cố định, kể cả cuối tuần. Ngừng cà phê sau đầu giờ chiều. Phòng tối, mát. Buổi tập nặng nên xong trước giờ ngủ ít nhất 2–3 giờ nếu bạn khó ngủ.',
            en: 'Fixed bed and wake times, weekends too. No coffee after early afternoon. A dark, cool room. If you sleep badly, finish hard sessions at least 2–3 hours before bed.',
          },
        ],
      },
    ],
    personal: null,
    sources: [
      'Watson NF et al. (2015). Recommended amount of sleep for a healthy adult: a joint consensus statement of the AASM and SRS. Sleep 38:843–844.',
      'Nedeltcheva AV et al. (2010). Insufficient sleep undermines dietary efforts to reduce adiposity. Annals of Internal Medicine 153:435–441.',
    ],
    related: ['caffeine', 'energy-balance'],
  },
];

/** Articles of a topic, in the order above. */
export function articlesOf(topic: TopicId): Article[] {
  return ARTICLES.filter((a) => a.topic === topic);
}

export function articleBySlug(slug: string | undefined): Article | undefined {
  return ARTICLES.find((a) => a.slug === slug);
}

export function topicById(id: string | undefined): Topic | undefined {
  return TOPICS.find((t) => t.id === id);
}

/** Lower-case, no Vietnamese marks (đ → d), for search. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

/** Articles whose title or summary contains every word of the query (marks ignored). */
export function searchArticles(query: string, lang: Lang): Article[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return ARTICLES.filter((a) => {
    const hay = fold([a.title[lang], a.title.vi, ...a.summary.map((s) => s[lang])].join(' '));
    return words.every((w) => hay.includes(w));
  });
}

/** Which articles to suggest for the user's goal (canvas K1 "Hợp với mục tiêu của bạn"). */
export function picksForGoal(goal: string | null | undefined): Article[] {
  const slugs =
    goal === 'gain_muscle'
      ? ['protein-per-day', 'creatine', 'sleep-recovery']
      : goal === 'lose_fat' || goal === 'recomp'
        ? ['protein-per-day', 'weight-fluctuation', 'incline-walk']
        : ['energy-balance', 'protein-per-day', 'sleep-recovery'];
  return slugs.map((s) => articleBySlug(s)).filter((a): a is Article => !!a);
}
