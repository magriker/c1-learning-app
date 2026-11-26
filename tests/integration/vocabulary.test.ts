import OpenAI from 'openai'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestDatabase } from '../helpers/database'
import { makePassageInput } from '../helpers/material'
import { vocabularyExplanation, vocabularyGeneral } from '../helpers/vocabulary'
import { createPassage, archivePassage } from '../../server/services/materials'
import { getVocabularyDetail, listVocabulary, resolveVocabularyInput, saveVocabulary } from '../../server/services/vocabulary'
import { explainVocabulary } from '../../server/services/vocabulary-generation'
import { createPrismaClient } from '../../server/utils/create-prisma'

describe('vocabulary explanations and saved contexts', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>
  beforeEach(async () => { database = await createTestDatabase() })
  afterEach(async () => { await database?.cleanup() })
  const completed = (body = { general: vocabularyGeneral, context: vocabularyExplanation }) => ({ status: 'completed' as const, output_text: JSON.stringify(body) })

  async function source() {
    const material = makePassageInput('Context source')
    material.text = 'We must take local conditions into account. A second account follows.\n\nAnother paragraph.'
    const passage = await createPassage(material, database.prisma)
    const startOffset = material.text.indexOf('account')
    return { term: 'account', passageId: passage.id, paragraphIndex: 0, startOffset, endOffset: startOffset + 7 }
  }

  it('derives source text and title on the server, and sends no answers, history, IDs or secrets to the provider', async () => {
    const input = await source()
    const createResponse = vi.fn(async (_request: unknown) => completed())
    const preview = await explainVocabulary({ ...input, contextText: 'forged', sourceTitle: 'forged' }, database.prisma, { apiKey: 'SECRET', createResponse })
    expect(preview.context).toMatchObject({ sourceTitle: 'Context source', text: 'We must take local conditions into account. A second account follows.', explanation: vocabularyExplanation })
    expect(createResponse).toHaveBeenCalledWith(expect.objectContaining({ model: 'gpt-6-luna', store: false, max_output_tokens: 7000 }))
    const request = createResponse.mock.calls[0]![0]
    const serialized = JSON.stringify(request)
    expect(serialized).not.toContain('SECRET')
    expect(serialized).not.toContain(input.passageId)
    expect(serialized).not.toContain('forged')
    expect(serialized).not.toContain('correctOptionLabel')
    expect(await database.prisma.vocabularyWord.count()).toBe(0)
    expect(await database.prisma.attempt.count()).toBe(0)
  })

  it('rejects forged selection ranges and invalid input before any provider call or write', async () => {
    const input = await source()
    const createResponse = vi.fn(async () => completed())
    for (const body of [null, {}, { term: 'x'.repeat(101) }, { term: 'a '.repeat(11) }, { term: 'account', contextText: 'unrelated' },
      { ...input, term: 'other' }, { ...input, paragraphIndex: -1 }, { ...input, startOffset: 0.5 }, { ...input, endOffset: 99999 },
      { ...input, passageId: 'missing' }, { term: 'account', startOffset: 0 }, { term: 'account', contextText: 4 }]) {
      await expect(explainVocabulary(body, database.prisma, { apiKey: 'SECRET', createResponse })).rejects.toMatchObject({ statusCode: expect.any(Number) })
    }
    expect(createResponse).not.toHaveBeenCalled()
    expect(await database.prisma.vocabularyWord.count()).toBe(0)
  })

  it('saves idempotently, shares general explanations, distinguishes occurrences and persists through archive/reconnect', async () => {
    const input = await source()
    const payload = { ...input, general: vocabularyGeneral, explanation: vocabularyExplanation }
    const saved = await saveVocabulary(payload, database.prisma)
    expect((await saveVocabulary({ ...payload, term: ' ACCOUNT ' }, database.prisma)).id).toBe(saved.id)
    const secondStart = 'We must take local conditions into account. A second '.length
    await saveVocabulary({ ...payload, startOffset: secondStart, endOffset: secondStart + 7 }, database.prisma)
    await saveVocabulary({ term: 'account', contextText: 'She gave an account of the event.', general: vocabularyGeneral, explanation: { ...vocabularyExplanation, kind: 'word' } }, database.prisma)
    expect(await database.prisma.vocabularyWord.count()).toBe(1)
    expect(await database.prisma.vocabularyContext.count()).toBe(3)
    await archivePassage(input.passageId, database.prisma)
    await database.prisma.$disconnect()
    const reopened = createPrismaClient(database.url)
    try {
      const detail = (await getVocabularyDetail(saved.id, reopened))!
      expect(detail.general).toEqual(vocabularyGeneral)
      expect(detail.contexts.filter(context => context.passageId).every(context => context.isArchived)).toBe(true)
      expect((await explainVocabulary(input, reopened, { apiKey: '' })).context?.isArchived).toBe(true)
      expect((await listVocabulary(reopened))[0]).toMatchObject({ id: saved.id, contextCount: 3, meaning: '説明・記述' })
      expect(await reopened.attempt.count()).toBe(0)
    } finally { await reopened.$disconnect() }
  })

  it('reuses saved explanations without an API key and requests only new contextual content', async () => {
    const input = await source()
    await saveVocabulary({ ...input, general: vocabularyGeneral, explanation: vocabularyExplanation }, database.prisma)
    const createResponse = vi.fn(async (_request: unknown) => completed())
    await expect(explainVocabulary(input, database.prisma, { apiKey: '', createResponse })).resolves.toHaveProperty('general', vocabularyGeneral)
    await explainVocabulary({ term: 'account' }, database.prisma, { apiKey: '', createResponse })
    expect(createResponse).not.toHaveBeenCalled()
    await explainVocabulary({ term: 'account', contextText: 'She gave an account of the event.' }, database.prisma, { apiKey: 'test', createResponse })
    const request = createResponse.mock.calls[0]![0] as { text: { format: { schema: { properties: Record<string, unknown> } } } }
    expect(Object.keys(request.text.format.schema.properties)).toEqual(['context'])
    expect(await database.prisma.vocabularyContext.count()).toBe(1)
  })

  it('keeps words and provenance on failure and fills missing explanations on retry without duplication', async () => {
    const input = await source()
    await expect(explainVocabulary(input, database.prisma, { apiKey: '' })).rejects.toMatchObject({ statusCode: 503 })
    const saved = await saveVocabulary(input, database.prisma)
    expect(saved.general).toBeNull()
    expect(saved.contexts[0]!.explanation).toBeNull()
    const preview = await explainVocabulary(input, database.prisma, { apiKey: 'test', createResponse: async () => completed() })
    await saveVocabulary({ ...input, general: preview.general, explanation: preview.context!.explanation }, database.prisma)
    const detail = (await getVocabularyDetail(saved.id, database.prisma))!
    expect(detail.general).toEqual(vocabularyGeneral)
    expect(detail.contexts[0]!.explanation).toEqual(vocabularyExplanation)
    expect(detail.contexts).toHaveLength(1)
  })

  it('rejects malformed explanations and rolls back word creation if context insertion fails', async () => {
    const input = await source()
    await expect(saveVocabulary({ ...input, general: {} }, database.prisma)).rejects.toMatchObject({ statusCode: 400 })
    await expect(saveVocabulary({ ...input, explanation: { ...vocabularyExplanation, kind: ['word'] } }, database.prisma)).rejects.toMatchObject({ statusCode: 400 })
    await expect(saveVocabulary({ term: 'account', explanation: vocabularyExplanation }, database.prisma)).rejects.toMatchObject({ statusCode: 400 })
    await database.prisma.$executeRawUnsafe(`CREATE TRIGGER reject_context BEFORE INSERT ON "VocabularyContext" BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;`)
    await expect(saveVocabulary({ ...input, general: vocabularyGeneral, explanation: vocabularyExplanation }, database.prisma)).rejects.toThrow()
    expect(await database.prisma.vocabularyWord.count()).toBe(0)
    expect(await database.prisma.vocabularyContext.count()).toBe(0)
  })

  it('rejects invalid provider responses, sanitizes failures and releases the generation lock', async () => {
    for (const response of [{ status: 'incomplete' as const, output_text: '{}' }, { status: 'completed' as const, output_text: '' }, { status: 'completed' as const, output_text: 'invalid' }, completed({ general: {} as typeof vocabularyGeneral, context: vocabularyExplanation })]) {
      await expect(explainVocabulary({ term: 'account' }, database.prisma, { apiKey: 'test', createResponse: async () => response })).rejects.toMatchObject({ statusCode: 502 })
    }
    for (const error of [new OpenAI.AuthenticationError(401, {}, 'SECRET', new Headers()), new OpenAI.APIConnectionTimeoutError({ message: 'SECRET' }), new Error('SECRET')]) {
      try {
        await explainVocabulary({ term: 'account' }, database.prisma, { apiKey: 'SECRET', createResponse: async () => { throw error } })
        expect.fail('Expected provider failure')
      } catch (failure) { expect(String(failure)).not.toContain('SECRET'); expect(JSON.stringify(failure)).not.toContain('SECRET') }
    }
    await expect(explainVocabulary({ term: 'account' }, database.prisma, { apiKey: 'test', createResponse: async () => completed() })).resolves.toHaveProperty('general')
  })

  it('rejects concurrent provider calls and releases the lock after completion', async () => {
    let finish!: (response: ReturnType<typeof completed>) => void
    let started!: () => void
    const ready = new Promise<void>(resolve => { started = resolve })
    const first = explainVocabulary({ term: 'account' }, database.prisma, {
      apiKey: 'test', createResponse: () => new Promise(resolve => { finish = resolve; started() }),
    })
    await ready
    const second = vi.fn(async () => completed())
    await expect(explainVocabulary({ term: 'other' }, database.prisma, { apiKey: 'test', createResponse: second })).rejects.toMatchObject({ statusCode: 409 })
    expect(second).not.toHaveBeenCalled()
    finish(completed()); await first
    await expect(explainVocabulary({ term: 'other' }, database.prisma, { apiKey: 'test', createResponse: second })).resolves.toHaveProperty('general')
  })

  it('returns cached content without a provider call, including partially saved explanations', async () => {
    const input = await source()
    const createResponse = vi.fn(async () => completed())
    const empty = await explainVocabulary({ ...input, part: 'cached' }, database.prisma, { apiKey: '', createResponse })
    expect(empty.general).toBeNull()
    expect(empty.context?.explanation).toBeNull()
    await saveVocabulary({ ...input, general: vocabularyGeneral }, database.prisma)
    const cached = await explainVocabulary({ ...input, part: 'cached' }, database.prisma, { apiKey: '', createResponse })
    expect(cached.general).toEqual(vocabularyGeneral)
    expect(cached.context?.explanation).toBeNull()
    expect(createResponse).not.toHaveBeenCalled()
    await expect(explainVocabulary({ ...input, part: 'invalid' }, database.prisma, { apiKey: 'test', createResponse })).rejects.toMatchObject({ statusCode: 400 })
    await expect(explainVocabulary({ term: 'account', part: 'context' }, database.prisma, { apiKey: 'test', createResponse })).rejects.toMatchObject({ statusCode: 400 })
  })

  it('runs independent context/general requests concurrently and limits duplicate requests for each part', async () => {
    const input = await source()
    let finishContext!: (value: ReturnType<typeof completed>) => void
    let startedContext!: () => void
    const ready = new Promise<void>(resolve => { startedContext = resolve })
    const contextCall = vi.fn((_request: unknown) => new Promise<ReturnType<typeof completed>>(resolve => { finishContext = resolve; startedContext() }))
    const pending = explainVocabulary({ ...input, part: 'context' }, database.prisma, { apiKey: 'test', createResponse: contextCall })
    await ready
    const generalCall = vi.fn(async (_request: unknown) => completed())
    const general = await explainVocabulary({ ...input, part: 'general' }, database.prisma, { apiKey: 'test', createResponse: generalCall })
    expect(general.general).toEqual(vocabularyGeneral)
    expect(general.context?.explanation).toBeNull()
    const generalRequest = generalCall.mock.calls[0]![0] as { input: string, text: { format: { schema: { properties: object } } } }
    expect(JSON.parse(generalRequest.input)).toEqual({ term: 'account' })
    expect(Object.keys(generalRequest.text.format.schema.properties)).toEqual(['general'])
    const duplicate = vi.fn(async () => completed())
    await expect(explainVocabulary({ ...input, part: 'context' }, database.prisma, { apiKey: 'test', createResponse: duplicate })).rejects.toMatchObject({ statusCode: 409 })
    finishContext(completed())
    const context = await pending
    expect(context.context?.explanation).toEqual(vocabularyExplanation)
    expect(context.general).toBeNull()
    const contextRequest = contextCall.mock.calls[0]![0] as { max_output_tokens: number, text: { format: { schema: { properties: object } } } }
    expect(Object.keys(contextRequest.text.format.schema.properties)).toEqual(['context'])
    expect(contextRequest.max_output_tokens).toBe(2000)
    expect(duplicate).not.toHaveBeenCalled()
    expect(await database.prisma.vocabularyWord.count()).toBe(0)
  })

  it('preserves and saves a successful context when general generation fails, then retries just the missing part', async () => {
    const input = await source()
    const preview = await explainVocabulary({ ...input, part: 'context' }, database.prisma, { apiKey: 'test', createResponse: async () => completed() })
    await expect(explainVocabulary({ ...input, part: 'general' }, database.prisma, { apiKey: 'test', createResponse: async () => { throw new Error('private provider detail') } })).rejects.toMatchObject({ statusCode: 502 })
    const saved = await saveVocabulary({ ...input, explanation: preview.context?.explanation }, database.prisma)
    expect(saved.general).toBeNull()
    expect(saved.contexts[0]?.explanation).toEqual(vocabularyExplanation)
    const retry = vi.fn(async (_request: unknown) => completed())
    const result = await explainVocabulary({ ...input, part: 'general' }, database.prisma, { apiKey: 'test', createResponse: retry })
    await saveVocabulary({ ...input, general: result.general }, database.prisma)
    expect((await getVocabularyDetail(saved.id, database.prisma))?.contexts[0]?.explanation).toEqual(vocabularyExplanation)
    expect(Object.keys((retry.mock.calls[0]![0] as any).text.format.schema.properties)).toEqual(['general'])
    expect(await database.prisma.vocabularyContext.count()).toBe(1)
  })
})
