import { expect, test, type Page } from '@playwright/test'
import { makeTransformationInput } from '../helpers/transformation'
import { vocabularyExplanation, vocabularyGeneral } from '../helpers/vocabulary'
import { syntaxAnalysis } from '../helpers/syntax'

async function selectText(page: Page, text: string) {
  await page.locator('#paragraph-0').evaluate((paragraph, value) => {
    paragraph.scrollIntoView({ block: 'center' })
    const start = paragraph.textContent!.indexOf(value)
    const range = document.createRange()
    range.setStart(paragraph.firstChild!, start)
    range.setEnd(paragraph.firstChild!, start + value.length)
    window.getSelection()!.removeAllRanges()
    window.getSelection()!.addRange(range)
  }, text)
}

test('look up and save Part 4 words and syntax, reveal translations and revisit the completed source', async ({ page, request }) => {
  const fixture = makeTransformationInput('Part 4 completed review')
  const created = await request.post('/api/passages', { data: fixture })
  expect(created.status()).toBe(201)
  const { id } = await created.json()
  const sentence = 'I wish I had taken your advice about project 1.'
  const translationsApi = `/api/passages/${id}/translations`
  let translationCalls = 0
  let translationsSaved = false
  try {
    expect((await request.get(`/api/passages/${id}/completed`)).status()).toBe(403)
    expect((await request.get(translationsApi)).status()).toBe(403)
    expect((await request.post(translationsApi)).status()).toBe(403)
    for (const [path, input] of [['/api/vocabulary/explain', { term: 'wish', part: 'cached' }], ['/api/syntax/explain', { sentence }]] as const) {
      const blocked = await request.post(path, { data: { ...input, passageId: id, paragraphIndex: 0, startOffset: 0, endOffset: 4 } })
      expect(blocked.status()).toBe(403)
    }
    await page.goto(`/reading/${id}?review=1`)
    await expect(page.getByRole('alert')).toContainText('全問に回答すると')
    await page.getByRole('link', { name: 'この教材を解く →' }).click()
    await expect(page.locator('article')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /日本語訳/ })).toHaveCount(0)
    await page.route(`**${translationsApi}`, async route => {
      if (route.request().method() === 'POST') {
        translationCalls++
        if (translationCalls === 1) return route.fulfill({ status: 502, json: { data: { message: '日本語訳を完了できませんでした。' } } })
        translationsSaved = true
      }
      await route.fulfill({ json: { passageId: id, paragraphs: translationsSaved ? Array.from({ length: 6 }, (_, index) => `設問${index + 1}の日本語訳です。`) : null, model: translationsSaved ? 'gpt-6-luna' : null } })
    })
    for (let index = 1; index <= 6; index++) await page.getByRole('textbox', { name: `設問${index}の回答`, exact: true }).fill('wish that I had taken')
    await page.getByRole('button', { name: '6問まとめて回答する' }).press('Enter')
    await expect(page.getByRole('heading', { name: '採点結果：6問中6問正解' })).toBeVisible()
    await expect(page.locator('article p[data-paragraph]')).toHaveCount(6)
    await expect(page.locator('#paragraph-0')).toHaveText(sentence)
    const completed = await (await request.get(`/api/passages/${id}/completed`)).json()
    expect(completed.text.split('\n\n')[0]).toBe(sentence)

    await page.getByRole('button', { name: '日本語訳を作成する', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('日本語訳を完了できませんでした。')
    await page.getByRole('button', { name: '日本語訳の作成を再試行する', exact: true }).press('Enter')
    await expect(page.locator('.paragraph-translation')).toHaveCount(0)
    await page.getByRole('button', { name: '日本語訳を表示', exact: true }).press('Enter')
    await expect(page.locator('.paragraph-translation')).toHaveCount(6)
    await page.getByRole('button', { name: '日本語訳を隠す', exact: true }).click()

    const explanation = { ...vocabularyExplanation, expression: 'wish', kind: 'word', meaning: '実際とは異なることを望む' }
    await page.route('**/api/vocabulary/explain', async route => {
      const input = route.request().postDataJSON()
      if (input.part === 'cached') return route.continue()
      expect(input).toMatchObject({ passageId: id, paragraphIndex: 0, startOffset: 2, endOffset: 6 })
      await route.fulfill({ json: { term: 'wish', general: input.part === 'general' ? vocabularyGeneral : null,
        context: { text: sentence, explanation, passageId: id, passagePart: 4, paragraphIndex: 0, isArchived: false }, model: 'gpt-6-luna', savedWordId: null } })
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await selectText(page, 'wish')
    await page.getByRole('button', { name: '意味・使い方', exact: true }).click()
    const wordPanel = page.getByRole('region', { name: '単語・表現の解説', exact: true })
    await expect(wordPanel.getByText(explanation.meaning)).toBeVisible()
    await wordPanel.getByRole('button', { name: '解説と単語を保存する' }).click()
    const savedWord = wordPanel.getByRole('link', { name: /単語詳細を見る/ })
    await expect(savedWord).toBeVisible()
    const wordUrl = (await savedWord.getAttribute('href'))!
    await wordPanel.getByRole('button', { name: '設問に戻る' }).click()
    await expect(page.getByRole('heading', { name: '採点結果：6問中6問正解' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

    await page.setViewportSize({ width: 1280, height: 900 })
    await page.route('**/api/syntax/explain', route => route.fulfill({ json: {
      input: route.request().postDataJSON(), contextText: sentence, sourceTitle: fixture.title, passagePart: 4, isArchived: false,
      analysis: syntaxAnalysis, model: 'gpt-6-luna', savedId: null, analysisSaved: false,
    } }))
    await selectText(page, sentence)
    await page.getByRole('button', { name: '構文解説', exact: true }).click()
    await page.getByRole('button', { name: '構文解説を保存する' }).click()
    const savedSyntax = page.getByRole('link', { name: /保存した構文解説を見る/ })
    await expect(savedSyntax).toBeVisible()
    const syntaxUrl = (await savedSyntax.getAttribute('href'))!
    for (const url of [wordUrl, syntaxUrl]) {
      await page.goto(url)
      const sourceLink = page.getByRole('link', { name: /元の教材・段落を見る/ })
      await expect(sourceLink).toHaveAttribute('href', `/reading/${id}?review=1#paragraph-0`)
      await sourceLink.click()
      await expect(page.locator('#paragraph-0')).toHaveText(sentence)
      await expect(page.getByRole('textbox', { name: /設問\dの回答/ })).toHaveCount(0)
      await page.getByRole('button', { name: '日本語訳を表示', exact: true }).click()
      await expect(page.locator('.paragraph-translation')).toHaveCount(6)
    }
    expect(translationCalls).toBe(2)
    await page.getByRole('link', { name: 'この教材を解く →' }).click()
    await expect(page.getByRole('textbox', { name: /設問\dの回答/ })).toHaveCount(6)
    await expect(page.locator('article')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /日本語訳/ })).toHaveCount(0)
  } finally { await request.delete(`/api/passages/${id}`) }
})
