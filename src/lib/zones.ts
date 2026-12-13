/** Who covers which zone ('all' = every site). CC people get a copy of every coordinator's alert. */
export const COVERAGE: Record<string, string[]> = {
  Mahesh: ['north'],
  'Gourav Thombe': ['north'],
  Puspendra: ['north'],
  Mahadev: ['north', 'east'],
  'Gaurav Srivastav': ['east'],
  Yughandhar: ['east'],
  'Raju Bose': ['east'],
  Avinash: ['all'],
};
export const COORDINATORS = Object.keys(COVERAGE);
export const CC = ['Vinay Limaye', 'Nayan Nimkar'];
export const covers = (name: string, region: string) => (COVERAGE[name] || []).some((z) => z === 'all' || z === region);

