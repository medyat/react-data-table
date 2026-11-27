// Satır + hücreler. Kabuk burada: hizalama, kesme, sabit sütun sticky'si, --dt-row-bg, ikinci satır, aksiyon overlay'i (05 §4, 03);
// seçim hücresi (40 px, sol sabit), birincil hücrede expand chevron'u, sağ sabit ⋯ hücresi, inline aksiyonlar ve satır hatası
// (05 §4, §6–7, D28, D35, D36).
import { CaretRightIcon, DotsSixVerticalIcon, WarningCircleIcon } from '@phosphor-icons/react'
import type { CSSProperties, MouseEvent, ReactNode } from 'react'
import type { ColumnDef } from '../../types/columns'
import type { RowAction } from '../../types/list'
import { CellActions } from '../cells/cell-actions'
import { cellFillStyle, renderCellContent, type RenderEnv } from '../cells/render-cell'
import { actionsReserved, actionsWidth, alignOf, isNumericType } from '../cells/specs'
import type { LayoutColumn } from '../columns/use-column-layout'
import { readPath } from '../columns/read-path'
import { inlineActionsOf, inlineClass } from './inline-actions'
import { fillIndex, pinClasses, pinStyle } from './pin'
import { RowMenu } from './row-menu'
import type { HandleBind } from './sortable-rows'

export const FillCell = () => <div className="dt-cell dt-cell-fill" role="presentation" aria-hidden="true" />

/** Sütunları çizer, orta ile sağ sabitler arasına dolgu hücresini koyar. */
export function withFill<Row extends object>(
  columns: Array<LayoutColumn<Row>>,
  render: (col: LayoutColumn<Row>, i: number) => ReactNode,
): ReactNode[] {
  const at = fillIndex(columns)
  return [
    ...columns.slice(0, at).map((c, i) => render(c, i)),
    <FillCell key="__fill" />,
    ...columns.slice(at).map((c, i) => render(c, at + i)),
  ]
}

/** Aksiyonlu hücre: düğmelerin yeri `--dt-actions-w`'da; CSS hep (`is-reserved`) ya da hover / odakta açar. */
export const actionsStyle = (def: ColumnDef): CSSProperties | undefined =>
  actionsWidth(def) ? ({ '--dt-actions-w': `${actionsWidth(def)}px` } as CSSProperties) : undefined
export const actionsClasses = (def: ColumnDef): string[] =>
  actionsWidth(def) ? (actionsReserved(def) ? ['has-actions', 'is-reserved'] : ['has-actions']) : []

/** Birincil hücredeki chevron (05 §7): `canExpand` değilse aynı genişlikte boşluk (hizalama). */
interface Expand {
  can: boolean
  open: boolean
  controls: string
  label: string
  onToggle: () => void
}

