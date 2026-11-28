// `date` / `datetime` editörü: dilin sırasıyla maskeli kutu ve takvim.
import { Popover } from '@base-ui/react/popover'
import { CalendarBlankIcon } from '@phosphor-icons/react'
import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react'
import { useDataTableContext } from '../../provider'
import { dateMask, fillMask, inputText, maskText, parseDateInput, parseDateTimeInput, parseInput } from '../parse'
import { columnName } from '../../columns/column-name'
import type { CellEditorProps } from './shared'
import { focusEnd } from './shared'
import { useParseEnv } from '../use-parse-env'

// Takvim ayrı parçadır: tarih editörü açılınca yüklenir, popover açılmadan hazırdır. `lazy` yüklüyken de ilk çizimde
// askıya alıp kutuyu boş açıyordu; yüklenmişse bileşen doğrudan çizilir.
let loadedDate: typeof import('../../editors/date-editor').default | null = null
const loadDate = () => import('../../editors/date-editor').then((m) => (loadedDate = m.default))
const LazyDate = lazy(() => loadDate().then((d) => ({ default: d })))

const MASK_KEYS: Record<string, string> = {
  dd: 'maskDay',
  MM: 'maskMonth',
  yyyy: 'maskYear',
  HH: 'maskHour',
  mm: 'maskMinute',
}
export function DateCell<Row extends object>({
  def,
  text: start,
  value,
  onDraft,
  onPick,
  field,
  id,
  invalid,
}: CellEditorProps<Row>) {
  const { i18n, locale } = useDataTableContext()
  const env = useParseEnv()
  // Elle yazım dilin kalıbıyla maskelenir; değer ve yapıştırma çözümleyicinin kurallarıyla kalır.
  const mask = dateMask(locale, def.type === 'datetime' ? 'datetime' : 'date')
  const pattern = mask.replace(/dd|MM|yyyy|HH|mm/g, (tok) => i18n.t(`sheet.${MASK_KEYS[tok]}`))
  const [text, setText] = useState(() => (start === undefined ? fillMask(mask, value) : maskText(start, mask)))
  const caret = useRef<number | null>(null)
  const hintId = useId()
  useEffect(() => void loadDate(), [])
  const Calendar = loadedDate ?? LazyDate
  const [open, setOpen] = useState(false)
  const el = useRef<HTMLInputElement>(null)
  // Takvimden seçim onaylar ve editör kapanır: odak input'a değil hücreye döner. Esc ile kapanınca input'a.
  const picked = useRef(false)
  const draft = parseInput(def, text, env)
  // Takvim yerel günle çalışır; tarih-saatte değer andır, gün ve saat editör metninden (yerel) okunur.
  const local = typeof draft === 'string' ? inputText(def, draft) : ''
  const day = local ? local.slice(0, 10) : undefined
  const clock = local.slice(11) || '00:00'
  useLayoutEffect(() => {
    if (!field) focusEnd(el.current)
    if (start !== undefined) onDraft(draft, text)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useLayoutEffect(() => {
    if (caret.current === null) return
    el.current?.setSelectionRange(caret.current, caret.current)
    caret.current = null
  }, [text])
  const change = (t: string) => {
    setText(t)
    onDraft(parseInput(def, t, env), t)
  }
  const onInput = (e: ChangeEvent<HTMLInputElement>) => {
    const kind = (e.nativeEvent as InputEvent).inputType ?? ''
    // Yapıştırılan metin süzülmez: Excel'in "Nov 24, 2026"'sı çözümleyicinin kurallarıyla okunur.
    if (kind === 'insertFromPaste') return change(e.target.value)
    const raw = e.target.value
    const digitsOf = (s: string) => s.replace(/\D/g, '')
    let digits = digitsOf(raw)
    let pos = digitsOf(raw.slice(0, e.target.selectionStart ?? raw.length)).length
    // Silinen ayraçsa maske onu geri koyardı: yerine silme yönündeki rakam gider.
    if (kind.startsWith('delete') && digits.length === digitsOf(text).length) {
      const drop = kind === 'deleteContentBackward' ? pos - 1 : pos
      if (drop >= 0 && drop < digits.length) {
        digits = digits.slice(0, drop) + digits.slice(drop + 1)
        pos = drop
      }
    }
    const next = maskText(digits, mask)
    let at = 0
    for (let n = 0; n < pos && at < next.length; at++) if (/\d/.test(next[at]!)) n++
    caret.current = at
    change(next)
  }
  const when = def.type === 'datetime' ? parseDateTimeInput(text, env) : parseDateInput(text, env)
  const hint = when
    ? new Intl.DateTimeFormat(locale, {
        dateStyle: 'full',
        timeStyle: def.type === 'datetime' ? 'short' : undefined,
      }).format(def.type === 'datetime' ? new Date(when) : new Date(`${when}T00:00`))
    : i18n.t('sheet.dateHint', { pattern })
  // ⌥↓ takvimi açar (combobox'la aynı tuş); takvim açıkken tuşlar ona gider.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey && e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
    }
  }
  return (
    <span className="dt-cell-editor is-date">
      <input
        ref={el}
        className="dt-cell-input"
        type="text"
        autoComplete="off"
        value={text}
        placeholder={pattern}
        aria-label={columnName(def)}
        aria-describedby={field ? undefined : hintId}
        id={id}
        aria-invalid={invalid || undefined}
        aria-expanded={open}
        onChange={onInput}
        onKeyDown={onKeyDown}
      />
      {/* Yazılanın nasıl anlaşıldığı; ızgarada hücrenin üstünde, takvim açıkken gizli. */}
      {!field && !open && text && (
        <span id={hintId} className="dt-cell-tip is-warning dt-date-hint">
          {hint}
        </span>
      )}
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger className="dt-cell-editor-btn" tabIndex={-1} aria-label={i18n.t('type.date')}>
          <CalendarBlankIcon size={14} aria-hidden="true" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner className="dt-positioner" align="start" sideOffset={4} anchor={el}>
            <Popover.Popup
              className="dt-pop dt-chip-pop is-date dt-sheet-layer"
              finalFocus={() => (picked.current ? false : el.current)}
            >
              <Suspense>
                <Calendar
                  op="eq"
                  value={day}
                  onChange={(v) => {
                    // Tarih-saatte gün seçimi saati korur ve editör açık kalır: saat yazılabilsin.
                    if (def.type === 'datetime') return change(fillMask(mask, parseDateTimeInput(`${v} ${clock}`, env)))
                    picked.current = true
                    onPick(v)
                  }}
                  onDone={() => setOpen(false)}
                />
              </Suspense>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </span>
  )
}

/**
 * Uzun metin: hücre ilk satırı gösterir, metin hücrenin altında açılan kutuda yazılır (satırların üstüne taşmaz, dar
 * sütunda sıkışmaz; hücredeki ⤢ de bunu açar). Tuşlar ızgaranınki: Enter onaylar, ⇧↵ / ⌥↵ satır atlatır, Esc iptal.
 */
