// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { DARK, LIGHT, tokenBlocks } from './token-blocks'

const b = tokenBlocks()
/** Renk ya da gölge: temaya bağlıdır. Ölçü ve tipografi yalnız açık temanın bloğunda durur. */
const themed = (value: string) => /#|rgb/.test(value)

describe('tokens.css', () => {
  it("koyu temanın her token'ı açık temada da var; açık temanın her rengi koyuda da var", () => {
    const light = Object.keys(b[LIGHT]!)
    const colors = light.filter((n) => themed(b[LIGHT]![n]!))
    const dark = Object.keys(b[DARK]!)
    expect(dark.filter((n) => !light.includes(n))).toEqual([])
    expect(colors.filter((n) => !dark.includes(n))).toEqual([])
    expect(colors.length).toBeGreaterThan(70)
  })
  it("üç yoğunluk aynı token'ları tanımlar; satır yükseklikleri 64 / 48 / 36 (R28)", () => {
    const standard = b[':root, [data-density="standard"]']!
    const comfortable = b['[data-density="comfortable"]']!
    const compact = b['[data-density="compact"]']!
    expect(Object.keys(comfortable)).toEqual(Object.keys(standard))
    expect(Object.keys(compact)).toEqual(Object.keys(standard))
    expect([comfortable, standard, compact].map((d) => d['--dt-row-h'])).toEqual(['64px', '48px', '36px'])
  })
})
