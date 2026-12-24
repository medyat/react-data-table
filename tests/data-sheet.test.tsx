// DataSheet DS1 (docs/data-sheet.md): anahtar kilidi, değişiklik işaretleri, gönderilen yük (görünen sütunlar),
// satır sonuçları, hatalı satır onayı, anahtar tekrarı, görünümün listeye yerleşmesi ve tabanın yenilenmesi.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { DataTableProvider } from '../src/core/provider'
import { DataSheet } from '../src/data-sheet/data-sheet'
import { mergeView, useDataSheet, type DataSheetInstance } from '../src/data-sheet/use-data-sheet'
import type { ColumnDef, SheetChanges } from '../src/types'
import { flush, mockLayout } from './helpers/dom'

interface Product {
  id: string
  code: string | null
  title: string | null
  price: string | null
  note: string | null
}
const columns: Array<ColumnDef<Product>> = [
  { id: 'code', header: 'Kod', type: 'string', placeholder: () => 'Sonraki numara' },
  { id: 'title', header: 'Ad', type: 'string', required: true },
  {
    id: 'price',
    header: 'Fiyat',
    type: 'decimal',
    validate: (v) => (v !== null && Number(v) < 0 ? 'Eksi olamaz' : null),
  },
  { id: 'note', header: 'Not', type: 'string', hidden: true },
]
const loaded: Product[] = [
  { id: 'a', code: 'A-1', title: 'Pompa', price: '10.00', note: 'x' },
  { id: 'b', code: 'B-1', title: 'Vana', price: '20.00', note: null },
]

let sheet: DataSheetInstance<Product>
// Kanca örneği teste efektle verilir: render sırasında dışarı yazmak kural dışı.
const expose = (s: DataSheetInstance<Product>) => {
  sheet = s
}
function Harness({
  rows,
  onSave,
  autoFocus,
  cols = columns,
  maxRows,
  keyColumn = 'code',
}: {
  rows: Product[]
  onSave: (c: SheetChanges<Product>) => Promise<void>
  autoFocus?: boolean
  cols?: Array<ColumnDef<Product>>
  maxRows?: number
  keyColumn?: string | string[]
}) {
  const s = useDataSheet({ rows, columns: cols, keyColumn, getRowId: (r) => r.id, onSave, maxRows })
  useEffect(() => expose(s))
  return (
    <DataTableProvider locale="tr-TR">
      <DataSheet sheet={s} label="Ürünler" autoFocus={autoFocus} />
    </DataTableProvider>
  )
}
async function open(onSave = vi.fn<(c: SheetChanges<Product>) => Promise<void>>(async () => {}), rows = loaded) {
  const view = render(<Harness rows={rows} onSave={onSave} />)
  await flush()
  return { onSave, rerender: (next: Product[]) => view.rerender(<Harness rows={next} onSave={onSave} />) }
}
const cell = (row: number, col: number) =>
  document.querySelector<HTMLElement>(`.dt-data-sheet .dt-cell[data-row="${row}"][data-col="${col}"]`)!
const editor = () => document.querySelector<HTMLInputElement>('.dt-data-sheet .is-editing input')
async function write(row: number, col: number, text: string) {
  fireEvent.pointerDown(cell(row, col), { button: 0 })
  fireEvent.keyDown(cell(row, col), { key: text[0]! })
  fireEvent.change(editor()!, { target: { value: text } })
  fireEvent.keyDown(editor()!, { key: 'Enter' })
  await flush()
}
const save = async () => {
  await act(async () => fireEvent.keyDown(cell(0, 1), { key: 's', metaKey: true, ctrlKey: true }))
  await flush()
}

beforeAll(mockLayout)
afterEach(cleanup)

describe('düzenlenebilirlik', () => {
  it('satıra bağlı kilit aynı satırdaki başka hücre değişince hemen açılır (hücre gri kalmaz)', async () => {
    const cols: Array<ColumnDef<Product>> = [
      columns[0]!,
      columns[1]!,
      { ...columns[2]!, editable: (row) => row.title !== 'Pompa' },
    ]
    render(<Harness rows={loaded} onSave={async () => {}} cols={cols} />)
    await flush()
    expect(cell(0, 2).classList.contains('is-readonly')).toBe(true)
    await write(0, 1, 'Pompa X')
    expect(cell(0, 2).classList.contains('is-readonly')).toBe(false)
  })

  it('e-posta, telefon, adres ve renk hücreleri metin gibi yazılır', async () => {
    const cols: Array<ColumnDef<Product>> = (['email', 'phone', 'url', 'color'] as const).map((type, i) => ({
      id: i === 0 ? 'title' : i === 1 ? 'note' : i === 2 ? 'price' : 'code',
      header: type,
      type,
    }))
    render(<Harness rows={loaded} onSave={async () => {}} cols={cols} />)
    await flush()
    for (const col of [0, 1, 2]) expect(cell(1, col).classList.contains('is-readonly')).toBe(false)
    // Renk anahtar sütununda: yüklenen satırda kilitli, boş satırda yazılır.
    expect(cell(2, 3).classList.contains('is-readonly')).toBe(false)
    await write(1, 0, 'a@b.co')
    expect(cell(1, 0).textContent).toContain('a@b.co')
  })
})

