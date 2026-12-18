import { expect, test, type Page } from '@playwright/test'
import { makePassageInput } from '../helpers/material'
import { syntaxAnalysis, syntaxSentence } from '../helpers/syntax'

async function selectSentence(page: Page) {
  await expect(page.locator('.questions input').first()).toBeEnabled()
  await page.locator('#paragraph-0').evaluate(element => element.scrollIntoView({ block: 'start' }))
  const coordinates = await page.locator('#paragraph-0').evaluate((element, sentence) => {
    const node = element.firstChild!, offset = element.textContent!.indexOf(sentence)
    const first = document.createRange(), last = document.createRange()
    first.setStart(node, offset); first.setEnd(node, offset + 1)
    last.setStart(node, offset + sentence.length - 1); last.setEnd(node, offset + sentence.length)
    const a = first.getBoundingClientRect(), b = last.getBoundingClientRect()
    return { startX: a.left + 0.1, startY: a.top + a.height / 2, endX: b.right + 0.1, endY: b.top + b.height / 2 }
  }, syntaxSentence)
  await page.mouse.move(coordinates.startX, coordinates.startY)
  await page.mouse.down()
  await page.mouse.move(coordinates.endX, coordinates.endY, { steps: 14 })
  await page.mouse.up()
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(syntaxSentence)
  await expect(page.getByRole('button', { name: '構文解説', exact: true })).toBeVisible()
}

test('select a sentence, save syntax, revisit it and reuse it while preserving reading answers and scroll', async ({ page, request }) => {
  const material = makePassageInput('Syntax browser source')
  material.text = `Introduction. ${syntaxSentence}\n\nAnother paragraph.`
  const passage = await (await request.post('/api/passages', { data: material })).json()
  async function savedForThisPassage() {
    const entries = await (await request.get('/api/syntax')).json()
    return entries.filter((entry: { sourceTitle: string, sentence: string }) =>
      entry.sourceTitle === material.title && entry.sentence === syntaxSentence)
  }
  let calls = 0, savedId = ''
  const before = await (await request.get('/api/analytics/summary')).json()
  await page.route('**/api/syntax/explain', async route => {
    calls++
    const input = route.request().postDataJSON()
    expect(input.sentence).toBe(syntaxSentence)
    expect(input.startOffset).toBe(14)
    await route.fulfill({ json: { input, contextText: material.text.split('\n\n')[0], sourceTitle: material.title, isArchived: false, analysis: syntaxAnalysis, model: 'gpt-6-luna', savedId: null, analysisSaved: false } })
  })
  try {
    await page.goto(`/reading/${passage.id}`)
    const answer = page.locator('.questions > li').first().getByRole('radio').nth(1)
    await answer.check()
    const scroll = await page.locator('.questions-pane').evaluate(element => { element.scrollTop = 200; return element.scrollTop })
    await selectSentence(page)
    await expect(page.getByRole('button', { name: '意味・使い方', exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: '構文解説', exact: true }).click()
    await expect(page.getByRole('heading', { name: '文の骨格', exact: true })).toBeVisible()
    await expect(page.getByText('the committee', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: '同じ構文の例文', exact: true })).toBeVisible()
    await expect(page.locator('.questions-pane')).toBeHidden()
    expect(await savedForThisPassage()).toEqual([])
    await page.getByRole('button', { name: '構文解説を保存する', exact: true }).click()
    await expect(page.getByText('保存しました。', { exact: false })).toBeVisible()
    const saved = await savedForThisPassage()
    expect(saved).toHaveLength(1)
    savedId = saved[0].id
    await page.getByRole('button', { name: '設問に戻る', exact: true }).click()
    await expect(answer).toBeChecked()
    expect(await page.locator('.questions-pane').evaluate(element => element.scrollTop)).toBe(scroll)
    await page.goto('/syntax')
    await page.getByRole('link', { name: syntaxSentence, exact: true }).click()
    await expect(page.getByText('the committee', { exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: '修飾関係', exact: true })).toBeVisible()
    await page.getByRole('link', { name: '元の教材・段落を見る →', exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`/reading/${passage.id}#paragraph-0$`))
    await page.unroute('**/api/syntax/explain')
    await selectSentence(page)
    await page.getByRole('button', { name: '構文解説', exact: true }).click()
    await expect(page.getByRole('heading', { name: '文の骨格', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '保存済み', exact: true })).toBeDisabled()
    expect(calls).toBe(1)
    expect((await (await request.get('/api/analytics/summary')).json()).totalAttempts).toBe(before.totalAttempts)
    await page.screenshot({ path: 'test-results/syntax-reading.png' })
    await request.delete(`/api/passages/${passage.id}`)
    await page.goto(`/syntax/${savedId}`)
    await expect(page.getByText('出典の教材はアーカイブ済みです。', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: '文の骨格', exact: true })).toBeVisible()
  } finally { await request.delete(`/api/passages/${passage.id}`) }
})

test('failed syntax can save its source and retry later without creating a duplicate', async ({ page, request }) => {
  const material = makePassageInput('Pending syntax source')
  material.text = syntaxSentence
  const passage = await (await request.post('/api/passages', { data: material })).json()
  const input = { sentence: syntaxSentence, passageId: passage.id, paragraphIndex: 0, startOffset: 0, endOffset: syntaxSentence.length }
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/reading/${passage.id}`)
    await selectSentence(page)
    await page.getByRole('button', { name: '構文解説', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('OPENAI_API_KEY')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.getByRole('button', { name: '英文と出典だけ保存する', exact: true }).click()
    await page.getByRole('link', { name: '保存した構文解説を見る →', exact: true }).click()
    await expect(page.getByText('構文解説はまだありません。', { exact: true })).toBeVisible()
    const id = new URL(page.url()).pathname.split('/').pop()!
    await page.route('**/api/syntax/explain', route => route.fulfill({ json: { input, contextText: syntaxSentence, sourceTitle: material.title, isArchived: false, analysis: syntaxAnalysis, model: 'gpt-6-luna', savedId: id, analysisSaved: false } }))
    await page.getByRole('button', { name: '構文解説を取得する', exact: true }).click()
    await page.getByRole('button', { name: '構文解説を保存する', exact: true }).click()
    await expect(page.getByRole('heading', { name: '文の骨格', exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: '文の骨格', exact: true })).toBeVisible()
    expect((await (await request.get(`/api/syntax/${id}`)).json()).analysis).toEqual(syntaxAnalysis)
    expect((await (await request.get('/api/syntax')).json()).filter((entry: { id: string }) => entry.id === id)).toHaveLength(1)
  } finally { await request.delete(`/api/passages/${passage.id}`) }
})

test('syntax API rejects invalid input and missing entries without exposing answers', async ({ request, page }) => {
  expect((await request.post('/api/syntax/explain', { data: {} })).status()).toBe(400)
  expect((await request.post('/api/syntax', { data: {} })).status()).toBe(400)
  expect((await request.get('/api/syntax/missing')).status()).toBe(404)
  await page.goto('/syntax/missing')
  await expect(page.getByRole('alert')).toContainText('保存した構文解説が見つかりません。')
})
