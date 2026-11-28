/**
 * Parmakla mı kullanılıyor (`pointer: coarse`): hücre içi düzenlemeyi kapatan tek soru (FormGrid satır penceresi,
 * DataSheet salt okuma). Ekran genişliği bunu söylemez: tablette de parmak, dar masaüstü penceresinde fare vardır.
 * Yerleşim ayrı sorudur, kartın genişliğinden (`useCardSize`).
 */
export const isCoarsePointer = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
