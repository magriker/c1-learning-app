import { expect, test, type Page } from '@playwright/test'

const sampleId = 'sample-library-of-things-v1'

async function waitForHydration(page: Page) {
  await page.waitForFunction(() => {
    const nuxtWindow = window as typeof window & { useNuxtApp?: () => { isHydrating: boolean } }
    return nuxtWindow.useNuxtApp && !nuxtWindow.useNuxtApp().isHydrating
  })
}

test('dashboard and history hydrate without browser errors or mismatches', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (/hydration/i.test(message.text())) errors.push(message.text())
  })
  await page.goto('/')
  await expect(page.getByTestId('total-attempts')).toBeVisible()
  await page.goto('/history')
  await expect(page.getByRole('heading', { name: '回答履歴', exact: true })).toBeVisible()
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  expect(errors).toEqual([])
})

test('a completed practice appears in history and refreshed dashboard totals', async ({ page, request }) => {
  const before = await (await request.get('/api/analytics/summary')).json()
  await page.goto(`/reading/${sampleId}`)
  for (let index = 0; index < 6; index++) {
    await page.locator('.questions > li').nth(index).getByRole('radio').first().check()
  }
  await page.getByRole('button', { name: '6問まとめて回答する' }).click()
  await expect(page.getByRole('heading', { name: '採点結果：6問中1問正解' })).toBeVisible()
  await page.getByRole('link', { name: '回答履歴を見る →', exact: true }).click()
  await expect(page.getByRole('heading', { name: '回答履歴', exact: true })).toBeVisible()
  await expect(page.locator('.history-entry')).toHaveCount(Math.min(before.totalAttempts + 6, 20))
  await expect(page.locator('.history-entry').first()).toContainText('選んだ回答：A')
  await expect(page.locator('.history-entry').first().locator('time')).toHaveAttribute('datetime', /T.*Z$/)
  await page.getByRole('link', { name: '← ホーム・成績' }).click()
  await expect(page.getByTestId('total-attempts')).toHaveText(`${before.totalAttempts + 6}件`)
  await expect(page.getByTestId('correct-attempts')).toHaveText(`${before.correctAttempts + 1}件`)
  const expectedAccuracy = Math.round((before.correctAttempts + 1) / (before.totalAttempts + 6) * 1000) / 10
  await expect(page.getByTestId('overall-accuracy')).toHaveText(`${expectedAccuracy}%`)
  await expect(page.getByRole('region', { name: '最近の回答' }).locator('.history-entry')).toHaveCount(5)
  await expect(page.getByRole('region', { name: 'カテゴリ別の成績' })).toContainText('参考値')
  await page.reload()
  await expect(page.getByTestId('total-attempts')).toHaveText(`${before.totalAttempts + 6}件`)
  await page.screenshot({ path: 'test-results/dashboard.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('history pagination and query validation work through the API and UI', async ({ page, request }) => {
  const passage = await (await request.get(`/api/passages/${sampleId}`)).json()
  const data = {
    passageId: sampleId,
    answers: passage.questions.map((question: { id: string, options: { id: string }[] }) => ({
      questionId: question.id, selectedOptionId: question.options[0]!.id,
    })),
  }
  for (let index = 0; index < 4; index++) {
    expect((await request.post('/api/attempts', { data })).status()).toBe(201)
  }
  const first = await (await request.get('/api/attempts')).json()
  const second = await (await request.get('/api/attempts?page=2')).json()
  expect(first.entries).toHaveLength(20)
  expect(first.hasNextPage).toBe(true)
  expect(second.entries.length).toBeGreaterThan(0)
  expect(second.entries.every((entry: { id: string }) => !first.entries.some((other: { id: string }) => other.id === entry.id))).toBe(true)
  for (const query of ['0', '-1', '1.5', 'abc', '1000000', '1&page=2']) {
    expect((await request.get(`/api/attempts?page=${query}`)).status()).toBe(400)
  }
  await page.goto('/history')
  await expect(page.locator('.history-entry')).toHaveCount(20)
  await page.getByRole('link', { name: '次のページ →' }).click()
  await expect(page).toHaveURL(/page=2/)
  await expect(page.locator('.history-entry')).toHaveCount(second.entries.length)
  await page.getByRole('link', { name: '← 前のページ' }).click()
  await expect(page.locator('.history-entry')).toHaveCount(20)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('empty dashboard/history have useful messages and use a dash for unknown accuracy', async ({ page }) => {
  const categories = ['inference', 'main_idea', 'author_attitude', 'vocabulary', 'paraphrasing', 'text_structure']
    .map(category => ({ category, attemptCount: 0, correctCount: 0, accuracy: null }))
  await page.route('**/api/analytics/summary', route => route.fulfill({
    json: { totalAttempts: 0, correctAttempts: 0, accuracy: null, categories, recentAttempts: [] },
  }))
  await page.route('**/api/attempts?page=1', route => route.fulfill({
    json: { entries: [], page: 1, pageSize: 20, totalAttempts: 0, hasNextPage: false },
  }))
  // Enter via a client navigation so the controlled empty API response is used.
  await page.goto('/reading')
  await waitForHydration(page)
  await page.getByRole('link', { name: '← ホーム', exact: true }).click()
  await expect(page.getByTestId('total-attempts')).toHaveText('0件')
  await expect(page.getByTestId('overall-accuracy')).toHaveText('—')
  await expect(page.getByRole('region', { name: '全体の成績' })).toContainText('まだ回答記録がありません。')
  await page.getByRole('link', { name: '回答履歴を見る →', exact: true }).click()
  await expect(page.getByText('まだ回答記録がありません。', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: '次のページ →' })).toHaveCount(0)
})

test('dashboard and history can retry failed loads', async ({ page }) => {
  await page.route('**/api/analytics/summary', route => route.fulfill({ status: 500, json: { statusCode: 500 } }))
  await page.goto('/reading')
  await waitForHydration(page)
  await page.getByRole('link', { name: '← ホーム', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('成績を読み込めませんでした。')
  await page.unroute('**/api/analytics/summary')
  await page.getByRole('button', { name: '再読み込み' }).click()
  await expect(page.getByTestId('total-attempts')).toBeVisible()
  await page.route('**/api/attempts?page=1', route => route.fulfill({ status: 500, json: { statusCode: 500 } }))
  await page.getByRole('link', { name: '回答履歴を見る →', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('回答履歴を読み込めませんでした。')
  await page.unroute('**/api/attempts?page=1')
  await page.getByRole('button', { name: '再読み込み' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('.history-entry').first()).toBeVisible()
})
