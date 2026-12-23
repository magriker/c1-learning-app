import { expect, test } from '@playwright/test'
import { makePassageInput } from '../helpers/material'

for (const width of [1280, 390]) {
  test(`article generation keeps the original, metadata and existing questions until accepted (${width}px)`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 })
    const before = await (await request.get('/api/management/passages')).json()
    const original = '  Original article, with a line break.\nA second line.\n\nAnother paragraph.  '
    const fixture = { model: 'test', draft: { ...makePassageInput(), text: original, sourceType: 'other', sourceTitle: '' } }
    let calls = 0
    await page.route('**/api/generation/passages', async route => {
      calls++
      expect(route.request().postDataJSON()).toEqual({ part: 5, mode: 'article', sourceText: original })
      if (calls === 1) return route.fulfill({ status: 422, json: { data: { message: '6問の根拠を確認できませんでした。' } } })
      await new Promise(resolve => setTimeout(resolve, 250))
      await route.fulfill({ json: fixture })
    })
    await page.goto('/questions/new')
    await page.getByLabel('生成方法', { exact: true }).selectOption('article')
    const generate = page.getByRole('button', { name: '原文から6問を生成する', exact: true })
    await generate.press('Enter')
    const body = page.getByLabel('本文（必須）', { exact: true })
    await expect(body).toBeFocused()
    await expect(page.getByText('記事の本文を1〜50000文字で入力してください。全文を自動で切り取ることはありません。', { exact: true })).toBeVisible()
    expect(calls).toBe(0)
    await body.fill(original)
    await page.getByLabel('タイトル（任意）', { exact: true }).fill('My article')
    await page.getByLabel('出典名（任意）', { exact: true }).fill('My source')
    await page.getByLabel('出典の場所（ページ・URLなど）（任意）', { exact: true }).fill('https://example.com/article')
    await page.getByLabel('設問文（必須）', { exact: true }).first().fill('Existing question')
    await expect(page.getByText('目安より短い本文です。', { exact: false })).toBeVisible()
    await generate.press('Enter')
    await expect(page.getByRole('alert')).toContainText('6問の根拠を確認できませんでした。')
    await expect(body).toHaveValue(original)
    await generate.press('Enter')
    await expect(body).toBeDisabled()
    await expect(page.getByLabel('生成方法', { exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: '教材を登録する', exact: true })).toBeDisabled()
    await page.getByRole('button', { name: '今の入力を残す', exact: true }).click()
    await expect(page.getByLabel('設問文（必須）', { exact: true }).first()).toHaveValue('Existing question')
    await generate.press('Enter')
    await page.getByRole('button', { name: '生成結果で置き換える', exact: true }).press('Enter')
    await expect(page.getByRole('status').filter({ hasText: '生成した下書きを読み込みました' })).toBeFocused()
    await expect(body).toHaveValue(original)
    await expect(page.getByLabel('タイトル（任意）', { exact: true })).toHaveValue('My article')
    await expect(page.getByLabel('出典名（任意）', { exact: true })).toHaveValue('My source')
    await expect(page.getByLabel('出典の場所（ページ・URLなど）（任意）', { exact: true })).toHaveValue('https://example.com/article')
    await expect(page.getByLabel('設問文（必須）', { exact: true })).toHaveCount(6)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    expect((await (await request.get('/api/management/passages')).json()).length).toBe(before.length)
    await page.screenshot({ path: `test-results/article-${width}.png`, fullPage: true })

    // Registration and practice still use the existing server-side flow.
    await page.route('**/translations', route => route.fulfill({ status: 503, json: {} }))
    const saved = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/passages')
    await page.getByRole('button', { name: '教材を登録する', exact: true }).press('Enter')
    const savedResponse = await saved
    expect(savedResponse.status()).toBe(201)
    const { id } = await savedResponse.json()
    try {
      const practice = await (await request.get(`/api/passages/${id}`)).json()
      expect(practice.text).toBe(original)
      expect(practice.questions).toHaveLength(6)
      expect(JSON.stringify(practice)).not.toMatch(/"(?:isCorrect|explanation|evidence)"\s*:/)
    } finally { await request.delete(`/api/passages/${id}`) }
  })
}

test('long input gives advice without truncation; technical limit is explicit', async ({ page, request }) => {
  await page.goto('/questions/new')
  await page.getByLabel('生成方法', { exact: true }).selectOption('article')
  const body = page.getByLabel('本文（必須）', { exact: true })
  const long = 'original '.repeat(1000)
  await body.fill(long)
  await expect(body).toHaveValue(long)
  await expect(page.getByText('目安より長い本文です。', { exact: false })).toBeVisible()
  const overLimit = 'x'.repeat(50001)
  await body.fill(overLimit)
  await page.getByRole('button', { name: '原文から6問を生成する', exact: true }).press('Enter')
  await expect(body).toHaveValue(overLimit)
  await expect(body).toBeFocused()
  await expect(page.getByText('記事の本文を1〜50000文字で入力してください。全文を自動で切り取ることはありません。', { exact: true })).toBeVisible()
  for (const sourceText of ['', overLimit]) {
    const result = await request.post('/api/generation/passages', { data: { part: 5, mode: 'article', sourceText } })
    expect(result.status()).toBe(400)
    expect((await result.json()).data.code).toBe('INVALID_SOURCE_TEXT')
  }
  const noKey = await request.post('/api/generation/passages', { data: { part: 5, mode: 'article', sourceText: long } })
  expect(noKey.status()).toBe(503)
  expect((await noKey.json()).data.code).toBe('MISSING_API_KEY')
})
