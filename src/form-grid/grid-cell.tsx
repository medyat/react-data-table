// FormGrid'in hücresi ve satır no işareti: hücre yalnız kendi bayrağını dinler (form-grid.md §5).
import { LockSimpleIcon, PencilSimpleIcon, PlusIcon } from '@phosphor-icons/react'
import { useSyncExternalStore, type CSSProperties, type PointerEvent } from 'react'
import type { CellAction, ColumnDef } from '../types/columns'
import { isEmptyValue } from '../core/cells/format'
import { CellActions } from '../core/cells/cell-actions'
import { cellFillStyle, renderCellContent, type RenderEnv } from '../core/cells/render-cell'
import { alignOf, isNumericType } from '../core/cells/specs'
import type { LayoutColumn } from '../core/columns/use-column-layout'
import { pinClasses, pinStyle } from '../core/grid/pin'
import { actionsClasses, actionsStyle } from '../core/grid/row'
import type { I18n } from '../core/i18n'
import { CellEditor } from '../core/sheet/cell-editor'
import { CELL, type CellPos, type SheetStore } from '../core/sheet/store'
import type { Issue } from '../core/sheet/validate'

export function GridCell<Row extends object>({
  store,
  col,
  index,
  colIndex,
  row,
  env,
  issue,
  found,
  onPicked,
  onWindow,
  showing,
  mark,
  onFillStart,
}: {
  onFillStart: (e: PointerEvent) => void
  /** DataSheet'in hücre işareti (`is-changed`, `is-new`). */
  mark?: string
  /** Gösterim (R41): hücreler kilitli görünmez, hepsi okunur. */
  showing: boolean
  store: SheetStore<Row>
  col: LayoutColumn<Row>
  index: number
  colIndex: number
  row: Row | undefined
  env: RenderEnv
  issue: Issue | undefined
  /** ⌘F eşleşmesi. */
  found: boolean
  /** Listeden / takvimden seçim onaylandı: odak portaldaydı, aktif hücreye döner. */
  onPicked: () => void
  /** Pencere sütununun kalemi. */
  onWindow: (pos: CellPos) => void
}) {
  // Hücre yalnız kendi bayrağını dinler (§5): ok tuşunda yalnız iki hücre yeniden çizilir.
  const state = useSyncExternalStore(store.subscribe, () => store.cellState(index, colIndex))
  const def = col.def
  const value = row ? (def.accessor ? def.accessor(row) : store.read(index, def)) : null
  const editable = store.canEdit(index, colIndex, row, showing)
  const lockedTip =
    !editable && row && def.lockedHint
      ? typeof def.lockedHint === 'function'
        ? (def.lockedHint(row, { isNew: store.isNew(index) }) ?? undefined)
        : def.lockedHint
      : undefined
  const cls = [
    'dt-cell',
    `is-${alignOf(def)}`,
    isNumericType(def.type) && 'is-numeric',
    !editable && !showing && 'is-readonly',
    state & CELL.active && 'is-active',
    state & CELL.editing && 'is-editing',
    state & CELL.selected && 'is-selected',
    state & CELL.top && 'is-edge-t',
    state & CELL.bottom && 'is-edge-b',
    state & CELL.left && 'is-edge-l',
    state & CELL.right && 'is-edge-r',
    state & CELL.handle && 'has-handle',
    state & CELL.fill && 'is-fill',
    issue && `is-${issue.level}`,
    found && 'is-found',
    mark,
    // Tarih editörünün açıklaması ilk satırda alta açılır (hata balonu kökte, `CellTip`).
    state & CELL.editing && index === 0 && 'is-tip-below',
    ...pinClasses(col),
  ]
  const tipId = issue ? `dt-fg-tip-${store.rowId(index)}-${colIndex}` : undefined
  const style: CSSProperties = { ...pinStyle(col), ...(row ? cellFillStyle(def, value) : undefined) }
  const edit = state & CELL.editing ? store.editing() : null
  // Düğme yoksa yer de yok: düzenlerken (editör hücrenin tamamını alır) ve boş satırda.
  if (row && !edit) {
    Object.assign(style, actionsStyle(def))
    cls.push(...actionsClasses(def))
  }
  // Pencere türünde kalem paketindir (§7), uygulamanın aksiyonlarından önce.
  const actions: Array<CellAction<Row>> =
    def.editor?.window && editable
      ? [
          {
            id: 'window',
            label: env.i18n.t('sheet.edit'),
            icon: PencilSimpleIcon,
            run: () => onWindow({ row: index, col: colIndex }),
          },
          ...(def.actions ?? []),
        ]
      : (def.actions ?? [])
  return (
    <div
      className={cls.filter(Boolean).join(' ')}
      style={style}
      role="gridcell"
      aria-selected={state & (CELL.selected | CELL.active) ? true : undefined}
      aria-readonly={editable ? undefined : true}
      data-dt-tip={lockedTip || undefined}
      aria-required={row && typeof def.required === 'function' && def.required(row) ? true : undefined}
      aria-invalid={issue?.level === 'error' ? true : undefined}
      aria-describedby={tipId}
      tabIndex={state & (CELL.active | CELL.entry) ? 0 : -1}
      data-row={index}
      data-col={colIndex}
    >
      {edit ? (
        <CellEditor
          def={def}
          row={row}
          rows={store.rows()}
          labels={env.labels}
          text={edit.text}
          value={edit.draft}
          onDraft={(v, text) => store.setDraft(v, text)}
          onPick={(v) => {
            store.setDraft(v)
            store.commit()
            onPicked()
          }}
          onCreated={(v, _option, unmatched) =>
            unmatched === undefined ? store.set({ row: index, col: colIndex }, v) : store.relink(colIndex, unmatched, v)
          }
        />
      ) : (
        <span className="dt-cell-content">
          {row ? (
            content(def, row, value, env, editable || showing)
          ) : (
            // Boş satıra yazınca satır doğar (form-grid.md §5); yazılamayan hücre bir şey vaat etmez.
            editable && <span className="dt-cell-placeholder">{env.i18n.t('sheet.newRow')}</span>
          )}
        </span>
      )}
      {row && !edit && actions.length ? (
        <CellActions actions={actions} row={row} setValue={(v) => store.set({ row: index, col: colIndex }, v)} />
      ) : null}
      {state & CELL.handle ? <span className="dt-fill-handle" aria-hidden onPointerDown={onFillStart} /> : null}
      {issue && (
        // Ekran okuyucu için; görünen balon kökte (`CellTip`).
        <span id={tipId} className="dt-sr-only">
          {issue.message}
        </span>
      )}
    </div>
  )
}