describe('yeni satır', () => {
  const active = () => document.querySelector('.dt-data-sheet .dt-cell[tabindex="0"]') as HTMLElement | null
  for (const [name, rows] of [
    ['boş tabloda', []],
    ['dolu tabloda', loaded],
  ] as const) {
    it(`${name} alttaki boş satıra yazıp Tab: doğan satırın sağdaki hücresine geçer`, async () => {
      // Uygulama ekranı autoFocus ile açar: ilk satır doğunca odağı geri çekmemeli.
      render(<Harness rows={[...rows]} onSave={async () => {}} autoFocus />)
      await flush()
      const row = rows.length
      fireEvent.pointerDown(cell(row, 1), { button: 0 })
      fireEvent.keyDown(cell(row, 1), { key: 'Y' })
      fireEvent.change(editor()!, { target: { value: 'Yunus' } })
      fireEvent.keyDown(editor()!, { key: 'Tab' })
      await flush()
      expect(cell(row, 1).textContent).toContain('Yunus')
      expect(active()?.dataset).toMatchObject({ row: String(row), col: '2' })
    })
  }
})

describe('şifre sütunu', () => {
  it('hücre maskeli; düzenleyicide değer açık, yazılır', async () => {
    const cols: Array<ColumnDef<Product>> = [columns[0]!, { id: 'note', header: 'Şifre', type: 'password' }]
    render(<Harness rows={loaded} onSave={async () => {}} cols={cols} />)
    await flush()
    expect(cell(1, 1).classList.contains('is-readonly')).toBe(false)
    await write(1, 1, 'Gizli123')
    // Uzunluk da sızmaz: maske her değerde aynı.
    expect(cell(1, 1).textContent).toBe('******')
    expect(cell(1, 1).textContent).not.toContain('Gizli123')
  })

  it('generate: hücre aksiyonu güçlü şifre yazar; seçenek yoksa aksiyon da yok', async () => {
    const cols: Array<ColumnDef<Product>> = [
      columns[0]!,
      { id: 'note', header: 'Şifre', type: 'password', generate: true },
      { id: 'title', header: 'Eski şifre', type: 'password' },
    ]
    render(<Harness rows={loaded} onSave={async () => {}} cols={cols} />)
    await flush()
    expect(within(cell(1, 2)).queryByRole('button', { name: 'Güçlü şifre oluştur' })).toBeNull()
    fireEvent.pointerDown(cell(1, 1), { button: 0 })
    fireEvent.click(within(cell(1, 1)).getByRole('button', { name: 'Güçlü şifre oluştur' }))
    await flush()
    const value = String(sheet.internal.state.rows[1]?.note)
    // 16 karakter; büyük, küçük harf, rakam ve işaret her birinden en az biri.
    expect(value).toMatch(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[^A-Za-z\d]).{16}$/)
    expect(cell(1, 1).textContent).toBe('******')
  })
})

describe('autoFocus', () => {
  it('satırlar gelince ilk satırın ilk düzenlenebilir hücresine bir kez odaklanır (kilitli anahtar atlanır)', async () => {
    const onSave = vi.fn(async () => {})
    const view = render(<Harness rows={[]} onSave={onSave} autoFocus />)
    await flush()
    expect(document.activeElement).toBe(document.body)
    view.rerender(<Harness rows={loaded} onSave={onSave} autoFocus />)
    await act(async () => new Promise<void>((r) => requestAnimationFrame(() => r())))
    await flush()
    expect(document.activeElement).toBe(cell(0, 1))
  })
})

describe('focusNewRow', () => {
  it('boş listede alttaki boş satırın anahtardan sonraki ilk hücresine odaklanır', async () => {
    await open(undefined, [])
    await act(async () => sheet.focusNewRow())
    await flush()
    expect(document.activeElement).toBe(cell(0, 1))
  })
})

describe('anahtar sütunu', () => {
  it('yüklenen satırda kilitli, alttaki boş satırda yazılır; boş anahtarda yer tutucu', async () => {
    await open()
    expect(cell(0, 0).getAttribute('aria-readonly')).toBe('true')
    await write(2, 1, 'Conta')
    expect(cell(2, 0).hasAttribute('aria-readonly')).toBe(false)
    expect(cell(2, 0).textContent).toBe('Sonraki numara')
    expect(cell(2, 0).classList.contains('is-new')).toBe(true)
  })
  it('aynı anahtar iki satırda hata; boş anahtarlar sayılmaz', async () => {
    await open()
    await write(2, 1, 'Conta')
    await write(3, 1, 'Filtre')
    expect(cell(2, 0).classList.contains('is-error')).toBe(false)
    await write(2, 0, 'A-1')
    expect(cell(2, 0).classList.contains('is-error')).toBe(true)
    expect(cell(2, 0).getAttribute('aria-invalid')).toBe('true')
  })
  it('bileşik anahtar: her parçası yüklenen satırda kilitli; ikili tekrar eder, boş parça değerdir', async () => {
    // Fiyat satırı gibi: kod ve not (birim) ikilisi; notun boşluğu da bir değer.
    const cols = columns.map((c) => (c.id === 'note' ? { ...c, hidden: false } : c))
    const onSave = vi.fn<(c: SheetChanges<Product>) => Promise<void>>(async () => {})
    render(<Harness rows={loaded} onSave={onSave} cols={cols} keyColumn={['code', 'note']} />)
    await flush()
    expect(cell(0, 0).getAttribute('aria-readonly')).toBe('true')
    expect(cell(0, 3).getAttribute('aria-readonly')).toBe('true')
    // A-1 + boş, A-1 + x'ten başka satırdır.
    await write(2, 1, 'Conta')
    await write(2, 0, 'A-1')
    expect(cell(2, 0).classList.contains('is-error')).toBe(false)
    // B-1 + boş zaten 2. satırda.
    await write(3, 1, 'Filtre')
    await write(3, 0, 'B-1')
    expect(cell(3, 0).classList.contains('is-error')).toBe(true)
    expect(cell(3, 3).classList.contains('is-error')).toBe(true)
    expect(cell(1, 0).classList.contains('is-error')).toBe(true)
  })
})

