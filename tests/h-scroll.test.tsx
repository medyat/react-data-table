// Trackpad yatay kaydırması: küçük ve kesirli adımlar iki yönde de aynı yolu almalı.
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useHorizontalScroll } from '../src/core/sheet/h-scroll'

/** Tarayıcı gibi konumu cihaz pikseline (DPR 2: 0,5) yukarı oturtan gövde. */
function body() {
  const el = document.createElement('div')
  let left = 0
  Object.defineProperties(el, {
    scrollWidth: { value: 2000 },
    clientWidth: { value: 500 },
    scrollLeft: {
      get: () => left,
      set: (v: number) => (left = Math.min(1500, Math.max(0, Math.ceil(v * 2) / 2))),
    },
  })
  return el
}

const wheel = (el: HTMLElement, deltaX: number, times: number) => {
  for (let i = 0; i < times; i++) el.dispatchEvent(new WheelEvent('wheel', { deltaX, cancelable: true }))
}

describe('useHorizontalScroll', () => {
  it.each([0.25, 0.5, 1.5])('±%s adımlar iki yönde aynı yolu alır', (step) => {
    const el = body()
    renderHook(() => useHorizontalScroll([{ current: el }], () => ({ start: 0, end: 0 })))
    el.scrollLeft = 500

    wheel(el, step, 40)
    const right = el.scrollLeft - 500
    wheel(el, -step, 40)

    expect(right).toBe(step * 40)
    expect(el.scrollLeft).toBe(500)
  })

  it('kenarda biriken adım geri dönüşü yemez', () => {
    const el = body()
    renderHook(() => useHorizontalScroll([{ current: el }], () => ({ start: 0, end: 0 })))
    el.scrollLeft = 2

    wheel(el, -1, 20)
    wheel(el, 1, 4)

    expect(el.scrollLeft).toBe(4)
  })
})

describe('useHorizontalScroll başlıkta', () => {
  it('başlıktaki tekerlek gövdeyi kaydırır, başlık gövdeyi izler', () => {
    const [el, head] = [body(), body()]
    renderHook(() => useHorizontalScroll([{ current: el }, { current: head }], () => ({ start: 0, end: 0 })))

    const e = new WheelEvent('wheel', { deltaX: 40, cancelable: true })
    head.dispatchEvent(e)
    el.dispatchEvent(new Event('scroll'))

    expect(el.scrollLeft).toBe(40)
    expect(head.scrollLeft).toBe(40)
    // Karşılanmayan yatay hareket tarayıcının geri/ileri hareketine gitmesin.
    expect(e.defaultPrevented).toBe(true)
  })
})
