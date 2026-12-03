import { describe, expect, it } from 'vitest'
import { fixedOrigin } from '../src/core/grid/fixed-origin'

describe('fixedOrigin', () => {
  it('referans kutusunun köşesini verir, öğenin yerini değiştirmez', () => {
    const el = document.createElement('div')
    el.style.left = '40px'
    el.style.top = '12px'
    // Dialog'un köşesi ekranda (100, 50): left/top 0 olan öğe orada durur.
    el.getBoundingClientRect = () => {
      const x = 100 + parseFloat(el.style.left)
      const y = 50 + parseFloat(el.style.top)
      return { left: x, top: y, right: x, bottom: y, width: 0, height: 0, x, y, toJSON: () => ({}) }
    }
    expect(fixedOrigin(el)).toEqual({ x: 100, y: 50 })
    expect([el.style.left, el.style.top]).toEqual(['40px', '12px'])
  })
})
