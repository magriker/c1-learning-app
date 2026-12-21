import { expect, test, type Page } from '@playwright/test'
import type { PassageInput } from '../../shared/types/materials'
import { makePassageInput } from '../helpers/material'

async function fillMaterial(page: Page, input: PassageInput) {
  await page.getByLabel('タイトル（任意）', { exact: true }).fill(input.title)
  await page.getByLabel('本文（必須）', { exact: true }).fill(input.text)
  await page.getByLabel('出典名（任意）', { exact: true }).fill(input.sourceTitle)
  for (const [index, question] of input.questions.entries()) {
    const section = page.locator(`#question-fields-${index + 1}`)
    if (input.part !== 1) await section.getByLabel('設問文（必須）', { exact: true }).fill(question.prompt)
    await section.getByLabel('カテゴリ（必須）', { exact: true }).selectOption(question.category)
    for (const option of question.options) {
      await section.getByLabel(`選択肢${option.label}（必須）`, { exact: true }).fill(option.text)
    }
    await section.getByLabel('正答（必須）', { exact: true }).selectOption(question.correctOptionLabel)
    await section.getByLabel('解説（必須）', { exact: true }).fill(question.explanation)
    await section.getByLabel('根拠（任意）', { exact: true }).fill(question.evidence)
  }
}

async function waitForHydration(page: Page) {
  await page.waitForFunction(() => {
    const nuxtWindow = window as typeof window & { useNuxtApp?: () => { isHydrating: boolean } }
    return nuxtWindow.useNuxtApp && !nuxtWindow.useNuxtApp().isHydrating
  })
}

