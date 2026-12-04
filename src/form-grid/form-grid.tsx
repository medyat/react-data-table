// FormGrid (R34, docs/form-grid.md): formun içindeki satırları Excel gibi düzenleyen ızgara. Veri uygulamanın;
// seçim, düzenleme ve geri al hücre motorunda (core/sheet). Izgara kendi içinde dikey kaymaz, sayfayla kayar;
// başlık ve alt çubuk yapışkan, yatay kaydırma kendi çizdiğimiz çubukla (§4).
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CaretRightIcon,
  CopySimpleIcon,
  DotsSixVerticalIcon,
  PasswordIcon,
  PencilSimpleIcon,
  PlusIcon,
  RowsPlusBottomIcon,
  RowsPlusTopIcon,
  TrashIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import type { CellActionContext, ColumnDef } from '../types/columns'
import { generatePassword } from '../core/cells/password'
import type { RowAction } from '../types/list'
import type { FormGridProps } from '../types/form-grid'
import { findOption, isEmptyValue } from '../core/cells/format'
import { readRowAndScale, writeLayoutVars } from '../core/grid/layout-vars'
import { RemoteLabels } from '../core/cells/remote-labels'
import { CellActionMenu } from '../core/cells/cell-actions'
import { type RenderEnv } from '../core/cells/render-cell'
import { useColumnLayout } from '../core/columns/use-column-layout'
import { getFormat } from '../core/format'
import { HeaderCell } from '../core/grid/header-cell'
import { HeaderGroups, headStyle } from '../core/grid/header-groups'
import { pinClasses, pinStyle } from '../core/grid/pin'
import { withFill } from '../core/grid/row'
import { alignOf } from '../core/cells/specs'
import { DelegatedTooltip } from '../core/grid/tooltip'
import { isReservedShortcut, matchesShortcut } from '../core/sheet/shortcut'
import { mac, REMOVE_KBD, ROW_EDIT_KBD, ROW_MOVE_KBD } from '../core/interaction/kbd'
import { useDataTableContext } from '../core/provider'
import { isCoarsePointer } from '../core/interaction/coarse-pointer'
import { GridContextMenu } from './grid-menu'
import { FindBar, useFind } from './find'
import { useSheetClipboard } from './use-sheet-clipboard'
import { GridCell, GutterMark } from './grid-cell'
import { removeCount, SelectionRowMenu, SelectionSummary } from './grid-parts'
import { arrowOut, tabOut } from './leave-grid'
import { RowDialog } from './row-dialog'
import { startDragScroll } from '../core/sheet/drag-scroll'
import { ScrollBar, useHorizontalScroll } from '../core/sheet/h-scroll'
import { mapErrors } from '../core/sheet/errors'
import { collectIssues, nextError, type GridIssues } from '../core/sheet/issues'
import { CellTip } from './cell-tip'
import { applyIntent, keyIntent } from '../core/sheet/keyboard'
import { createSheetStore, type CellPos, type SheetStore } from '../core/sheet/store'
import { scrollParent, usePageRows } from '../core/sheet/use-page-rows'

// Satır no sütunu (handoff 06 §5): 56 px; ⋯ sütunu dolgu 8 + düğme + 8.
const GUTTER_W = 56
const FALLBACK_ROW_H = 42
const FALLBACK_HEAD_H = 36
const FALLBACK_FOOT_H = 48

/** DataSheet'in ızgarayı genişlettiği yerler (paket içi; FormGrid'in public API'sine girmez, data-sheet.md). */
export interface SheetGridExtras<Row extends object> {
  /** Uygulamanın kurduğu depo (DataSheet geçmişi ve odağı kendisi yönetir). */
  store?: SheetStore<Row>
  isNew?: (row: Row) => boolean
  /** Dışarıda hesaplanmış sorunlar: verilirse ızgara kendisi hesaplamaz (`errors` yok sayılır). */
  issues?: GridIssues
  cellMark?: (index: number, column: string) => string | undefined
  /** Kalıcı satır no (görünüm daraltılınca değişmez). */
  rowNo?: (index: number) => number
  rowMark?: (index: number) => 'changed' | 'new' | undefined
  /** Silme eyleminin adı; verilirse yıkıcı değildir ("Listeden çıkar", D12). */
  removeLabel?: (count: number) => string
  /** Uzak seçenek etiketleri (DataSheet içe aktarması eşleşen seçenekleri buraya yazar). */
  labels?: RemoteLabels
}

export function FormGrid<Row extends object>(props: FormGridProps<Row>) {
  return <SheetGrid {...props} />
}

