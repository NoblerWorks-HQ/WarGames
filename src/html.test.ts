import { describe, expect, it } from 'vitest'
import { escapeHtml } from './html'

describe('escapeHtml', () => {
  it('neutralises markup and attribute breakouts', () => {
    expect(escapeHtml('<img src=x onerror="alert(1)">')).toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;')
    expect(escapeHtml(`O'Brien & Co`)).toBe('O&#39;Brien &amp; Co')
  })
  it('stringifies non-strings', () => {
    expect(escapeHtml(42)).toBe('42')
  })
})