test('register Part 2 with alternatives and accept an alternate answer in practice', async ({ page, request }) => {
  const title = 'A custom Part 2 exercise'
  const text = Array.from({ length: 8 }, (_, index) => `It was not [[${index + 1}]] then that we understood.`).join(' ')
  const questions = Array.from({ length: 8 }, () => ({
    acceptedWords: ['until', 'till'],
    explanation: 'It was not until ... that ... は強調構文です。',
  }))
  // Validate the API independently of the form.
  for (const invalid of [['until', 'UNTIL'], ['two words'], []]) {
    const response = await request.post('/api/passages', { data: {
      part: 2, title, text, questions: [{ ...questions[0], acceptedWords: invalid }, ...questions.slice(1)],
    } })
    expect(response.status()).toBe(400)
    expect((await response.json()).data.fieldErrors).toHaveProperty(['questions.0.acceptedWords'])
  }

  await page.goto('/questions/new')
  const part = page.getByLabel('パート', { exact: true })
  await part.selectOption('2')
  const answer = page.getByLabel('正答（必須）', { exact: true })
  await expect(answer).toHaveCount(8)
  await expect(answer.first()).toHaveAccessibleDescription(/until, till/)
  await page.getByLabel('タイトル（任意）', { exact: true }).fill(title)
  await page.getByLabel('本文（必須）', { exact: true }).fill(text)
  for (const [index, question] of questions.entries()) {
    await answer.nth(index).fill('until, till')
    await page.getByLabel('解説（必須）', { exact: true }).nth(index).fill(question.explanation)
  }
  await part.selectOption('1')
  await expect(page.getByLabel('選択肢A（必須）', { exact: true })).toHaveCount(8)
  await part.selectOption('2')
  await expect(answer.last()).toHaveValue('until, till')
  await page.setViewportSize({ width: 390, height: 844 })
  await answer.last().fill('until, UNTIL')
  const submit = page.getByRole('button', { name: '教材を登録する', exact: true })
  await submit.press('Enter')
  await expect(page.getByRole('alert')).toBeFocused()
  await expect(answer.last()).toHaveAccessibleDescription(/重複/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await answer.last().fill('until, till')
  const responsePromise = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/passages')
  await submit.press('Enter')
  const response = await responsePromise
  expect(response.status()).toBe(201)
  const { id } = await response.json()
  try {
    const passage = await (await request.get(`/api/passages/${id}`)).json()
    expect(passage).toMatchObject({ part: 2, title, text })
    expect(JSON.stringify(passage.questions)).not.toMatch(/acceptedWords|explanation|until|till/)
    await page.getByRole('link', { name: '登録した教材を解く →' }).click()
    const inputs = page.getByRole('textbox', { name: /空欄\dの回答/ })
    await expect(inputs).toHaveCount(8)
    for (let index = 0; index < 8; index++) await inputs.nth(index).fill(index === 7 ? 'TILL' : 'until')
    await page.getByRole('button', { name: '8問まとめて回答する' }).click()
    await expect(page.getByRole('heading', { name: '採点結果：8問中8問正解' })).toBeVisible()
    await expect(page.locator('article')).toContainText('It was not until then that we understood.')
    await expect(page.getByText('until / till', { exact: true })).toHaveCount(8)
  } finally { await request.delete(`/api/passages/${id}`) }
})

test('manually register a Part 3 exercise with a valid base word in each gap', async ({ page, request }) => {
  await page.goto('/questions/new')
  await page.getByLabel('パート', { exact: true }).selectOption('3')
  await page.getByLabel('本文（必須）', { exact: true }).fill(
    Array.from({ length: 8 }, (_, index) => `The outcome was [[${index + 1}]].`).join(' '),
  )
  const stems = page.getByLabel('元の単語（必須）', { exact: true })
  const answers = page.getByLabel('正答（必須）', { exact: true })
  await expect(stems).toHaveCount(8)
  for (let index = 0; index < 8; index++) {
    await stems.nth(index).fill('predict')
    await answers.nth(index).fill('unpredictable')
    await page.getByLabel('解説（必須）', { exact: true }).nth(index).fill('補語には形容詞が入ります。')
  }
  await stems.last().fill('two words')
  const submit = page.getByRole('button', { name: '教材を登録する', exact: true })
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('空欄8の元の単語を英単語1語で入力してください。')
  await stems.last().fill('predict')
  const responsePromise = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/passages')
  await submit.click()
  const response = await responsePromise
  expect(response.status()).toBe(201)
  const { id } = await response.json()
  try {
    const passage = await (await request.get(`/api/passages/${id}`)).json()
    expect(passage.part).toBe(3)
    expect(passage.questions).toHaveLength(8)
    expect(passage.questions[7]).toMatchObject({ wordStem: 'PREDICT', options: [] })
    expect(JSON.stringify(passage.questions)).not.toMatch(/acceptedWords|unpredictable/)
  } finally { await request.delete(`/api/passages/${id}`) }
})

test('register a Part 1 passage, preserve drafts when switching parts, and solve it', async ({ page, request }) => {
  const title = 'A custom Part 1 exercise'
  const input = makePassageInput(title)
  input.part = 1
  input.text = Array.from({ length: 8 }, (_, index) => `The team made a [[${index + 1}]] after a long discussion.`).join(' ')
  input.questions.push(...input.questions.slice(0, 2))
  const translations: string[] = []
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/translations')) {
      translations.push(request.url())
    }
  })
  await page.goto('/questions/new')
  const part = page.getByLabel('パート', { exact: true })
  const titleInput = page.getByLabel('タイトル（任意）', { exact: true })
  const body = page.getByLabel('本文（必須）', { exact: true })
  const submit = page.getByRole('button', { name: '教材を登録する', exact: true })
  await expect(part).toHaveValue('5')
  await titleInput.fill('Part 5 draft')
  await part.selectOption('1')
  await expect(page.getByRole('heading', { name: '空欄8', exact: true })).toBeVisible()
  await expect(page.getByLabel('設問文（必須）', { exact: true })).toHaveCount(0)
  await expect(body).toHaveAccessibleDescription(/\[\[1\]\] から \[\[8\]\]/)
  await fillMaterial(page, input)
  await part.selectOption('5')
  await expect(titleInput).toHaveValue('Part 5 draft')
  await expect(page.getByLabel('設問文（必須）', { exact: true })).toHaveCount(6)
  await part.selectOption('1')
  await expect(titleInput).toHaveValue(title)
  await expect(page.locator('#question-fields-8').getByLabel('正答（必須）')).toHaveValue(input.questions[7]!.correctOptionLabel)

  await page.setViewportSize({ width: 390, height: 844 })
  await body.fill(input.text.replace('[[8]]', '[[7]]'))
  await submit.press('Enter')
  await expect(page.getByRole('alert')).toBeFocused()
  await expect(body).toHaveAccessibleDescription(/順番に1回ずつ入れてください/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await body.fill(input.text)
  const responsePromise = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/passages')
  await submit.press('Enter')
  const response = await responsePromise
  expect(response.status()).toBe(201)
  const { id } = await response.json()
  await expect(page.getByRole('status').filter({ hasText: '教材を登録しました' })).toBeFocused()
  const practice = await (await request.get(`/api/passages/${id}`)).json()
  expect(practice).toMatchObject({ part: 1, title, text: input.text })
  expect(practice.questions).toHaveLength(8)
  await page.getByRole('link', { name: '登録した教材を解く →' }).click()
  await expect(page.getByRole('button', { name: '空欄8の設問へ移動' })).toBeVisible()
  for (let index = 0; index < 8; index++) {
    await page.locator('.questions > li').nth(index).getByRole('radio').nth(1).check()
  }
  await page.getByRole('button', { name: '8問まとめて回答する' }).click()
  await expect(page.getByRole('heading', { name: '採点結果：8問中8問正解' })).toBeVisible()
  expect(translations).toEqual([])
})