describe('satır ekle', () => {
  const menuItem = async (row: number, name: string) => {
    fireEvent.pointerDown(cell(row, 1), { button: 0 })
    fireEvent.contextMenu(cell(row, 1))
    await flush()
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: new RegExp(name) }))
    await flush()
  }
  it('menüden alta ve üste boş satır; boş kalan eklenen satır kaydedilmez, yazılan gider', async () => {
    const { onSave } = await open()
    await menuItem(0, 'Alta satır ekle')
    expect(cell(1, 1).textContent).toBe('—')
    expect(cell(2, 1).textContent).toBe('Vana')
    await menuItem(0, 'Üste satır ekle')
    expect(cell(0, 1).textContent).toBe('—')
    expect(cell(1, 1).textContent).toBe('Pompa')
    expect(sheet.summary).toEqual({ rows: 0, cells: 0, newRows: 0 })
    await write(2, 1, 'Conta')
    expect(sheet.summary.newRows).toBe(1)
    await save()
    expect(onSave.mock.calls[0]![0].rows.map((r) => r.values)).toEqual([{ title: 'Conta' }])
  })
})

describe('değişiklik ve gönderilen yük', () => {
  it('değişen hücre işaretlenir; Kaydet görünen sütunları gönderir, gizli sütun gitmez', async () => {
    const { onSave } = await open()
    await write(1, 2, '25')
    expect(cell(1, 2).classList.contains('is-changed')).toBe(true)
    expect(cell(1, 1).classList.contains('is-changed')).toBe(false)
    expect(sheet.summary).toEqual({ rows: 1, cells: 1, newRows: 0 })
    expect(sheet.counts.changed).toBe(1)
    await save()
    expect(onSave).toHaveBeenCalledTimes(1)
    const [row] = onSave.mock.calls[0]![0].rows
    expect(row).toMatchObject({ id: 'b', isNew: false, key: 'B-1' })
    expect(row!.values).toEqual({ code: 'B-1', title: 'Vana', price: '25' })
    expect(row!.row.note).toBeNull()
  })
  it('gizli sütun değiştirilmiş olsa da gitmez; yeni satırda yalnız görünen dolu alanlar', async () => {
    const { onSave } = await open()
    await act(async () =>
      sheet.internal.setState((s) => ({
        ...s,
        rows: s.rows.map((r) => (r.id === 'a' ? { ...r, note: 'y' } : r)),
      })),
    )
    await write(2, 1, 'Conta')
    await save()
    const rows = onSave.mock.calls[0]![0].rows
    expect(rows.find((r) => r.id === 'a')!.values).toEqual({ code: 'A-1', title: 'Pompa', price: '10.00' })
    expect(rows.find((r) => r.isNew)!.values).toEqual({ title: 'Conta' })
  })
  it('geri alınarak eski değerine dönen hücre değişmiş sayılmaz', async () => {
    await open()
    await write(0, 2, '11')
    expect(sheet.isDirty).toBe(true)
    await act(async () => fireEvent.keyDown(cell(1, 2), { key: 'z', metaKey: true, ctrlKey: true }))
    await flush()
    expect(sheet.isDirty).toBe(false)
  })
})

