// FormGrid'in seçime abone küçük parçaları: seçim değişince yalnız onlar çizilir, ızgara değil.
import { useSyncExternalStore } from 'react'
import type { ColumnDef } from '../types/columns'
import type { RowAction } from '../types/list'
import { decimalPlaces, minDecimalPlaces } from '../core/cells/format'
import { isNumericType } from '../core/cells/specs'
import type { Format } from '../core/format'
import { RowMenu } from '../core/grid/row-menu'
import type { I18n } from '../core/i18n'
import type { SheetStore } from '../core/sheet/store'
import { summarize } from '../core/sheet/summary'

/** Silinecek satır sayısı: `index` seçimdeyse seçimdeki dolu satırlar, değilse 1 (-1: seçime bakar). */
export function removeCount<Row extends object>(store: SheetStore<Row>, index: number) {
  const r = store.range()
  if (!r || (index >= 0 && (index < r.top || index > r.bottom))) return 1
  return Math.max(1, Math.min(r.bottom, store.rows().length - 1) - r.top + 1)
}

// ⋯ seçime abone: "N satırı sil" etiketi menü açılmadan doğru olmalı; yalnız bu satırın sayısı değişince çizilir.
export function SelectionRowMenu<Row extends object>({
  store,
  row,
  index,
  actions,
}: {
  store: SheetStore<Row>
  row: Row
  index: number
  actions: (count: number) => Array<RowAction<Row>>
}) {
  const count = useSyncExternalStore(store.subscribe, () => removeCount(store, index))
  return (
    <RowMenu row={row} label={String(index + 1)} actions={actions(count)} inline={false} reserve onOpen={() => {}} />
  )
}

/**
 * Alt çubuğun seçim özeti (form-grid.md §4): iki ve daha çok hücre seçiliyken. Seçimi kendisi dinler; ok tuşunda
 * ızgara yeniden çizilmez. Değerler veriden, sayılar seçimdeki sütunların en çok hanesiyle biçimlenir.
 */
export function SelectionSummary<Row extends object>({
  store,
  columns,
  fmt,
  i18n,
}: {
  store: SheetStore<Row>
  columns: ReadonlyArray<ColumnDef<Row>>
  fmt: Format
  i18n: I18n
}) {
  const key = useSyncExternalStore(store.subscribe, () => {
    const r = store.range()
    return r && (r.bottom > r.top || r.right > r.left) ? `${r.top}:${r.bottom}:${r.left}:${r.right}` : ''
  })
  if (!key) return null
  const [top, bottom, left, right] = key.split(':').map(Number) as [number, number, number, number]
  const cells: Array<readonly [unknown, boolean]> = []
  let dp = 0
  // Sondaki sıfırlar sütunun en az ondalığına kadar (hücredeki gibi): "250", "250,0000" değil.
  let min = 0
  for (let c = left; c <= right; c++) {
    const def = columns[c]
    if (!def) continue
    const numeric = isNumericType(def.type)
    if (numeric) {
      dp = Math.max(dp, decimalPlaces(def as ColumnDef))
      min = Math.max(min, minDecimalPlaces(def as ColumnDef))
    }
    for (let r = top; r <= Math.min(bottom, store.rows().length - 1); r++) cells.push([store.read(r, def), numeric])
  }
  const s = summarize(cells)
  const num = (v: string) => fmt.decimal(v, dp, 'auto', min)
  return (
    <span className="dt-status-summary" aria-label={i18n.t('sheet.selectionSummary')}>
      <span>
        {i18n.t('sheet.agg.count')}
        <b>{fmt.int(s.count)}</b>
      </span>
      {s.numbers && (
        <>
          <span>
            {i18n.t('sheet.agg.sum')}
            <b>{num(s.numbers.sum)}</b>
          </span>
          <span>
            {i18n.t('sheet.agg.avg')}
            <b>{fmt.decimal(s.numbers.average, Math.max(dp, 2), 'auto', Math.max(min, 2))}</b>
          </span>
          <span>
            {i18n.t('sheet.agg.min')}
            <b>{num(s.numbers.min)}</b>
          </span>
          <span>
            {i18n.t('sheet.agg.max')}
            <b>{num(s.numbers.max)}</b>
          </span>
        </>
      )}
    </span>
  )
}
