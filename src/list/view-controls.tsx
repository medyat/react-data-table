// Görünümler (04 §7): menü, Save as new view / Rename dialog'u, silme onayı. Görünüm uygulanınca ya da kaydedilince
// açık çip taslağı kalkar (`onLeave`).
import { useState } from 'react'
import { nameOf } from '../core/columns/column-name'
import type { I18n } from '../core/i18n'
import { ConfirmDialog } from '../core/ui/confirm-dialog'
import { nameError } from '../core/views/model'
import { ViewDialog, type ViewSummary } from '../core/views/view-dialog'
import { ViewMenu } from '../core/views/view-menu'
import type { View, ViewState } from '../types/views'
import type { DataTableInstance } from './use-data-table'

interface Dialog {
  key: number
  mode: 'create' | 'rename'
  name: string
  state: ViewState
  summary: ViewSummary | null
  view?: View
  /** Mevcut düzenleme yeni görünüme taşınır (Save as new / New view); Duplicate'te aktif görünümün taslağı kalır. */
  fromCurrent: boolean
}

export function useViewControls<Row extends object>({
  table,
  i18n,
  onLeave,
}: {
  table: DataTableInstance<Row>
  i18n: I18n
  onLeave: () => void
}) {
  const vw = table.views
  const [menuOpen, setMenuOpen] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [toDelete, setToDelete] = useState<View | null>(null)
  const headerOf = (id: string) => nameOf(table.columns.find((c) => c.id === id)) ?? id
  const current = (): ViewState => ({
    filters: table.request.filters,
    sort: table.request.sort,
    columns: table.layout.state(),
  })
  const summary = (s: ViewState): ViewSummary => {
    const lead = s.sort[0]
    const more = s.sort.length > 1 ? ` +${s.sort.length - 1}` : ''
    const pinned = [...s.columns.pinned.left, ...s.columns.pinned.right].map(headerOf).join(', ')
    return {
      filters: s.filters.map((f) => headerOf(f.column)).join(' · ') || i18n.t('common.empty'),
      sort: lead ? `${headerOf(lead.column)} ${lead.dir === 'asc' ? '↑' : '↓'}${more}` : i18n.t('common.empty'),
      columns: [
        i18n.t('views.columnsSummary', { shown: s.columns.visible.length, total: table.columns.length }),
        ...(pinned ? [i18n.t('views.pinnedSummary', { name: pinned })] : []),
      ].join(' · '),
    }
  }
  /** Save as new view / Save as my view / New view: mevcut durum, ad boş. Duplicate: kaynağın kayıtlı durumu, "{ad} copy". */
  const openSaveAs = (view?: View) => {
    const state = view ? table.resolveView(view) : current()
    setDialog({
      key: (dialog?.key ?? 0) + 1,
      mode: 'create',
      name: view ? i18n.t('views.copyName', { name: view.name }) : '',
      state,
      summary: summary(state),
      view,
      fromCurrent: !view,
    })
  }
  const openRename = (view: View) =>
    setDialog({
      key: (dialog?.key ?? 0) + 1,
      mode: 'rename',
      name: view.name,
      state: current(),
      summary: null,
      view,
      fromCurrent: false,
    })
  return { vw, menuOpen, setMenuOpen, dialog, setDialog, toDelete, setToDelete, openSaveAs, openRename, onLeave }
}

type Controls = ReturnType<typeof useViewControls>

export function ListViewMenu({ c, defaultId, sheet }: { c: Controls; defaultId: string | null; sheet: boolean }) {
  const { vw } = c
  return (
    <ViewMenu
      sections={vw.sections}
      active={vw.active}
      edited={vw.edited}
      hasDraft={vw.hasDraft}
      defaultId={defaultId}
      canSave={vw.canSave}
      canWrite={vw.writable(vw.active)}
      open={c.menuOpen}
      onOpenChange={c.setMenuOpen}
      onSelect={(id) => {
        c.onLeave()
        vw.select(id)
      }}
      onSaveChanges={() => void vw.saveChanges()}
      onSaveAs={() => c.openSaveAs()}
      onDiscard={() => {
        c.onLeave()
        vw.discard()
      }}
      onRename={c.openRename}
      onDuplicate={c.openSaveAs}
      onSetDefault={vw.setDefault}
      onDelete={c.setToDelete}
      sheet={sheet}
    />
  )
}

export function ViewDialogs({ c, i18n, locale }: { c: Controls; i18n: I18n; locale: string }) {
  const { vw, dialog } = c
  return (
    <>
      {dialog && (
        <ViewDialog
          key={dialog.key}
          open
          onOpenChange={(o) => !o && c.setDialog(null)}
          mode={dialog.mode}
          name={dialog.name}
          summary={dialog.summary}
          validate={(name) => nameError(name, vw.all, locale, dialog.mode === 'rename' ? dialog.view?.id : undefined)}
          onSave={({ name, makeDefault }) => {
            if (dialog.mode === 'rename' && dialog.view) void vw.rename(dialog.view.id, name)
            else {
              c.onLeave()
              void vw.create({ name, state: dialog.state, makeDefault, fromCurrent: dialog.fromCurrent })
            }
          }}
        />
      )}
      <ConfirmDialog
        open={!!c.toDelete}
        onOpenChange={(o) => !o && c.setToDelete(null)}
        title={i18n.t('views.delete.title', { name: c.toDelete?.name ?? '' })}
        body={i18n.t('views.delete.body')}
        confirmLabel={i18n.t('views.delete')}
        danger
        onConfirm={() => c.toDelete && void vw.remove(c.toDelete.id)}
      />
    </>
  )
}