function Cell<Row extends object>({
  col,
  row,
  env,
  secondaryVisible,
  expand,
  lead,
}: {
  col: LayoutColumn<Row>
  row: Row
  env: RenderEnv
  secondaryVisible: boolean
  expand?: Expand
  /** ⋯ hücresi yokken satır hatası ikonu ilk görünür hücrenin başında. */
  lead?: ReactNode
}) {
  const def = col.def
  const value = def.accessor ? def.accessor(row) : readPath(row, col.id)
  let content = renderCellContent(def, row, value, env)
  // `id` ve `ajax` linki kendi içeriğinde çizer; `cell` o içeriğin yerine geçtiği için link burada sarılır.
  const ownLink = !def.cell && (def.type === 'id' || def.type === 'ajax')
  const href = def.primary && !ownLink ? def.href?.(row) : undefined
  if (href)
    content = (
      <a className="dt-link dt-primary-link" href={href}>
        {content}
      </a>
    )
  const cls = [
    'dt-cell',
    `is-${alignOf(def)}`,
    isNumericType(def.type) && 'is-numeric',
    def.primary && 'is-primary',
    (expand || lead) && 'has-expand',
    ...pinClasses(col),
    ...actionsClasses(def),
  ]
  const style: CSSProperties = { ...pinStyle(col), ...cellFillStyle(def, value), ...actionsStyle(def) }
  const main = (
    <>
      <span className="dt-cell-content">{content}</span>
      {secondaryVisible && def.secondary && <span className="dt-secondary">{def.secondary(row) ?? ''}</span>}
    </>
  )
  return (
    <div className={cls.filter(Boolean).join(' ')} style={style} role="cell" data-col={col.id}>
      {expand || lead ? (
        <>
          {!expand ? null : expand.can ? (
            <button
              type="button"
              className={expand.open ? 'dt-expand is-open' : 'dt-expand'}
              aria-expanded={expand.open}
              aria-controls={expand.controls}
              aria-label={env.i18n.t('expand.showAria', { id: expand.label })}
              onClick={expand.onToggle}
            >
              <CaretRightIcon size={14} aria-hidden="true" />
            </button>
          ) : (
            <span className="dt-expand-space" aria-hidden="true" />
          )}
          {lead}
          <span className="dt-cell-main">{main}</span>
        </>
      ) : (
        main
      )}
      {def.actions?.length ? <CellActions actions={def.actions} row={row} /> : null}
    </div>
  )
}

/**
 * Inline satır aksiyonu (D36, R23): ikonluysa label aria'da ve tooltip'te, ikonsuzsa düğmenin metnidir; açıklama
 * tooltip'te ve gizli span'da.
 */
function InlineAction<Row extends object>({ action: a, row, uid }: { action: RowAction<Row>; row: Row; uid: string }) {
  const Icon = a.icon
  const d = a.disabled?.(row)
  const reason = typeof d === 'string' ? d : null
  const descId = a.description ? `${uid}-${a.id}` : undefined
  return (
    <span className="dt-row-inline-wrap">
      <button
        type="button"
        className={inlineClass(a)}
        disabled={!!d}
        aria-label={Icon ? a.label : undefined}
        aria-describedby={descId}
        // Etiketi görünen düğmede tooltip yalnızca yeni bilgi taşır: gerekçe ya da açıklama.
        data-dt-tip={
          reason ?? (Icon ? (a.description ? `${a.label} — ${a.description}` : a.label) : (a.description ?? undefined))
        }
        onClick={() => void a.run(row)}
      >
        {Icon ? <Icon size={16} aria-hidden="true" /> : a.label}
      </button>
      {descId && (
        <span id={descId} className="dt-sr-only">
          {a.description}
        </span>
      )}
    </span>
  )
}

/** Satırın seçim, expand, menü ve hata bağlamı; ızgara verir. */
export interface RowExtras<Row extends object> {
  /** Birincil hücre metni: aria etiketleri ve Copy. */
  label: string
  /** Satıra özgü id öneki: hata ikonu ve inline açıklamaları. */
  uid: string
  /** Satır hatası mesajları (D35); boş = yok. */
  error: string[]
  /** Sıra tutamağı (R21): `bind` yalnızca sürükleme açıkken; pasifken gerekçe tooltip'te. */
  handle?: { disabled: boolean; reason?: string; edge: boolean; bind?: HandleBind }
  /** `left`: önündeki tutamak sütununun genişliği. */
  select?: { selected: boolean; edge: boolean; left: number; onChange: (value: boolean, shift: boolean) => void }
  expand?: Omit<Expand, 'label'>
  menu?: {
    edge: boolean
    actions: Array<RowAction<Row>>
    href?: string
    /** Sayfada menüsü olan satır var: menüsü boş satır ⋯'nın yerini hizalama için tutar. */
    reserve: boolean
    onOpen: (event: MouseEvent) => void
  }
}

