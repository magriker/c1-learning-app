import OpenAI from 'openai'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestDatabase } from '../helpers/database'
import { makePassageInput } from '../helpers/material'
import { createPassage, archivePassage } from '../../server/services/materials'
import { getPracticePassage } from '../../server/services/passages'
import { getPassageTranslations, generatePassageTranslations } from '../../server/services/translations'
import { createPrismaClient } from '../../server/utils/create-prisma'
import { passageTextHash, readPassageTranslations } from '../../server/utils/passage-translations'
import { getVocabularyDetail, saveVocabulary } from '../../server/services/vocabulary'
import { explainVocabulary } from '../../server/services/vocabulary-generation'
import { vocabularyGeneral, vocabularyExplanation } from '../helpers/vocabulary'
import { PART_THREE_SAMPLE_ID, seedPartThreeSample } from '../../prisma/seed-part-three'
import { seedPartOneSample } from '../../prisma/seed-part-one'
import { seedPartTwoSample } from '../../prisma/seed-part-two'
import { submitPassageAnswers } from '../../server/services/attempts'

describe('saved paragraph translations independent of vocabulary generation', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>
  beforeEach(async () => { database = await createTestDatabase() })
  afterEach(async () => { await database?.cleanup() })
  async function material() {
    const input = makePassageInput('Translation source')
    input.text = 'We must take local conditions into account.\n\nThe account is detailed.'
    return createPassage(input, database.prisma)
  }
  const translated = { translations: [{ paragraphIndex: 1, japanese: '説明は詳しい。' }, { paragraphIndex: 0, japanese: '地域の状況を考慮しなければならない。' }] }
  const response = (content: unknown = translated) => ({ status: 'completed' as const, output_text: JSON.stringify(content) })

  it('translates only the source paragraphs, aligns explicit indexes, saves once and survives reconnect/archive', async () => {
    const passage = await material()
    const before = await database.prisma.passage.findUniqueOrThrow({ where: { id: passage.id } })
    const createResponse = vi.fn(async (_request: unknown) => response())
    expect((await getPassageTranslations(passage.id, database.prisma)).paragraphs).toBeNull()
    const result = await generatePassageTranslations(passage.id, database.prisma, { apiKey: 'SECRET', createResponse })
    expect(result.paragraphs).toEqual(['地域の状況を考慮しなければならない。', '説明は詳しい。'])
    const request = createResponse.mock.calls[0]![0] as { input: string }
    expect(JSON.parse(request.input)).toEqual({ paragraphs: [
      { paragraphIndex: 0, text: 'We must take local conditions into account.' }, { paragraphIndex: 1, text: 'The account is detailed.' },
    ] })
    expect(JSON.stringify(createResponse.mock.calls)).not.toContain('SECRET')
    expect(request.input).not.toMatch(/prompt|correctOption|explanation|SECRET/)
    await expect(generatePassageTranslations(passage.id, database.prisma, { apiKey: '', createResponse })).resolves.toEqual(result)
    expect(createResponse).toHaveBeenCalledTimes(1)
    const after = await database.prisma.passage.findUniqueOrThrow({ where: { id: passage.id } })
    expect(after.text).toBe(before.text)
    expect(JSON.parse(after.translationJson!)).toMatchObject({ model: 'gpt-6-luna', paragraphs: result.paragraphs })
    expect(after).not.toHaveProperty('translationModel')
    expect(await database.prisma.question.count()).toBe(6)
    expect(await database.prisma.attempt.count()).toBe(0)
    expect(JSON.stringify(await getPracticePassage(passage.id, database.prisma))).not.toMatch(/translationJson|isCorrect|explanation|evidence/)
    await archivePassage(passage.id, database.prisma)
    await database.prisma.$disconnect()
    const reopened = createPrismaClient(database.url)
    try { expect(await getPassageTranslations(passage.id, reopened)).toEqual(result) } finally { await reopened.$disconnect() }
  })

  it('keeps original material usable after failures and retries without storing partial translations', async () => {
    const passage = await material()
    await expect(generatePassageTranslations(passage.id, database.prisma, { apiKey: '' })).rejects.toMatchObject({ statusCode: 503 })
    for (const content of [{}, null, { translations: translated.translations.slice(0, 1) },
      { translations: [translated.translations[0], translated.translations[0]] },
      { translations: [{ paragraphIndex: 0, japanese: '' }, translated.translations[0]] },
      { translations: [{ paragraphIndex: -1, japanese: '不正' }, translated.translations[0]] }]) {
      await expect(generatePassageTranslations(passage.id, database.prisma, { apiKey: 'test', createResponse: async () => response(content) })).rejects.toMatchObject({ statusCode: 502 })
      expect((await getPassageTranslations(passage.id, database.prisma)).paragraphs).toBeNull()
    }
    expect((await getPracticePassage(passage.id, database.prisma))?.questions).toHaveLength(6)
    await expect(generatePassageTranslations(passage.id, database.prisma, { apiKey: 'test', createResponse: async () => response() })).resolves.toHaveProperty('paragraphs')
  })

  it('shares concurrent requests for the same passage and ignores client-supplied translation data', async () => {
    const passage = await material()
    let finish!: (value: ReturnType<typeof response>) => void, started!: () => void
    const ready = new Promise<void>(resolve => { started = resolve })
    const createResponse = vi.fn(() => new Promise<ReturnType<typeof response>>(resolve => { finish = resolve; started() }))
    const first = generatePassageTranslations(passage.id, database.prisma, { apiKey: 'test', createResponse })
    await ready
    const second = generatePassageTranslations(passage.id, database.prisma, { apiKey: 'test', createResponse })
    finish(response())
    expect((await Promise.all([first, second]))[0]).toEqual(await second)
    expect(createResponse).toHaveBeenCalledTimes(1)
    expect(readPassageTranslations('different source', JSON.stringify({ sourceHash: passageTextHash('old source'), paragraphs: ['古い訳'] }))).toBeNull()
    expect(readPassageTranslations('source', 'invalid json')).toBeNull()
  })

  it('refuses to save a translation if the source changes during generation', async () => {
    const passage = await material()
    await expect(generatePassageTranslations(passage.id, database.prisma, { apiKey: 'test', createResponse: async () => {
      await database.prisma.passage.update({ where: { id: passage.id }, data: { text: 'A different source.' } })
      return response()
    } })).rejects.toMatchObject({ statusCode: 409 })
    expect((await getPassageTranslations(passage.id, database.prisma)).paragraphs).toBeNull()
  })

  it.each([
    { part: 1, seed: seedPartOneSample },
    { part: 2, seed: seedPartTwoSample },
    { part: 3, seed: seedPartThreeSample },
  ])('translates the completed Part $part passage after submission and reuses it for the same answer key', async ({ part, seed }) => {
    const { id } = await seed(database.prisma)
    const passage = await getPracticePassage(id, database.prisma)
    const createResponse = vi.fn(async (request: { input?: unknown }) => {
      const { paragraphs } = JSON.parse(String(request.input))
      return response({
        translations: paragraphs.map(({ paragraphIndex }: { paragraphIndex: number }) => ({
          paragraphIndex, japanese: `第${paragraphIndex + 1}段落の訳`,
        })),
      })
    })
    await expect(getPassageTranslations(id, database.prisma)).rejects.toMatchObject({ statusCode: 403 })
    await expect(generatePassageTranslations(id, database.prisma, { apiKey: 'test', createResponse })).rejects.toMatchObject({ statusCode: 403 })
    expect(createResponse).not.toHaveBeenCalled()
    const result = await submitPassageAnswers({
      passageId: id, answers: passage!.questions.map(question => part === 1
        ? { questionId: question.id, selectedOptionId: question.options[0]!.id }
        : { questionId: question.id, enteredWord: 'wrong' }),
    }, database.prisma)
    const saved = await generatePassageTranslations(id, database.prisma, { apiKey: 'test', createResponse })
    expect(JSON.parse(String(createResponse.mock.calls[0]![0].input))).toEqual({
      paragraphs: result.completedText!.split('\n\n').map((text, paragraphIndex) => ({ text, paragraphIndex })),
    })
    expect(saved.paragraphs).toHaveLength(3)
    await expect(generatePassageTranslations(id, database.prisma, { apiKey: '', createResponse })).resolves.toEqual(saved)
    expect(createResponse).toHaveBeenCalledTimes(1)
    expect((await getPracticePassage(id, database.prisma))?.text).toContain('[[1]]')
  })

  it('rejects stale Part 3 translations when an answer changes, including during generation', async () => {
    await seedPartThreeSample(database.prisma)
    const id = PART_THREE_SAMPLE_ID
    const passage = await getPracticePassage(id, database.prisma)
    await submitPassageAnswers({
      passageId: id, answers: passage!.questions.map(question => ({ questionId: question.id, enteredWord: 'wrong' })),
    }, database.prisma)
    const translated = { translations: Array.from({ length: 3 }, (_, paragraphIndex) => ({ paragraphIndex, japanese: `第${paragraphIndex + 1}段落の訳` })) }
    await generatePassageTranslations(id, database.prisma, { apiKey: 'test', createResponse: async () => response(translated) })
    await database.prisma.question.update({ where: { id: passage!.questions[0]!.id }, data: { acceptedWordsJson: '["available"]' } })
    expect((await getPassageTranslations(id, database.prisma)).paragraphs).toBeNull()
    const changingSource = async () => {
      await database.prisma.question.update({ where: { id: passage!.questions[0]!.id }, data: { acceptedWordsJson: '["accessible"]' } })
      return response(translated)
    }
    await expect(generatePassageTranslations(id, database.prisma, { apiKey: 'test', createResponse: changingSource }))
      .rejects.toMatchObject({ statusCode: 409, code: 'SOURCE_CHANGED' })
  })

  it('sanitizes provider errors, handles incomplete/invalid JSON and does not remove the passage', async () => {
    const passage = await material()
    for (const value of [{ status: 'incomplete' as const, output_text: '{}' }, { status: 'completed' as const, output_text: 'not-json' }]) {
      await expect(generatePassageTranslations(passage.id, database.prisma, { apiKey: 'test', createResponse: async () => value })).rejects.toMatchObject({ statusCode: 502 })
    }
    for (const failure of [new OpenAI.AuthenticationError(401, {}, 'SECRET', new Headers()), new OpenAI.APIConnectionTimeoutError({ message: 'SECRET' }), new Error('SECRET')]) {
      try {
        await generatePassageTranslations(passage.id, database.prisma, { apiKey: 'SECRET', createResponse: async () => { throw failure } })
        expect.fail('Expected an error')
      } catch (error) { expect(String(error)).not.toContain('SECRET'); expect(JSON.stringify(error)).not.toContain('SECRET') }
    }
    await expect(getPassageTranslations('missing', database.prisma)).rejects.toMatchObject({ statusCode: 404 })
    expect(await database.prisma.passage.count()).toBe(1)
  })

  it('uses saved paragraph translations in vocabulary details without generating the excerpt translation again; keeps legacy data', async () => {
    const passage = await material()
    await generatePassageTranslations(passage.id, database.prisma, { apiKey: 'test', createResponse: async () => response() })
    const text = 'We must take local conditions into account.'
    const input = { term: 'account', passageId: passage.id, paragraphIndex: 0, startOffset: text.indexOf('account'), endOffset: text.indexOf('account') + 7 }
    const createResponse = vi.fn(async (_request: unknown) => response({ general: vocabularyGeneral, context: { ...vocabularyExplanation, translation: 'This unrequested translation must be discarded.' } }))
    const preview = await explainVocabulary(input, database.prisma, { apiKey: 'test', createResponse })
    const request = createResponse.mock.calls[0]![0] as { text: { format: { schema: { properties: { context: { properties: object } } } } } }
    expect(request.text.format.schema.properties.context.properties).not.toHaveProperty('translation')
    expect(preview.context?.explanation).not.toHaveProperty('translation')
    expect(preview.context?.paragraphTranslation).toBe('地域の状況を考慮しなければならない。')
    const legacy = { ...vocabularyExplanation, translation: '過去の保存済みの訳' }
    const word = await saveVocabulary({ ...input, general: vocabularyGeneral, explanation: legacy }, database.prisma)
    const saved = (await getVocabularyDetail(word.id, database.prisma))!
    expect(saved.contexts[0]?.explanation?.translation).toBe('過去の保存済みの訳')
    expect(saved.contexts[0]?.paragraphTranslation).toBe('地域の状況を考慮しなければならない。')
    expect((await explainVocabulary(input, database.prisma, { apiKey: '' })).context?.paragraphTranslation).toBe(saved.contexts[0]?.paragraphTranslation)
  })
})
