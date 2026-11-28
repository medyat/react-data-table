// FormGrid'in ⌘F'si (form-grid.md §8.1): görünen metinde arar (ajax etiketiyle, `shownText`), satır gizlemez.
import { useDeferredValue, useState, useSyncExternalStore, type RefObject } from 'react'
import type { ColumnDef } from '../types/columns'
import type { FormatEnv } from '../core/cells/format'
import { shownText } from '../core/export/cells'
import type { I18n } from '../core/i18n'
import { nextError } from '../core/sheet/issues'
import { fold } from '../core/sheet/parse'
import type { CellPos, SheetStore } from '../core/sheet/store'

export function useFind<Row extends object>({
  store,
  defs,
  rows,
  env,
  locale,
  root,
  focusActive,
}: {
  store: SheetStore<Row>
  defs: Array<ColumnDef<Row>>
  rows: readonly Row[]
  env: FormatEnv
  locale: string
  root: RefObject<HTMLElement | null>
  focusActive: () => void
}) {
  // null: kutu kapalı.
  const [text, setText] = useState<string | null>(null)
  // 1000×30'da tarama ~70 ms: kutu hemen yazar, eşleşmeler ertelenmiş değerle gelir.
  const deferred = useDeferredValue(text)
  const query = deferred ? fold(deferred, locale) : ''
  const found: CellPos[] = []
  if (query)
    for (let r = 0; r < rows.length; r++)
      for (let c = 0; c < defs.length; c++)
        if (fold(shownText(defs[c]!, rows[r]!, store.read(r, defs[c]!), env), locale).includes(query))
          found.push({ row: r, col: c })
  const keys = new Set(found.map((p) => `${p.row}:${p.col}`))
  return {
    text,
    setText,
    query,
    found,
    has: (row: number, col: number) => keys.has(`${row}:${col}`),
    open: () => {
      setText((f) => f ?? '')
      requestAnimationFrame(() => root.current?.querySelector<HTMLInputElement>('.dt-find input')?.select())
    },
    go: (dir: 1 | -1) => {
      const to = nextError(found, store.active(), dir)
      if (to) store.focus(to)
    },
    close: () => {
      setText(null)
      focusActive()
    },
  }
}

export function FindBar<Row extends object>({
  find,
  store,
  i18n,
}: {
  find: ReturnType<typeof useFind<Row>>
  store: SheetStore<Row>
  i18n: I18n
}) {
  if (find.text === null) return null
  return (
    <div className="dt-find">
      <div className="dt-find-box">
        <span className="dt-input">
          <input
            value={find.text}
            aria-label={i18n.t('sheet.find')}
            placeholder={i18n.t('sheet.find')}
            onChange={(e) => find.setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                find.go(e.shiftKey ? -1 : 1)
              } else if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                find.close()
              }
            }}
          />
        </span>
        {find.query && <FindCount store={store} found={find.found} i18n={i18n} />}
      </div>
    </div>
  )
}

/** "3 / 12": aktif hücre kaçıncı eşleşme (değilse 0); seçime abone, ızgara yeniden çizilmez. */
function FindCount<Row extends object>({
  store,
  found,
  i18n,
}: {
  store: SheetStore<Row>
  found: CellPos[]
  i18n: I18n
}) {
  const index = useSyncExternalStore(store.subscribe, () => {
    const a = store.active()
    return a ? found.findIndex((p) => p.row === a.row && p.col === a.col) + 1 : 0
  })
  return (
    <span className="dt-find-count" aria-live="polite">
      {i18n.t('sheet.findCount', { index, total: found.length })}
    </span>
  )
}
