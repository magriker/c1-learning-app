import { expect, test } from '@playwright/test'
import { vocabularyExplanation, vocabularyGeneral } from '../helpers/vocabulary'

test('review saved meanings, send a card to the back, and finish without saving progress', async ({ page, request }) => {
  const ids = new Set<string>()
  for (const payload of [
    { term: 'review without explanation' },
    { term: 'review contextual phrase', contextText: 'We review contextual phrase usage.', explanation: vocabularyExplanation },
    { term: 'review general word', general: vocabularyGeneral },
  ]) {
    const response = await request.post('/api/vocabulary', { data: payload })
    expect(response.ok()).toBe(true)
    const word = await response.json()
    ids.add(word.id)
  }
  const list = async () => {
    const response = await request.get('/api/vocabulary')
    expect(response.ok()).toBe(true)
    return (await response.json()).filter((word: { id: string }) => ids.has(word.id))
  }
  const saved = await list()
  expect(saved).toEqual(expect.arrayContaining([
    expect.objectContaining({ term: 'review contextual phrase', meaning: vocabularyExplanation.meaning }),
    expect.objectContaining({ term: 'review general word', meaning: vocabularyGeneral.senses[0]?.meaning }),
    expect.objectContaining({ term: 'review without explanation', meaning: '' }),
  ]))
  const cards = saved.filter((word: { meaning: string }) => word.meaning)
  await page.goto('/vocabulary')
  await expect(page.getByRole('button', { name: '解説を見る' })).toBeEnabled()
  await page.route('**/api/vocabulary', route => route.fulfill({ json: saved }))
  await page.getByRole('link', { name: '復習する' }).click()
  await expect(page).toHaveURL(/\/vocabulary\/review$/)
  const heading = (term: string) => page.getByRole('heading', { name: term, exact: true })
  await expect(heading(cards[0].term)).toBeVisible()
  await expect(page.getByText(cards[0].meaning, { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '覚えた' })).toHaveCount(0)
  const reveal = page.getByRole('button', { name: '意味を表示' })
  await expect(reveal).toBeEnabled()
  await reveal.focus()
  await page.keyboard.press('Enter')
  await expect(heading('意味')).toBeFocused()
  await expect(page.getByText(cards[0].meaning, { exact: true })).toBeVisible()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'もう一度' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(heading(cards[1].term)).toBeFocused()
  await expect(page.getByRole('status')).toHaveText('覚えた 0 / 2 語')

  await page.setViewportSize({ width: 320, height: 740 })
  await page.getByRole('button', { name: '意味を表示' }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByRole('button', { name: '覚えた' }).click()
  await expect(heading(cards[0].term)).toBeFocused()
  await expect(page.getByRole('status')).toHaveText('覚えた 1 / 2 語')
  await expect(page.getByText(cards[0].meaning, { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '意味を表示' }).click()
  await page.getByRole('button', { name: '覚えた' }).click()
  await expect(heading('復習完了')).toBeFocused()
  expect(await list()).toEqual(saved)

  await page.getByRole('link', { name: '← 単語帳', exact: true }).click()
  await page.getByRole('link', { name: '復習する' }).click()
  await expect(page.getByRole('status')).toHaveText('覚えた 0 / 2 語')
})

test('review can retry a failed load and explains when no meanings are saved', async ({ page }) => {
  await page.goto('/vocabulary')
  await expect(page.getByRole('button', { name: '解説を見る' })).toBeEnabled()
  await page.route('**/api/vocabulary', route => route.fulfill({ status: 500, json: {} }))
  await page.getByRole('link', { name: '復習する' }).click()
  await expect(page.getByRole('alert')).toContainText('復習する単語を読み込めませんでした。')
  await page.unroute('**/api/vocabulary')
  await page.route('**/api/vocabulary', route => route.fulfill({
    json: [{ id: 'no-meaning', term: 'no meaning', meaning: '', contextCount: 0 }],
  }))
  await page.getByRole('button', { name: '再読み込み' }).click()
  await expect(page.getByText('復習できる単語がありません。', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: '意味を表示' })).toHaveCount(0)
})
