/**
 * Citations of the "Calo vận động được tính thế nào" page (research 06 [B1]–[B10]). Titles are
 * bibliographic references and stay in their original language; the short note after each one is
 * translated (`health:energy.page.sourceNote.n<N>`).
 */
export const ENERGY_SOURCES = [
  { n: 1, title: 'Herrmann SD, et al. 2024 Adult Compendium of Physical Activities. J Sport Health Sci 2024', url: 'https://pubmed.ncbi.nlm.nih.gov/38242596/' },
  { n: 2, title: 'ACSM’s Guidelines for Exercise Testing and Prescription', url: 'https://www.acsm.org/education-resources/books/guidelines-exercise-testing-prescription' },
  { n: 3, title: 'Byrne NM, et al. Metabolic equivalent: one size does not fit all. J Appl Physiol 2005', url: 'https://pubmed.ncbi.nlm.nih.gov/15831804/' },
  { n: 4, title: 'Swain DP, Leutholtz BC. Med Sci Sports Exerc 1997', url: 'https://doi.org/10.1097/00005768-199703000-00018' },
  { n: 5, title: 'Uth N, et al. Eur J Appl Physiol 2004', url: 'https://doi.org/10.1007/s00421-003-0988-y' },
  { n: 6, title: 'Tanaka H, Monahan KD, Seals DR. J Am Coll Cardiol 2001', url: 'https://pubmed.ncbi.nlm.nih.gov/11153730/' },
  { n: 7, title: 'Apple HealthKit – activeEnergyBurned', url: 'https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/activeenergyburned' },
  { n: 8, title: 'Shcherbina A, et al. J Pers Med 2017', url: 'https://pubmed.ncbi.nlm.nih.gov/28538708/' },
  { n: 9, title: 'Careau V, et al. Curr Biol 2021', url: 'https://doi.org/10.1016/j.cub.2021.08.016' },
  { n: 10, title: 'Methods to assess energy expenditure of resistance exercise. Sports Med 2024', url: 'https://link.springer.com/article/10.1007/s40279-024-02047-8' },
] as const;

export type EnergySourceNumber = (typeof ENERGY_SOURCES)[number]['n'];

/** Citation markers of each session method (device [7] · speed [2], cycling [1] · heart rate [4][5][6] · table [1]). */
export function methodRefs(method: 'device' | 'speed' | 'hr' | 'table', activity: string): string {
  switch (method) {
    case 'device':
      return '[7]';
    case 'speed':
      return activity === 'cycle' ? '[1]' : '[2]';
    case 'hr':
      return '[4][5][6]';
    case 'table':
      return activity === 'gym' ? '[1][10]' : '[1]';
  }
}
