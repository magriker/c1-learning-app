import { expect, test } from '@playwright/test'
import { makeTransformationInput } from '../helpers/transformation'

test('generate Part 4 with an empty topic and show the required topic again when switching parts', async ({ page }) => {
  let calls = 0
  await page.route('**/api/generation/passages', async route => {
    calls++
    expect(route.request().postDataJSON()).toEqual({ part: 4, topic: '' })
    await route.fulfill({ json: { draft: makeTransformationInput(), model: 'gpt-6-luna' } })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/questions/new')
  await page.getByLabel('パート', { exact: true }).selectOption('4')
  const topic = page.getByLabel('テーマ（任意）', { exact: true })
  await expect(topic).toBeVisible()
  await expect(topic).not.toHaveAttribute('required')
  await expect(page.getByText('テーマが空欄なら、幅広い題材から出題します。', { exact: false })).toBeVisible()
  await topic.fill('   ')
  await page.getByRole('button', { name: '教材の下書きを生成する', exact: true }).press('Enter')
  await expect(page.getByRole('heading', { name: '生成した下書きを読み込みました' })).toBeVisible()
  await expect(page.locator('.question-fields')).toHaveCount(6)
  expect(calls).toBe(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByLabel('パート', { exact: true }).selectOption('5')
  await expect(page.getByLabel('テーマ（必須）', { exact: true })).toHaveAttribute('required')
  await page.getByRole('button', { name: 'テーマから教材を生成する', exact: true }).click()
  await expect(page.getByText('テーマを1〜200文字で入力してください。', { exact: true })).toBeVisible()
  expect(calls).toBe(1)
})

test('manually register six Part 4 transformations and solve them with an alternative', async ({ page, request }) => {
  const input = makeTransformationInput('Manually registered Part 4')
  let savedId = ''
  try {
    await page.goto('/questions/new')
    await page.getByLabel('パート', { exact: true }).selectOption('4')
    await expect(page.locator('.question-fields')).toHaveCount(6)
    await expect(page.getByLabel('本文（必須）', { exact: true })).toHaveCount(0)
    await page.getByLabel('タイトル（任意）', { exact: true }).fill(input.title)
    for (const [index, question] of input.questions.entries()) {
      const section = page.locator(`#question-fields-${index + 1}`)
      await section.getByLabel('元の文（必須）', { exact: true }).fill(question.prompt)
      await section.getByLabel('指定語（必須）', { exact: true }).fill(question.keyWord!)
      await section.getByLabel('空欄付きの文（必須）', { exact: true }).fill(question.targetSentence!)
      await section.getByLabel('正答・別解（必須）', { exact: true }).fill(question.acceptedWords!.join(', '))
      await section.getByLabel('解説（必須）', { exact: true }).fill(question.explanation)
    }
    await page.getByLabel('パート', { exact: true }).selectOption('2')
    await page.getByLabel('パート', { exact: true }).selectOption('4')
    await expect(page.locator('#field-questions-0-keyWord')).toHaveValue('WISH')
    await expect(page.locator('#field-questions-0-acceptedWords')).toHaveValue(input.questions[0]!.acceptedWords!.join(', '))
    await page.locator('#field-questions-5-targetSentence').fill('I [[6]] your advice.')
    await page.getByRole('button', { name: '教材を登録する', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('空欄 [[1]] を1回だけ')
    await page.locator('#field-questions-5-targetSentence').fill(input.questions[5]!.targetSentence!)
    const saving = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/passages')
    await page.getByRole('button', { name: '教材を登録する', exact: true }).click()
    const response = await saving
    expect(response.status()).toBe(201)
    savedId = (await response.json()).id
    await page.getByRole('link', { name: '登録した教材を解く →' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(input.title)
    for (let index = 1; index <= 6; index++) await page.getByRole('textbox', { name: `設問${index}の回答`, exact: true }).fill('wish that I had taken')
    await page.getByRole('button', { name: '6問まとめて回答する' }).click()
    await expect(page.getByRole('heading', { name: '採点結果：6問中6問正解' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '言い換えの解説' })).toHaveCount(6)
  } finally { if (savedId) await request.delete(`/api/passages/${savedId}`) }
})

test('review a generated Part 4 draft, preserve existing input on failure and register only after editing', async ({ page, request }) => {
  const input = makeTransformationInput('Generated Part 4 draft')
  const before = await (await request.get('/api/management/passages')).json()
  let calls = 0
  let savedId = ''
  let translationCalls = 0
  await page.route('**/api/generation/passages', async route => {
    expect(route.request().postDataJSON()).toEqual({ part: 4, topic: 'Research' })
    calls++
    if (calls === 1) return route.fulfill({ status: 502, json: { data: { message: '生成を完了できませんでした。' } } })
    await route.fulfill({ json: { draft: input, model: 'gpt-6-luna' } })
  })
  await page.route('**/api/passages/*/translations', async route => {
    if (route.request().method() === 'POST') translationCalls++
    await route.fulfill({ json: { passageId: savedId, paragraphs: null, model: null } })
  })
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/questions/new')
    await page.getByLabel('パート', { exact: true }).selectOption('4')
    await page.locator('#field-questions-0-keyWord').fill('WISH')
    await page.getByLabel('テーマ（任意）', { exact: true }).fill('Research')
    const generate = page.getByRole('button', { name: '教材の下書きを生成する', exact: true })
    await generate.click()
    await expect(page.getByRole('alert')).toContainText('生成を完了できませんでした。')
    await expect(page.locator('#field-questions-0-keyWord')).toHaveValue('WISH')
    await generate.click()
    await page.getByRole('button', { name: '今の入力を残す', exact: true }).click()
    await expect(page.locator('#field-questions-0-prompt')).toHaveValue('')
    await generate.click()
    await page.getByRole('button', { name: '生成結果で置き換える', exact: true }).click()
    await expect(page.getByRole('heading', { name: '生成した下書きを読み込みました' })).toBeVisible()
    await expect(page.locator('#field-questions-0-targetSentence')).toHaveValue(input.questions[0]!.targetSentence!)
    await expect(page.locator('#field-questions-0-acceptedWords')).toHaveValue(input.questions[0]!.acceptedWords!.join(', '))
    expect((await (await request.get('/api/management/passages')).json()).length).toBe(before.length)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await page.getByLabel('タイトル（任意）', { exact: true }).fill('Reviewed generated Part 4')
    await page.locator('#field-questions-0-explanation').fill('確認・修正した日本語解説です。')
    const saving = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/passages')
    await page.getByRole('button', { name: '教材を登録する', exact: true }).press('Enter')
    const response = await saving
    expect(response.status()).toBe(201)
    savedId = (await response.json()).id
    await expect(page.getByRole('heading', { name: '教材を登録しました' })).toBeVisible()
    await page.getByRole('link', { name: '登録した教材を解く →' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reviewed generated Part 4')
    for (let index = 1; index <= 6; index++) await page.getByRole('textbox', { name: `設問${index}の回答`, exact: true }).fill("wish I'd taken")
    await page.getByRole('button', { name: '6問まとめて回答する' }).press('Enter')
    await expect(page.getByRole('heading', { name: '採点結果：6問中6問正解' })).toBeVisible()
    await expect(page.getByText('確認・修正した日本語解説です。', { exact: true })).toBeVisible()
    expect(translationCalls).toBe(0)
  } finally { if (savedId) await request.delete(`/api/passages/${savedId}`) }
})
