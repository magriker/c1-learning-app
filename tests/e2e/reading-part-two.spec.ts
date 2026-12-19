import { expect, test, type Page } from '@playwright/test'
import { syntaxAnalysis } from '../helpers/syntax'
import { vocabularyExplanation, vocabularyGeneral } from '../helpers/vocabulary'

const title = 'What the posters left behind'
const sampleId = 'sample-poster-archive-part-two-v1'
const term = 'not until'
const sentence = 'It was not until we moved a pile of boxes that we discovered an envelope from a touring company.'

async function selectText(page: Page, selection: string) {
  await page.locator('#paragraph-0').evaluate((paragraph, value) => {
    paragraph.scrollIntoView({ block: 'center' })
    const start = paragraph.textContent!.indexOf(value)
    const range = document.createRange()
    range.setStart(paragraph.firstChild!, start)
    range.setEnd(paragraph.firstChild!, start + value.length)
    window.getSelection()!.removeAllRanges()
    window.getSelection()!.addRange(range)
  }, selection)
}

test('grade Part 2, save explanations from the completed passage, and revisit their source', async ({ page, request }) => {
  await page.goto('/reading')
  await page.getByRole('link', { name: 'Part 2 · 1語穴埋め' }).click()
  await expect(page.getByRole('link', { name: 'Part 2 · 1語穴埋め' })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('link', { name: title }).click()
  const inputs = page.getByRole('textbox', { name: /空欄\dの回答/ })
  const submit = page.getByRole('button', { name: '8問まとめて回答する' })
  await expect(inputs).toHaveCount(8)
  await expect(inputs.first()).toBeEnabled()
  await expect(submit).toBeDisabled()
  await expect(page.getByRole('radio')).toHaveCount(0)
  expect(await page.locator('article').innerText()).not.toContain('It was not until')
  const practice = await (await request.get(`/api/passages/${sampleId}`)).json()
  expect(practice.questions.every((q: { options: unknown[] }) => q.options.length === 0)).toBe(true)
  expect(JSON.stringify(practice)).not.toMatch(/acceptedWords|explanation|until/)
  const completedUrl = `/api/passages/${sampleId}/completed`
  expect((await request.get(completedUrl)).status()).toBe(403)
  const source = { passageId: sampleId, paragraphIndex: 0 }
  for (const [path, input] of [['/api/vocabulary/explain', { term, part: 'cached' }], ['/api/syntax/explain', { sentence }]] as const) {
    const response = await request.post(path, { data: { ...input, ...source, startOffset: 0, endOffset: 5 } })
    expect(response.status()).toBe(403)
    expect((await response.json()).data.code).toBe('PASSAGE_NOT_COMPLETED')
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await inputs.first().fill('  WAS  ')
  await inputs.first().press('Tab')
  await expect(inputs.nth(1)).toBeFocused()
  await inputs.nth(1).fill('two words')
  await expect(inputs.nth(1)).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByRole('alert')).toContainText('英単語を1語ずつ')
  const words = ['WAS', 'TILL', 'which', 'nor', 'in', 'or', 'than', 'a']
  for (let index = 1; index < words.length; index++) {
    await inputs.nth(index).fill(words[index]!)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await expect(submit).toBeEnabled()
  const response = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/attempts')
  await submit.press('Enter')
  expect((await response).status()).toBe(201)
  await expect(page.getByRole('heading', { name: '採点結果：8問中7問正解' })).toBeVisible()
  await expect(page.getByText('until / till', { exact: true })).toBeVisible()
  await expect(page.locator('article')).toContainText('It was not until')
  await expect(page.getByRole('heading', { name: '解説', exact: true })).toHaveCount(8)

  const completed = await request.get(completedUrl)
  expect(completed.ok()).toBe(true)
  const { text } = await completed.json()
  const contextText: string = text.split('\n\n')[0]
  expect(contextText).toContain(sentence)
  const wrongSentence = sentence.replace('not until', 'not  till')
  const offset = contextText.indexOf(sentence)
  expect((await request.post('/api/syntax', { data: {
    ...source, sentence: wrongSentence, startOffset: offset, endOffset: offset + wrongSentence.length,
  } })).status()).toBe(400)

  const explanation = { ...vocabularyExplanation, expression: term, kind: 'other', meaning: '〜して初めて' }
  await page.route('**/api/vocabulary/explain', async route => {
    const input = route.request().postDataJSON()
    if (input.part === 'cached') return route.continue()
    await route.fulfill({ json: {
      term,
      general: input.part === 'general' ? vocabularyGeneral : null,
      context: { ...source, text: contextText, explanation, passagePart: 2, sourceTitle: title, isArchived: false },
      model: 'gpt-6-luna', savedWordId: null,
    } })
  })
  await selectText(page, term)
  await page.getByRole('button', { name: '意味・使い方', exact: true }).click()
  const wordPanel = page.getByRole('region', { name: '単語・表現の解説', exact: true })
  await expect(wordPanel.getByText(explanation.meaning, { exact: false })).toBeVisible()
  await wordPanel.getByRole('button', { name: '解説と単語を保存する' }).click()
  const wordLink = wordPanel.getByRole('link', { name: /単語詳細を見る/ })
  await expect(wordLink).toBeVisible()
  const wordUrl = (await wordLink.getAttribute('href'))!
  await wordPanel.getByRole('button', { name: '設問に戻る' }).click()

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.route('**/api/syntax/explain', route => route.fulfill({ json: {
    input: route.request().postDataJSON(), contextText, sourceTitle: title, passagePart: 2,
    isArchived: false, analysis: syntaxAnalysis, model: 'gpt-6-luna', savedId: null, analysisSaved: false,
  } }))
  await selectText(page, sentence)
  await page.getByRole('button', { name: '構文解説', exact: true }).click()
  await expect(page.getByRole('heading', { name: '文の骨格' })).toBeVisible()
  await page.getByRole('button', { name: '構文解説を保存する' }).click()
  const syntaxLink = page.getByRole('link', { name: /保存した構文解説を見る/ })
  await expect(syntaxLink).toBeVisible()
  const syntaxUrl = (await syntaxLink.getAttribute('href'))!

  await page.getByRole('link', { name: /回答履歴を見る/ }).click()
  const entries = page.locator('.history-entry').filter({ hasText: `Part 2 · ${title}` })
  await expect(entries).toHaveCount(8)
  await expect(entries.filter({ hasText: '空欄2' })).toContainText('入力した回答：TILL')
  await expect(entries.filter({ hasText: '空欄8' })).toContainText('不正解')

  for (const url of [wordUrl, syntaxUrl]) {
    await page.goto(url)
    const sourceLink = page.getByRole('link', { name: /元の教材・段落を見る/ })
    await expect(sourceLink).toHaveAttribute('href', `/reading/${sampleId}?review=1#paragraph-0`)
    await sourceLink.click()
    await expect(page.locator('#paragraph-0')).toContainText(sentence)
    await expect(inputs).toHaveCount(0)
  }
  await page.getByRole('link', { name: /この教材を解く/ }).click()
  await expect(inputs).toHaveCount(8)
  await expect(page.locator('article')).not.toContainText(sentence)
})
