import { expect, test } from '@playwright/test'
import { makePassageInput } from '../helpers/material'

test('existing passages load translations separately, reveal them on demand and preserve selected answers', async ({ page, request }) => {
  const sampleId = 'sample-library-of-things-v1'
  let generations = 0
  await page.route(`**/api/passages/${sampleId}/translations`, async route => {
    if (route.request().method() === 'POST') {
      generations++
      await route.fulfill({ status: 503, json: { data: { message: '翻訳に失敗しました。教材は利用できます。' } } })
    } else {
      await route.fulfill({ json: { passageId: sampleId, paragraphs: null, model: null } })
    }
  })
  await page.goto(`/reading/${sampleId}`)
  const choice = page.locator('.questions > li').first().getByRole('radio').nth(1)
  await choice.check()
  await page.getByRole('button', { name: '日本語訳を作成する', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('教材は利用できます')
  await expect(choice).toBeChecked()
  expect(generations).toBe(1)
  await page.unroute(`**/api/passages/${sampleId}/translations`)
  await page.route(`**/api/passages/${sampleId}/translations`, route => route.fulfill({ json: {
    passageId: sampleId, paragraphs: Array.from({ length: 6 }, (_, index) => `保存された第${index + 1}段落の日本語訳です。`), model: 'gpt-6-luna',
  } }))
  await page.getByRole('button', { name: '日本語訳の作成を再試行する', exact: true }).click()
  await expect(page.locator('.paragraph-translation')).toHaveCount(0)
  await page.getByRole('button', { name: '日本語訳を表示', exact: true }).click()
  await expect(page.locator('.paragraph-translation')).toHaveCount(6)
  await expect(page.locator('#paragraph-0 + .paragraph-translation')).toHaveText('保存された第1段落の日本語訳です。')
  await expect(choice).toBeChecked()
  await page.getByRole('button', { name: '日本語訳を隠す', exact: true }).click()
  await expect(page.locator('.paragraph-translation')).toHaveCount(0)
  expect((await (await request.get(`/api/passages/${sampleId}`)).json()).questions).toHaveLength(6)
  await page.reload()
  await expect(page.getByRole('button', { name: '日本語訳を表示', exact: true })).toBeVisible()
  expect(generations).toBe(1)
})

test('registration starts a separate translation request; a translation failure does not undo registration', async ({ page, request }) => {
  const input = makePassageInput('Registration independent of translation')
  let savedId = '', translationRequests = 0
  await page.route('**/api/passages', async route => {
    if (route.request().method() !== 'POST') return route.continue()
    const result = await route.fetch()
    savedId = (await result.json()).id
    await route.fulfill({ response: result })
  })
  await page.route('**/api/passages/*/translations', async route => {
    if (route.request().method() !== 'POST') return route.continue()
    expect(savedId).not.toBe('')
    expect(route.request().method()).toBe('POST')
    translationRequests++
    await route.fulfill({ status: 502, json: { data: { message: '日本語訳のみ作成できませんでした。教材は登録済みです。' } } })
  })
  try {
    await page.goto('/questions/new')
    // Fill a valid form using an existing generation mock, then exercise the real registration flow.
    await page.route('**/api/generation/passages', route => route.fulfill({ json: { draft: input, model: 'gpt-6-luna' } }))
    await page.getByLabel('テーマ（必須）', { exact: true }).fill('Learning')
    await page.getByRole('button', { name: 'テーマから教材を生成する', exact: true }).click()
    await expect(page.getByRole('heading', { name: '生成した下書きを読み込みました' })).toBeVisible()
    await page.getByRole('button', { name: '教材を登録する', exact: true }).click()
    await expect(page.getByRole('heading', { name: '教材を登録しました', exact: true })).toBeVisible()
    await expect(page.getByRole('alert')).toContainText('教材は登録済み')
    expect(translationRequests).toBe(1)
    expect((await request.get(`/api/passages/${savedId}`)).status()).toBe(200)
    await page.getByRole('link', { name: '登録した教材を解く →', exact: true }).click()
    await expect(page.getByRole('heading', { name: input.title, exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: '設問（6問）', exact: true })).toBeVisible()
  } finally { if (savedId) await request.delete(`/api/passages/${savedId}`) }
})

test('translation endpoints return only saved translations and reject unavailable provider configuration safely', async ({ request }) => {
  const id = 'sample-library-of-things-v1'
  expect((await request.get('/api/passages/missing/translations')).status()).toBe(404)
  const before = await (await request.get(`/api/passages/${id}`)).json()
  expect(await (await request.get(`/api/passages/${id}/translations`)).json()).toEqual({ passageId: id, paragraphs: null, model: null })
  const response = await request.post(`/api/passages/${id}/translations`, { data: { paragraphs: ['forged translation'], text: 'forged text' } })
  expect(response.status()).toBe(503)
  expect((await response.json()).data.code).toBe('MISSING_API_KEY')
  expect(await (await request.get(`/api/passages/${id}`)).json()).toEqual(before)
})
