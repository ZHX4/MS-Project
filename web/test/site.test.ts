import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const page = readFileSync(new URL('../../site/index.html', import.meta.url), 'utf8')
it('the built page is one file and loads nothing from the internet', () => {
  expect(page).not.toMatch(/<(script|link|img)[^>]+(src|href)=["']?(https?:)?\/\//)
  expect(page).not.toMatch(/url\(["']?https?:/); expect(page).not.toMatch(/fetch\(["'`]https?:/)
  expect(page).toContain('Simulating the Faculty')
})