describe('satır sonuçları', () => {
  it('created: sunucunun satırı tabana geçer, yayılmış satırdaki yeni işareti silinir, anahtar kilitlenir', async () => {
    const onSave = vi.fn(async ({ rows }: SheetChanges<Product>) => {
      sheet.applyResult(
        rows.map((c) => ({ id: c.id, status: 'created' as const, row: { ...c.row, id: 's1', code: 'P-9' } })),
      )
    })
    await open(onSave)
    await write(2, 1, 'Conta')
    await save()
    expect(cell(2, 0).textContent).toBe('P-9')
    expect(cell(2, 0).getAttribute('aria-readonly')).toBe('true')
    expect(cell(2, 0).classList.contains('is-new')).toBe(false)
    expect(sheet.isDirty).toBe(false)
    expect(sheet.result).toEqual({ created: 1, updated: 0, failed: 0 })
    expect(sheet.saving).toBeNull()
  })
  // Sunucu anahtarsız satırı kaydın başka alanıyla bulabilir: satır yüklü kaydın kimliğiyle döner. İki satır kalsaydı
  // eskisi "değiştirilmiş" sayılır, sonraki kayıt eski değeri geri yazardı.
  it('yeni satır yüklü kaydın kimliğiyle dönerse onunla birleşir: gönderilen değer işlenir, ötekiler kalır', async () => {
    await open()
    await act(async () => {
      await sheet.importRows([{ code: 'Z-1', title: 'Pompa 2' }])
    })
    await flush()
    const [added] = sheet.getChanges().rows
    await act(async () => sheet.applyResult([{ id: added!.id, status: 'updated', row: { ...added!.row, id: 'a' } }]))
    await flush()
    expect(sheet.counts.all).toBe(2)
    expect(sheet.isDirty).toBe(false)
    expect(sheet.viewRows()[0]).toEqual({ id: 'a', code: 'Z-1', title: 'Pompa 2', price: '10.00', note: 'x' })
    expect(sheet.result).toEqual({ created: 0, updated: 1, failed: 0 })
  })
  it('birleşen yüklü satırın kaydedilmemiş değişikliği kalır, dokunulmayan alanı yeni değeri alır', async () => {
    await open()
    await write(0, 2, '11')
    await act(async () => {
      await sheet.importRows([{ code: 'Z-1', title: 'Pompa 2' }])
    })
    await flush()
    const added = sheet.getChanges().rows.find((r) => r.isNew)!
    await act(async () => sheet.applyResult([{ id: added.id, status: 'updated', row: { ...added.row, id: 'a' } }]))
    await flush()
    const [draft, ...rest] = sheet.getChanges().rows
    expect(rest).toEqual([])
    expect(draft!.values).toMatchObject({ code: 'Z-1', title: 'Pompa 2', price: '11' })
  })
  // Kayıt sürerken ızgara salt okunurdur; sonuç o sırada geldiği için hücre yeni satırı kilitli çizer. Kayıt bitince
  // aynı satır nesnesiyle yeniden çizilen hücre o kilidi önbellekten okumamalı (React Compiler).
  it('updated: kaydedilen satırın hücreleri kayıt bitince yeniden yazılabilir', async () => {
    const onSave = vi.fn(async ({ rows }: SheetChanges<Product>) => {
      sheet.applyResult(rows.map((c) => ({ id: c.id, status: 'updated' as const, row: { ...c.row } })))
    })
    await open(onSave)
    await write(0, 2, '11')
    await save()
    expect(sheet.saving).toBeNull()
    expect(cell(0, 2).hasAttribute('aria-readonly')).toBe(false)
  })
  it('error: alan hatası hücrede, görünüm Hatalılar, şerit; hücre düzenlenince sunucu hatası kalkar', async () => {
    const onSave = vi.fn(async ({ rows }: SheetChanges<Product>) => {
      sheet.applyResult(rows.map((c) => ({ id: c.id, status: 'error' as const, fieldErrors: { title: 'Reddedildi' } })))
    })
    await open(onSave)
    await write(1, 2, '30')
    await save()
    expect(sheet.result).toEqual({ created: 0, updated: 0, failed: 1 })
    expect(sheet.view).toBe('errors')
    expect(sheet.counts.errors).toBe(1)
    expect(document.querySelectorAll('.dt-data-sheet .dt-row:not(.is-blank)')).toHaveLength(1)
    expect(cell(0, 1).classList.contains('is-error')).toBe(true)
    // Satır no kalıcı: görünüm daralınca 2 kalır.
    expect(document.querySelector('.dt-data-sheet .dt-gutter-no')?.textContent).toBe('2')
    await write(0, 1, 'Vana 2')
    expect(cell(0, 1).classList.contains('is-error')).toBe(false)
    expect(sheet.isDirty).toBe(true)
  })
  // Hata sunucudan gelmiş olabilir (eşleşmeyen ilişki, geçici sorun): kullanıcının düzeltecek bir şeyi yoksa da yeniden
  // gönderebilmeli. Sunucu yine reddederse hata satırda kalır.
  it('hatalı satır varken Kaydet önce sorar; Yine de kaydet hatalılar dahil bütün değişenleri gönderir', async () => {
    const { onSave } = await open()
    await write(0, 2, '11')
    await write(1, 2, '-5')
    expect(cell(1, 2).classList.contains('is-error')).toBe(true)
    await save()
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Önce düzelt' })).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Yine de kaydet' }))
    await flush()
    expect(onSave.mock.calls[0]![0].rows.map((r) => r.id)).toEqual(['a', 'b'])
  })
})

