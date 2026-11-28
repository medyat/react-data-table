// Eşleme anahtarı (data-sheet.md §3): tek sütun ya da birlikte tekil olan sütunlar (fiyat satırı: ürün kodu + birim).
import type { ColumnDef } from '../types/columns'
import { isEmptyValue } from '../core/cells/format'

export type KeyColumn = string | readonly string[]

export const keyColumns = (key: KeyColumn): string[] => (typeof key === 'string' ? [key] : [...key])

/**
 * Anahtarın karşılaştırılan metni; null boş anahtardır (yeni satır, tekrar sayılmaz). Zorunlu parçası boş anahtar
 * boştur; zorunlu olmayan parçanın boşluğu bir değerdir (birimsiz fiyat ürünün kendi birimidir). Hepsi boşsa boş.
 */
export function keyText<Row extends object>(
  parts: readonly unknown[],
  defs: ReadonlyArray<ColumnDef<Row> | undefined>,
): string | null {
  const empty = parts.map(isEmptyValue)
  if (empty.every(Boolean) || empty.some((e, i) => e && defs[i]?.required === true)) return null
  const texts = parts.map((v, i) => (empty[i] ? '' : String(v).trim()))
  return texts.length === 1 ? texts[0]! : JSON.stringify(texts)
}

/** İletideki anahtar: dolu parçalar " · " ile. */
export const keyLabel = (parts: readonly unknown[]): string =>
  parts
    .filter((v) => !isEmptyValue(v))
    .map((v) => String(v).trim())
    .join(' · ')
