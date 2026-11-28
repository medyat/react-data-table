// Faz 2 · araç çubuğu (05 §3, §5, §9): yuvalar, daralma, Display (yoğunluk, dikey çizgiler, Reset), Columns dialog'u
// (taslak, Save / Cancel, konumsal sabitleme, bul), ⋯ menüsü (Export, Refresh, Print, Auto-refresh).
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { DataTableProvider } from '../src/core/provider'
import { DataTable } from '../src/list/data-table'
import { useDataTable } from '../src/list/use-data-table'
import type { ColumnDef, DataTableResult, Density, PreferencesAdapter } from '../src/types'
import { flush, mockCardWidth, mockLayout } from './helpers/dom'

interface Item {
  id: number
  code: string
  name: string
  qty: number
  site: string
}

const columns: Array<ColumnDef<Item>> = [
  { id: 'code', header: 'Code', type: 'id', primary: true },
  { id: 'name', header: 'Name', type: 'string', description: 'Product name' },
  { id: 'qty', header: 'Qty', type: 'int' },
  { id: 'site', header: 'Site', type: 'string', hidden: true },
]
const rows: Item[] = [{ id: 1, code: 'A-1', name: 'Pump', qty: 3, site: 'Gebze' }]

// jsdom'da Blob URL yok; dışa aktarılan dosyalar burada toplanır (vitest her dosyaya ayrı ortam açar).
const blobs: Blob[] = []
URL.createObjectURL = (b: Blob) => (blobs.push(b), 'blob:x')
URL.revokeObjectURL = () => {}

beforeAll(mockLayout)
afterEach(() => {
  blobs.length = 0
  cleanup()
  mockCardWidth(1200)
  vi.useRealTimers()
})

function Table(props: Partial<Parameters<typeof DataTable<Item>>[0]> & { server?: boolean; density?: Density }) {
  const { server, density, ...rest } = props
  const table = useDataTable({ id: 'items', columns, rows: server ? undefined : rows, density })
  return <DataTable table={table} {...rest} />
}

const mount = async (ui: React.ReactElement) => {
  const view = render(ui)
  await flush()
  return view
}
const heads = () => [...document.querySelectorAll<HTMLElement>('.dt-head-cell[data-col]')].map((c) => c.dataset.col)
const openDisplay = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Display' }))
  await flush()
}
const openColumns = async () => {
  if (!screen.queryByRole('button', { name: /^Columns/ })) await openDisplay()
  fireEvent.click(screen.getByRole('button', { name: /^Columns/ }))
  // Dialog tembel yüklenir.
  await screen.findByRole('dialog')
  await flush()
  return screen.getByRole('dialog')
}
const switchOf = (dialog: HTMLElement, header: string) => within(dialog).getByRole('switch', { name: header })

