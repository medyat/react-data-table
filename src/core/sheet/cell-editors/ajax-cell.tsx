// `ajax` editörü: sunucuda arar (`remote.search`), seçenek `onChange`'e gider; yetki varsa "yeni kayıt".
import { Combobox } from '@base-ui/react/combobox'
import { PlusIcon, SpinnerGapIcon } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useRef, useState, type UIEvent } from 'react'
import type { ColumnDef, OptionDef } from '../../../types/columns'
import { isEmptyValue } from '../../cells/format'
import { useDelay } from '../../interaction/use-delay'
import { useDataTableContext } from '../../provider'
import { columnName } from '../../columns/column-name'
import type { CellEditorProps } from './shared'
import { fieldBox, focusEnd, listKeys } from './shared'

const CREATE = Symbol('create')

export function AjaxCell<Row extends object>({
  def,
  row,
  labels,
  text: start,
  value,
  onDraft,
  onPick,
  onCreated,
  field,
  id,
  invalid,
}: CellEditorProps<Row>) {
  const { i18n } = useDataTableContext()
  const { remote, Item } = def as Extract<ColumnDef<Row>, { type: 'ajax' }>
  const labelOf = (v: unknown) => (isEmptyValue(v) ? '' : labels.label(def.id, remote, v as string | number))
  const [text, setText] = useState(() => start ?? labelOf(value))
  // null: ilk sayfa aranıyor.
  const [found, setFound] = useState<{ items: OptionDef[]; hasMore: boolean; page: number } | null>(null)
  // Sonraki sayfa yolda: ref tekrar istemeyi önler (kaydırma olayları render'dan hızlı), state alttaki satırı çizer.
  const loadingMore = useRef(false)
  const [more, setMore] = useState(false)
  const query = useRef('')
  const [open, setOpen] = useState(!field)
  const input = useRef<HTMLInputElement>(null)
  const ctl = useRef<AbortController | null>(null)
  const delay = useDelay(250)
  const load = (q: string, page = 1) => {
    query.current = q
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    remote
      .search(q, page, { signal: c.signal, row })
      .then((res) => {
        if (c.signal.aborted) return
        labels.seed(def.id, res.items)
        setFound((f) => ({
          items: page > 1 && f ? [...f.items, ...res.items] : res.items,
          hasMore: res.hasMore,
          page,
        }))
      })
      // Hata uygulamanındır (D18); ilk sayfada liste boş kalır, sonrakinde eldeki durur.
      .catch(() => !c.signal.aborted && page === 1 && setFound({ items: [], hasMore: false, page }))
      .finally(() => {
        if (c.signal.aborted) return
        loadingMore.current = false
        setMore(false)
      })
  }
  // Sona bir liste boyu kala sonraki sayfa: satırlar kullanıcı sona varmadan gelir, liste sonda çarpıp sıçramaz.
  const onScroll = (e: UIEvent<HTMLElement>) => {
    const el = e.currentTarget
    if (!found?.hasMore || loadingMore.current) return
    if (el.scrollTop + el.clientHeight < el.scrollHeight - el.clientHeight) return
    loadingMore.current = true
    setMore(true)
    load(query.current, found.page + 1)
  }
  useLayoutEffect(() => {
    if (!field) focusEnd(input.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    // Pencere alanında arama liste açılınca (yazınca ya da ok tuşuyla) başlar.
    if (!field) load(start ?? '')
    return () => ctl.current?.abort()
    // Açılışta bir kez; sonrası yazdıkça.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const items = found?.items ?? []
  const highlighted = useRef<unknown>(undefined)
  // "Yeni kayıt" listenin son öğesi: ↓ ile ulaşılır (ızgarada Tab hücre değiştirir), altta yapışık durur. Listenin
  // içinde çizilir: dışındaki öğeye klavye gezintisi inmez.
  const creatable = !!remote.create && found !== null
  // Kutudaki metin hücrenin seçeneğinin adıysa yeni kayda gitmez (kategori "PERDE" seçiliyken yeni kaydın adı olmasın).
  // `match`'te bulunamayan metin ise seçenek değil, kullanıcının yazdığıdır: yeni kayıt onunla açılır.
  const typed = text.trim() === labelOf(value) && !labels.isUnmatched(def.id, value) ? '' : text.trim()
  const create = () => {
    setOpen(false)
    void remote.create?.(typed).then((option) => {
      if (!option) return
      labels.seed(def.id, [option])
      onCreated?.(option.value, option, labels.isUnmatched(def.id, value) ? value : undefined)
    })
  }
  return (
    <Combobox.Root<unknown>
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next && found === null) load('')
      }}
      value={value ?? null}
      onValueChange={(v) => {
        if (v === null || v === undefined) return
        if (v === CREATE) return create()
        if (field) setText(labelOf(v))
        onPick(v)
      }}
      inputValue={text}
      onInputValueChange={(t, details) => {
        if (details.reason !== 'input-change') return
        setText(t)
        setOpen(true)
        setFound(null)
        delay.run(() => load(t))
      }}
      items={creatable ? [...items.map((o) => o.value), CREATE] : items.map((o) => o.value)}
      itemToStringLabel={(v) => (v === CREATE ? '' : labelOf(v))}
      filter={null}
      autoHighlight
      // "Yeni kayıt" Tab ile seçilmez: Tab hücreden çıkmaktır, pencere açmak değil.
      onItemHighlighted={(v) => (highlighted.current = open && v !== CREATE ? (v ?? undefined) : undefined)}
    >
      <Combobox.Input
        ref={input}
        className="dt-cell-input"
        aria-label={columnName(def)}
        id={id}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        onKeyDown={field ? undefined : (e) => listKeys(e, highlighted.current, (v) => onDraft(v, labelOf(v)))}
      />
      <Combobox.Portal>
        <Combobox.Positioner
          className="dt-positioner"
          align="start"
          sideOffset={field ? 4 : 2}
          anchor={field ? () => fieldBox(input.current) : input}
        >
          <Combobox.Popup
            className="dt-pop dt-cell-list dt-sheet-layer"
            aria-label={columnName(def)}
            onScroll={onScroll}
          >
            <Combobox.List>
              {items.map((o) => (
                <Combobox.Item key={String(o.value)} value={o.value} className="dt-pop-item dt-cell-option">
                  {Item ? (
                    <Item option={o} search={text} />
                  ) : (
                    <span className="dt-cell-option-label">
                      {o.label}
                      {o.description && <span className="dt-cell-option-desc">{o.description}</span>}
                    </span>
                  )}
                  <kbd className="dt-kbd dt-cell-option-enter" aria-hidden="true">
                    ↵
                  </kbd>
                </Combobox.Item>
              ))}
              {found === null && <div className="dt-options-empty">{i18n.t('remote.searching')}</div>}
              {found?.items.length === 0 && <div className="dt-options-empty">{i18n.t('remote.noResults')}</div>}
              {more && (
                <div className="dt-cell-list-more" role="status" aria-label={i18n.t('common.loading')}>
                  <SpinnerGapIcon size={16} className="dt-spin" aria-hidden="true" />
                </div>
              )}
              {creatable && (
                <Combobox.Item value={CREATE} className="dt-pop-item dt-cell-create">
                  <PlusIcon size={16} aria-hidden="true" />
                  {typed ? i18n.t('remote.createWith', { text: typed }) : i18n.t('remote.create')}
                  <kbd className="dt-kbd dt-cell-option-enter" aria-hidden="true">
                    ↵
                  </kbd>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}
