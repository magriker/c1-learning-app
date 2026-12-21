import { expect, test, type Page } from '@playwright/test'
import { syntaxAnalysis } from '../helpers/syntax'
import { vocabularyExplanation, vocabularyGeneral } from '../helpers/vocabulary'

const title = 'What a catalogue can tell us'
const sampleId = 'sample-museum-catalogue-part-three-v1'
const sentence = 'Without that distinction, an apparently precise record can be deeply misleading.'

async function selectPassageText(page: Page, text: string) {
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

test('show stems before grading and save the words entered for Part 3', async ({ page, request }) => {
  const passage = await (await request.get(`/api/passages/${sampleId}`)).json()
  expect(passage.questions.map((q: { wordStem: string }) => q.wordStem)).toEqual([
    'ACCESS', 'LEAD', 'CONSIST', 'RELY', 'DISTINCT', 'DISSEMINATE', 'ACCOUNT', 'PRESERVE',
  ])
  expect(JSON.stringify(passage.questions)).not.toMatch(/"(?:acceptedWordsJson|acceptedWords|explanation)"\s*:/)
  expect(await (await request.get(`/reading/${sampleId}`)).text()).not.toContain('misleading は')
  const translationApi = `/api/passages/${sampleId}/translations`
  expect((await request.get(translationApi)).status()).toBe(403)
  expect((await request.post(translationApi)).status()).toBe(403)
  expect((await request.get(`/api/passages/${sampleId}/completed`)).status()).toBe(403)
  for (const [path, data] of [['/api/syntax/explain', { sentence }], ['/api/vocabulary/explain', { term: 'misleading', part: 'cached' }]] as const) {
    const locked = await request.post(path, {
      data: { ...data, passageId: sampleId, paragraphIndex: 0, startOffset: 0, endOffset: 5 },
    })
    expect(locked.status()).toBe(403)
  }
  let translationCalls = 0
  await page.route(`**${translationApi}`, async route => {
    if (route.request().method() === 'POST') translationCalls++
    await route.fulfill({ json: {
      passageId: sampleId, paragraphs: translationCalls ? ['第1段落の日本語訳です。', '第2段落の日本語訳です。', '第3段落の日本語訳です。'] : null,
      model: translationCalls ? 'gpt-6-luna' : null,
    } })
  })
  await page.goto('/reading')
  await page.getByRole('link', { name: 'Part 3 · 語形変化' }).click()
  await expect(page.getByRole('link', { name: 'Part 3 · 語形変化' })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('link', { name: title }).click()
  const inputs = page.getByRole('textbox', { name: /空欄\dの回答/ })
  const submit = page.getByRole('button', { name: '8問まとめて回答する' })
  await expect(inputs).toHaveCount(8)
  await expect(inputs.first()).toBeEnabled()
  await expect(page.locator('article')).toContainText('ACCESS')
  await expect(submit).toBeDisabled()
  await expect(page.getByRole('button', { name: /日本語訳/ })).toHaveCount(0)

  const answers = passage.questions.map((q: { id: string }) => ({ questionId: q.id, enteredWord: 'accessible' }))
  const invalid = await request.post('/api/attempts', { data: {
    passageId: sampleId, answers: [{ ...answers[0], enteredWord: 'not accessible' }, ...answers.slice(1)],
  } })
  expect(invalid.status()).toBe(400)

  await page.setViewportSize({ width: 390, height: 844 })
  await inputs.first().fill(' ACCESSIBLE ')
  await inputs.first().press('Tab')
  await expect(page.getByRole('textbox', { name: /空欄2の回答.*LEAD/ })).toBeFocused()
  const words = ['ACCESSIBLE', 'misleading', 'inconsistency', 'reliable', 'distinction', 'dissemination', 'accountability', 'preservation']
  for (let index = 1; index < words.length; index++) await inputs.nth(index).fill(words[index]!)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await expect(submit).toBeEnabled()
  await submit.press('Enter')
  await expect(page.getByRole('heading', { name: '採点結果：8問中7問正解' })).toBeVisible()
  await expect(page.locator('article')).toContainText('produced unreliable results')
  await expect(page.getByText('元の単語：RELY', { exact: true })).toBeVisible()
  await expect(page.getByText(/否定の un-/)).toBeVisible()

  await page.getByRole('button', { name: '日本語訳を作成する' }).press('Enter')
  await expect(page.locator('.paragraph-translation')).toHaveCount(0)
  await page.getByRole('button', { name: '日本語訳を表示' }).press('Enter')
  await expect(page.locator('#paragraph-0 + .paragraph-translation')).toHaveText('第1段落の日本語訳です。')
  await page.getByRole('button', { name: '日本語訳を隠す' }).press('Enter')
  await expect(page.locator('.paragraph-translation')).toHaveCount(0)

  const completed = await (await request.get(`/api/passages/${sampleId}/completed`)).json()
  const contextText = completed.text.split('\n\n')[0]
  expect(contextText).toContain(sentence)
  const explanation = { ...vocabularyExplanation, expression: 'misleading', kind: 'word', meaning: '誤解を招く' }
  await page.route('**/api/vocabulary/explain', async route => {
    const input = route.request().postDataJSON()
    if (input.part === 'cached') return route.continue()
    await route.fulfill({ json: {
      term: 'misleading', general: input.part === 'general' ? vocabularyGeneral : null,
      context: { text: contextText, explanation, passageId: sampleId, passagePart: 3, isArchived: false, paragraphIndex: 0 },
      model: 'gpt-6-luna', savedWordId: null,
    } })
  })
  await selectPassageText(page, 'misleading')
  await page.getByRole('button', { name: '意味・使い方', exact: true }).click()
  const wordPanel = page.getByRole('region', { name: '単語・表現の解説', exact: true })
  await expect(wordPanel.getByText(explanation.meaning, { exact: false })).toBeVisible()
  await wordPanel.getByRole('button', { name: '解説と単語を保存する' }).click()
  const savedWord = wordPanel.getByRole('link', { name: /単語詳細を見る/ })
  await expect(savedWord).toBeVisible()
  const wordUrl = (await savedWord.getAttribute('href'))!
  await wordPanel.getByRole('button', { name: '設問に戻る' }).click()

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.route('**/api/syntax/explain', route => route.fulfill({ json: {
    input: route.request().postDataJSON(), contextText, sourceTitle: title, passagePart: 3, isArchived: false,
    analysis: syntaxAnalysis, model: 'gpt-6-luna', savedId: null, analysisSaved: false,
  } }))
  await selectPassageText(page, sentence)
  await page.getByRole('button', { name: '構文解説', exact: true }).click()
  await page.getByRole('button', { name: '構文解説を保存する' }).click()
  const savedSyntax = page.getByRole('link', { name: /保存した構文解説を見る/ })
  await expect(savedSyntax).toBeVisible()
  const syntaxUrl = (await savedSyntax.getAttribute('href'))!

  await page.getByRole('link', { name: /回答履歴を見る/ }).click()
  const rows = page.locator('.history-entry').filter({ hasText: `Part 3 · ${title}` })
  await expect(rows).toHaveCount(8)
  await expect(rows.filter({ hasText: '空欄4' })).toContainText('入力した回答：reliable')
  await expect(rows.filter({ hasText: '空欄4' })).toContainText('不正解')

  for (const url of [wordUrl, syntaxUrl]) {
    await page.goto(url)
    const source = page.getByRole('link', { name: /元の教材・段落を見る/ })
    await expect(source).toHaveAttribute('href', `/reading/${sampleId}?review=1#paragraph-0`)
    await source.click()
    await expect(page.locator('#paragraph-0')).toContainText(sentence)
    await page.getByRole('button', { name: '日本語訳を表示' }).click()
    await expect(page.locator('.paragraph-translation')).toHaveCount(3)
  }
  expect(translationCalls).toBe(1)
  await page.getByRole('link', { name: /この教材を解く/ }).click()
  await expect(inputs).toHaveCount(8)
  await expect(page.getByRole('button', { name: /日本語訳/ })).toHaveCount(0)
})