describe('uygulamanın araç çubuğu için komutlar', () => {
  it('discard onay sorar, onayda taban döner; sütun gizlenince görünmez ve gönderilmez', async () => {
    const { onSave } = await open()
    await write(0, 2, '11')
    await act(async () => sheet.discard())
    fireEvent.click(await screen.findByRole('button', { name: 'Değişiklikleri at' }))
    await flush()
    expect(sheet.isDirty).toBe(false)
    await act(async () => sheet.openColumns())
    const price = await screen.findByRole('switch', { name: /Fiyat/ })
    expect(screen.getByRole('switch', { name: /Not/ }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(price)
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await flush()
    expect(document.querySelector('.dt-data-sheet .dt-head')?.textContent).not.toContain('Fiyat')
    await write(0, 1, 'Pompa 2')
    await act(async () => sheet.save())
    expect(onSave.mock.calls[0]![0].rows[0]!.values).toEqual({ code: 'A-1', title: 'Pompa 2' })
  })
  it('when: false sütun yoktur (pencerede de, kayıtta da); alwaysVisible sütun listedeki gibi gizlenemez', async () => {
    const onSave = vi.fn<(c: SheetChanges<Product>) => Promise<void>>(async () => {})
    const cols = columns.map((c) =>
      c.id === 'note' ? { ...c, hidden: false, when: false } : c.id === 'price' ? { ...c, alwaysVisible: true } : c,
    ) as Array<ColumnDef<Product>>
    render(<Harness rows={loaded} onSave={onSave} cols={cols} />)
    await flush()
    expect(document.querySelector('.dt-data-sheet .dt-head')?.textContent).not.toContain('Not')
    await act(async () => sheet.openColumns())
    await screen.findByRole('switch', { name: /Fiyat/ })
    expect(screen.queryByRole('switch', { name: /Not/ })).toBeNull()
    expect(screen.getByRole('switch', { name: /Fiyat/ }).hasAttribute('data-disabled')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }))
    await write(0, 1, 'Pompa 2')
    await act(async () => sheet.save())
    expect(Object.keys(onSave.mock.calls[0]![0].rows[0]!.values)).not.toContain('note')
  })
  it('Sütunlar penceresi listedeki gibi son sütunu sona sabitler; anahtar başta kalır', async () => {
    await open()
    const head = () => [...document.querySelectorAll<HTMLElement>('.dt-data-sheet .dt-head .dt-head-cell')]
    const pinnedEnd = () =>
      head()
        .filter((h) => h.matches('.is-pinned-end:not(.dt-cell-menu)'))
        .map((h) => h.textContent)
    expect(pinnedEnd()).toEqual([])
    await act(async () => sheet.openColumns())
    fireEvent.click(await screen.findByText('Son sütun'))
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await flush()
    expect(pinnedEnd()).toEqual(['Fiyat'])
    expect(
      head()
        .find((h) => h.textContent === 'Kod')
        ?.classList.contains('is-pinned-start'),
    ).toBe(true)
    // Klavyeyle gidilen hücre sabit sütunların altında kalmaz: scrollIntoView'ün payı iki yandaki sabit genişlik.
    const grid = document.querySelector<HTMLElement>('.dt-data-sheet .dt-form-grid')!
    expect(grid.style.getPropertyValue('--dt-fg-pin-start')).toMatch(/^\d+px$/)
    expect(parseFloat(grid.style.getPropertyValue('--dt-fg-pin-start'))).toBeGreaterThan(0)
    expect(grid.style.getPropertyValue('--dt-fg-pin-end')).toMatch(/^calc\([1-9]\d*px \+ /)
    // Pencere yeniden açılınca seçim durur.
    await act(async () => sheet.openColumns())
    expect((await screen.findByText('Son sütun')).querySelector('[data-state="checked"]')).toBeTruthy()
  })
  it('undo / redo kancadan; canUndo değişiklikle açılır', async () => {
    await open()
    expect(sheet.canUndo).toBe(false)
    await write(0, 2, '11')
    expect(sheet.canUndo).toBe(true)
    await act(async () => sheet.undo())
    expect(sheet.isDirty).toBe(false)
    expect(sheet.canRedo).toBe(true)
  })
})

describe('dokunmatik', () => {
  it('düzenlemeyi giriş aygıtı kapatır, pencere genişliği değil: dar fareli pencerede düzenlenir, dokunmatikte salt okunur', async () => {
    const media = window.matchMedia
    const width = window.innerWidth
    onTestFinished(() => {
      window.matchMedia = media
      window.innerWidth = width
    })
    let coarse = false
    window.matchMedia = ((q: string) => ({
      matches: coarse && q === '(pointer: coarse)',
      media: q,
    })) as typeof window.matchMedia
    window.innerWidth = 700
    await open()
    expect(sheet.touch).toBe(false)
    expect(sheet.readOnly).toBe(false)
    cleanup()
    coarse = true
    await open()
    expect(sheet.touch).toBe(true)
    expect(sheet.readOnly).toBe(true)
  })
})

describe('içe ve dışa aktarma', () => {
  it('CSV: başlık eşlenir, listedeki güncellenir, yeni satır eklenir; sonuç döner; tek geri al adımı', async () => {
    await open()
    let done: Promise<unknown> = Promise.resolve()
    await act(async () => {
      done = sheet.importFile()
    })
    const csv = 'Kod;Ad;Fiyat\nB-1;Vana X;\nC-1;Conta;5,50\n'
    const input = document.querySelector<HTMLInputElement>('.dt-import-dialog input[type="file"]')!
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File([csv], 'urunler.csv')] } })
    })
    await waitFor(() => expect(screen.getByText(/Listedeki 1 satır güncellenir/)).toBeTruthy())
    expect(screen.getByRole('combobox', { name: 'Fiyat' })).toHaveProperty('value', 'price')
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Tabloya uygula' })))
    await expect(done).resolves.toEqual({ updated: 1, added: 1 })
    await flush()
    expect(cell(1, 1).textContent).toBe('Vana X')
    expect(cell(1, 2).textContent).toContain('20')
    expect(cell(2, 0).textContent).toBe('C-1')
    expect(cell(2, 2).textContent).toContain('5,5')
    expect(sheet.summary).toEqual({ rows: 2, cells: 4, newRows: 1 })
    await act(async () => sheet.undo())
    expect(sheet.isDirty).toBe(false)
  })
  it('önizleme ajax kodunu eşleştirerek sayar: kayıttaki tedarikçinin kodu gelen satır güncellenmiş sayılmaz', async () => {
    const match = vi.fn(async (texts: string[]) =>
      texts.map((t) => (t === 'T-1' ? { value: 'u-1', label: 'Tedarikçi 1' } : null)),
    )
    const cols: Array<ColumnDef<Product>> = [
      ...columns.slice(0, 3),
      {
        id: 'note',
        header: 'Tedarikçi',
        type: 'ajax',
        remote: { search: async () => ({ items: [], hasMore: false }), resolve: async () => [], match },
      },
    ]
    render(<Harness rows={[{ ...loaded[0]!, note: 'u-1' }, loaded[1]!]} onSave={async () => {}} cols={cols} />)
    await flush()
    await act(async () => {
      void sheet.importFile()
    })
    const input = document.querySelector<HTMLInputElement>('.dt-import-dialog input[type="file"]')!
    await act(async () => {
      fireEvent.change(input, {
        target: { files: [new File(['Kod;Ad;Fiyat;Tedarikçi\nA-1;Pompa;10;T-1\n'], 'u.csv')] },
      })
    })
    await waitFor(() =>
      expect(document.querySelector('.dt-import-dialog')?.textContent).toContain('Listedeki 0 satır güncellenir'),
    )
    expect(screen.getByRole('button', { name: 'Tabloya uygula' })).toHaveProperty('disabled', true)
    // Uygula aynı eşleşmeyi kullanır: sunucuya ikinci kez sorulmaz.
    expect(match).toHaveBeenCalledTimes(1)
  })
  // Konum gibi değeri metnin kendisi olan kaynak: yeni kayıt aynı değerle döner, satır nesnesi değişmez. İstemci
  // kuralları satıra göre önbellekte olduğu için "seçenek değil" önbellekten okunmaya devam ediyordu.
  it('değeri metni olan kaynakta yeni kayıt açılınca aynı metinli hücrelerin hatası kalkar', async () => {
    const create = vi.fn(async (text: string) => ({ value: text, label: text }))
    const cols: Array<ColumnDef<Product>> = [
      ...columns.slice(0, 3),
      {
        id: 'note',
        header: 'Konum',
        type: 'ajax',
        remote: {
          search: async () => ({ items: [], hasMore: false }),
          resolve: async () => [],
          match: async (texts) => texts.map(() => null),
          create,
        },
      },
    ]
    render(<Harness rows={loaded} onSave={async () => {}} cols={cols} />)
    await flush()
    fireEvent.pointerDown(cell(0, 3), { button: 0 })
    fireEvent.paste(cell(0, 3), {
      clipboardData: { getData: (t: string) => (t === 'text/plain' ? 'MERKEZ / Z-9\nMERKEZ / Z-9' : '') },
    })
    await waitFor(() => expect(cell(1, 3).getAttribute('aria-invalid')).toBe('true'))
    fireEvent.keyDown(cell(0, 3), { key: 'F2' })
    await flush()
    const item = await waitFor(() => {
      const found = [...document.querySelectorAll('[role=option]')].find((o) => o.textContent?.includes('MERKEZ / Z-9'))
      expect(found).toBeTruthy()
      return found!
    })
    fireEvent.click(item)
    await waitFor(() => expect(create).toHaveBeenCalledWith('MERKEZ / Z-9'))
    await waitFor(() => expect(cell(1, 3).getAttribute('aria-invalid')).toBeNull())
    expect(cell(0, 3).getAttribute('aria-invalid')).toBeNull()
  })
  async function dropCsv(csv: string) {
    await act(async () => {
      void sheet.importFile()
    })
    const input = document.querySelector<HTMLInputElement>('.dt-import-dialog input[type="file"]')!
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File([csv], 'u.csv')] } })
    })
    await waitFor(() => expect(document.querySelector('.dt-import-summary')).toBeTruthy())
  }
  const apply = () => act(async () => fireEvent.click(screen.getByRole('button', { name: 'Tabloya uygula' })))

  it('dosyadaki gizli sütun eşlenir, değer yazılınca açılır ve gönderilir', async () => {
    await open()
    let done!: Promise<unknown>
    await act(async () => {
      done = sheet.importFile()
    })
    const input = document.querySelector<HTMLInputElement>('.dt-import-dialog input[type="file"]')!
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(['Kod;Not;Ad\nB-1;kırılır;Vana X\n'], 'u.csv')] } })
    })
    await waitFor(() => expect(screen.getByText(/Listedeki 1 satır güncellenir/)).toBeTruthy())
    expect(screen.getByRole('combobox', { name: 'Not' })).toHaveProperty('value', 'note')
    await apply()
    await expect(done).resolves.toEqual({ updated: 1, added: 0 })
    await flush()
    expect(sheet.internal.state.hidden.has('note')).toBe(false)
    expect(cell(1, 1).textContent).toBe('Vana X')
    expect(cell(1, 3).textContent).toBe('kırılır')
    expect(sheet.getChanges().rows[0]!.values.note).toBe('kırılır')
    await act(async () => sheet.undo())
    expect(sheet.isDirty).toBe(false)
  })
  it('gizli sütuna yazılacak değer yoksa (boş ya da listedekiyle aynı) sütun kapalı kalır', async () => {
    await open()
    await dropCsv('Kod;Ad;Not\nA-1;Pompa X;x\nB-1;Vana;\n')
    await apply()
    await flush()
    expect(cell(0, 1).textContent).toBe('Pompa X')
    expect(sheet.internal.state.hidden.has('note')).toBe(true)
  })
  it('gizli anahtar: pencere açılır; dosyada yoksa her satır yeni satırdır', async () => {
    const cols: Array<ColumnDef<Product>> = [{ id: 'id', header: 'ID', type: 'string', hidden: true }, ...columns]
    render(<Harness rows={loaded} onSave={async () => {}} cols={cols} keyColumn="id" />)
    await flush()
    await dropCsv('Kod;Ad\nC-1;Conta\n')
    await apply()
    await flush()
    expect(sheet.summary.newRows).toBe(1)
    expect(sheet.internal.state.hidden.has('id')).toBe(true)
    expect(cell(2, 1).textContent).toBe('Conta')
  })
  it('vazgeçilince null döner; .xls reddedilir', async () => {
    await open()
    let done: Promise<unknown> = Promise.resolve()
    await act(async () => {
      done = sheet.importFile()
    })
    const input = document.querySelector<HTMLInputElement>('.dt-import-dialog input[type="file"]')!
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(['x'], 'eski.xls')] } })
    })
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('.xlsx'))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' })))
    await expect(done).resolves.toBeNull()
  })
  it('importRows: kayıtlar dosya gibi eşlenir; değer alan gizli sütun açılır; boş anahtar yeni satır; tek geri al adımı', async () => {
    await open()
    let result: Promise<unknown> = Promise.resolve()
    // Gizli sütun açılınca içe aktarma yeni çizimi bekler: act içinde beklenirse çizim act'in sonuna kalır.
    act(() => {
      result = sheet.importRows([
        { code: 'B-1', title: 'Vana X' },
        { code: 'C-1', title: 'Conta', price: 5.5, note: 'gizli' },
        { code: null, title: 'Kodsuz' },
      ])
    })
    await act(async () => {
      await expect(result).resolves.toEqual({ updated: 1, added: 2 })
    })
    await flush()
    expect(cell(1, 1).textContent).toBe('Vana X')
    expect(cell(2, 0).textContent).toBe('C-1')
    expect(cell(2, 2).textContent).toContain('5,5')
    expect(cell(3, 1).textContent).toBe('Kodsuz')
    // Gizli sütun değişikliğe girmez: değer alan açılır, yoksa yazılan kaydedilmezdi.
    expect(sheet.internal.state.hidden.has('note')).toBe(false)
    expect(sheet.getChanges().rows.find((r) => r.row.code === 'C-1')?.values.note).toBe('gizli')
    expect(sheet.summary.newRows).toBe(2)
    await act(async () => sheet.undo())
    expect(sheet.isDirty).toBe(false)
  })
  it('R50: viewRows ve selectedRows taslakla okunur; writeCells görünen sütuna yazar, tek geri al adımıdır', async () => {
    await open()
    await write(0, 2, '15')
    expect(sheet.viewRows().map((r) => [r.id, Number(r.price)])).toEqual([
      ['a', 15],
      ['b', 20],
    ])
    // Enter imleci alt satıra indirir.
    expect(sheet.selectedRows().map((r) => r.id)).toEqual(['b'])
    fireEvent.pointerDown(cell(0, 1), { button: 0, shiftKey: true })
    await flush()
    expect(sheet.selectedRows().map((r) => r.id)).toEqual(['a', 'b'])
    let written = false
    await act(async () => {
      written = sheet.writeCells([
        { id: 'a', column: 'price', value: '30' },
        { id: 'b', column: 'price', value: '40' },
        // Gizli sütun değişikliğe girmez; listede olmayan satır doğmaz.
        { id: 'b', column: 'note', value: 'gizli' },
        { id: 'z', column: 'price', value: '1' },
      ])
    })
    expect(written).toBe(true)
    expect(sheet.viewRows().map((r) => [r.id, Number(r.price), r.note])).toEqual([
      ['a', 30, 'x'],
      ['b', 40, null],
    ])
    await act(async () => sheet.undo())
    expect(sheet.viewRows().map((r) => Number(r.price))).toEqual([15, 20])
  })
  it('importRows: addNew kapalıyken listede olmayan alınmaz; maxRows aşılırsa yazmadan reddeder', async () => {
    await open()
    await act(async () => {
      await expect(
        sheet.importRows(
          [
            { code: 'Z-9', title: 'Yok' },
            { code: 'A-1', title: 'Pompa 2' },
          ],
          { addNew: false },
        ),
      ).resolves.toEqual({ updated: 1, added: 0 })
    })
    // Kayıtlarda değeri olmayan gizli sütun gizli kalır.
    expect(sheet.internal.state.hidden.has('note')).toBe(true)
    await act(async () => sheet.undo())
    const many = Array.from({ length: 10_000 }, (_, i) => ({ code: `N-${i}`, title: 'x' }))
    await act(async () => {
      await expect(sheet.importRows(many)).rejects.toThrow('maxRows')
    })
    expect(sheet.isDirty).toBe(false)
  })
  it("maxRows: uygulama daraltır, 10.000'i geçemez", async () => {
    const view = render(<Harness rows={loaded} onSave={async () => {}} maxRows={3} />)
    await flush()
    expect(sheet.maxRows).toBe(3)
    await act(async () => {
      await expect(
        sheet.importRows([
          { code: 'C-1', title: 'x' },
          { code: 'D-1', title: 'y' },
        ]),
      ).rejects.toThrow('maxRows')
    })
    view.rerender(<Harness rows={loaded} onSave={async () => {}} maxRows={50_000} />)
    await flush()
    expect(sheet.maxRows).toBe(10_000)
  })
  it('importRows: ajax metinleri tek match çağrısıyla çözülür; bulunamayan hücre sonradan sorulmaz; hata yutulmaz', async () => {
    const match = vi.fn(async (texts: string[]) =>
      texts.map((t) => (t === 'T-1' ? { value: 'u-1', label: 'Tedarikçi 1' } : null)),
    )
    const resolve = vi.fn(async () => [])
    const cols: Array<ColumnDef<Product>> = [
      ...columns.slice(0, 3),
      {
        id: 'note',
        header: 'Tedarikçi',
        type: 'ajax',
        remote: { search: async () => ({ items: [], hasMore: false }), resolve, match },
      },
    ]
    render(<Harness rows={loaded} onSave={async () => {}} cols={cols} />)
    await flush()
    resolve.mockClear()
    const records = Array.from({ length: 150 }, (_, i) => ({
      code: `N-${i}`,
      title: 'x',
      note: i ? `YOK-${i}` : 'T-1',
    }))
    await act(async () => {
      await sheet.importRows(records)
    })
    await flush()
    // Sunucunun sınırına göre parçalamak uygulamanın işi: paket bir kez sorar.
    expect(match).toHaveBeenCalledTimes(1)
    expect(match.mock.calls[0]![0]).toHaveLength(150)
    expect(cell(2, 3).textContent).toBe('Tedarikçi 1')
    expect(cell(3, 3).textContent).toContain('YOK-1')
    expect(resolve).not.toHaveBeenCalled()
    // Eşleşmeyen metin seçim kutusundaki gibi "seçenek değil" hatasıdır: sunucuya gitmeden görünür.
    expect(sheet.counts.errors).toBe(149)
    expect(cell(3, 3).getAttribute('aria-invalid')).toBe('true')
    expect(cell(2, 3).getAttribute('aria-invalid')).toBeNull()

    await act(async () => sheet.reset())
    match.mockRejectedValueOnce(new Error('429'))
    await act(async () => {
      await expect(sheet.importRows([{ code: 'Z-1', title: 'z', note: 'T-9' }])).rejects.toThrow('429')
    })
    expect(sheet.isDirty).toBe(false)
  })
  it('clear: kaydedilip tabana katılan satırlar da gider, ızgara uygulamanın satırlarına döner', async () => {
    await open()
    await act(async () => {
      await sheet.importRows([{ code: 'C-1', title: 'Conta' }])
    })
    await flush()
    const [added] = sheet.getChanges().rows
    await act(async () => sheet.applyResult([{ id: added!.id, status: 'created', row: { ...added!.row, id: 's1' } }]))
    await act(async () => sheet.reset())
    expect(sheet.counts.all).toBe(3)
    await act(async () => sheet.clear())
    await flush()
    expect(sheet.counts.all).toBe(2)
    expect(sheet.isDirty).toBe(false)
    expect(cell(1, 0).textContent).toBe('B-1')
  })
})

