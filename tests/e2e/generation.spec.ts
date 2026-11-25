import { expect, test } from '@playwright/test'
import { makePassageInput } from '../helpers/material'

function generatedDraft() {
  return {
    model: 'gpt-6-luna',
    draft: { ...makePassageInput('An AI draft to review'), sourceTitle: 'AI生成教材（GPT-6 Luna）' },
  }
}

test('generate a draft, review and edit it, then explicitly register and solve it', async ({ page, request }) => {
  const before = await (await request.get('/api/management/passages')).json()
  let generated = 0
  let savedId = ''
  await page.route('**/api/generation/passages', async (route) => {
    generated++
    expect(route.request().postDataJSON()).toEqual({ topic: 'Urban green spaces' })
    await new Promise(resolve => setTimeout(resolve, 300))
    await route.fulfill({ json: generatedDraft() })
  })
  try {
    await page.goto('/questions/new')
    await page.getByRole('button', { name: 'テーマから教材を生成する', exact: true }).click()
    await expect(page.getByText('テーマを1〜200文字で入力してください。', { exact: true })).toBeVisible()
    expect(generated).toBe(0)
    await page.getByLabel('テーマ（必須）', { exact: true }).fill('Urban green spaces')
    await page.getByRole('button', { name: 'テーマから教材を生成する', exact: true }).click()
    await expect(page.getByRole('button', { name: '生成中…' })).toBeDisabled()
    await expect(page.getByRole('button', { name: '教材を登録する', exact: true })).toBeDisabled()
    await expect(page.getByLabel('本文（必須）', { exact: true })).toBeDisabled()
    await expect(page.getByRole('heading', { name: '生成した下書きを読み込みました' })).toBeVisible()
    expect(generated).toBe(1)
    await expect(page.getByLabel('本文（必須）', { exact: true })).toHaveValue(generatedDraft().draft.text)
    await expect(page.locator('#field-questions-5-correctOptionLabel')).toHaveValue('B')
    expect((await (await request.get('/api/management/passages')).json()).length).toBe(before.length)
    await page.getByLabel('タイトル（任意）', { exact: true }).fill('Reviewed AI practice')
    await page.screenshot({ path: 'test-results/generated-draft.png' })
    const responsePromise = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/passages')
    await page.getByRole('button', { name: '教材を登録する', exact: true }).click()
    const response = await responsePromise
    expect(response.status()).toBe(201)
    savedId = (await response.json()).id
    await page.getByRole('link', { name: '登録した教材を解く →' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reviewed AI practice')
    for (let index = 0; index < 6; index++) {
      await page.locator('.questions > li').nth(index).getByRole('radio').nth(1).check()
    }
    await page.getByRole('button', { name: '6問まとめて回答する' }).click()
    await expect(page.getByRole('heading', { name: '採点結果：6問中6問正解' })).toBeVisible()
  } finally { if (savedId) await request.delete(`/api/passages/${savedId}`) }
})

test('never overwrites existing input without confirmation', async ({ page }) => {
  await page.route('**/api/generation/passages', route => route.fulfill({ json: generatedDraft() }))
  await page.goto('/questions/new')
  await page.getByLabel('本文（必須）', { exact: true }).fill('Keep my existing passage')
  await page.getByLabel('テーマ（必須）', { exact: true }).fill('Psychology')
  await page.getByRole('button', { name: 'テーマから教材を生成する', exact: true }).click()
  await expect(page.getByText('すでに入力した内容があります。生成結果で置き換えますか？', { exact: true })).toBeVisible()
  await expect(page.getByLabel('本文（必須）', { exact: true })).toHaveValue('Keep my existing passage')
  await page.getByRole('button', { name: '今の入力を残す' }).click()
  await expect(page.getByLabel('本文（必須）', { exact: true })).toHaveValue('Keep my existing passage')
  await page.getByRole('button', { name: 'テーマから教材を生成する', exact: true }).click()
  await page.getByRole('button', { name: '生成結果で置き換える' }).click()
  await expect(page.getByLabel('本文（必須）', { exact: true })).toHaveValue(generatedDraft().draft.text)
})

test('failed generation retains the topic and draft and can be manually retried', async ({ page }) => {
  let calls = 0
  await page.route('**/api/generation/passages', async (route) => {
    calls++
    await route.fulfill({ status: 429, json: { data: { message: '利用上限を確認してください。' } } })
  })
  await page.goto('/questions/new')
  await page.getByLabel('本文（必須）', { exact: true }).fill('An unfinished draft')
  await page.getByLabel('テーマ（必須）', { exact: true }).fill('Work and wellbeing')
  await page.getByRole('button', { name: 'テーマから教材を生成する', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('利用上限を確認してください。')
  await expect(page.getByLabel('テーマ（必須）', { exact: true })).toHaveValue('Work and wellbeing')
  await expect(page.getByLabel('本文（必須）', { exact: true })).toHaveValue('An unfinished draft')
  expect(calls).toBe(1)
  await page.unroute('**/api/generation/passages')
  await page.route('**/api/generation/passages', route => route.fulfill({ json: generatedDraft() }))
  await page.getByRole('button', { name: 'テーマから教材を生成する', exact: true }).click()
  await expect(page.getByRole('button', { name: '生成結果で置き換える' })).toBeVisible()
})

test('API validates topics and safely reports missing credentials without a live provider call', async ({ request }) => {
  for (const data of [{}, { topic: '' }, { topic: 123 }, { topic: 'a'.repeat(201) }]) {
    const invalid = await request.post('/api/generation/passages', { data })
    expect(invalid.status()).toBe(400)
    expect((await invalid.json()).data.code).toBe('INVALID_TOPIC')
  }
  // The test server explicitly clears OPENAI_API_KEY even if the local .env has one.
  const response = await request.post('/api/generation/passages', { data: { topic: 'Environment' } })
  expect(response.status()).toBe(503)
  const error = await response.json()
  expect(error.data.message).toContain('OPENAI_API_KEY')
  expect(error.data.code).toBe('MISSING_API_KEY')
  expect(JSON.stringify(error)).not.toMatch(/Bearer |sk-proj-|sk-[a-zA-Z0-9]{20}/)
})
