import { expect, test } from '@playwright/test'
import { makePassageInput } from '../helpers/material'

for (const part of [1, 2] as const) {
  test(`Part ${part} shows its saved translation only in completed-text views`, async ({ page, request }) => {
    const input = makePassageInput(`Translation exercise Part ${part}`)
    input.part = part
    input.text = Array.from({ length: 8 }, (_, index) => `The answer was [[${index + 1}]].`).join(' ')
    input.questions = [...input.questions, ...input.questions.slice(0, 2)].map(question => ({
      ...question, acceptedWords: ['clear'],
    }))
    const created = await request.post('/api/passages', { data: input })
    expect(created.status()).toBe(201)
    const { id } = await created.json()
    const api = `/api/passages/${id}/translations`
    let generations = 0
    try {
      expect((await request.get(api)).status()).toBe(403)
      expect((await request.post(api)).status()).toBe(403)
      await page.route(`**${api}`, async route => {
        if (route.request().method() === 'POST') generations++
        await route.fulfill({ json: {
          passageId: id, paragraphs: generations ? ['採点後の本文の日本語訳です。'] : null,
          model: generations ? 'gpt-6-luna' : null,
        } })
      })
      await page.goto(`/reading/${id}`)
      await expect(page.getByRole('button', { name: /日本語訳/ })).toHaveCount(0)
      await page.setViewportSize({ width: 390, height: 844 })
      for (let index = 0; index < 8; index++) {
        if (part === 1) await page.locator('.questions > li').nth(index).getByRole('radio').nth(1).check()
        else await page.getByRole('textbox', { name: /空欄\dの回答/ }).nth(index).fill('clear')
      }
      await page.getByRole('button', { name: '8問まとめて回答する' }).click()
      await expect(page.getByRole('heading', { name: '採点結果：8問中8問正解' })).toBeVisible()
      await page.getByRole('button', { name: '日本語訳を作成する' }).press('Enter')
      await expect(page.locator('.paragraph-translation')).toHaveCount(0)
      await page.getByRole('button', { name: '日本語訳を表示' }).press('Enter')
      await expect(page.locator('#paragraph-0 + .paragraph-translation')).toHaveText('採点後の本文の日本語訳です。')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

      await page.getByRole('button', { name: 'もう一度解く' }).click()
      await expect(page.getByRole('button', { name: /日本語訳/ })).toHaveCount(0)
      await expect(page.locator('.paragraph-translation')).toHaveCount(0)
      await page.goto(`/reading/${id}?review=1#paragraph-0`)
      await page.getByRole('button', { name: '日本語訳を表示' }).click()
      await expect(page.locator('.paragraph-translation')).toHaveCount(1)
      await page.getByRole('button', { name: '日本語訳を隠す' }).click()
      await expect(page.locator('.paragraph-translation')).toHaveCount(0)
      expect(generations).toBe(1)
    } finally { await request.delete(`/api/passages/${id}`) }
  })
}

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
