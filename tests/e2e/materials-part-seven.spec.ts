import { expect, test } from '@playwright/test'
import { makeGappedTextInput } from '../helpers/gapped-text'

test('register Part 7 manually with shared candidates, correct errors and solve the saved exercise', async ({ page, request }) => {
  const input = makeGappedTextInput('Manual Part 7 registration')
  let savedId = ''
  try {
    const invalid = await request.post('/api/passages', { data: { ...input, questions: input.questions.map(q => ({ ...q, correctOptionLabel: 'A' })) } })
    expect(invalid.status()).toBe(400)
    await page.goto('/questions/new')
    await page.getByLabel('パート', { exact: true }).selectOption('7')
    await expect(page.locator('.question-fields')).toHaveCount(6)
    await expect(page.getByLabel('設問文（必須）', { exact: true })).toHaveCount(0)
    await page.getByLabel('タイトル（任意）', { exact: true }).fill(input.title)
    await page.getByLabel('本文（必須）', { exact: true }).fill(input.text)
    for (const option of input.paragraphOptions!) await page.getByLabel(`段落候補${option.label}（必須）`, { exact: true }).fill(option.text)
    await page.getByLabel('パート', { exact: true }).selectOption('5')
    await page.getByLabel('パート', { exact: true }).selectOption('7')
    await expect(page.getByLabel('段落候補G（必須）', { exact: true })).toHaveValue(input.paragraphOptions![6]!.text)
    for (const [index, question] of input.questions.entries()) {
      const section = page.locator(`#question-fields-${index + 1}`)
      await section.getByLabel('正答（必須）', { exact: true }).selectOption(question.correctOptionLabel)
      await section.getByLabel('解説（必須）', { exact: true }).fill(question.explanation)
    }
    await page.locator('#field-questions-0-correctOptionLabel').selectOption('B')
    await page.getByRole('button', { name: '教材を登録する', exact: true }).press('Enter')
    await expect(page.getByRole('alert')).toBeFocused()
    await expect(page.getByRole('alert')).toContainText('同じ段落候補を複数の空欄の正答にできません。')
    await page.locator('#field-questions-0-correctOptionLabel').selectOption('E')
    await page.screenshot({ path: 'test-results/part-seven-registration-desktop.png', fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280)
    const saving = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/passages')
    await page.getByRole('button', { name: '教材を登録する', exact: true }).click()
    const response = await saving
    expect(response.status()).toBe(201)
    savedId = (await response.json()).id
    const practice = await (await request.get(`/api/passages/${savedId}`)).json()
    expect(JSON.stringify(practice)).not.toMatch(/"(?:isCorrect|explanation|evidence|correctOptionLabel)"\s*:/)
    await page.getByRole('link', { name: '登録した教材を解く →' }).click()
    for (const [index, question] of input.questions.entries()) await page.locator('.questions > li').nth(index).getByRole('radio', { name: question.correctOptionLabel, exact: true }).check()
    await page.getByRole('button', { name: '6問まとめて回答する' }).press('Enter')
    await expect(page.getByRole('heading', { name: '採点結果：6問中6問正解' })).toBeVisible()
    await expect(page.getByText(input.questions[0]!.explanation, { exact: true })).toHaveCount(6)
  } finally { if (savedId) await request.delete(`/api/passages/${savedId}`) }
})

test('review a generated Part 7 draft on a small screen; preserve input on failure and register only explicitly', async ({ page, request }) => {
  const input = makeGappedTextInput('AI Part 7 draft')
  const before = await (await request.get('/api/management/passages')).json()
  let calls = 0
  let savedId = ''
  let finishGeneration!: () => void
  const pending = new Promise<void>(resolve => { finishGeneration = resolve })
  await page.route('**/api/generation/passages', async route => {
    expect(route.request().postDataJSON()).toEqual({ part: 7, topic: 'Neighbourhoods' })
    calls++
    if (calls === 1) {
      await pending
      return route.fulfill({ status: 502, json: { data: { message: '教材を生成できませんでした。' } } })
    }
    await route.fulfill({ json: { draft: input, model: 'gpt-6-luna' } })
  })
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/questions/new')
    await page.getByLabel('パート', { exact: true }).selectOption('7')
    await page.getByLabel('段落候補G（必須）', { exact: true }).fill('Keep this candidate.')
    await page.getByLabel('テーマ（必須）', { exact: true }).fill('Neighbourhoods')
    const generate = page.getByRole('button', { name: 'テーマから教材を生成する', exact: true })
    await generate.press('Enter')
    await expect(page.getByRole('button', { name: '生成中…', exact: true })).toBeDisabled()
    await expect(page.getByLabel('パート', { exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: '教材を登録する', exact: true })).toBeDisabled()
    finishGeneration()
    await expect(page.getByRole('alert')).toContainText('教材を生成できませんでした。')
    await expect(page.getByLabel('段落候補G（必須）', { exact: true })).toHaveValue('Keep this candidate.')
    await generate.click()
    await page.getByRole('button', { name: '今の入力を残す', exact: true }).click()
    await expect(page.getByLabel('段落候補G（必須）', { exact: true })).toHaveValue('Keep this candidate.')
    await generate.click()
    await page.getByRole('button', { name: '生成結果で置き換える', exact: true }).press('Enter')
    await expect(page.getByRole('heading', { name: '生成した下書きを読み込みました' })).toBeVisible()
    await expect(page.locator('.result-summary')).toBeFocused()
    await expect(page.getByLabel('本文（必須）', { exact: true })).toHaveValue(input.text)
    await expect(page.getByLabel('段落候補G（必須）', { exact: true })).toHaveValue(input.paragraphOptions![6]!.text)
    expect((await (await request.get('/api/management/passages')).json()).length).toBe(before.length)
    await page.getByLabel('タイトル（任意）', { exact: true }).fill('Reviewed Part 7')
    await page.getByLabel('段落候補E（必須）', { exact: true }).fill(`${input.paragraphOptions![4]!.text} Revised candidate.`)
    await page.locator('#field-questions-0-explanation').fill('確認して修正した解説です。')
    await page.screenshot({ path: 'test-results/part-seven-registration-mobile.png', fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    const saving = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/passages')
    await page.getByRole('button', { name: '教材を登録する', exact: true }).press('Enter')
    const response = await saving
    expect(response.status()).toBe(201)
    savedId = (await response.json()).id
    await page.getByRole('link', { name: '登録した教材を解く →' }).click()
    await expect(page.getByText(/Revised candidate/).first()).toBeVisible()
    for (const [index, question] of input.questions.entries()) await page.locator('.questions > li').nth(index).getByRole('radio', { name: question.correctOptionLabel, exact: true }).check()
    await page.getByRole('button', { name: '6問まとめて回答する' }).click()
    await expect(page.getByRole('heading', { name: '採点結果：6問中6問正解' })).toBeVisible()
    await expect(page.getByText('確認して修正した解説です。', { exact: true })).toBeVisible()
  } finally { finishGeneration(); if (savedId) await request.delete(`/api/passages/${savedId}`) }
})
