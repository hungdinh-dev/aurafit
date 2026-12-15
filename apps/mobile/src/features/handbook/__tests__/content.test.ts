import { ARTICLES, TOPICS, articlesOf, fold, picksForGoal, searchArticles, type L } from '../content';

const filled = (l: L) => l.vi.trim().length > 0 && l.en.trim().length > 0;

describe('handbook content', () => {
  it('has unique slugs, known topics, sources and both languages', () => {
    expect(new Set(ARTICLES.map((a) => a.slug)).size).toBe(ARTICLES.length);
    for (const a of ARTICLES) {
      expect(TOPICS.some((t) => t.id === a.topic && !t.href)).toBe(true);
      expect(a.sources.length).toBeGreaterThan(0);
      expect(filled(a.title)).toBe(true);
      a.summary.forEach((s) => expect(filled(s)).toBe(true));
      a.sections.forEach((s) => {
        expect(filled(s.heading)).toBe(true);
        s.body.forEach((p) => expect(filled(p)).toBe(true));
      });
      expect(a.updated).toMatch(/^\d{4}-\d{2}$/);
    }
  });

  it('links related articles that exist, never itself', () => {
    const slugs = new Set(ARTICLES.map((a) => a.slug));
    for (const a of ARTICLES) for (const r of a.related) expect(slugs.has(r) && r !== a.slug).toBe(true);
  });

  it('gives every article topic at least one article', () => {
    for (const t of TOPICS.filter((x) => !x.href)) expect(articlesOf(t.id).length).toBeGreaterThan(0);
  });

  it('searches without Vietnamese marks', () => {
    expect(fold('Đạm cần bao nhiêu')).toBe('dam can bao nhieu');
    expect(searchArticles('dam moi ngay', 'vi').map((a) => a.slug)).toContain('protein-per-day');
    expect(searchArticles('creatine', 'en').map((a) => a.slug)).toEqual(['creatine']);
    expect(searchArticles('   ', 'vi')).toEqual([]);
  });

  it('picks three existing articles for each goal', () => {
    for (const g of ['lose_fat', 'recomp', 'maintain', 'gain_muscle', null]) expect(picksForGoal(g)).toHaveLength(3);
  });
});
