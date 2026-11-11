import { expect, test } from '@playwright/test'

const sampleId = 'sample-library-of-things-v1'

test('read a saved passage and all six questions from the home page', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await page.getByRole('link', { name: '文章を選んで読む' }).click()
  await expect(page.getByRole('heading', { name: '文章を選ぶ', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'More than a loan: a library of things' }).click()
  await expect(page.getByRole('heading', { name: '本文', exact: true })).toBeVisible()
  await expect(page.locator('article p')).toHaveCount(6)
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(6)
  await expect(page.locator('.option-label')).toHaveCount(24)
  await page.reload()
  await expect(page.getByRole('heading', { name: '設問（6問）', exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/reading-desktop.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/reading-mobile.png', fullPage: true })
  expect(errors).toEqual([])
})

test('API and SSR payload do not disclose answers, explanations or evidence', async ({ request }) => {
  const list = await request.get('/api/passages')
  expect(list.status()).toBe(200)
  expect(await list.json()).toEqual([expect.objectContaining({ id: sampleId, questionCount: 6 })])
  const response = await request.get(`/api/passages/${sampleId}`)
  expect(response.status()).toBe(200)
  const passage = await response.json()
  expect(passage.questions.map((q: { order: number }) => q.order)).toEqual([1, 2, 3, 4, 5, 6])
  for (const question of passage.questions) {
    expect(Object.keys(question).sort()).toEqual(['category', 'difficulty', 'id', 'options', 'order', 'prompt'])
    expect(question.options.map((o: { label: string }) => o.label)).toEqual(['A', 'B', 'C', 'D'])
    for (const option of question.options) {
      expect(Object.keys(option).sort()).toEqual(['id', 'label', 'order', 'text'])
    }
  }
  const html = await (await request.get(`/reading/${sampleId}`)).text()
  expect(html).not.toMatch(/isCorrect|explanation|categorySnapshot|correctLabel/)
  expect(html).not.toContain('貸出の手間は小さいという当初の想定')
})

test('missing passages have a 404 API response and a useful page message', async ({ page, request }) => {
  expect((await request.get('/api/passages/missing')).status()).toBe(404)
  await page.goto('/reading/missing')
  await expect(page.getByRole('alert')).toContainText('この教材は見つからないか、現在利用できません。')
})
