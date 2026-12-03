import { describe, expect, it } from 'vitest'
import { matchesShortcut } from '../src/core/sheet/shortcut'

const key = (init: Partial<KeyboardEventInit> & { key: string; code?: string }) => new KeyboardEvent('keydown', init)

describe('matchesShortcut', () => {
  it('F tuşu değiştiricisiz eşleşir, değiştiriciyle eşleşmez', () => {
    expect(matchesShortcut(key({ key: 'F3' }), 'F3')).toBe(true)
    expect(matchesShortcut(key({ key: 'F3', shiftKey: true }), 'F3')).toBe(false)
    expect(matchesShortcut(key({ key: 'F4' }), 'F3')).toBe(false)
  })

  it('harf fiziksel tuştan okunur: Mac’te ⌥L "¬" yazar', () => {
    expect(matchesShortcut(key({ key: '¬', code: 'KeyL', altKey: true }), 'Alt+L')).toBe(true)
    expect(matchesShortcut(key({ key: 'l', code: 'KeyL' }), 'Alt+L')).toBe(false)
  })

  it('paketin kendi tuşları kısayol olamaz', () => {
    expect(matchesShortcut(key({ key: 'F2' }), 'F2')).toBe(false)
    expect(matchesShortcut(key({ key: 'F8' }), 'F8')).toBe(false)
  })
})