export function SheetGrid<Row extends object>({
  rows,
  onRowsChange,
  columns: appColumns,
  label,
  getRowId,
  errors,
  newRow,
  maxRows,
  fixedRows = false,
  removeLock,
  reorder = false,
  rowActions = [],
  find: findable = true,
  rowDialog: dialog = true,
  density = 'standard',
  frame = true,
  totals,
  readOnly = false,
  onRowOpen,
  rowHeight,
  store: external,
  labels: externalLabels,
  isNew,
  issues: given,
  cellMark,
  rowNo,
  rowMark,
  removeLabel,
  pinned,
  fill,
  autoFocus,
}: FormGridProps<Row> & SheetGridExtras<Row>) {
  const ctx = useDataTableContext()
  // Paketin kendi hücre aksiyonları uygulamanınkilerden önce gelir.
  const columns = appColumns
    .filter((def) => def.when !== false)
    .map((def) =>
      def.type === 'password' && def.generate
        ? {
            ...def,
            actions: [
              {
                id: 'generate-password',
                label: ctx.i18n.t('sheet.generatePassword'),
                icon: PasswordIcon,
                run: (_row: Row, { setValue }: CellActionContext) => setValue?.(generatePassword()),
              },
              ...(def.actions ?? []),
            ],
          }
        : def,
    )
  const root = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const total = useRef<HTMLDivElement>(null)
  // Gösterimde (R41) satır penceresi yok: satır uygulamanın detayında açılır (`onRowOpen`).
  const rowDialog = dialog && !readOnly
  const [store] = useState(
    () => external ?? createSheetStore({ rows, columns, onRowsChange: onRowsChange ?? (() => {}), getRowId, readOnly }),
  )
  // Birinci sütun ve satır no solda sabit (§4); ek sabitleme DataSheet'in Sütunlar penceresinden gelir.
  const pinLeft = [...(columns[0] ? [columns[0].id as string] : []), ...(pinned?.start ?? [])]
  const pinRight = pinned?.end ?? []
  const layout = useColumnLayout({ columns, layout: { pinned: { left: pinLeft, right: pinRight } } })
  // Düzen ilk çizimde kurulur: sıra ya da sabitleme sonradan değişince uygulanır, boyamadan önce (genişlikler korunur).
  // Sıra da anahtarda: DataSheet'in Sütunlar penceresi yalnız sırayı değiştirebilir.
  const layoutKey = `${columns.map((c) => c.id).join(',')}|${pinLeft.join(',')}|${pinRight.join(',')}`
  const applied = useRef(layoutKey)
  useLayoutEffect(() => {
    if (applied.current === layoutKey) return
    applied.current = layoutKey
    const ids = columns.map((c) => c.id as string)
    layout.arrange({ order: ids, visible: ids, start: pinLeft.length, end: pinRight.length })
  })
  const shown = layout.columns
  const defs = shown.map((c) => c.def as ColumnDef<Row>)
  const [ownLabels] = useState(() => new RemoteLabels())
  // R63: odak bu ızgarada mı. React olayı portaldan da kabarır: hücrenin açılır listesi ızgaranın içinde sayılır.
  const [focused, setFocused] = useState(false)
  const labels = externalLabels ?? ownLabels
  store.sync({
    rows,
    columns: defs,
    onRowsChange: onRowsChange ?? (() => {}),
    getRowId,
    newRow,
    maxRows,
    fixedRows,
    removeLock,
    reorder,
    readOnly,
    isNew,
    optionOf: (def, value) => {
      if (isEmptyValue(value)) return undefined
      if (def.type === 'select') return findOption(def.options, value)
      if (def.type === 'ajax') return labels.option(def.id, def.remote, value as string | number)
    },
  })
  // Her çizimde veriden: 1000 × 30'da tek geçiş, hücre başına tip denetimi (form-grid.md §5–6).
  const issues =
    given ??
    collectIssues({
      rows,
      columns: defs,
      errors: mapErrors(
        errors ?? {},
        defs.map((d) => d.id),
      ),
      read: store.read,
      isNew: store.isNew,
      labels,
      i18n: ctx.i18n,
    })

  // Balon üzerine gelinen, yoksa aktif hücrenin; düzenlenen hücrede yok (editör hücreyi kaplar).
  const [hovered, setHovered] = useState<CellPos | null>(null)
  const activeKey = useSyncExternalStore(store.subscribe, () => {
    const a = store.active()
    return a && !store.editing() ? `${a.row}:${a.col}` : ''
  })
  const tipAt =
    hovered ?? (activeKey ? { row: Number(activeKey.split(':')[0]), col: Number(activeKey.split(':')[1]) } : null)
  const tipIssue = tipAt ? issues.cells.get(tipAt.row)?.get(shown[tipAt.col]?.id ?? '') : undefined
  const tipEditing = store.editing()?.pos
  const onCellHover = (target: EventTarget | null) => {
    const p = posOf(target)
    const next = p && issues.cells.get(p.row)?.has(shown[p.col]?.id ?? '') ? p : null
    if (next?.row !== hovered?.row || next?.col !== hovered?.col) setHovered(next)
  }

  const labelsVersion = useSyncExternalStore(labels.subscribe, labels.getVersion)
  const env: RenderEnv & { labelsVersion: number } = {
    fmt: getFormat(ctx.locale),
    i18n: ctx.i18n,
    today: new Date(),
    labels,
    density,
    coarse: false,
    labelsVersion,
  }

  const [metrics, setMetrics] = useState({ row: FALLBACK_ROW_H, head: FALLBACK_HEAD_H, foot: FALLBACK_FOOT_H })
  // ⋯ ve satır penceresinin kalemi (gösterimde aç düğmesi); aralarında 2 px (sheet.css `.dt-form-grid .dt-cell-menu`).
  // Gösterimde düğme yoksa sütun da yok.
  const buttons = readOnly ? Number(!!onRowOpen) + Number(rowActions.length > 0) : rowDialog ? 2 : 1
  const menuW = buttons ? `calc(16px + ${buttons} * var(--dt-control-h-sm) + ${buttons - 1} * 2px)` : null
  const startW = () => GUTTER_W + layout.start.reduce((w, c) => w + layout.widthOf(c.id), 0)
  const menuEnd = () =>
    (root.current?.querySelector<HTMLElement>('.dt-head .dt-cell-menu')?.offsetWidth ?? 0) +
    layout.end.reduce((w, c) => w + layout.widthOf(c.id), 0)
  const hs = useHorizontalScroll([body, head, total], () => ({ start: startW(), end: menuEnd() }))

  const count = store.rowCount()
  const virtual = usePageRows({
    count,
    bodyRef: body,
    itemHeight: metrics.row + 1,
    headHeight: metrics.head,
    footHeight: metrics.foot,
    keepIndex: () => store.active()?.row ?? -1,
    measure: rowHeight === 'auto',
  })

  // Genişlikler ve sabit ofsetler React dışında (use-column-layout · subscribeSizing), liste ızgarasıyla aynı.
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const write = () => {
      const pin = writeLayoutVars(el, layout, { lead: [GUTTER_W], menuW })
      // Hücrenin yatay kaydırma payı (sheet.css `scroll-margin`): scrollIntoView yapışkan sütunları bilmez.
      el.style.setProperty('--dt-fg-pin-start', `${pin.start}px`)
      el.style.setProperty('--dt-fg-pin-end', `calc(${pin.end}px + ${menuW ?? '0px'})`)
    }
    write()
    return layout.subscribeSizing(write)
  }, [layout, menuW])

  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const { row, scale } = readRowAndScale(el, FALLBACK_ROW_H)
    const next = {
      row,
      head: head.current?.offsetHeight || FALLBACK_HEAD_H,
      foot: el.querySelector<HTMLElement>('.dt-fg-foot')?.offsetHeight || FALLBACK_FOOT_H,
    }
    setMetrics((p) => (p.row === next.row && p.head === next.head && p.foot === next.foot ? p : next))
    // Genişlikler liste gibi yazı boyutuyla ölçeklenir: DataSheet 15 px yazıda 13 px'e göre kesiyordu.
    if (scale !== layout.scale) layout.setScale(scale)
  }, [density, layout])

  // Yapışan başlık ve alt çubuk tablonun ucunda değilken köşeleri düzdür: yuvarlak köşenin dışından altından geçen
  // satırlar görünmesin. Kaydırmada React çizilmez, yalnız kökün iki özniteliği yazılır.
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const parent = scrollParent(el)
    const update = () => {
      const r = el.getBoundingClientRect()
      const h = head.current?.getBoundingClientRect()
      const f = el.querySelector<HTMLElement>('.dt-fg-foot')?.getBoundingClientRect()
      el.toggleAttribute('data-head-stuck', !!h && h.top > r.top + 1)
      el.toggleAttribute('data-foot-stuck', !!f && f.bottom < r.bottom - 1)
    }
    update()
    parent.addEventListener('scroll', update, { passive: true })
    addEventListener('resize', update)
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    ro?.observe(el)
    return () => {
      parent.removeEventListener('scroll', update)
      removeEventListener('resize', update)
      ro?.disconnect()
    }
  }, [])

  // Aktif hücre değişince odak ona taşınır (odak ızgaradaysa). Çizilmemiş satıra gidince önce oraya kaydırılır; kayarken
  // eski odaklı hücre DOM'dan çıkar ve odak body'ye düşer, bu yüzden "odak ızgaradaydı" bilgisi kaydırmadan önce alınır.
  useLayoutEffect(() => {
    let pending = false
    const follow = (owned = false) => {
      const a = store.active()
      const el = root.current
      // Uzun metin kutusu portalda: odak oradayken de ızgaradadır.
      const inside = el?.contains(document.activeElement) || document.activeElement?.closest('.dt-text-pop')
      if (!a || !el || store.editing() || !(owned || inside)) return
      // Odaktaki hücrenin satırı silindiyse (⌘⌫, geri al) satır çizimden sonra kalkar ve odak body'ye düşer: bir sonraki
      // karede aktif hücreye döner.
      if (inside)
        requestAnimationFrame(() => {
          const now = store.active()
          if (document.activeElement !== document.body || !now) return
          el.querySelector<HTMLElement>(`.dt-cell[data-row="${now.row}"][data-col="${now.col}"]`)?.focus()
        })
      const cell = el.querySelector<HTMLElement>(`.dt-cell[data-row="${a.row}"][data-col="${a.col}"]`)
      // Arama kutusunda Enter: hücre görünür olur, odak kutuda kalır (sonraki Enter için).
      if (cell && document.activeElement?.closest('.dt-find'))
        cell.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      else if (cell) {
        // focus() hücre pencerede görünüyorsa kaydırmaz, yapışkan alt çubuğun örttüğünü bilmez (yeni satır onun
        // altında kalıyordu); scrollIntoView `scroll-margin`'e uyar.
        if (document.activeElement !== cell) cell.focus({ preventScroll: true })
        cell.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      } else if (!pending) {
        pending = true
        virtual.scrollTo(a.row)
        requestAnimationFrame(() => {
          pending = false
          follow(true)
        })
      }
    }
    return store.subscribe(() => follow())
  }, [store, virtual])

  // Izgara dışına tık onaylar (blur ile onay yok, Vue 07 §5); portallı liste ve takvim (`dt-sheet-layer`) dışarı sayılmaz.
  // Odak önce bırakılır: yoksa onaydan sonra odak hücreye döner ve tıklanan alan odağı alamaz.
  useLayoutEffect(() => {
    const onDown = (e: globalThis.PointerEvent) => {
      const t = e.target as Element | null
      if (!store.editing() || root.current?.contains(t) || t?.closest('.dt-sheet-layer')) return
      ;(document.activeElement as HTMLElement | null)?.blur()
      store.commit()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [store])

  // Dokunmatik ekranda hücre içi düzenleme yok (form-grid.md §4); satır penceresi kapalıysa ızgara masaüstündeki gibi.
  const [touch] = useState(isCoarsePointer)
  const phone = touch && rowDialog
  // Açık satır penceresi: satır sırası, `rows.length` yeni satır.
  const [rowAt, setRowAt] = useState<number | null>(null)
  // Açık pencere düzenleyici (§7): uygulamanın bileşeni çizildiği sürece açık.
  const [windowAt, setWindowAt] = useState<CellPos | null>(null)
  const openWindow = (pos: CellPos) => {
    if (!shown[pos.col]?.def.editor?.window || !store.rows()[pos.row] || !store.canEdit(pos.row, pos.col)) return false
    store.focus(pos)
    setWindowAt(pos)
    return true
  }
  const Win = windowAt ? shown[windowAt.col]?.def.editor?.window : undefined
  // R59: kısayolla açılan pencere kapanınca odak gelinen hücreye döner (Ürün'de F3 → lotlar → Ürün).
  const returnTo = useRef<CellPos | null>(null)
  const closeWindow = () => {
    setWindowAt(null)
    if (returnTo.current) store.focus(returnTo.current)
    returnTo.current = null
    focusActive()
  }
  const focusActive = () =>
    requestAnimationFrame(() => {
      const a = store.active()
      if (a) root.current?.querySelector<HTMLElement>(`.dt-cell[data-row="${a.row}"][data-col="${a.col}"]`)?.focus()
    })

  // R59: ayrılmış tuş verilen kısayol hiç çalışmaz; geliştirirken söylenir.
  useEffect(() => {
    for (const c of shown)
      if (c.def.shortcut && isReservedShortcut(c.def.shortcut))
        console.warn(
          `[react-data-table] "${c.def.id}" sütununun kısayolu ${c.def.shortcut} ayrılmış bir tuş; çalışmaz.`,
        )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // R57: yalnız açılışta; sonraki satır değişiklikleri odağı taşımaz.
  useEffect(() => {
    if (!autoFocus || readOnly) return
    store.focus({ row: fixedRows ? 0 : store.rows().length, col: 0 })
    focusActive()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // F8 / ⇧F8 ve alt çubuktaki "hata — git": sıradaki hatalı hücre aktif olur, odak onu izler (kaydırarak).
  const goToError = (dir: 1 | -1) => {
    const to = nextError(issues.order, store.active(), dir)
    if (!to) return
    store.focus(to)
    focusActive()
  }

  // ⌘F (form-grid.md §8.1).
  const find = useFind({ store, defs, rows, env, locale: ctx.locale, root, focusActive })

  const posOf = (target: EventTarget | null) => {
    const cell = (target as HTMLElement | null)?.closest<HTMLElement>('.dt-cell[data-row][data-col]')
    return cell ? { row: Number(cell.dataset.row), col: Number(cell.dataset.col) } : null
  }
  const dragging = useRef(false)
  const dragInsets = () => ({ top: metrics.head, bottom: metrics.foot, start: startW(), end: menuEnd() })
  // Doldurma tutamacı (Vue 07 §8): aşağı sürüklenir, bırakınca doldurur; hücre seçimi başlamaz.
  const onFillStart = (e: PointerEvent) => {
    if (e.button !== 0 || !body.current) return
    e.stopPropagation()
    e.preventDefault()
    startDragScroll({
      body: body.current,
      insets: dragInsets,
      scrollX: hs.scrollTo,
      extend: (x, y) => {
        const at = posOf(document.elementFromPoint(x, y))
        if (at) store.previewFill(at.row)
      },
      onEnd: () => {
        store.endFill()
        focusActive()
      },
    })
  }
  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    // Editörün kendi içine tık düzenlemeyi kapatmaz.
    if ((e.target as HTMLElement).closest('.is-editing')) return
    const pos = posOf(e.target)
    if (!pos) return
    store.focus(pos, e.shiftKey)
    dragging.current = true
    // Dokunmada sürükleme sayfayı kaydırır, seçim yapmaz.
    if (e.pointerType === 'touch' || !body.current) return
    let last = pos
    startDragScroll({
      body: body.current,
      insets: dragInsets,
      scrollX: hs.scrollTo,
      extend: (x, y) => {
        const at = posOf(document.elementFromPoint(x, y))
        if (!at || (at.row === last.row && at.col === last.col) || !dragging.current) return
        last = at
        store.focus(at, true)
      },
    })
  }
  // R67: satır başındaki tutamaktan sürükleme. Satır imleçle gelir (`dy`), aradaki satırlar bir satır boyu kayıp yer açar;
  // bırakınca `slot` sırasına taşınır. Düzenlenen ızgarada satır boyu sabittir (`auto` yalnız gösterimde).
  const [drop, setDrop] = useState<{ from: number; dy: number; slot: number } | null>(null)
  const rowH = metrics.row + 1
  const onHandleDown = (e: PointerEvent, from: number) => {
    const rowsEl = (e.currentTarget as HTMLElement).closest('.dt-body')
    if (e.button !== 0 || !body.current || !rowsEl || !store.canMove()) return
    e.stopPropagation()
    e.preventDefault()
    // Sanal listede taşınan satır aktif kalır: çizimden düşmez.
    store.focus({ row: from, col: store.active()?.col ?? 0 })
    // Sayfa kayarsa satırların kutusu da kayar: imlecin yeri satırlar kabına göre ölçülür.
    const grab = e.clientY - rowsEl.getBoundingClientRect().top
    const last = store.rows().length - 1
    let slot = from
    setDrop({ from, dy: 0, slot })
    document.documentElement.classList.add('dt-row-grabbing')
    startDragScroll({
      body: body.current,
      insets: dragInsets,
      scrollX: hs.scrollTo,
      extend: (_x, y) => {
        const dy = Math.min(Math.max(y - rowsEl.getBoundingClientRect().top - grab, -from * rowH), (last - from) * rowH)
        slot = Math.min(Math.max(Math.round(from + dy / rowH), 0), last)
        setDrop({ from, dy, slot })
      },
      onEnd: () => {
        document.documentElement.classList.remove('dt-row-grabbing')
        setDrop(null)
        store.moveRow(from, slot > from ? slot + 1 : slot)
        focusActive()
      },
    })
  }
  /** Sürüklerken satırın dikey kayması: taşınan imleçle, aradakiler bir satır boyu yukarı ya da aşağı. */
  const dragShift = (index: number) => {
    if (!drop) return 0
    if (index === drop.from) return drop.dy
    if (drop.slot > drop.from && index > drop.from && index <= drop.slot) return -rowH
    if (drop.slot < drop.from && index >= drop.slot && index < drop.from) return rowH
    return 0
  }

  const onPointerOver = (e: PointerEvent) => {
    if (!dragging.current || !(e.buttons & 1)) {
      dragging.current = false
      return
    }
    const pos = posOf(e.target)
    if (pos) store.focus(pos, true)
  }
  // Uzun metindeki ⤢ düzenlenebilir hücrede kutuyu açar; kilitli hücrede balonu kalır.
  const onClick = (e: MouseEvent) => {
    // Dokunmatik (pano 3a): hücreye yazılmaz, satıra dokunmak satır penceresini açar; hücrenin düğmeleri kendi işini görür.
    if (phone) {
      const at = !(e.target as HTMLElement).closest('button') && posOf(e.target)
      if (at) setRowAt(at.row)
      return
    }
    // Gösterimde dokunmatik ekranda seçim yerine satır açılır.
    if (touch && readOnly) {
      const at = !(e.target as HTMLElement).closest('button') && posOf(e.target)
      const row = at ? store.rows()[at.row] : undefined
      if (row) onRowOpen?.({ row, event: e })
      return
    }
    if (store.editing() || e.shiftKey) return
    const pos = posOf(e.target)
    // Tık yalnız seçer, boş seçim hücresinde de (R39): liste çift tık, Enter ya da Space ile açılır.
    if (!pos || !(e.target as HTMLElement).closest('.dt-text-expand')) return
    store.focus(pos)
    store.startEdit()
  }
  // Çift tık düzenler; boolean'da çevirir (düzenleme modu yok).
  const onDoubleClick = (e: MouseEvent) => {
    if (phone) return
    const pos = posOf(e.target)
    if (!pos || store.editing()) return
    if (readOnly) {
      const row = store.rows()[pos.row]
      if (row) onRowOpen?.({ row, event: e })
      return
    }
    if (openWindow(pos)) return
    store.focus(pos)
    if (!store.startEdit()) store.toggle()
  }
  const [notice, setNotice] = useState<string | null>(null)
  // ⌥↵ ile açılan hücre aksiyon menüsü.
  const [actionMenu, setActionMenu] = useState<{ pos: CellPos; anchor: HTMLElement } | null>(null)
  const { onCopy, onPaste, menuCopy, menuPaste } = useSheetClipboard({
    store,
    defs,
    rows,
    env,
    labels,
    maxRows: fixedRows ? rows.length : maxRows,
    inGrid: (target) => !!posOf(target),
    focusActive,
    notify: setNotice,
  })
  // Silme paketin eylemidir (form-grid.md §5): seçili satırlar birlikte; uygulamanın eylemleri üstünde.
  const removeAction: RowAction<Row> = {
    id: 'remove',
    label: '',
    icon: TrashIcon,
    shortcut: REMOVE_KBD,
    destructive: !removeLabel,
    // Kilitli satır seçimdeyse (R52) pasif, nedeni ikinci satırda.
    disabled: () => store.removeBlocked() ?? false,
    // Menüden silinince odak menüdeydi; ⋯ düğmesi silinen satırla gider, Base UI odağı geri veremez.
    run: () => {
      store.removeRows()
      focusActive()
    },
  }
  const rowActionsFor = (count = removeCount(store, -1)): Array<RowAction<Row>> =>
    readOnly
      ? rowActions
      : [
          ...(rowDialog
            ? [
                {
                  id: 'edit',
                  label: ctx.i18n.t('sheet.menu.editRow'),
                  icon: PencilSimpleIcon,
                  shortcut: ROW_EDIT_KBD,
                  run: () => setRowAt(store.active()?.row ?? 0),
                },
              ]
            : []),
          // Paketin satır eylemleri (pano 1e): düzenle, çoğalt; uygulamanınkiler; en altta sil. Sabit satırda yalnız düzenle.
          ...(fixedRows
            ? []
            : [
                {
                  id: 'duplicate',
                  label: ctx.i18n.t('sheet.menu.duplicateRows', { count }),
                  icon: CopySimpleIcon,
                  disabled: () => maxRows !== undefined && store.rows().length >= maxRows,
                  run: () => {
                    store.duplicate()
                    focusActive()
                  },
                },
                ...(['above', 'below'] as const).map((where) => ({
                  id: `insert-${where}`,
                  label: ctx.i18n.t(where === 'above' ? 'sheet.menu.insertAbove' : 'sheet.menu.insertBelow', { count }),
                  icon: where === 'above' ? RowsPlusTopIcon : RowsPlusBottomIcon,
                  disabled: () => maxRows !== undefined && store.rows().length >= maxRows,
                  run: () => {
                    store.insertRows(where)
                    focusActive()
                  },
                })),
              ]),
          // R67: taşıma ekleme ile silme arasında; kenardaki satırda o yön pasif.
          ...(reorder
            ? (['up', 'down'] as const).map((to) => ({
                id: `move-${to}`,
                label: ctx.i18n.t(to === 'up' ? 'sheet.menu.moveUp' : 'sheet.menu.moveDown', { count }),
                icon: to === 'up' ? ArrowUpIcon : ArrowDownIcon,
                shortcut: ROW_MOVE_KBD[to],
                disabled: () => !store.canMoveRows(to === 'up' ? -1 : 1),
                run: () => {
                  store.moveRows(to === 'up' ? -1 : 1)
                  focusActive()
                },
              }))
            : []),
          ...rowActions,
          ...(fixedRows
            ? []
            : [{ ...removeAction, label: removeLabel?.(count) ?? ctx.i18n.t('sheet.menu.removeRows', { count }) }]),
        ]
  // ⋯ ya da sağ tık seçimin dışındaysa önce oraya gider: menü tıklanan satır(lar) için.
  const focusFor = (pos: { row: number; col: number }) => {
    const r = store.range()
    if (!r || pos.row < r.top || pos.row > r.bottom || pos.col < r.left || pos.col > r.right) store.focus(pos)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    setNotice(null)
    // R60: ⌘S açık hücreyi onaylar; olay kabarır, kaydetmek uygulamanın.
    if ((mac ? e.metaKey : e.ctrlKey) && e.key.toLowerCase() === 's' && store.editing()) {
      store.commit()
      return
    }
    if (
      findable &&
      (mac ? e.metaKey : e.ctrlKey) &&
      e.key.toLowerCase() === 'f' &&
      posOf(e.target) &&
      !store.editing()
    ) {
      e.preventDefault()
      find.open()
      return
    }
    // Yalnız hücrenin kendisinde: ⋯ düğmesi ve başlık kendi tuşlarını kullanır.
    if (!posOf(e.target) && !store.editing()) return
    // R59: sütun kısayolu, düzenleme yokken; satırın o sütununu düzenler.
    const active = store.active()
    const hot =
      !store.editing() && active ? shown.findIndex((c) => c.def.shortcut && matchesShortcut(e, c.def.shortcut)) : -1
    if (active && hot >= 0) {
      e.preventDefault()
      const pos = { row: active.row, col: hot }
      if (shown[hot]!.def.editor?.window) {
        if (openWindow(pos)) returnTo.current = active
        return
      }
      store.focus(pos)
      if (store.canEdit(pos.row, pos.col)) store.startEdit()
      focusActive()
      return
    }
    const ed = store.editing()
    // Açık liste / takvim Enter'ı önce kendisi kullanır; Tab her zaman onaylar. Hücre listesinde (combobox) Esc
    // düzenlemeyi iptal eder (form-grid.md §8); takvim kullanıcının açtığı katmandır, Esc önce onu kapatır.
    const target = e.target as HTMLElement
    const list = e.key === 'Escape' && target.getAttribute('role') === 'combobox'
    const widget = e.defaultPrevented || (!list && target.getAttribute('aria-expanded') === 'true')
    if (ed && widget && e.key !== 'Tab') return
    // Portaldaki içerik React ağacında ızgaranın altında: takvimin tuşları ızgaraya ait değil, uzun metin kutusununki ait.
    if (!root.current?.contains(target) && !target.closest('.dt-text-pop')) return
    const def = ed ? (shown[ed.pos.col]?.def as ColumnDef<Row> | undefined) : undefined
    const intent = keyIntent(e, { editing: !!ed, multiline: def?.type === 'text', mac })
    if (!intent) return
    if (readOnly && intent.type === 'rowDialog') {
      const row = store.rows()[store.active()?.row ?? -1]
      if (row && onRowOpen) {
        e.preventDefault()
        onRowOpen({ row, event: e })
      }
      return
    }
    if (rowDialog && (intent.type === 'rowDialog' || (phone && (intent.type === 'edit' || intent.type === 'type')))) {
      e.preventDefault()
      setRowAt(store.active()?.row ?? 0)
      return
    }
    // Space listeyi açtığı gibi pencereyi de açar.
    if ((intent.type === 'edit' || intent.type === 'toggle') && store.active() && openWindow(store.active()!)) {
      e.preventDefault()
      return
    }
    if (intent.type === 'menu') {
      const pos = store.active()
      if (!pos) return
      const acts = shown[pos.col]?.def.actions
      const cell = root.current?.querySelector<HTMLElement>(`.dt-cell[data-row="${pos.row}"][data-col="${pos.col}"]`)
      if (!acts?.length || !store.rows()[pos.row] || !cell) return
      e.preventDefault()
      setActionMenu({ pos, anchor: cell })
      return
    }
    if (intent.type === 'error') {
      e.preventDefault()
      goToError(intent.dir)
      return
    }
    // R64: kenarda Tab ve ok ızgaradan çıkar; yazılan hücre önce onaylanır. Seçimi genişleten ⇧ok çıkmaz.
    const at = store.active()
    const exit =
      intent.type === 'tab'
        ? { tab: true, back: intent.back }
        : intent.type === 'commit' && (intent.then === 'tab' || intent.then === 'back')
          ? { tab: true, back: intent.then === 'back' }
          : intent.type === 'move' && !intent.extend && (intent.dir === 'down' || intent.dir === 'up')
            ? { tab: false, back: intent.dir === 'up' }
            : null
    if (at && exit && root.current) {
      const first = at.row === 0 && (!exit.tab || at.col === 0)
      const last = at.row === store.rowCount() - 1 && (!exit.tab || at.col === shown.length - 1)
      if (exit.back ? first : last) {
        if (ed) store.commit()
        if ((exit.tab ? tabOut : arrowOut)(root.current, exit.back)) {
          e.preventDefault()
          return
        }
      }
    }
    const pageSize = Math.max(1, Math.floor((window.innerHeight - metrics.head - metrics.foot) / (metrics.row + 1)) - 1)
    // ⌘⌫ kilitli satırda (R52) bir şey yapmaz; nedeni durum çubuğunda söylenir.
    if (intent.type === 'removeRows') setNotice(store.removeBlocked())
    if (applyIntent(store, intent, { pageSize })) e.preventDefault()
  }

  const rowEl = (index: number, start: number) => {
    const row = store.rows()[index]
    const blank = !row
    const rowIssues = issues.cells.get(index)
    const rowError = issues.rows.get(index)?.join('\n')
    let hasError = !!rowError
    for (const i of rowIssues?.values() ?? []) if (i.level === 'error') hasError = true
    return (
      <div
        key={blank ? '__blank' : (store.rowId(index) ?? index)}
        ref={virtual.measureElement}
        data-index={index}
        className={['dt-row', blank && 'is-blank', drop?.from === index && 'is-dragged'].filter(Boolean).join(' ')}
        role="row"
        aria-rowindex={index + 2}
        style={{ transform: `translateY(${start + dragShift(index)}px)` }}
      >
        <div className="dt-cell dt-gutter is-pinned-start" style={{ left: 0 }} role="rowheader" data-dt-tip={rowError}>
          {reorder && !blank && !readOnly && !phone && (
            // Klavyeyle ⌥⇧↑↓ taşır; tutamak sekme durağı değil.
            <button
              type="button"
              className="dt-row-handle"
              tabIndex={-1}
              aria-label={ctx.i18n.t('sheet.dragRow')}
              data-dt-tip={`${ctx.i18n.t('sheet.dragRow')} · ${ROW_MOVE_KBD.up} ${ROW_MOVE_KBD.down}`}
              onPointerDown={(e) => onHandleDown(e, index)}
            >
              <DotsSixVerticalIcon size={14} weight="bold" aria-hidden="true" />
            </button>
          )}
          {hasError ? (
            <WarningCircleIcon
              size={13}
              weight="fill"
              className="dt-mark is-error"
              role="img"
              aria-label={ctx.i18n.t('sheet.hasErrors')}
            />
          ) : (
            !blank && <GutterMark mark={rowMark?.(index)} i18n={ctx.i18n} />
          )}
          {!blank && <span className="dt-gutter-no">{rowNo?.(index) ?? index + 1}</span>}
        </div>
        {withFill(shown, (col, c) => (
          <GridCell
            key={col.id}
            store={store}
            col={col}
            index={index}
            colIndex={c}
            row={row}
            env={env}
            issue={rowIssues?.get(col.id)}
            found={find.has(index, c)}
            onPicked={focusActive}
            onWindow={openWindow}
            showing={readOnly}
            mark={row ? cellMark?.(index, col.id) : undefined}
            onFillStart={onFillStart}
          />
        ))}
        {menuW && (
          <div
            className="dt-cell dt-cell-menu is-pinned-end is-pin-edge"
            style={{ right: 0 }}
            role="gridcell"
            onFocus={() => focusFor({ row: index, col: store.active()?.col ?? 0 })}
          >
            {row && readOnly && onRowOpen && (
              <button
                type="button"
                className="dt-row-more"
                tabIndex={-1}
                aria-label={ctx.i18n.t('row.open')}
                data-dt-tip={`${ctx.i18n.t('row.open')} ${ROW_EDIT_KBD}`}
                onClick={(e) => onRowOpen({ row, event: e })}
              >
                <CaretRightIcon size={16} aria-hidden="true" />
              </button>
            )}
            {row && rowDialog && (
              <button
                type="button"
                className="dt-row-more dt-row-edit"
                tabIndex={-1}
                aria-label={ctx.i18n.t('sheet.menu.editRow')}
                data-dt-tip={`${ctx.i18n.t('sheet.menu.editRow')} ${ROW_EDIT_KBD}`}
                onClick={() => setRowAt(index)}
              >
                <PencilSimpleIcon size={16} aria-hidden="true" />
              </button>
            )}
            {row && (!readOnly || rowActions.length > 0) && (
              <SelectionRowMenu store={store} row={row} index={index} actions={rowActionsFor} />
            )}
          </div>
        )}
      </div>
    )
  }

  const cls = [
    'dt dt-grid dt-sheet-grid dt-form-grid',
    hs.scrolled.start && 'is-scrolled-start',
    hs.scrolled.end && 'is-scrolled-end',
    phone && 'is-touch',
    readOnly && 'is-readonly',
    rowHeight === 'auto' && 'is-auto-height',
    !frame && 'is-frameless',
    fill && 'is-fill',
    !focused && 'is-inactive',
    drop && 'is-reordering',
  ]
  return (
    <>
      <div
        ref={root}
        style={
          {
            '--dt-fg-head-h': `${metrics.head}px`,
            '--dt-fg-foot-h': `${metrics.foot}px`,
            // R58: yoğunluğun satır boyunu ezer; sanal satırlar boyu bu değişkenden okur.
            ...(typeof rowHeight === 'number' && { '--dt-row-h': `${rowHeight}px` }),
          } as CSSProperties
        }
        className={cls.filter(Boolean).join(' ')}
        role="grid"
        aria-label={label}
        aria-rowcount={count + (totals ? 2 : 1)}
        aria-colcount={shown.length + (menuW ? 2 : 1)}
        aria-readonly={readOnly || undefined}
        data-density={density}
        onPointerDown={onPointerDown}
        // R61: Tab'la gelen odak seçili hücre yoksa o hücreyi etkin yapar; oklar ve yazma oradan başlar.
        onFocus={(e) => {
          setFocused(true)
          const pos = !store.active() && posOf(e.target)
          if (pos) store.focus(pos)
        }}
        // Odak ızgaranın içinde yer değiştirirken blur'u focus izler; aynı çizimde birleşir, soluklaşma görünmez.
        onBlur={() => setFocused(false)}
        onPointerOver={onPointerOver}
        onKeyDown={onKeyDown}
        onDoubleClick={onDoubleClick}
        onCopy={(e) => onCopy(e)}
        onCut={readOnly ? undefined : (e) => onCopy(e, true)}
        onPaste={readOnly ? undefined : onPaste}
        onClick={onClick}
      >
        <FindBar find={find} store={store} i18n={ctx.i18n} />
        <div ref={head} className="dt-fg-head">
          <div className="dt-head" role="row" aria-rowindex={1} style={headStyle(layout)}>
            <div className="dt-head-cell dt-gutter is-pinned-start" style={{ left: 0 }} role="columnheader">
              #
            </div>
            <HeaderGroups layout={layout} lead={1} />
            {withFill(shown, (col) => (
              <HeaderCell key={col.id} column={col} layout={layout} onMoved={() => {}} menu={false} />
            ))}
            {menuW && (
              <div
                className="dt-head-cell dt-cell-menu is-pinned-end is-pin-edge"
                style={{ right: 0 }}
                role="columnheader"
              />
            )}
          </div>
        </div>
        {rowAt !== null && (
          <RowDialog
            store={store}
            defs={defs}
            index={rowAt}
            labels={labels}
            issues={(i) => issues.cells.get(i)}
            onIndex={setRowAt}
            onClose={() => {
              const col = store.active()?.col ?? 0
              store.focus({ row: Math.min(rowAt, store.rows().length), col })
              setRowAt(null)
              focusActive()
            }}
          />
        )}
        {actionMenu && store.rows()[actionMenu.pos.row] && (
          <CellActionMenu
            actions={shown[actionMenu.pos.col]!.def.actions!}
            row={store.rows()[actionMenu.pos.row]!}
            anchor={actionMenu.anchor}
            setValue={(v) => store.set(actionMenu.pos, v)}
            onClose={() => {
              setActionMenu(null)
              actionMenu.anchor.focus({ preventScroll: true })
            }}
          />
        )}
        <GridContextMenu
          i18n={ctx.i18n}
          commands={{
            copy: () => void menuCopy(),
            // Gösterimde yalnız kopya ve seçim.
            ...(!readOnly && {
              cut: () => void menuCopy(true),
              paste: () => void menuPaste(),
              fill: () => store.fill(),
              clear: () => store.clear(),
            }),
            selectRow: () => store.selectRow(),
            selectColumn: () => store.selectColumn(),
            selectAll: () => store.selectAll(),
            info: () => {
              const r = store.range()
              let cells = 0
              let locked = 0
              if (r)
                for (let i = r.top; i <= r.bottom; i++)
                  for (let c = r.left; c <= r.right; c++) {
                    cells++
                    // Gösterimde her hücre okunur: "atlanır" diyecek yazma komutu yok.
                    if (!readOnly && !store.canEdit(i, c)) locked++
                  }
              return {
                cells,
                locked,
                single: !!r && r.top === r.bottom,
                row: store.rows()[store.active()?.row ?? -1],
                rowActions: rowActionsFor(),
              }
            },
            onClose: focusActive,
          }}
          trigger={
            <div
              ref={body}
              className="dt-fg-body"
              onMouseOver={(e) => onCellHover(e.target)}
              onMouseLeave={(e) => {
                // Öneri düğmeli balona geçen fare balonu kapatmaz.
                if (!(e.relatedTarget instanceof Element && e.relatedTarget.closest('.dt-cell-tip'))) setHovered(null)
              }}
              onContextMenu={(e) => {
                const pos = posOf(e.target)
                if (pos && !store.editing()) focusFor(pos)
              }}
            >
              <div className="dt-body" role="rowgroup" style={{ height: virtual.total }}>
                {virtual.items.map((item) => rowEl(item.index, item.start))}
              </div>
            </div>
          }
        />
        <div className="dt-fg-foot">
          {totals && (
            <div ref={total} className="dt-fg-total">
              <div className="dt-row" role="row" aria-rowindex={count + 2}>
                <div className="dt-cell dt-gutter is-pinned-start" style={{ left: 0 }} role="rowheader" />
                {withFill(shown, (col) => (
                  <div
                    key={col.id}
                    className={['dt-cell', `is-${alignOf(col.def)}`, ...pinClasses(col)].join(' ')}
                    style={pinStyle(col)}
                    role="gridcell"
                  >
                    {totals[col.id]}
                  </div>
                ))}
                {menuW && <div className="dt-cell dt-cell-menu is-pinned-end is-pin-edge" style={{ right: 0 }} />}
              </div>
            </div>
          )}
          <ScrollBar metrics={hs.metrics} onScroll={hs.scrollTo} />
          <div className="dt-status" role="status" aria-label={ctx.i18n.t('sheet.statusAria')}>
            {issues.errorRows > 0 && (
              <button
                type="button"
                className="dt-status-errors"
                onClick={() => {
                  goToError(1)
                  if (phone) setRowAt(store.active()?.row ?? 0)
                }}
              >
                <span className="dt-mark is-error" aria-hidden="true" />
                {ctx.i18n.t('sheet.errorsGoTo', { count: issues.errorRows })}
              </button>
            )}
            {notice && <span className="dt-status-notice">{notice}</span>}
            <SelectionSummary store={store} columns={defs} fmt={env.fmt} i18n={ctx.i18n} />
          </div>
          {phone && !fixedRows && (
            <div className="dt-fg-add">
              <button
                type="button"
                className="dt-btn"
                disabled={maxRows !== undefined && rows.length >= maxRows}
                onClick={() => setRowAt(rows.length)}
              >
                <PlusIcon size={16} aria-hidden="true" />
                {ctx.i18n.t('sheet.addRow')}
              </button>
            </div>
          )}
        </div>
        <DelegatedTooltip root={root} />
        {tipAt && tipIssue && !(tipEditing?.row === tipAt.row && tipEditing.col === tipAt.col) && (
          <CellTip
            body={body}
            row={tipAt.row}
            col={tipAt.col}
            issue={tipIssue}
            suggest={
              tipIssue.suggest && store.canEdit(tipAt.row, tipAt.col)
                ? {
                    label: ctx.i18n.t('sheet.useOption', { option: tipIssue.suggest.label }),
                    apply: () => store.set(tipAt, tipIssue.suggest!.value),
                  }
                : undefined
            }
            onLeave={() => setHovered(null)}
          />
        )}
      </div>
      {/* Kökün dışında: portaldaki olaylar React ağacında kabarır; içindeki ızgaraya tık ve tuş bu ızgaraya ulaşmamalı. */}
      {windowAt && Win && store.rows()[windowAt.row] && (
        <Win
          row={store.rows()[windowAt.row]!}
          value={store.read(windowAt.row, shown[windowAt.col]!.def)}
          onApply={(v) => {
            store.set(windowAt, v)
            closeWindow()
          }}
          onCancel={closeWindow}
        />
      )}
    </>
  )
}
