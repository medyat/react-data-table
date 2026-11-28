// FormGrid'in panosu (Vue 07 §7, form-grid.md §8): kopyada görünen biçim (geri yapıştırılabilir), yapıştırmada sütunun
// çözümlemesi; `ajax` metinleri `match` ile. Editör açıkken olay editörün input'unundur.
import { useEffect, useEffectEvent, useRef, type ClipboardEvent } from 'react'
import type { ColumnDef } from '../types/columns'
import { isEmptyValue, type FormatEnv } from '../core/cells/format'
import type { RemoteLabels } from '../core/cells/remote-labels'
import { matchAjaxTexts } from '../core/cells/match-texts'
import { plainText } from '../core/export/cells'
import { PASTE_KBD } from '../core/interaction/kbd'
import { useParseEnv } from '../core/sheet/use-parse-env'
import { matrixFromClipboard, parseTsv, toHtml, toTsv } from '../core/sheet/clipboard'
import { parseInput } from '../core/sheet/parse'
import type { SheetStore } from '../core/sheet/store'

export function useSheetClipboard<Row extends object>({
  store,
  defs,
  rows,
  env,
  labels,
  maxRows,
  inGrid,
  focusActive,
  notify,
}: {
  store: SheetStore<Row>
  defs: Array<ColumnDef<Row>>
  rows: readonly Row[]
  env: FormatEnv
  labels: RemoteLabels
  maxRows?: number
  /** Olay ızgaranın hücresinden mi (kök dışı ve portallı katman değil). */
  inGrid: (target: EventTarget | null) => boolean
  focusActive: () => void
  /** Alt çubuktaki bildirim (atlanan satırlar, pano izni). */
  notify: (text: string | null) => void
}) {
  const parseEnv = useParseEnv()
  // ⌘C senkron, etiket beklenemez: seçim değişince seçimdeki `ajax` hücrelerinin seçeneği sorulur (önbellek tek isteğe
  // toplar). Yoksa ekranda çizilmemiş satırlar kod yerine kimlikle kopyalanırdı.
  const prefetch = useEffectEvent((r: { top: number; bottom: number; left: number; right: number }) => {
    for (let c = r.left; c <= r.right; c++) {
      const def = defs[c]
      if (def?.type !== 'ajax') continue
      for (let i = r.top; i <= Math.min(r.bottom, rows.length - 1); i++) {
        const value = store.read(i, def)
        if (!isEmptyValue(value)) labels.option(def.id as string, def.remote, value as string | number)
      }
    }
  })
  useEffect(() => {
    let seen = ''
    return store.subscribe(() => {
      const r = store.range()
      const key = r ? `${r.top}:${r.bottom}:${r.left}:${r.right}` : ''
      if (key === seen) return
      seen = key
      if (r) prefetch(r)
    })
  }, [store])
  const selection = () => {
    const r = store.range()
    const matrix: string[][] = []
    if (!r || store.editing()) return matrix
    for (let i = r.top; i <= Math.min(r.bottom, rows.length - 1); i++) {
      const line: string[] = []
      for (let c = r.left; c <= r.right; c++) {
        const def = defs[c]!
        const value = store.read(i, def)
        line.push(plainText(def, rows[i]!, value, env))
      }
      matrix.push(line)
    }
    return matrix
  }
  // Son kopyanın ham değerleri: aynı metin geri yapıştırılınca pencere sütununun nesnesi bütün gelir (§7). `ajax`
  // değeri de aynı sütuna kopyadan gelir: metin onun kimliğidir, `match` kodu arar, kimliği bulamaz.
  const copied = useRef<{ tsv: string; values: unknown[][]; ids: string[] } | null>(null)
  const remember = (matrix: string[][]) => {
    const r = store.range()!
    const tsv = toTsv(matrix)
    copied.current = {
      tsv,
      values: matrix.map((line, i) => line.map((_, j) => store.read(r.top + i, defs[r.left + j]!))),
      ids: defs.slice(r.left, r.right + 1).map((d) => d.id),
    }
    return tsv
  }
  // Pano satır sonlarını değiştirebilir (Windows \r\n, Excel sondaki satır sonu).
  const isOwn = (text: string) => text.replace(/\r\n?/g, '\n').replace(/\n$/, '') === copied.current?.tsv
  const onCopy = (e: ClipboardEvent, cut = false) => {
    const matrix = inGrid(e.target) ? selection() : []
    if (!matrix.length) return
    e.preventDefault()
    e.clipboardData?.setData('text/plain', remember(matrix))
    e.clipboardData?.setData('text/html', toHtml(matrix))
    if (cut) store.clear()
  }
  const paste = async (matrix: string[][], own: boolean) => {
    const at = store.range()
    if (!at || !matrix.length) return
    // `ajax` sütununa gelen metinler (kod) uygulamanın `match`'iyle seçeneğe çevrilir; seçenek `onChange`'e de gider.
    // Tek değer seçili aralığa yayılır (store.paste): aralığın her sütunu o değerle sorulur.
    const single = matrix.length === 1 && matrix[0]!.length === 1
    const width = single ? at.right - at.left + 1 : Math.max(...matrix.map((m) => m.length))
    const columns = Array.from({ length: width }, (_, j) => ({
      def: defs[at.left + j],
      texts: single ? [matrix[0]![0]!] : matrix.map((m) => m[j] ?? ''),
    }))
    // Eşleme hata verirse yapıştırma yapılmaz; hatayı kullanıcıya uygulamanın istemcisi söyler.
    const found = await matchAjaxTexts(columns, labels).catch(() => null)
    if (!found) return
    const { skipped } = store.paste(matrix, (def, text, i, j) => {
      if (def.editor?.window) return own ? copied.current!.values[i]?.[j] : undefined
      if (own && def.type === 'ajax' && copied.current!.ids[j] === def.id) return copied.current!.values[i]?.[j]
      const hit = found.get(def.id)?.get(text.trim())
      if (hit) return hit.value
      return def.type === 'ajax' ? text.trim() || null : parseInput(def as ColumnDef, text, parseEnv)
    })
    notify(skipped ? env.i18n.t('sheet.pasteSkipped', { count: skipped, max: maxRows ?? 0 }) : null)
    focusActive()
  }
  // Menüden pano: tarayıcı izin isteyebilir; reddedilirse bir şey olmaz (kısayollar izinsiz çalışır).
  const menuCopy = async (cut = false) => {
    const matrix = selection()
    if (!matrix.length) return
    const item = new ClipboardItem({
      'text/plain': new Blob([remember(matrix)], { type: 'text/plain' }),
      'text/html': new Blob([toHtml(matrix)], { type: 'text/html' }),
    })
    if (
      await navigator.clipboard.write([item]).then(
        () => true,
        () => false,
      )
    )
      if (cut) store.clear()
  }
  const menuPaste = async () => {
    const text = await navigator.clipboard.readText().catch(() => null)
    // İzin yoksa (ya da pano boşsa) kısayolu söyler: ⌘V her zaman çalışır.
    if (text) await paste(parseTsv(text), isOwn(text))
    else notify(env.i18n.t('sheet.pasteDenied', { kbd: PASTE_KBD }))
  }
  const onPaste = (e: ClipboardEvent) => {
    if (store.editing() || !inGrid(e.target)) return
    e.preventDefault()
    void paste(matrixFromClipboard(e.clipboardData), isOwn(e.clipboardData?.getData('text/plain') ?? ''))
  }
  return { onCopy, onPaste, menuCopy, menuPaste }
}
