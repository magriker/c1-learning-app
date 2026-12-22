import { expect, test } from '@playwright/test'

const title = 'Key Word Transformations — Sample 1'
const sampleId = 'sample-transformations-part-four-v1'

test('complete Part 4 with the keyboard, see accepted alternatives and review the saved history', async ({ page, request }) => {
  const passage = await (await request.get(`/api/passages/${sampleId}`)).json()
  expect(passage.questions).toHaveLength(6)
  expect(passage.questions[0]).toMatchObject({ prompt: 'I regret not taking your advice.', keyWord: 'WISH', targetSentence: 'I [[1]] your advice.' })
  expect(JSON.stringify(passage.questions)).not.toMatch(/"(?:acceptedWordsJson|acceptedWords|explanation|evidence)"\s*:/)
  expect(await (await request.get(`/reading/${sampleId}`)).text()).not.toContain('wish I had taken')

  await page.goto('/reading')
  const partLink = page.getByRole('link', { name: 'Part 4 · 指定語で言い換え' })
  await partLink.click()
  await expect(partLink).toHaveAttribute('aria-current', 'page')
  await page.getByRole('link', { name: title }).click()
  const inputs = page.getByRole('textbox', { name: /設問\dの回答/ })
  const submit = page.getByRole('button', { name: '6問まとめて回答する' })
  await expect(inputs).toHaveCount(6)
  await expect(inputs.first()).toBeEnabled()
  await expect(page.getByText('I regret not taking your advice.')).toBeVisible()
  await expect(page.getByText('WISH', { exact: true })).toBeVisible()
  await expect(submit).toBeDisabled()

  await page.setViewportSize({ width: 390, height: 844 })
  await inputs.first().fill('wished I had taken')
  await inputs.first().press('Tab')
  await expect(inputs.nth(1)).toBeFocused()
  await expect(inputs.first()).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('6問中0問入力済み')).toBeVisible()
  const answers = ['wish that I had taken', 'not until the lights', 'prevented me from leaving', 'such a complex lecture that', 'no account must you disclose', 'isn’t likely to approve']
  for (const [index, answer] of answers.entries()) await inputs.nth(index).fill(answer)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect((await inputs.first().boundingBox())?.height).toBe(28)
  expect((await inputs.first().boundingBox())?.width).toBe(192)
  await expect(submit).toBeEnabled()
  await submit.press('Enter')
  await expect(page.getByRole('heading', { name: '採点結果：6問中5問正解' })).toBeVisible()
  await expect(page.locator('.result-summary')).toBeFocused()
  await expect(page.locator('article').getByText('I wish I had taken your advice.', { exact: true })).toBeVisible()
  await expect(page.getByText(/^別解：wish that I had taken/)).toBeVisible()
  await expect(page.getByRole('heading', { name: '言い換えの解説' })).toHaveCount(6)
  await expect(inputs).toHaveCount(0)

  await page.getByRole('link', { name: /回答履歴を見る/ }).click()
  const rows = page.locator('.history-entry').filter({ hasText: `Part 4 · ${title}` })
  await expect(rows).toHaveCount(6)
  const wrong = rows.filter({ hasText: '設問3' })
  await expect(wrong).toContainText('入力した回答：prevented me from leaving')
  await expect(wrong).toContainText('不正解')
})
