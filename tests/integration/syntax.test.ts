import OpenAI from 'openai'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestDatabase } from '../helpers/database'
import { makePassageInput } from '../helpers/material'
import { syntaxAnalysis, syntaxSentence } from '../helpers/syntax'
import { createPassage, archivePassage } from '../../server/services/materials'
import { saveSyntax, getSyntaxDetail, listSyntaxEntries } from '../../server/services/syntax'
import { explainSyntax } from '../../server/services/syntax-generation'
import { createPrismaClient } from '../../server/utils/create-prisma'

describe('sentence syntax explanations with provenance', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>
  beforeEach(async () => { database = await createTestDatabase() })
  afterEach(async () => { await database?.cleanup() })
  const completed = (analysis: unknown = syntaxAnalysis) => ({ status: 'completed' as const, output_text: JSON.stringify(analysis) })
  async function source() {
    const material = makePassageInput('Syntax source')
    material.text = `Introduction. ${syntaxSentence}\n\nAnother paragraph.`
    const passage = await createPassage(material, database.prisma)
    return { sentence: syntaxSentence, passageId: passage.id, paragraphIndex: 0, startOffset: 14, endOffset: 14 + syntaxSentence.length }
  }
  it('sends only the sentence and surrounding text to the requested model, and does not save on lookup', async () => {
    const input = await source(), createResponse = vi.fn(async (_request: unknown) => completed())
    const result = await explainSyntax({ ...input, sourceTitle: 'Forged title', contextText: 'Forged text' }, database.prisma, { apiKey: 'SECRET', createResponse })
    expect(result.sourceTitle).toBe('Syntax source')
    expect(result.analysis).toEqual(syntaxAnalysis)
    expect(result.analysisSaved).toBe(false)
    const request = createResponse.mock.calls[0]![0] as { input: string }
    expect(JSON.parse(request.input)).toEqual({ sentence: syntaxSentence, excerpt: `Introduction. ${syntaxSentence}`, startOffset: 14, endOffset: 14 + syntaxSentence.length })
    expect(createResponse).toHaveBeenCalledWith(expect.objectContaining({ model: 'gpt-6-luna', store: false, max_output_tokens: 6000 }))
    expect(JSON.stringify(createResponse.mock.calls)).not.toMatch(/SECRET|Forged|correctOptionLabel/)
    expect(request.input).not.toContain(input.passageId)
    expect(await database.prisma.syntaxEntry.count()).toBe(0)
    expect(await database.prisma.attempt.count()).toBe(0)
  })
  it('rejects source spoofing and invalid ranges before provider requests or writes', async () => {
    const input = await source(), createResponse = vi.fn(async () => completed())
    for (const body of [null, [], {}, { ...input, sentence: 'x'.repeat(1201) }, { ...input, sentence: '別の文章' }, { ...input, sentence: 'forged' },
      { ...input, passageId: 'missing' }, { ...input, paragraphIndex: -1 }, { ...input, paragraphIndex: 99 }, { ...input, startOffset: 14.5 }, { ...input, endOffset: 99999 }]) {
      await expect(explainSyntax(body, database.prisma, { apiKey: 'test', createResponse })).rejects.toMatchObject({ statusCode: expect.any(Number) })
    }
    expect(createResponse).not.toHaveBeenCalled()
    expect(await database.prisma.syntaxEntry.count()).toBe(0)
  })
  it('saves once, stores model metadata inside JSON, reuses without an API key and preserves archived source/reconnect', async () => {
    const input = await source()
    const saved = await saveSyntax({ ...input, analysis: syntaxAnalysis, model: 'forged' }, database.prisma)
    expect((await saveSyntax({ ...input, analysis: syntaxAnalysis }, database.prisma)).savedId).toBe(saved.savedId)
    const row = await database.prisma.syntaxEntry.findUniqueOrThrow({ where: { id: saved.savedId! } })
    expect(JSON.parse(row.analysisJson!)).toEqual({ model: 'gpt-6-luna', analysis: syntaxAnalysis })
    const createResponse = vi.fn(async () => completed())
    expect((await explainSyntax(input, database.prisma, { apiKey: '', createResponse })).analysisSaved).toBe(true)
    expect(createResponse).not.toHaveBeenCalled()
    await archivePassage(input.passageId, database.prisma)
    await database.prisma.$disconnect()
    const reopened = createPrismaClient(database.url)
    try {
      expect((await getSyntaxDetail(saved.savedId!, reopened))?.isArchived).toBe(true)
      expect((await listSyntaxEntries(reopened))[0]).toMatchObject({ sentence: syntaxSentence, hasAnalysis: true })
      expect(await reopened.syntaxEntry.count()).toBe(1)
      expect(await reopened.attempt.count()).toBe(0)
    } finally { await reopened.$disconnect() }
  })
  it('keeps source-only entries after failure and enables saving a newly generated analysis on retry', async () => {
    const input = await source()
    await expect(explainSyntax(input, database.prisma, { apiKey: '' })).rejects.toMatchObject({ statusCode: 503 })
    const pending = await saveSyntax(input, database.prisma)
    expect(pending.analysis).toBeNull()
    const result = await explainSyntax(input, database.prisma, { apiKey: 'test', createResponse: async () => completed() })
    expect(result.savedId).toBe(pending.savedId)
    expect(result.analysisSaved).toBe(false)
    await saveSyntax({ ...input, analysis: result.analysis }, database.prisma)
    expect((await getSyntaxDetail(pending.savedId!, database.prisma))?.analysis).toEqual(syntaxAnalysis)
    expect(await database.prisma.syntaxEntry.count()).toBe(1)
  })
  it('validates saved/generated structure and supports fragments without inventing a complete skeleton', async () => {
    const input = await source()
    for (const analysis of [{}, { ...syntaxAnalysis, mainClauses: [] }, { ...syntaxAnalysis, isCompleteSentence: 'true' }, { ...syntaxAnalysis, examples: [] }, { ...syntaxAnalysis, modifiers: [{ text: 'x' }] }]) {
      await expect(saveSyntax({ ...input, analysis }, database.prisma)).rejects.toMatchObject({ statusCode: 400 })
      await expect(explainSyntax(input, database.prisma, { apiKey: 'test', createResponse: async () => completed(analysis) })).rejects.toMatchObject({ statusCode: 502 })
    }
    const fragment = { ...syntaxAnalysis, isCompleteSentence: false, mainClauses: [], note: '文の一部なので主節を特定できません。' }
    expect((await explainSyntax(input, database.prisma, { apiKey: 'test', createResponse: async () => completed(fragment) })).analysis?.isCompleteSentence).toBe(false)
    expect(await database.prisma.syntaxEntry.count()).toBe(0)
  })
  it('sanitizes failed/incomplete provider responses and releases the active-call guard', async () => {
    const input = await source()
    for (const response of [{ status: 'incomplete' as const, output_text: '{}' }, { status: 'completed' as const, output_text: 'bad-json' }]) {
      await expect(explainSyntax(input, database.prisma, { apiKey: 'test', createResponse: async () => response })).rejects.toMatchObject({ statusCode: 502 })
    }
    for (const error of [new OpenAI.AuthenticationError(401, {}, 'SECRET', new Headers()), new OpenAI.APIConnectionTimeoutError({ message: 'SECRET' }), new Error('SECRET')]) {
      try { await explainSyntax(input, database.prisma, { apiKey: 'SECRET', createResponse: async () => { throw error } }); expect.fail('Expected failure') }
      catch (failure) { expect(String(failure)).not.toContain('SECRET'); expect(JSON.stringify(failure)).not.toContain('SECRET') }
    }
    let finish!: (value: ReturnType<typeof completed>) => void, started!: () => void
    const ready = new Promise<void>(resolve => { started = resolve })
    const pending = explainSyntax(input, database.prisma, { apiKey: 'test', createResponse: () => new Promise(resolve => { finish = resolve; started() }) })
    await ready
    await expect(explainSyntax(input, database.prisma, { apiKey: 'test' })).rejects.toMatchObject({ statusCode: 409 })
    finish(completed()); await pending
    await expect(explainSyntax(input, database.prisma, { apiKey: 'test', createResponse: async () => completed() })).resolves.toHaveProperty('analysis')
  })
})