/** DataSheet satır işareti (Vue 07 §3): değişti accent kare, yeni accent +. */
export function GutterMark({ mark, i18n }: { mark: 'changed' | 'new' | undefined; i18n: I18n }) {
  if (mark === 'new')
    return (
      <PlusIcon size={13} weight="bold" className="dt-mark is-new" role="img" aria-label={i18n.t('sheet.addedRow')} />
    )
  if (mark === 'changed') return <span className="dt-mark is-changed" role="img" aria-label={i18n.t('sheet.changed')} />
  return null
}

/**
 * Boş hücrede `placeholder` soluk yazılır; değer değildir (form-grid.md §3.2). R65: placeholder yoksa ve sütun bu satırda
 * kilitliyse (`editable` fonksiyonu false) kilit ve "Düzenlenmez": aynı sütun başka satırda yazılır, boşluk "henüz
 * doldurulmadı" sanılmasın. Hiç yazılmayan sütun (`editable: false`) gösterimdir, boşu her zamanki gibi çizilir.
 */
function content<Row extends object>(
  def: ColumnDef<Row>,
  row: Row,
  value: unknown,
  env: RenderEnv,
  editable: boolean,
) {
  if (!isEmptyValue(value)) return renderCellContent(def, row, value, env)
  const hint = def.placeholder?.(row)
  if (hint) return <span className="dt-cell-placeholder">{hint}</span>
  if (!editable && typeof def.editable === 'function')
    return (
      <span className="dt-cell-placeholder dt-cell-locked">
        <LockSimpleIcon size={12} aria-hidden />
        {env.i18n.t('sheet.locked')}
      </span>
    )
  return renderCellContent(def, row, value, env)
}
