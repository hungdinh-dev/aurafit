import { ALIAS_RANK, foldText, matchRank, prepareQuery, searchBuiltinFoods, searchFoods } from './foodSearch';

const ids = (query: string, lang: 'vi' | 'en' = 'vi', limit = 10) =>
  searchBuiltinFoods(query, { lang, limit }).map((f) => f.id);

describe('foldText', () => {
  it('removes Vietnamese diacritics, đ and punctuation', () => {
    expect(foldText('Phở bò')).toBe('pho bo');
    expect(foldText('Cà phê sữa đá')).toBe('ca phe sua da');
    expect(foldText('ĐẬU PHỤ (chiên)')).toBe('dau phu chien');
    expect(foldText('  Bún   chả  ')).toBe('bun cha');
    expect(foldText('Thanh long (½ quả)')).toBe('thanh long ½ qua');
  });
});

describe('searchBuiltinFoods', () => {
  it('is diacritic-insensitive', () => {
    expect(ids('pho bo')[0]).toBe('pho-bo');
    expect(ids('ca phe')).toContain('ca-phe-sua-da');
    expect(ids('banh mi')[0]).toMatch(/^banh-mi/);
    expect(ids('com tam')[0]).toBe('com-tam-suon');
  });

  it('ranks a prefix match above a word-prefix match above a substring', () => {
    // "Phở bò" (prefix) before "Bún bò Huế" (word prefix "bò…") is not comparable; use "bo":
    const res = ids('bo', 'vi', 50);
    const first = res.indexOf('bo'); // "Bơ (½ quả)" starts with "bo"
    const wordPrefix = res.indexOf('pho-bo'); // "phở bò" – a word starts with "bo"
    expect(first).toBeGreaterThanOrEqual(0);
    expect(wordPrefix).toBeGreaterThan(first);
    const q = prepareQuery('ga')!;
    expect(matchRank(q, { names: ['Gà rán'] })).toBe(1);
    expect(matchRank(q, { names: ['Cơm gà'] })).toBe(2);
    expect(matchRank(q, { names: ['Rau ngải'] })).toBe(4);
    expect(matchRank(q, { names: ['Bò'], aliases: ['gà'] })).toBe(ALIAS_RANK);
  });

  it('prefers shorter names within the same rank', () => {
    const res = ids('pho', 'vi', 10);
    expect(res.indexOf('pho-bo')).toBeLessThan(res.indexOf('pho-tai-nam-gau'));
  });

  it('matches every query word as a word prefix, in any order', () => {
    expect(ids('suon bi')).toContain('com-tam-suon-bi-cha');
    expect(ids('bo hue')).toContain('bun-bo-hue');
  });

  it('matches aliases after names', () => {
    expect(ids('mi tom')).toContain('mi-goi');
    expect(ids('hu tiu')).toContain('hu-tieu-nam-vang');
    expect(ids('chen com')).toContain('com-trang');
  });

  it('accepts English names', () => {
    expect(ids('beef pho')[0]).toBe('pho-bo');
    expect(ids('chicken breast')).toContain('uc-ga');
    expect(ids('milk tea', 'en')).toContain('tra-sua-tran-chau');
    expect(ids('banana', 'en')[0]).toBe('chuoi');
  });

  it('ignores missing spaces', () => {
    expect(ids('phobo')).toContain('pho-bo');
  });

  it('returns nothing for an empty query and filters by category', () => {
    expect(ids('   ')).toEqual([]);
    const drinks = searchBuiltinFoods('sua', { category: 'drink' });
    expect(drinks.length).toBeGreaterThan(0);
    expect(drinks.every((f) => f.category === 'drink')).toBe(true);
  });
});

describe('searchFoods (generic)', () => {
  const items = [
    { name: 'Cơm gà xối mỡ nhà làm' },
    { name: 'Gà luộc' },
    { name: 'Salad gà' },
    { name: 'Bánh flan' },
  ];
  it('ranks any list with an accessor', () => {
    expect(searchFoods('ga', items, (i) => ({ names: [i.name] })).map((i) => i.name)).toEqual([
      'Gà luộc',
      'Salad gà',
      'Cơm gà xối mỡ nhà làm',
    ]);
  });
  it('honours the limit', () => {
    expect(searchFoods('a', items, (i) => ({ names: [i.name] }), { limit: 2 })).toHaveLength(2);
  });
});