export function Row<Row extends object>({
  row,
  index,
  rowIndex,
  columns,
  env,
  extras,
}: {
  row: Row
  index: number
  /** aria-rowindex: header 1, ilk satır 2. */
  rowIndex: number
  columns: Array<LayoutColumn<Row>>
  env: RenderEnv
  extras?: RowExtras<Row>
}) {
  // `secondary` Compact dışında görünür: 32 px satıra iki satır sığmaz (R27, 02 · Yoğunluk'u genişletir).
  const secondaryVisible = env.density !== 'compact'
  const sel = extras?.select
  const handle = extras?.handle
  const menu = extras?.menu
  const expand = extras?.expand && { ...extras.expand, label: extras.label }
  const error = extras?.error ?? []
  const tip = error.join('\n')
  const errorId = `${extras?.uid}-err`
  const errorIcon = error.length > 0 && (
    <span id={errorId} className="dt-row-error" role="img" aria-label={tip} data-dt-tip={tip}>
      <WarningCircleIcon size={14} weight="fill" aria-hidden="true" />
    </span>
  )
  const cls = ['dt-row', sel?.selected && 'is-selected', expand?.open && 'is-expanded', error.length && 'is-error']
  return (
    <div
      className={cls.filter(Boolean).join(' ')}
      role="row"
      aria-rowindex={rowIndex}
      aria-describedby={errorIcon ? errorId : undefined}
      // Satırın tamamı tooltip anchor'ı: hatalı satırda nereye gelinirse gelinsin mesaj görünür (05 §4).
      data-dt-tip={tip || undefined}
      data-index={index}
    >
      {handle && (
        <div
          className={
            handle.edge
              ? 'dt-cell dt-cell-handle is-pinned-start is-pin-edge'
              : 'dt-cell dt-cell-handle is-pinned-start'
          }
          style={{ left: 0 }}
          role="cell"
        >
          <button
            type="button"
            className="dt-row-handle"
            {...handle.bind?.props}
            ref={handle.bind?.ref}
            aria-label={env.i18n.t('reorder.handleAria', { row: extras.label })}
            // Pasif tutamak odaklanabilir kalır: gerekçe tooltip'te okunur.
            aria-disabled={handle.disabled || undefined}
            data-dt-tip={handle.reason}
          >
            <DotsSixVerticalIcon size={16} weight="bold" aria-hidden="true" />
          </button>
        </div>
      )}
      {sel && (
        // 40 px'in tamamı tıklanır; ⇧ aralığı ızgarada.
        <label
          className={
            sel.edge ? 'dt-cell dt-cell-select is-pinned-start is-pin-edge' : 'dt-cell dt-cell-select is-pinned-start'
          }
          style={{ left: sel.left }}
          role="cell"
        >
          <input
            type="checkbox"
            className="dt-checkbox dt-select-box"
            checked={sel.selected}
            aria-label={env.i18n.t('row.selectAria', { id: extras.label })}
            onChange={(e) => sel.onChange(e.target.checked, (e.nativeEvent as globalThis.MouseEvent).shiftKey === true)}
          />
        </label>
      )}
      {withFill(columns, (col) => (
        <Cell
          key={col.id}
          col={col}
          row={row}
          env={env}
          secondaryVisible={secondaryVisible}
          expand={col.def.primary ? expand : undefined}
          lead={!menu && col.id === columns[0]?.id ? errorIcon : undefined}
        />
      ))}
      {menu && (
        <div
          className={
            menu.edge ? 'dt-cell dt-cell-menu is-pinned-end is-pin-edge' : 'dt-cell dt-cell-menu is-pinned-end'
          }
          style={{ right: 0 }}
          role="cell"
        >
          {errorIcon}
          {inlineActionsOf(menu.actions, row).map((a) => (
            <InlineAction key={a.id} action={a} row={row} uid={extras.uid} />
          ))}
          <RowMenu
            row={row}
            label={extras.label}
            href={menu.href}
            actions={menu.actions}
            reserve={menu.reserve}
            onOpen={menu.onOpen}
          />
        </div>
      )}
    </div>
  )
}
