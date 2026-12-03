/** Paketin kendi tuşları (F2 düzenler, F8 hataya gider) ve tarayıcının bırakmadıkları: kısayol olamaz. */
const RESERVED = new Set(['F2', 'F5', 'F8', 'F11', 'F12'])

/**
 * Sütun kısayolu (R59): "F3", "Alt+L", "Ctrl+Shift+K". Değiştiriciler tam eşleşir. Harf ve rakam fiziksel tuştan
 * (`code`) okunur: Mac'te ⌥L "¬" yazar, `key` işe yaramaz. Öbür tuşlar `key` ile karşılaştırılır.
 */
export function matchesShortcut(
  e: Pick<KeyboardEvent, 'key' | 'code' | 'altKey' | 'ctrlKey' | 'shiftKey' | 'metaKey'>,
  spec: string,
): boolean {
  const parts = spec.split('+').map((part) => part.trim())
  const main = parts.pop() ?? ''
  if (RESERVED.has(main.toUpperCase())) return false
  const mods = new Set(parts.map((part) => part.toLowerCase()))
  if (mods.has('alt') !== e.altKey || mods.has('ctrl') !== e.ctrlKey || mods.has('shift') !== e.shiftKey) return false
  if ((mods.has('meta') || mods.has('cmd')) !== e.metaKey) return false
  if (/^[a-z]$/i.test(main)) return e.code === `Key${main.toUpperCase()}`
  if (/^\d$/.test(main)) return e.code === `Digit${main}`
  return e.key.toLowerCase() === main.toLowerCase()
}

/** Geliştirme uyarısı: ayrılmış tuş verilirse kısayol hiç çalışmaz, sessiz kalmasın. */
export const isReservedShortcut = (spec: string) => RESERVED.has((spec.split('+').pop() ?? '').trim().toUpperCase())
