// İçe aktarmanın uygulama adımı (data-sheet.md §6): `ajax` sütunlarındaki metinler `remote.match` ile seçeneğe
// çevrilir, sonra plan kurulur. Dosya penceresi ve `importRows` aynı yoldan geçer.
import type { ColumnDef } from '../../types/columns'
import type { RemoteLabels } from '../../core/cells/remote-labels'
import { matchAjaxTexts, type MatchedTexts } from '../../core/cells/match-texts'
import type { ParseEnv } from '../../core/sheet/parse'
import { cellText, cellValue, planImport, type ImportPlan } from './match'
import type { FileCell } from './read'
import type { KeyColumn } from '../key'

interface ImportInput<Row extends object> {
  data: FileCell[][]
  /** Veri sütunu → tablo sütun indeksi (`columns` içinde) ya da null. */
  mapping: Array<number | null>
  columns: Array<ColumnDef<Row>>
  rows: readonly Row[]
  keyColumn: KeyColumn
  addNew: boolean
  env: ParseEnv
}

/** `ajax` sütunlarının metinleri tek `match` çağrısıyla (sütun başına) seçeneğe çevrilir; hata reddedilir. */
export const matchImport = <Row extends object>(
  o: Pick<ImportInput<Row>, 'data' | 'mapping' | 'columns'>,
  labels: RemoteLabels,
): Promise<MatchedTexts> =>
  matchAjaxTexts(
    o.mapping.map((col, j) => ({
      def: col === null ? undefined : o.columns[col],
      texts: o.data.map((r) => cellText(r[j] ?? null)),
    })),
    labels,
  )

/** Eşleşmiş metinlerle plan: `ajax` hücresi seçeneğin değeri, bulunamayan metin olduğu gibi. */
export function planWith<Row extends object>(o: ImportInput<Row>, found: MatchedTexts): ImportPlan {
  return planImport({
    data: o.data,
    mapping: o.mapping,
    columns: o.columns,
    rows: o.rows,
    keyColumn: o.keyColumn,
    addNew: o.addNew,
    value: (def, c) => {
      if (def.type !== 'ajax') return cellValue(def, c, o.env)
      const text = cellText(c).trim()
      if (!text) return undefined
      return found.get(def.id)?.get(text)?.value ?? text
    },
  })
}

export async function resolveImport<Row extends object>(
  o: ImportInput<Row> & { labels: RemoteLabels },
): Promise<ImportPlan> {
  return planWith(o, await matchImport(o, o.labels))
}

/** Uygulamanın kaydındaki değer → dosya hücresi: sayı ham metniyle (dosyadaki gibi), nesne metne. */
export function toFileCell(value: unknown): FileCell {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') return { num: String(value) }
  // Dosyanın tarihi Excel'in duvar saatidir (UTC bileşenleri, `cellValue`): uygulamanın yerel Date'i ona çevrilir,
  // yoksa Türkiye'de gece yarısı bir önceki güne düşerdi.
  if (value instanceof Date)
    return new Date(
      Date.UTC(
        value.getFullYear(),
        value.getMonth(),
        value.getDate(),
        value.getHours(),
        value.getMinutes(),
        value.getSeconds(),
      ),
    )
  if (typeof value === 'string' || typeof value === 'boolean') return value
  return String(value)
}