describe('liste', () => {
  it('mergeView: görünümün satırları yerlerine, fazlası sona, çıkarılanın yeri kapanır', () => {
    const id = (r: string) => r
    expect(mergeView(['a', 'x', 'b', 'c'], new Set(['a', 'b', 'c']), ['a', 'c'], id)).toEqual(['a', 'x', 'c'])
    expect(mergeView(['a', 'x', 'c'], new Set(['a', 'c']), ['a', 'b', 'c'], id)).toEqual(['a', 'x', 'b', 'c'])
    expect(mergeView(['a', 'x'], new Set(['a']), ['a', 'd'], id)).toEqual(['a', 'x', 'd'])
  })
  it('uygulama rows yenileyince değişmemiş satır yenilenir, taslak kalır, yeni kayıt eklenir', async () => {
    const { rerender } = await open()
    await write(0, 2, '11')
    rerender([
      { ...loaded[0]!, title: 'Pompa X' },
      { ...loaded[1]!, title: 'Vana X' },
      { id: 'c', code: 'C-1', title: 'Conta', price: '5.00', note: null },
    ])
    await flush()
    expect(cell(0, 2).textContent).toContain('11')
    expect(cell(1, 1).textContent).toBe('Vana X')
    expect(cell(2, 0).textContent).toBe('C-1')
    expect(cell(2, 0).getAttribute('aria-readonly')).toBe('true')
  })
})
