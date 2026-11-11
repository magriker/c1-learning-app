import { expect, test, type Page } from '@playwright/test'

const sampleId = 'sample-library-of-things-v1'
const correctChoices = [1, 3, 0, 2, 1, 3]

async function chooseAnswers(page: Page, choices = correctChoices) {
  for (const [index, option] of choices.entries()) {
    await page.locator('.questions > li').nth(index).getByRole('radio').nth(option).check()
    await expect(page.locator('.submission-panel [role="status"]')).toHaveText(`6問中${index + 1}問選択済み`)
  }
}

test('requires all six answers, submits once and reveals results only after saving', async ({ page }) => {
  let posts = 0
  await page.route('**/api/attempts', async (route) => {
    posts++
    await new Promise(resolve => setTimeout(resolve, 300))
    await route.continue()
  })
  await page.goto(`/reading/${sampleId}`)
  const submit = page.getByRole('button', { name: '6問まとめて回答する' })
  await expect(submit).toBeDisabled()
  await chooseAnswers(page, correctChoices.slice(0, 5))
  await expect(submit).toBeDisabled()
  await expect(page.locator('.answer-result')).toHaveCount(0)
  await page.locator('.questions > li').nth(5).getByRole('radio').nth(3).check()
  await expect(submit).toBeEnabled()
  await submit.click()
  await expect(page.getByRole('button', { name: '採点・保存中…' })).toBeDisabled()
  await expect(page.getByRole('radio').first()).toBeDisabled()
  // A second submit event during the request must not cause another POST.
  await page.locator('form').evaluate(form => (form as HTMLFormElement).requestSubmit())
  await expect(page.getByRole('heading', { name: '採点結果：6問中6問正解' })).toBeVisible()
  expect(posts).toBe(1)
  await expect(page.locator('.answer-result')).toHaveCount(6)
  await expect(page.getByRole('heading', { name: '解説', exact: true })).toHaveCount(6)
  await expect(page.getByRole('heading', { name: '根拠', exact: true })).toHaveCount(6)
  await expect(page.getByRole('radio').first()).toBeDisabled()
  await page.screenshot({ path: 'test-results/submission-result.png' })
  await page.getByRole('button', { name: 'もう一度解く' }).click()
  await expect(page.locator('.answer-result')).toHaveCount(0)
  await expect(page.locator('input:checked')).toHaveCount(0)
  await chooseAnswers(page, [0, 0, 0, 0, 0, 0])
  await page.getByRole('button', { name: '6問まとめて回答する' }).click()
  await expect(page.getByRole('heading', { name: '採点結果：6問中1問正解' })).toBeVisible()
  expect(posts).toBe(2)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('keeps choices on a failed request and allows a manual retry', async ({ page }) => {
  await page.goto(`/reading/${sampleId}`)
  await chooseAnswers(page)
  await page.route('**/api/attempts', route => route.fulfill({
    status: 500, contentType: 'application/json', body: JSON.stringify({ statusCode: 500 }),
  }))
  await page.getByRole('button', { name: '6問まとめて回答する' }).click()
  await expect(page.getByRole('alert')).toContainText('回答結果を確認できませんでした。')
  await expect(page.locator('input:checked')).toHaveCount(6)
  await expect(page.locator('.answer-result')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '6問まとめて回答する' })).toBeEnabled()
  await page.unroute('**/api/attempts')
  await page.getByRole('button', { name: '6問まとめて回答する' }).click()
  await expect(page.getByRole('heading', { name: '採点結果：6問中6問正解' })).toBeVisible()
})

test('POST API rejects partial and foreign-option answers and grades a complete set', async ({ request }) => {
  const passage = await (await request.get(`/api/passages/${sampleId}`)).json()
  const answers = passage.questions.map((question: { id: string, options: { id: string }[] }, index: number) => ({
    questionId: question.id, selectedOptionId: question.options[correctChoices[index]!]!.id,
  }))
  expect((await request.post('/api/attempts', { data: { passageId: sampleId, answers: answers.slice(0, 5) } })).status()).toBe(400)
  const foreign = structuredClone(answers)
  foreign[0].selectedOptionId = foreign[1].selectedOptionId
  expect((await request.post('/api/attempts', { data: { passageId: sampleId, answers: foreign } })).status()).toBe(400)
  const response = await request.post('/api/attempts', { data: { passageId: sampleId, answers, isCorrect: false } })
  expect(response.status()).toBe(201)
  const result = await response.json()
  expect(result.correctCount).toBe(6)
  expect(result.results).toHaveLength(6)
  expect(result.results[0].correctOption.label).toBe('B')
  expect(result.results[0].explanation).toBeTruthy()
  const fresh = await (await request.get(`/api/passages/${sampleId}`)).json()
  expect(JSON.stringify(fresh)).not.toMatch(/"(?:isCorrect|explanation|evidence)"\s*:/)
})
