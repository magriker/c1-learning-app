import { expect, it, vi } from 'vitest'
import { seedPartFourSample } from '../../prisma/seed-part-four'
import { getCompletedClozeText } from '../../server/services/cloze-review'
import { submitPassageAnswers } from '../../server/services/attempts'
import { generatePassageTranslations, getPassageTranslations } from '../../server/services/translations'
import { resolveVocabularyInput, saveVocabulary, getVocabularyDetail } from '../../server/services/vocabulary'
import { resolveSyntaxInput, saveSyntax, getSyntaxDetail } from '../../server/services/syntax'
import { createTestDatabase } from '../helpers/database'
import { vocabularyExplanation } from '../helpers/vocabulary'
import { syntaxAnalysis } from '../helpers/syntax'

it('locks Part 4 review until all questions are answered and persists explanations and six sentence translations', async () => {
  const database = await createTestDatabase()
  try {
    const sample = await seedPartFourSample(database.prisma)
    const questions = await database.prisma.question.findMany({ where: { passageId: sample.id }, orderBy: { order: 'asc' } })
    const sentence = 'I wish I had taken your advice.'
    const source = { passageId: sample.id, paragraphIndex: 0, startOffset: 2, endOffset: 6, term: 'wish' }
    const syntax = { passageId: sample.id, paragraphIndex: 0, startOffset: 0, endOffset: sentence.length, sentence }
    const createResponse = vi.fn(async (request: { input?: unknown }) => {
      const { paragraphs } = JSON.parse(String(request.input))
      return { status: 'completed' as const, output_text: JSON.stringify({ translations: paragraphs.map(({ paragraphIndex }: { paragraphIndex: number }) => ({ paragraphIndex, japanese: `設問${paragraphIndex + 1}の訳` })) }) }
    })
    expect(await getCompletedClozeText(sample, database.prisma)).toBeNull()
    await expect(resolveVocabularyInput(source, database.prisma)).rejects.toMatchObject({ statusCode: 403 })
    await expect(saveSyntax({ ...syntax, analysis: syntaxAnalysis }, database.prisma)).rejects.toMatchObject({ statusCode: 403 })
    await expect(getPassageTranslations(sample.id, database.prisma)).rejects.toMatchObject({ statusCode: 403 })
    await expect(generatePassageTranslations(sample.id, database.prisma, { apiKey: 'test', createResponse })).rejects.toMatchObject({ statusCode: 403 })
    expect(createResponse).not.toHaveBeenCalled()
    // Older or incomplete history must not unlock the remaining sentences.
    await database.prisma.attempt.createMany({ data: questions.slice(0, 5).map(question => ({ questionId: question.id, enteredWord: 'wish I had ignored', isCorrect: false, categorySnapshot: question.category })) })
    expect(await getCompletedClozeText(sample, database.prisma)).toBeNull()
    const result = await submitPassageAnswers({ passageId: sample.id, answers: questions.map((question, index) => ({ questionId: question.id, enteredWord: index === 0 ? 'wish I had ignored' : JSON.parse(question.acceptedWordsJson!)[0] })) }, database.prisma)
    expect(result.correctCount).toBe(5)
    expect(result.completedText?.split('\n\n')).toHaveLength(6)
    expect(result.completedText?.split('\n\n')[0]).toBe(sentence)
    expect(await getCompletedClozeText(sample, database.prisma)).toBe(result.completedText)
    expect((await resolveVocabularyInput(source, database.prisma)).source.text).toBe(sentence)
    expect((await resolveSyntaxInput(syntax, database.prisma)).contextText).toBe(sentence)
    await expect(resolveSyntaxInput({ ...syntax, sentence: 'I wish I had ignored your advice.' }, database.prisma)).rejects.toMatchObject({ statusCode: 400 })
    const word = await saveVocabulary({ ...source, explanation: { ...vocabularyExplanation, expression: 'wish', kind: 'word' } }, database.prisma)
    expect((await getVocabularyDetail(word.id, database.prisma))?.contexts[0]).toMatchObject({ text: sentence, passagePart: 4, paragraphIndex: 0 })
    const savedSyntax = await saveSyntax({ ...syntax, analysis: syntaxAnalysis }, database.prisma)
    expect((await getSyntaxDetail(savedSyntax.savedId!, database.prisma))?.contextText).toBe(sentence)
    const translated = await generatePassageTranslations(sample.id, database.prisma, { apiKey: 'test', createResponse })
    expect(translated.paragraphs).toHaveLength(6)
    expect(JSON.parse(String(createResponse.mock.calls[0]![0].input))).toEqual({ paragraphs: result.completedText!.split('\n\n').map((text, paragraphIndex) => ({ text, paragraphIndex })) })
    await expect(generatePassageTranslations(sample.id, database.prisma, { apiKey: '', createResponse })).resolves.toEqual(translated)
    expect(createResponse).toHaveBeenCalledTimes(1)
    expect((await getPassageTranslations(sample.id, database.prisma)).paragraphs).toEqual(translated.paragraphs)
    const stored = await database.prisma.passage.findUniqueOrThrow({ where: { id: sample.id } })
    expect(stored.text).toBe('')
    expect(stored.translationJson).toBeTruthy()
    await database.prisma.question.update({ where: { id: questions[0]!.id }, data: { acceptedWordsJson: '["wish that I had taken"]' } })
    expect((await getPassageTranslations(sample.id, database.prisma)).paragraphs).toBeNull()
    await expect(generatePassageTranslations(sample.id, database.prisma, { apiKey: 'test', createResponse: async request => {
      await database.prisma.question.update({ where: { id: questions[0]!.id }, data: { targetSentence: 'I [[1]] your advice earlier.' } })
      return createResponse(request)
    } })).rejects.toMatchObject({ statusCode: 409, code: 'SOURCE_CHANGED' })
    expect((await getPassageTranslations(sample.id, database.prisma)).paragraphs).toBeNull()
  } finally { await database.cleanup() }
}, 60000)
