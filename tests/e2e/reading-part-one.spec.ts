import { expect, test, type Page } from '@playwright/test'
import { syntaxAnalysis } from '../helpers/syntax'
import { vocabularyExplanation, vocabularyGeneral } from '../helpers/vocabulary'

const sampleId = 'sample-street-trees-part-one-v1'
const title = 'Giving street trees a chance'
const sentence = 'What matters is whether the trees reach a size at which they can cast shade over the places people actually walk.'
const term = 'cast shade'
const explanation = { ...vocabularyExplanation, expression: term, kind: 'collocation', meaning: '日陰をつくる', explanation: 'ここでは、木が歩道に日陰をつくることを表します。' }

async function selectInFirstParagraph(page: Page, selection: string) {
  await page.locator('#paragraph-0').evaluate((paragraph, text) => {
    paragraph.scrollIntoView({ block: 'center' })
    const start = paragraph.textContent!.indexOf(text)
    const range = document.createRange()
    range.setStart(paragraph.firstChild!, start)
    range.setEnd(paragraph.firstChild!, start + text.length)
    window.getSelection()!.removeAllRanges()
    window.getSelection()!.addRange(range)
  }, selection)
}

test('choose Part 1, complete all eight gaps, and see the saved results in history', async ({ page, request }) => {
  await page.goto('/reading')
  await expect(page.getByRole('link', { name: 'Part 5 · 長文読解' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('link', { name: title })).toHaveCount(0)
  await page.getByRole('link', { name: 'Part 1 · 4択穴埋め' }).click()
  await expect(page.getByRole('link', { name: 'Part 1 · 4択穴埋め' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('link', { name: 'More than a loan: a library of things' })).toHaveCount(0)
  await page.getByRole('link', { name: title }).click()
  await expect(page.getByRole('heading', { name: '設問（8問）' })).toBeVisible()
  await expect(page.getByRole('button', { name: /空欄\dの設問へ移動/ })).toHaveCount(8)

  const passage = await (await request.get(`/api/passages/${sampleId}`)).json()
  expect(passage.part).toBe(1)
  expect(passage.questions).toHaveLength(8)
  expect(JSON.stringify(passage)).not.toMatch(/"(?:isCorrect|explanation|evidence)"\s*:/)
  const ssr = await (await request.get(`/reading/${sampleId}`)).text()
  expect(ssr).not.toContain('cast shade は')
  expect((await request.get(`/api/passages/${sampleId}/completed`)).status()).toBe(403)
  for (const [path, input] of [['/api/syntax/explain', { sentence }], ['/api/vocabulary/explain', { term, part: 'cached' }]] as const) {
    const response = await request.post(path, {
      data: { ...input, passageId: sampleId, paragraphIndex: 0, startOffset: 0, endOffset: 5 },
    })
    expect(response.status()).toBe(403)
    expect((await response.json()).data.code).toBe('PASSAGE_NOT_COMPLETED')
  }
  await expect(page.locator('article')).not.toContainText('[[1]]')
  const submit = page.getByRole('button', { name: '8問まとめて回答する' })
  await expect(submit).toBeDisabled()
  await expect(page.getByRole('radio').first()).toBeEnabled()

  await page.setViewportSize({ width: 390, height: 844 })
  const gap = page.getByRole('button', { name: '空欄2の設問へ移動' })
  await gap.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Gap 2', exact: true })).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  const correct = [0, 1, 2, 3, 2, 0, 3, 1]
  const questions = page.locator('.questions > li')
  for (let index = 0; index < correct.length; index++) {
    await questions.nth(index).getByRole('radio').nth(index === 7 ? 0 : correct[index]!).check()
  }
  await expect(submit).toBeEnabled()
  await submit.click()
  await expect(page.getByRole('heading', { name: '採点結果：8問中7問正解' })).toBeVisible()
  await expect(page.getByText('cast shade は', { exact: false })).toBeVisible()
  await expect(page.getByRole('heading', { name: '正答を入れた本文' })).toBeVisible()
  await expect(page.locator('#paragraph-0')).toContainText(sentence)
  await expect(page.locator('article')).toContainText('That may call for fewer new trees')
  const { text } = await (await request.get(`/api/passages/${sampleId}/completed`)).json()
  const contextText = text.split('\n\n')[0]
  expect(contextText).toContain(sentence)
  const practiceAfterSubmission = await (await request.get(`/api/passages/${sampleId}`)).json()
  expect(practiceAfterSubmission.text).toContain('[[1]]')
  expect(practiceAfterSubmission.text).not.toContain(sentence)
  const offset = contextText.indexOf(sentence)
  const forged = sentence.replace('cast shade', 'make noise')
  const invalid = await request.post('/api/syntax', { data: {
    sentence: forged, passageId: sampleId, paragraphIndex: 0,
    startOffset: offset, endOffset: offset + forged.length,
  } })
  expect(invalid.status()).toBe(400)

  await page.route('**/api/vocabulary/explain', async route => {
    const input = route.request().postDataJSON()
    if (input.part === 'cached') return route.continue()
    await route.fulfill({ json: {
      term,
      general: input.part === 'general' ? vocabularyGeneral : null,
      context: { text: contextText, explanation, passageId: sampleId, passagePart: 1, sourceTitle: title, isArchived: false, paragraphIndex: 0 },
      model: 'gpt-6-luna', savedWordId: null,
    } })
  })
  await selectInFirstParagraph(page, term)
  await page.getByRole('button', { name: '意味・使い方', exact: true }).click()
  await expect(page.getByRole('region', { name: '単語・表現の解説' }).getByText(explanation.meaning, { exact: false }).first()).toBeVisible()
  await page.getByRole('button', { name: '解説と単語を保存する' }).click()
  const wordLink = page.getByRole('link', { name: /単語詳細を見る/ })
  await expect(wordLink).toBeVisible()
  const wordUrl = (await wordLink.getAttribute('href'))!
  await page.getByRole('button', { name: '設問に戻る' }).click()

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.route('**/api/syntax/explain', route => route.fulfill({ json: {
    input: route.request().postDataJSON(), contextText, sourceTitle: title, passagePart: 1,
    isArchived: false, analysis: syntaxAnalysis, model: 'gpt-6-luna', savedId: null, analysisSaved: false,
  } }))
  await selectInFirstParagraph(page, sentence)
  await page.getByRole('button', { name: '構文解説', exact: true }).click()
  await expect(page.getByRole('heading', { name: '文の骨格' })).toBeVisible()
  await page.getByRole('button', { name: '構文解説を保存する' }).click()
  const syntaxLink = page.getByRole('link', { name: /保存した構文解説を見る/ })
  await expect(syntaxLink).toBeVisible()
  const syntaxUrl = (await syntaxLink.getAttribute('href'))!

  await page.getByRole('link', { name: '回答履歴を見る' }).click()
  await expect(page.locator('.history-entry').filter({ hasText: `Part 1 · ${title}` })).toHaveCount(8)
  const history = await (await request.get('/api/attempts')).json()
  const entries = history.entries.filter((entry: { passageId: string }) => entry.passageId === sampleId)
  expect(entries).toHaveLength(8)
  expect(entries.every((entry: { passagePart: number }) => entry.passagePart === 1)).toBe(true)
  expect(entries.filter((entry: { isCorrect: boolean }) => entry.isCorrect)).toHaveLength(7)

  for (const url of [wordUrl, syntaxUrl]) {
    await page.goto(url)
    const sourceLink = page.getByRole('link', { name: /元の教材・段落を見る/ })
    await expect(sourceLink).toHaveAttribute('href', `/reading/${sampleId}?review=1#paragraph-0`)
    await sourceLink.click()
    await expect(page.locator('#paragraph-0')).toContainText(sentence)
    await expect(page.getByRole('radio')).toHaveCount(0)
  }
  await page.getByRole('link', { name: /この教材を解く/ }).click()
  await expect(page.getByRole('button', { name: /空欄\dの設問へ移動/ })).toHaveCount(8)
  await expect(page.locator('article')).not.toContainText(sentence)
})
