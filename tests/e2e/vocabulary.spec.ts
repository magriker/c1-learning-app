import { expect, test, type Page } from '@playwright/test'
import { makePassageInput } from '../helpers/material'
import { vocabularyExplanation, vocabularyGeneral } from '../helpers/vocabulary'

const contextText = 'We must take local conditions into account before introducing a new system. A second account follows.'
async function selectText(page: Page, text: string) {
  await expect(page.locator('.questions input').first()).toBeEnabled()
  await page.locator('#paragraph-0').evaluate(paragraph => paragraph.scrollIntoView({ block: 'start' }))
  const paragraphBefore = await page.locator('#paragraph-0').boundingBox()
  const points = await page.locator('#paragraph-0').evaluate((paragraph, selectedText) => {
    const textNode = paragraph.firstChild!, start = paragraph.textContent!.indexOf(selectedText)
    const first = document.createRange(), last = document.createRange()
    first.setStart(textNode, start); first.setEnd(textNode, start + 1)
    last.setStart(textNode, start + selectedText.length - 1); last.setEnd(textNode, start + selectedText.length)
    const a = first.getBoundingClientRect(), b = last.getBoundingClientRect()
    return { x1: a.left + 0.1, y1: a.top + a.height / 2, x2: b.right + 0.1, y2: b.top + b.height / 2 }
  }, text)
  await page.mouse.move(points.x1, points.y1)
  await page.mouse.down()
  await page.mouse.move(points.x2, points.y2, { steps: 12 })
  await page.mouse.up()
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(text)
  await expect(page.getByRole('button', { name: '意味・使い方', exact: true })).toBeVisible()
  expect(await page.locator('#paragraph-0').boundingBox()).toEqual(paragraphBefore)
}

test('drag a word, inspect an explanation, save it and revisit it without losing answers or scroll', async ({ page, request }) => {
  const material = makePassageInput('Vocabulary source for browser test')
  material.text = `${contextText}\n\nAnother paragraph about learning.`
  const passageId = (await (await request.post('/api/passages', { data: material })).json()).id
  let wordId = '', calls = 0
  let releaseGeneral!: () => void
  const generalGate = new Promise<void>(resolve => { releaseGeneral = resolve })
  await page.route('**/api/vocabulary/explain', async route => {
    calls++
    const input = route.request().postDataJSON()
    expect(input.term).toBe('account')
    expect(input.passageId).toBe(passageId)
    expect(contextText.slice(input.startOffset, input.endOffset)).toBe('account')
    if (input.part === 'general') await generalGate
    await route.fulfill({ json: { term: input.term, general: input.part === 'general' ? vocabularyGeneral : null, model: input.part === 'cached' ? null : 'gpt-6-luna', savedWordId: null, context: { text: contextText, passageId, sourceTitle: material.title, paragraphIndex: 0, startOffset: input.startOffset, endOffset: input.endOffset, isArchived: false, explanation: input.part === 'context' ? vocabularyExplanation : null } } })
  })
  try {
    await page.goto(`/reading/${passageId}`)
    const choice = page.locator('.questions > li').first().getByRole('radio').nth(1)
    await choice.check()
    const scroll = await page.locator('.questions-pane').evaluate(element => { element.scrollTop = 180; return element.scrollTop })
    await selectText(page, 'account')
    await page.getByRole('button', { name: '意味・使い方', exact: true }).click()
    await expect(page.getByRole('heading', { name: '今回の文脈', exact: true })).toBeVisible()
    await expect(page.getByText('〜を考慮に入れる', { exact: false })).toBeVisible()
    await expect(page.locator('.questions-pane')).toBeHidden()
    await expect.poll(() => calls).toBe(3)
    await expect(page.getByText('単語そのものの詳しい解説を作成しています…', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '解説と単語を保存する', exact: true })).toBeDisabled()
    releaseGeneral()
    await expect(page.getByRole('heading', { name: '名詞：説明・記述', exact: true })).toBeVisible()
    await expect(page.getByText('〜を考慮に入れる', { exact: false })).toBeVisible()
    expect((await (await request.get('/api/vocabulary')).json()).some((word: { term: string }) => word.term === 'account')).toBe(false)
    await page.getByRole('button', { name: '解説と単語を保存する', exact: true }).click()
    await expect(page.getByText('保存しました。', { exact: false })).toBeVisible()
    wordId = (await (await request.get('/api/vocabulary')).json()).find((word: { term: string }) => word.term === 'account').id
    await page.getByRole('button', { name: '設問に戻る', exact: true }).click()
    await expect(choice).toBeChecked()
    expect(await page.locator('.questions-pane').evaluate(element => element.scrollTop)).toBe(scroll)
    await page.goto('/vocabulary')
    await page.getByRole('link', { name: 'account', exact: true }).click()
    await expect(page.getByRole('heading', { name: '今回の文脈', exact: true })).toBeVisible()
    await page.getByText('類義語・ニュアンスの違い', { exact: true }).click()
    await expect(page.getByText('account は経緯、description は様子や特徴に焦点を当てます。', { exact: true })).toBeVisible()
    expect(calls).toBe(3)
    await page.reload()
    await expect(page.getByText('〜を考慮に入れる', { exact: false })).toBeVisible()
    expect((await (await request.get(`/api/vocabulary/${wordId}`)).json()).contexts).toHaveLength(1)
    await request.post('/api/vocabulary', { data: { term: 'account', contextText: 'She gave an account of the event.', explanation: { ...vocabularyExplanation, expression: 'account', kind: 'word', meaning: '出来事の説明' } } })
    await page.reload()
    await expect(page.getByText('出来事の説明', { exact: false })).toBeVisible()
    const detail = await (await request.get(`/api/vocabulary/${wordId}`)).json()
    await page.getByLabel('出会った文脈', { exact: true }).selectOption(detail.contexts.find((item: { passageId: string }) => item.passageId === passageId).id)
    await expect(page.getByText('〜を考慮に入れる', { exact: false })).toBeVisible()
    expect(calls).toBe(3)
    await page.screenshot({ path: 'test-results/vocabulary-detail.png', fullPage: true })
    await page.getByRole('link', { name: '元の教材・段落を見る →', exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`/reading/${passageId}#paragraph-0$`))
  } finally { releaseGeneral(); await request.delete(`/api/passages/${passageId}`) }
})

