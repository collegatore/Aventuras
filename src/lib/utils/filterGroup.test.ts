import { describe, expect, it } from 'vitest'
import { groupNarrows } from './filterGroup'

describe('groupNarrows', () => {
  const narrows = (ticked: string[]) => groupNarrows(['a', 'b'], (v) => ticked.includes(v))

  it('is off with nothing or everything ticked', () => {
    expect(narrows([])).toBe(false)
    expect(narrows(['a', 'b'])).toBe(false)
    expect(narrows(['a'])).toBe(true)
  })
})
