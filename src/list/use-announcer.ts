// Ekran okuyucu (08 §5): tek polite bölge; son değişen olay okunur. İlk çizimde duyuru yok. Durum render sırasında
// karşılaştırılır (effect'te olsa duyuru bir çizim geç kalırdı).
import { useState } from 'react'
import type { Format } from '../core/format'
import type { I18n } from '../core/i18n'
import type { Plural } from '../types/core'
import type { FilterCondition, SortRule } from '../types/query'

export function useAnnouncer({
  view,
  viewName,
  filters,
  sort,
  loadedAt,
  loading,
  rows,
  counted,
  selected,
  entity,
  i18n,
  fmt,
  headerOf,
  describe,
}: {
  view: string
  /** Aktif görünümün adı (yoksa görünüm değişikliği okunmaz). */
  viewName: string | undefined
  filters: FilterCondition[]
  sort: SortRule[]
  loadedAt: Date | null | undefined
  loading: boolean
  rows: number
  counted: { total: number; at: Date } | null
  selected: number
  entity: Plural
  i18n: I18n
  fmt: Format
  headerOf: (column: string) => string
  /** Filtrenin okunan özeti ("Durum Açık"); bilinmeyen sütunda null. */
  describe: (f: FilterCondition) => string | null
}): { text: string; say: (text: string) => void } {
  const said = {
    view,
    filters: JSON.stringify(filters),
    sort: JSON.stringify(sort),
    loaded: `${loadedAt?.getTime() ?? 0}|${rows}`,
    total: counted ? counted.at.getTime() : 0,
    selected,
  }
  const [seen, setSeen] = useState({ ...said, text: '' })
  // Olaya bağlı duyuru (açılan detayın satır sayısı): karşılaştırmanın dışında, olduğu gibi okunur.
  const say = (text: string) => setSeen((s) => ({ ...s, text }))
  if (
    seen.view === said.view &&
    seen.filters === said.filters &&
    seen.sort === said.sort &&
    seen.loaded === said.loaded &&
    seen.total === said.total &&
    seen.selected === said.selected
  )
    return { text: seen.text, say }
  const first = sort[0]
  let text = seen.text
  if (seen.view !== said.view && viewName) text = i18n.t('sr.view', { name: viewName })
  else if (seen.selected !== said.selected && said.selected > 0)
    text = i18n.t('selection.selected', { count: selected })
  else if (seen.filters !== said.filters) text = filterNews(JSON.parse(seen.filters) as FilterCondition[]) ?? text
  else if (seen.total !== said.total && counted) text = i18n.t('sr.total', { count: fmt.int(counted.total), entity })
  else if (seen.sort !== said.sort && first)
    text = i18n.t('sr.sorted', { column: headerOf(first.column), dir: i18n.t(`sr.${first.dir}`) })
  else if (seen.loaded !== said.loaded && !loading) text = i18n.t('sr.loaded', { count: rows })
  setSeen({ ...said, text })
  return { text, say }

  /** Eklenen ya da değişen filtre özetiyle, kaldırılan adıyla okunur (08 §5). */
  function filterNews(before: FilterCondition[]): string | undefined {
    const prev = new Map(before.map((f) => [f.column, JSON.stringify(f)]))
    for (const f of filters) {
      if (prev.get(f.column) === JSON.stringify(f)) continue
      const summary = describe(f)
      if (summary !== null) return i18n.t('sr.filterAdded', { summary })
    }
    const gone = before.find((f) => !filters.some((n) => n.column === f.column))
    return gone && i18n.t('sr.filterRemoved', { column: headerOf(gone.column) })
  }
}