test('failed explanation can save the word and source; retry later updates the same saved entry', async ({ page, request }) => {
  const failedContext = 'The context concerns perseverance.'
  await page.goto('/vocabulary')
  await page.getByLabel('単語・表現（必須）', { exact: true }).fill('perseverance')
  await page.getByLabel('その単語を含む前後の英文（任意）', { exact: true }).fill(failedContext)
  await page.getByRole('button', { name: '解説を見る', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveCount(2)
  await expect(page.getByRole('alert').first()).toContainText('OPENAI_API_KEY')
  await page.getByRole('button', { name: '単語と出典だけ保存する', exact: true }).click()
  await page.getByRole('link', { name: '単語詳細を見る →', exact: true }).click()
  await expect(page.getByText('この文脈の解説はまだありません。', { exact: true })).toBeVisible()
  await page.route('**/api/vocabulary/explain', route => route.fulfill({ json: {
    term: 'perseverance', general: vocabularyGeneral, model: 'gpt-6-luna', savedWordId: null,
    context: { text: failedContext, passageId: null, sourceTitle: null, paragraphIndex: null, startOffset: null, endOffset: null, isArchived: false, explanation: vocabularyExplanation },
  } }))
  await page.getByRole('button', { name: '文脈の解説を取得する', exact: true }).click()
  await page.getByRole('button', { name: '単語そのものの解説を取得する', exact: true }).click()
  await page.getByRole('button', { name: '解説と単語を保存する', exact: true }).click()
  await expect(page.getByText('〜を考慮に入れる', { exact: false })).toBeVisible()
  const words = (await (await request.get('/api/vocabulary')).json()).filter((word: { term: string }) => word.term === 'perseverance')
  expect(words).toHaveLength(1)
  expect((await (await request.get(`/api/vocabulary/${words[0].id}`)).json()).contexts).toHaveLength(1)
})

test('phrases work in the mobile panel and invalid source requests are rejected', async ({ page, request }) => {
  const sampleId = 'sample-library-of-things-v1'
  expect((await request.post('/api/vocabulary', { data: { term: 'wrong', passageId: sampleId, paragraphIndex: 0, startOffset: 0, endOffset: 5 } })).status()).toBe(400)
  expect((await request.get('/api/vocabulary/missing')).status()).toBe(404)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/reading/${sampleId}`)
  await page.route('**/api/vocabulary/explain', route => route.fulfill({ status: 503, json: { data: { message: 'テスト用の生成失敗' } } }))
  await selectText(page, 'library of things')
  await page.getByRole('button', { name: '意味・使い方', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('テスト用の生成失敗')
  await expect(page.getByRole('button', { name: '設問に戻る', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/vocabulary-mobile.png' })
  await page.getByRole('button', { name: '設問に戻る', exact: true }).click()
  await expect(page.getByRole('heading', { name: '設問（6問）', exact: true })).toBeVisible()
})

test('keeps a successful context and retries only failed general content, then saves both', async ({ page, request }) => {
  const input = { term: 'resilience', contextText: 'Her resilience helped her recover.' }
  const context = { text: input.contextText, passageId: null, sourceTitle: null, paragraphIndex: null, startOffset: null, endOffset: null, isArchived: false, explanation: null as unknown }
  const explanation = { ...vocabularyExplanation, expression: 'resilience', kind: 'word', meaning: '立ち直る力' }
  const calls = { cached: 0, context: 0, general: 0 }
  await page.route('**/api/vocabulary/explain', async route => {
    const part = route.request().postDataJSON().part as keyof typeof calls
    calls[part]++
    if (part === 'general' && calls.general === 1) return route.fulfill({ status: 429, json: { data: { message: '詳しい解説の生成を再試行してください。' } } })
    await route.fulfill({ json: { term: input.term, savedWordId: null, model: 'gpt-6-luna', general: part === 'general' ? vocabularyGeneral : null, context: { ...context, explanation: part === 'context' ? explanation : null } } })
  })
  await page.goto('/vocabulary')
  await page.getByLabel('単語・表現（必須）', { exact: true }).fill(input.term)
  await page.getByLabel('その単語を含む前後の英文（任意）', { exact: true }).fill(input.contextText)
  await page.getByRole('button', { name: '解説を見る', exact: true }).click()
  await expect(page.getByText('立ち直る力', { exact: false })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('詳しい解説の生成を再試行')
  await page.getByRole('button', { name: '解説と単語を保存する', exact: true }).click()
  await expect(page.getByText('保存しました。', { exact: false })).toBeVisible()
  const partial = (await (await request.get('/api/vocabulary')).json()).find((word: { term: string }) => word.term === input.term)
  const detail = await (await request.get(`/api/vocabulary/${partial.id}`)).json()
  expect(detail.general).toBeNull()
  expect(detail.contexts[0].explanation.meaning).toBe('立ち直る力')
  await page.getByRole('button', { name: '単語そのものの解説を再試行する', exact: true }).click()
  await expect(page.getByRole('heading', { name: '名詞：説明・記述', exact: true })).toBeVisible()
  await expect(page.locator('.vocabulary-explanation').getByText('立ち直る力', { exact: false })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(calls).toEqual({ cached: 1, context: 1, general: 2 })
  await page.getByRole('button', { name: '解説と単語を保存する', exact: true }).click()
  await expect(page.getByText('保存しました。', { exact: false })).toBeVisible()
  const saved = await (await request.get(`/api/vocabulary/${partial.id}`)).json()
  expect(saved.general).toEqual(vocabularyGeneral)
  expect(saved.contexts).toHaveLength(1)
  expect(saved.contexts[0].explanation.meaning).toBe('立ち直る力')
})

test('shows saved general content immediately and only retries a failed context', async ({ page, request }) => {
  const input = { term: 'nuance', contextText: 'The nuance is important.' }
  await request.post('/api/vocabulary', { data: { term: input.term, general: vocabularyGeneral } })
  let contextCalls = 0, generalCalls = 0
  await page.route('**/api/vocabulary/explain', async route => {
    const body = route.request().postDataJSON()
    if (body.part === 'cached') return route.continue()
    if (body.part === 'general') { generalCalls++; return route.abort() }
    contextCalls++
    if (contextCalls === 1) return route.fulfill({ status: 502, json: { data: { message: '文脈の解説だけ生成に失敗しました。' } } })
    await route.fulfill({ json: { term: input.term, general: null, model: 'gpt-6-luna', savedWordId: null, context: { text: input.contextText, passageId: null, sourceTitle: null, paragraphIndex: null, startOffset: null, endOffset: null, isArchived: false, explanation: { ...vocabularyExplanation, expression: 'nuance', kind: 'word', meaning: '微妙な違い' } } } })
  })
  await page.goto('/vocabulary')
  await page.getByLabel('単語・表現（必須）', { exact: true }).fill(input.term)
  await page.getByLabel('その単語を含む前後の英文（任意）', { exact: true }).fill(input.contextText)
  await page.getByRole('button', { name: '解説を見る', exact: true }).click()
  await expect(page.getByRole('heading', { name: '名詞：説明・記述', exact: true })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('文脈の解説だけ')
  await page.getByRole('button', { name: '文脈の解説を再試行する', exact: true }).click()
  await expect(page.getByText('微妙な違い', { exact: false })).toBeVisible()
  await expect(page.getByRole('heading', { name: '名詞：説明・記述', exact: true })).toBeVisible()
  expect(contextCalls).toBe(2)
  expect(generalCalls).toBe(0)
})
