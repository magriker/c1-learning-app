import { expect, it } from 'vitest'
import { createPassage, MaterialValidationError } from '../../server/services/materials'
import { getPracticePassage } from '../../server/services/passages'
import { submitPassageAnswers } from '../../server/services/attempts'
import { createTestDatabase } from '../helpers/database'
import { makeGappedTextInput } from '../helpers/gapped-text'

it('registers canonical shared A-G candidates and six answers, hides solutions and grades the saved set', async () => {
  const database = await createTestDatabase()
  try {
    const input = makeGappedTextInput()
    input.text = input.text.replaceAll('\n', '\r\n')
    input.paragraphOptions!.reverse()
    // Per-question choices and correctness flags cannot override the shared candidates.
    input.questions.forEach(question => { question.options = [{ label: 'A', text: 'Untrusted per-question choice' }] })
    const { id } = await createPassage(input, database.prisma)
    const stored = await database.prisma.passage.findUniqueOrThrow({ where: { id }, include: { questions: { orderBy: { order: 'asc' }, include: { options: { orderBy: { order: 'asc' } } } } } })
    expect(stored.part).toBe(7)
    expect(stored.text).not.toContain('\r')
    for (const [index, question] of stored.questions.entries()) {
      expect(question.options.map(option => option.label)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G'])
      expect(question.options.map(option => option.text)).toEqual(stored.questions[0]!.options.map(option => option.text))
      expect(question.options.filter(option => option.isCorrect).map(option => option.label)).toEqual([input.questions[index]!.correctOptionLabel])
    }
    const practice = (await getPracticePassage(id, database.prisma))!
    expect(JSON.stringify(practice)).not.toMatch(/"(?:isCorrect|explanation|evidence|correctOptionLabel)"\s*:/)
    const answers = practice.questions.map((question, index) => ({ questionId: question.id, selectedOptionId: question.options.find(option => option.label === input.questions[index]!.correctOptionLabel)!.id }))
    expect(await submitPassageAnswers({ passageId: id, answers }, database.prisma)).toMatchObject({ totalQuestions: 6, correctCount: 6 })
    expect(await database.prisma.attempt.count()).toBe(6)
  } finally { await database.cleanup() }
})

it('rejects malformed gaps, candidates and answer keys before writing any records', async () => {
  const database = await createTestDatabase()
  try {
    const input = makeGappedTextInput()
    const invalid = [
      { ...input, text: input.text.replace('[[6]]', '[[5]]') },
      { ...input, text: input.text.replace('\n\n[[1]]\n\n', ' [[1]] ') },
      { ...input, text: `[[1]]\n\n${input.text.replace('[[1]]\n\n', '')}` },
      { ...input, questions: input.questions.slice(0, 5) },
      ...[{ correctOptionLabel: 'H' }, { correctOptionLabel: 'B' }, { explanation: '' }].map(change => ({ ...input, questions: [{ ...input.questions[0], ...change }, ...input.questions.slice(1)] })),
      { ...input, paragraphOptions: input.paragraphOptions!.slice(0, 6) },
      ...[{ text: '' }, { text: '[[1]]' }, { label: 'B' }, { text: input.paragraphOptions![1]!.text }].map(change => ({ ...input, paragraphOptions: [{ ...input.paragraphOptions![0], ...change }, ...input.paragraphOptions!.slice(1)] })),
    ]
    for (const body of invalid) await expect(createPassage(body, database.prisma)).rejects.toBeInstanceOf(MaterialValidationError)
    expect(await database.prisma.passage.count()).toBe(0)
    expect(await database.prisma.question.count()).toBe(0)
    expect(await database.prisma.questionOption.count()).toBe(0)
  } finally { await database.cleanup() }
})
