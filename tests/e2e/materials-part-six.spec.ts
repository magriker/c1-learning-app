import { expect, test } from '@playwright/test'
import { makeCrossTextInput } from '../helpers/cross-text'

test('register four texts and four comparison questions, then grade and review the history', async ({ page, request }) => {
  const input = makeCrossTextInput('Manually registered Part 6')
  let savedId = ''
  try {
    await page.goto('/questions/new')
    await page.getByLabel('パート', { exact: true }).selectOption('6')
    await expect(page.locator('.question-fields')).toHaveCount(4)
    await expect(page.getByLabel('選択肢A（必須）', { exact: true })).toHaveCount(0)
    await page.getByLabel('タイトル（任意）', { exact: true }).fill(input.title)
    for (const [index, label] of ['A', 'B', 'C', 'D'].entries()) await page.getByLabel(`文章${label}（必須）`, { exact: true }).fill(input.texts![index]!)
    await page.getByLabel('パート', { exact: true }).selectOption('5')
    await page.getByLabel('パート', { exact: true }).selectOption('6')
    await expect(page.getByLabel('文章D（必須）', { exact: true })).toHaveValue(input.texts![3]!)
    for (const [index, question] of input.questions.entries()) {
      const section = page.locator(`#question-fields-${index + 1}`)
      await section.getByLabel('設問文（必須）', { exact: true }).fill(question.prompt)
      await section.getByLabel('正答（必須）', { exact: true }).selectOption(question.correctOptionLabel)
      await section.getByLabel('解説（必須）', { exact: true }).fill(question.explanation)
      await section.getByLabel('比較の根拠（必須）', { exact: true }).fill(question.evidence)
    }
    await page.getByLabel('文章D（必須）', { exact: true }).fill('')
    await page.getByRole('button', { name: '教材を登録する', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('文章Dを入力してください。')
    await page.getByLabel('文章D（必須）', { exact: true }).fill(input.texts![3]!)
    const saving = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/passages')
    await page.getByRole('button', { name: '教材を登録する', exact: true }).click()
    const response = await saving
    expect(response.status()).toBe(201)
    savedId = (await response.json()).id
    await page.getByRole('link', { name: '登録した教材を解く →' }).click()
    await expect(page.locator('article h3')).toHaveText(['Text A', 'Text B', 'Text C', 'Text D'])
    await page.setViewportSize({ width: 390, height: 844 })
    for (const [index, question] of input.questions.entries()) await page.locator('.questions > li').nth(index).getByRole('radio', { name: question.correctOptionLabel, exact: true }).check()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await page.getByRole('button', { name: '4問まとめて回答する' }).press('Enter')
    await expect(page.getByRole('heading', { name: '採点結果：4問中4問正解' })).toBeVisible()
    await page.getByRole('link', { name: /回答履歴を見る/ }).click()
    await expect(page.locator('.history-entry').filter({ hasText: `Part 6 · ${input.title}` })).toHaveCount(4)
  } finally { if (savedId) await request.delete(`/api/passages/${savedId}`) }
})

test('generate a Part 6 draft, preserve existing text on failure and review changes before registering', async ({ page, request }) => {
  const input = makeCrossTextInput('Generated Part 6 draft')
  const before = await (await request.get('/api/management/passages')).json()
  let calls = 0
  let savedId = ''
  await page.route('**/api/generation/passages', async route => {
    expect(route.request().postDataJSON()).toEqual({ part: 6, topic: 'Museums' })
    calls++
    if (calls === 1) return route.fulfill({ status: 502, json: { data: { message: '教材を生成できませんでした。' } } })
    await route.fulfill({ json: { draft: input, model: 'gpt-6-luna' } })
  })
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/questions/new')
    await page.getByLabel('パート', { exact: true }).selectOption('6')
    await page.getByLabel('文章D（必須）', { exact: true }).fill('Keep this existing text.')
    await page.getByLabel('テーマ（必須）', { exact: true }).fill('Museums')
    const generate = page.getByRole('button', { name: 'テーマから教材を生成する', exact: true })
    await generate.click()
    await expect(page.getByRole('alert')).toContainText('教材を生成できませんでした。')
    await expect(page.getByLabel('文章D（必須）', { exact: true })).toHaveValue('Keep this existing text.')
    await generate.click()
    await page.getByRole('button', { name: '今の入力を残す', exact: true }).click()
    await expect(page.getByLabel('文章D（必須）', { exact: true })).toHaveValue('Keep this existing text.')
    await generate.click()
    await page.getByRole('button', { name: '生成結果で置き換える', exact: true }).click()
    await expect(page.getByRole('heading', { name: '生成した下書きを読み込みました' })).toBeVisible()
    await expect(page.getByLabel('文章D（必須）', { exact: true })).toHaveValue(input.texts![3]!)
    expect((await (await request.get('/api/management/passages')).json()).length).toBe(before.length)
    await page.getByLabel('タイトル（任意）', { exact: true }).fill('Reviewed Part 6 draft')
    await page.getByLabel('文章A（必須）', { exact: true }).fill(`${input.texts![0]} I have revised this text.`)
    await page.locator('#field-questions-0-explanation').fill('確認して修正した比較の解説です。')
    await expect(page.getByLabel('選択肢A（必須）', { exact: true })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    const saving = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/passages')
    await page.getByRole('button', { name: '教材を登録する', exact: true }).press('Enter')
    const response = await saving
    expect(response.status()).toBe(201)
    savedId = (await response.json()).id
    await page.getByRole('link', { name: '登録した教材を解く →' }).click()
    await expect(page.locator('#paragraph-0')).toContainText('I have revised this text.')
    for (const [index, question] of input.questions.entries()) await page.locator('.questions > li').nth(index).getByRole('radio', { name: question.correctOptionLabel, exact: true }).check()
    await page.getByRole('button', { name: '4問まとめて回答する' }).click()
    await expect(page.getByRole('heading', { name: '採点結果：4問中4問正解' })).toBeVisible()
    await expect(page.getByText('確認して修正した比較の解説です。', { exact: true })).toBeVisible()
  } finally { if (savedId) await request.delete(`/api/passages/${savedId}`) }
})