describe('yuvalar ve daralma', () => {
  it('auto: Display var; ⋯ yalnızca Export, yenileme ya da Print varsa; toolbarEnd sonda; false: araç çubuğu yok', async () => {
    const view = await mount(<Table exportable={false} toolbarEnd={<button type="button">New item</button>} />)
    expect(screen.getByRole('button', { name: 'Display' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'More actions' })).toBeNull()
    expect(document.querySelector('.dt-toolbar-end')!.textContent).toBe('New item')
    view.rerender(<Table exportable={false} onPrint={() => {}} />)
    expect(screen.getByRole('button', { name: 'More actions' })).toBeTruthy()
    // Export varsayılan açık (D46).
    view.rerender(<Table />)
    expect(screen.getByRole('button', { name: 'More actions' })).toBeTruthy()
    view.rerender(<Table toolbar={false} />)
    expect(document.querySelector('.dt-toolbar')).toBeNull()
  })
  it('minimal: ⋯ yalnız menüye düşen eylemleri tutar; Export, yenileme, Print girmez', async () => {
    const view = await mount(<Table toolbar="minimal" onPrint={() => {}} />)
    expect(screen.queryByRole('button', { name: 'More actions' })).toBeNull()
    view.rerender(
      <Table
        toolbar="minimal"
        onPrint={() => {}}
        actions={[{ id: 'tag', label: 'Print labels', menu: true, run: () => {} }]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    await flush()
    expect([...document.querySelectorAll('.dt-more-menu [role="menuitem"]')].map((i) => i.textContent)).toEqual([
      'Print labels',
    ])
  })
  it('640–1023 px kartta Display yalnızca ikon, ipucu adı taşır', async () => {
    mockCardWidth(800)
    await mount(<Table />)
    const display = screen.getByRole('button', { name: 'Display' })
    expect(document.querySelector('.dt-toolbar')!.classList).toContain('is-narrow')
    expect(display.classList).toContain('dt-btn-icon')
    expect(display.dataset.dtTip).toBe('Display')
  })
  it('640–1023 px kartta Filter etiketli kalır (Vue: yalnızca telefonda ikon); ad görünen metinle aynı', async () => {
    mockCardWidth(800)
    await mount(<Table />)
    const filter = document.querySelector<HTMLElement>('.dt-toolbar .dt-filter-trigger')!
    expect(filter.classList).not.toContain('dt-btn-icon')
    expect(filter.textContent).toBe('Filter')
    expect(screen.getByRole('combobox', { name: 'Filter' })).toBe(filter)
  })
})

describe('Display', () => {
  it('uygulama yoğunluğu sabitlediyse Density seçicisi yok (seçim etkisiz kalırdı)', async () => {
    await mount(<Table density="compact" />)
    await openDisplay()
    expect(screen.queryByRole('button', { name: 'Compact' })).toBeNull()
    expect(screen.queryByText('Density')).toBeNull()
    expect(screen.getByRole('switch', { name: 'Vertical grid lines' })).toBeTruthy()
    expect(document.querySelector('.dt')!.getAttribute('data-density')).toBe('compact')
  })
  it('yoğunluk ve dikey çizgiler tercihe yazılır; Reset ikisini ve sütun düzenini geri alır', async () => {
    const set = vi.fn()
    const preferences: PreferencesAdapter = { get: () => ({}), set }
    await mount(
      <DataTableProvider preferences={preferences}>
        <Table />
      </DataTableProvider>,
    )
    await openDisplay()
    fireEvent.click(screen.getByRole('button', { name: 'Compact' }))
    await flush()
    expect(document.querySelector('.dt')!.getAttribute('data-density')).toBe('compact')
    expect(set).toHaveBeenCalledWith('items', { density: 'compact' })
    fireEvent.click(screen.getByRole('switch'))
    await flush()
    expect(document.querySelector('.dt-grid')!.classList).toContain('has-vlines')
    expect(screen.getByText('Saved for you only')).toBeTruthy()
    // Düzeni değiştir, sonra Reset.
    const columnsDialog = await openColumns()
    fireEvent.click(switchOf(columnsDialog, 'Qty'))
    fireEvent.click(within(columnsDialog).getByRole('button', { name: 'Save' }))
    await flush()
    expect(heads()).not.toContain('qty')
    await openDisplay()
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    await flush()
    expect(document.querySelector('.dt')!.getAttribute('data-density')).toBe('standard')
    expect(document.querySelector('.dt-grid')!.classList).not.toContain('has-vlines')
    expect(heads()).toEqual(['code', 'name', 'qty'])
  })
  it('tercih deposu yoksa "Saved for you only" yazmaz', async () => {
    await mount(<Table />)
    await openDisplay()
    expect(screen.queryByText('Saved for you only')).toBeNull()
  })
})

describe('Columns dialog', () => {
  it('taslak: Cancel hiçbir şeyi değiştirmez, Save tek seferde uygular; birincil kilitli', async () => {
    await mount(<Table />)
    let dialog = await openColumns()
    expect(within(dialog).getByText('3 of 4 shown')).toBeTruthy()
    expect(within(dialog).queryByRole('switch', { name: 'Code' })).toBeNull()
    expect(within(dialog).getByLabelText('Always shown')).toBeTruthy()
    fireEvent.click(switchOf(dialog, 'Site'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await flush()
    expect(heads()).toEqual(['code', 'name', 'qty'])
    dialog = await openColumns()
    expect(switchOf(dialog, 'Site').getAttribute('data-state')).toBe('unchecked')
    fireEvent.click(switchOf(dialog, 'Site'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await flush()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(heads()).toEqual(['code', 'name', 'qty', 'site'])
  })
  it("sütun menüsünün sonunda Column settings dialog'u açar; kapanınca odak ⋯'ya döner", async () => {
    await mount(<Table />)
    const more = screen.getByRole('button', { name: 'Name column options' })
    fireEvent.click(more)
    await flush()
    const items = screen.getAllByRole('menuitem')
    expect(items.at(-1)!.textContent).toBe('Column settings')
    fireEvent.click(items.at(-1)!)
    const dialog = await screen.findByRole('dialog')
    await flush()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await flush()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(more)
  })
  it('konumsal sabitleme: "Last column" son görünür sütunu sağa sabitler, listede raptiye', async () => {
    await mount(<Table />)
    const dialog = await openColumns()
    fireEvent.click(within(dialog).getAllByRole('radio', { name: 'Last column' })[0]!)
    await flush()
    const qtyRow = dialog.querySelector('.dt-col-row[data-col="qty"]')!
    expect(qtyRow.querySelector('[aria-label="Pinned"]')).not.toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await flush()
    expect(document.querySelector('.dt-head-cell[data-col="qty"]')!.classList).toContain('is-pinned-end')
  })
  it('Show all / Hide all; bul süzer ve sürüklemeyi kapatır', async () => {
    await mount(<Table />)
    const dialog = await openColumns()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show all' }))
    expect(within(dialog).getByText('4 of 4 shown')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hide all' }))
    // Birincil gizlenemez.
    expect(within(dialog).getByText('1 of 4 shown')).toBeTruthy()
    fireEvent.change(within(dialog).getByRole('searchbox', { name: 'Find a column' }), { target: { value: 'na' } })
    const listed = [...dialog.querySelectorAll<HTMLElement>('.dt-col-row[data-col]')].map((r) => r.dataset.col)
    expect(listed).toEqual(['name'])
    expect(within(dialog).getByRole('button', { name: 'Reorder Name' })).toHaveProperty('disabled', true)
  })
  it('klavyeyle sıralama: Space al, ↓, Space bırak; dialog ok tuşunu yutmaz', async () => {
    await mount(<Table />)
    const dialog = await openColumns()
    // dnd-kit klavye hedefini konumdan seçer: satırları 40 px aralıkla alt alta diz.
    const rect = Element.prototype.getBoundingClientRect
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const row = this.closest('.dt-col-row')
      if (!row) return rect.call(this)
      const top = [...row.parentElement!.children].indexOf(row) * 40
      return { x: 0, y: top, top, left: 0, right: 400, bottom: top + 40, width: 400, height: 40, toJSON: () => ({}) }
    })
    onTestFinished(() => {
      vi.restoreAllMocks()
    })
    const handle = within(dialog).getByRole('button', { name: 'Reorder Name' })
    handle.focus()
    const key = async (code: string, key = code) => {
      fireEvent.keyDown(handle, { code, key })
      await flush()
    }
    await key('Space', ' ')
    await key('ArrowDown')
    await key('Space', ' ')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await flush()
    expect(heads()).toEqual(['code', 'qty', 'name'])
  })
})

describe('⋯ menüsü', () => {
  const ok: DataTableResult<Item> = { status: 'success', data: { rows, hasMore: false }, dataUpdatedAt: 1 }
  const openMore = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    await flush()
  }
  it('Refresh refetch eder; Print sayfasız sorgu ve görünür sütunlarla', async () => {
    const refetch = vi.fn()
    const onPrint = vi.fn()
    await mount(<Table server result={{ ...ok, refetch }} onPrint={onPrint} />)
    await openMore()
    fireEvent.click(screen.getByRole('menuitem', { name: /Refresh/ }))
    expect(refetch).toHaveBeenCalledTimes(1)
    await openMore()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Print' }))
    expect(onPrint.mock.calls[0]![0]).toEqual({
      query: { search: '', filters: [], sort: [], fields: ['id', 'code', 'name', 'qty'] },
      visibleColumns: ['code', 'name', 'qty'],
    })
  })
  /** Export'un adı sabit; kaç satırın gideceği açıklamasındadır. */
  const openExport = async (description: string) => {
    await openMore()
    const item = screen.getByRole('menuitem', { name: 'Export' })
    expect(document.getElementById(item.getAttribute('aria-describedby')!)!.textContent).toBe(description)
    fireEvent.click(item)
    await flush()
  }
  it('Export: seçim varsa seçili satırlar; onExport verilince paket dosya yazmaz', async () => {
    const onExport = vi.fn()
    await mount(<Table selectable onExport={onExport} />)
    fireEvent.click(document.querySelector('.dt-row[data-index="0"] .dt-select-box')!)
    await flush()
    await openExport('1 selected row will be exported')
    fireEvent.click(screen.getByRole('menuitem', { name: 'Excel (.xlsx)' }))
    await flush()
    expect(onExport).toHaveBeenCalledWith({
      format: 'xlsx',
      query: { search: '', filters: [], sort: [], fields: ['id', 'code', 'name', 'qty'] },
      selection: [rows[0]],
      rows: [rows[0]],
      visibleColumns: ['code', 'name', 'qty'],
    })
    expect(blobs).toHaveLength(0)
  })
  it('Export › CSV: sayfadaki satırlar, görünen sütunlar, BOM; dosya adı varlık adından', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    onTestFinished(() => click.mockRestore())
    await mount(<Table />)
    await openExport('1 row will be exported')
    fireEvent.click(screen.getByRole('menuitem', { name: 'CSV' }))
    await flush()
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('items.csv')
    const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await blobs[0]!.arrayBuffer())
    expect(text).toBe('\uFEFFCode,Name,Qty\r\nA-1,Pump,3')
  })
  it('Export › CSV: ajax sütunu seçeneğin kodunu yazar; ekranda görünmeyen satırların adları yazmadan önce sorulur', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    onTestFinished(() => click.mockRestore())
    type O = { id: number; code: string; owner: string }
    const owners: O[] = Array.from({ length: 200 }, (_, i) => ({ id: i, code: `A-${i}`, owner: `u-${i}` }))
    const resolve = vi.fn(async (ids: Array<string | number>) =>
      ids.map((id) => ({ value: id, label: `AD ${id}`, code: `K-${id}` })),
    )
    const cols: Array<ColumnDef<O>> = [
      { id: 'code', header: 'Code', type: 'id', primary: true },
      {
        id: 'owner',
        header: 'Owner',
        type: 'ajax',
        remote: { search: async () => ({ items: [], hasMore: false }), resolve },
      },
    ]
    function Owners() {
      const table = useDataTable({ id: 'owners', columns: cols, rows: owners, pageSize: 200 })
      return <DataTable table={table} />
    }
    await mount(<Owners />)
    await flush()
    // Ekran adı gösterir; görünen satırlar bir kez sorulur, dışa aktarma aynı önbellekten okur.
    expect(document.querySelector('.dt-row [data-col="owner"]')!.textContent).toContain('AD u-0')
    expect(document.querySelectorAll('.dt-row').length).toBeLessThan(200)
    await openExport('200 rows will be exported')
    fireEvent.click(screen.getByRole('menuitem', { name: 'CSV' }))
    await flush()
    const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await blobs[0]!.arrayBuffer())
    expect(text.split('\r\n')).toEqual(['\uFEFFCode,Owner', ...owners.map((o) => `${o.code},K-${o.owner}`)])
    const asked = resolve.mock.calls.flatMap(([ids]) => ids)
    expect(new Set(asked).size).toBe(asked.length)
  })
  it('Auto-refresh: açıkken footer "Live", her aralıkta refetch', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const refetch = vi.fn()
    await mount(<Table server result={{ ...ok, refetch }} autoRefresh={30} />)
    await openMore()
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /Auto-refresh/ }))
    await flush()
    expect(document.querySelector('.dt-footer-live')!.textContent).toBe('Live')
    act(() => vi.advanceTimersByTime(30_000))
    expect(refetch).toHaveBeenCalledTimes(1)
  })
})

describe('notice (R16)', () => {
  const follows = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  it('araç çubuğu ile sütun başlıkları arasında çizilir; verilmezse alan yok', async () => {
    const view = await mount(<Table notice={<p>Only archived rows</p>} />)
    const notice = document.querySelector('.dt-list-notice')!
    expect(notice.textContent).toBe('Only archived rows')
    expect(follows(document.querySelector('.dt-toolbar')!, notice)).toBe(true)
    expect(follows(notice, document.querySelector('.dt-head-cell')!)).toBe(true)

    view.rerender(<Table />)
    expect(document.querySelector('.dt-list-notice')).toBeNull()
  })

  it('araç çubuğu kapalıyken de çizilir', async () => {
    await mount(<Table toolbar={false} notice={<p>Only archived rows</p>} />)
    expect(document.querySelector('.dt-list-notice')?.textContent).toBe('Only archived rows')
  })
})