test('register in the form, solve, review history and archive without deleting records', async ({ page, request }) => {
  test.setTimeout(60000)
  const input = makePassageInput(`Form material ${Date.now()}`)
  const before = await (await request.get('/api/analytics/summary')).json()
  let createdId = ''
  let posts = 0
  const browserErrors: string[] = []
  page.on('pageerror', error => browserErrors.push(error.message))
  await page.route('**/api/passages', async (route) => {
    if (route.request().method() === 'POST') {
      posts++
      await new Promise(resolve => setTimeout(resolve, 300))
    }
    await route.continue()
  })
  try {
    await page.goto('/')
    await page.getByRole('link', { name: '教材を管理する →' }).click()
    await page.getByRole('link', { name: '新しい教材を登録する →' }).click()
    await expect(page.getByRole('heading', { name: '教材の新規登録', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '教材を登録する', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('本文を入力してください。')
    expect(posts).toBe(0)
    await fillMaterial(page, input)
    const responsePromise = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/passages')
    await page.getByRole('button', { name: '教材を登録する', exact: true }).click()
    await expect(page.getByRole('button', { name: '登録中…' })).toBeDisabled()
    await page.locator('form').evaluate(form => (form as HTMLFormElement).requestSubmit())
    const response = await responsePromise
    expect(response.status()).toBe(201)
    createdId = (await response.json()).id
    await expect(page.getByRole('heading', { name: '教材を登録しました', exact: true })).toBeVisible()
    expect(posts).toBe(1)
    const practice = await (await request.get(`/api/passages/${createdId}`)).json()
    expect(JSON.stringify(practice)).not.toMatch(/"(?:isCorrect|explanation|evidence)"\s*:/)
    await page.getByRole('link', { name: '登録した教材を解く →' }).click()
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(6)
    for (let index = 0; index < 6; index++) {
      await page.locator('.questions > li').nth(index).getByRole('radio').nth(1).check()
    }
    await page.getByRole('button', { name: '6問まとめて回答する' }).click()
    await expect(page.getByRole('heading', { name: '採点結果：6問中6問正解' })).toBeVisible()
    await page.getByRole('link', { name: '回答履歴を見る →' }).click()
    await expect(page.locator('.history-entry').filter({ hasText: input.title })).toHaveCount(6)
    await page.getByRole('link', { name: '← ホーム・成績' }).click()
    await expect(page.getByTestId('total-attempts')).toHaveText(`${before.totalAttempts + 6}件`)
    await page.getByRole('link', { name: '教材を管理する →' }).click()
    const row = page.locator('.managed-passage').filter({ hasText: input.title })
    await row.getByRole('button', { name: 'アーカイブする', exact: true }).click()
    await row.getByRole('button', { name: 'キャンセル', exact: true }).click()
    expect((await request.get(`/api/passages/${createdId}`)).status()).toBe(200)
    await row.getByRole('button', { name: 'アーカイブする', exact: true }).click()
    await row.getByRole('button', { name: 'アーカイブを確定する', exact: true }).click()
    await expect(row).toContainText('アーカイブ済み')
    await expect(row.getByRole('link', { name: 'この教材を解く →' })).toHaveCount(0)
    expect((await request.get(`/api/passages/${createdId}`)).status()).toBe(404)
    const history = await (await request.get('/api/attempts')).json()
    expect(history.entries.filter((entry: { passageId: string, isArchived: boolean }) => entry.passageId === createdId && entry.isArchived)).toHaveLength(6)
    expect((await (await request.get('/api/analytics/summary')).json()).totalAttempts).toBe(before.totalAttempts + 6)
    await page.reload()
    await expect(row).toContainText('アーカイブ済み')
    await page.setViewportSize({ width: 390, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: 'test-results/material-management.png', fullPage: true })
    expect(browserErrors).toEqual([])
  } finally {
    if (createdId) await request.delete(`/api/passages/${createdId}`)
  }
})

test('a failed registration retains input and permits retry without automatic resubmission', async ({ page }) => {
  test.setTimeout(60000)
  let posts = 0
  await page.goto('/questions/new')
  const input = makePassageInput('Retained draft')
  await fillMaterial(page, input)
  await page.route('**/api/passages', async (route) => {
    posts++
    await route.fulfill({ status: 500, json: { statusCode: 500 } })
  })
  await page.getByRole('button', { name: '教材を登録する', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('教材の登録を確認できませんでした。')
  await expect(page.getByLabel('タイトル（任意）', { exact: true })).toHaveValue(input.title)
  await expect(page.getByLabel('本文（必須）', { exact: true })).toHaveValue(input.text)
  expect(posts).toBe(1)
  await page.unroute('**/api/passages')
  await page.route('**/api/passages', route => route.fulfill({ status: 201, json: { id: 'mock-created', title: input.title } }))
  await page.getByRole('button', { name: '教材を登録する', exact: true }).click()
  await expect(page.getByRole('heading', { name: '教材を登録しました', exact: true })).toBeVisible()
})

test('registration API validates on the server and supports archived management metadata', async ({ request }) => {
  const before = await (await request.get('/api/management/passages')).json()
  const input = makePassageInput('API material')
  const invalid = structuredClone(input)
  invalid.questions[5]!.correctOptionLabel = ''
  const invalidResponse = await request.post('/api/passages', { data: invalid })
  expect(invalidResponse.status()).toBe(400)
  expect((await invalidResponse.json()).data.fieldErrors['questions.5.correctOptionLabel']).toBeTruthy()
  expect((await (await request.get('/api/management/passages')).json()).length).toBe(before.length)
  const response = await request.post('/api/passages', { data: input })
  expect(response.status()).toBe(201)
  const created = await response.json()
  try {
    expect(Object.keys(created).sort()).toEqual(['id', 'title'])
    expect((await request.delete(`/api/passages/${created.id}`)).status()).toBe(200)
    expect((await request.delete(`/api/passages/${created.id}`)).status()).toBe(200)
    const list = await (await request.get('/api/management/passages')).json()
    expect(list.find((row: { id: string }) => row.id === created.id)).toMatchObject({ isArchived: true, questionCount: 6 })
    expect(JSON.stringify(list)).not.toMatch(/"(?:isCorrect|explanation|evidence)"\s*:/)
    const practiceList = await (await request.get('/api/passages')).json()
    expect(practiceList.some((row: { id: string }) => row.id === created.id)).toBe(false)
    expect((await request.delete('/api/passages/does-not-exist')).status()).toBe(404)
  } finally {
    await request.delete(`/api/passages/${created.id}`)
  }
})

test('management handles failed archive requests and can retry', async ({ page, request }) => {
  const input = makePassageInput('Archive retry material')
  const created = await (await request.post('/api/passages', { data: input })).json()
  try {
    await page.goto('/questions')
    const row = page.locator('.managed-passage').filter({ hasText: input.title })
    await page.route(`**/api/passages/${created.id}`, route => route.fulfill({ status: 500, json: { statusCode: 500 } }))
    await row.getByRole('button', { name: 'アーカイブする', exact: true }).click()
    await row.getByRole('button', { name: 'アーカイブを確定する', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('アーカイブの完了を確認できませんでした。')
    await expect(row).toContainText('利用可能')
    await page.unroute(`**/api/passages/${created.id}`)
    await row.getByRole('button', { name: 'アーカイブを確定する', exact: true }).click()
    await expect(row).toContainText('アーカイブ済み')
  } finally { await request.delete(`/api/passages/${created.id}`) }
})

test('management displays an empty state and retries list failures', async ({ page }) => {
  await page.route('**/api/management/passages', route => route.fulfill({ json: [] }))
  await page.goto('/reading')
  await waitForHydration(page)
  await page.getByRole('link', { name: '← ホーム', exact: true }).click()
  await page.getByRole('link', { name: '教材を管理する →' }).click()
  await expect(page.getByText('まだ教材がありません。新しい教材を登録してください。', { exact: true })).toBeVisible()
  await page.unroute('**/api/management/passages')
  await page.getByRole('link', { name: '← ホーム', exact: true }).click()
  await page.route('**/api/management/passages', route => route.fulfill({ status: 500, json: { statusCode: 500 } }))
  await page.getByRole('link', { name: '教材を管理する →' }).click()
  await expect(page.getByRole('alert')).toContainText('管理用の教材一覧を読み込めませんでした。')
  await page.unroute('**/api/management/passages')
  await page.getByRole('button', { name: '再読み込み' }).click()
  await expect(page.locator('.managed-passage').first()).toBeVisible()
})
