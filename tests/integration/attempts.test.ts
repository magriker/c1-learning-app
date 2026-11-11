import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SAMPLE_PASSAGE_ID, seedSample } from '../../prisma/seed-data'
import { submitPassageAnswers } from '../../server/services/attempts'
import { createPrismaClient } from '../../server/utils/create-prisma'
import { createTestDatabase } from '../helpers/database'

describe('submit a complete reading set', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>
  let payload: { passageId: string, answers: { questionId: string, selectedOptionId: string }[] }
  beforeEach(async () => {
    database = await createTestDatabase()
    await seedSample(database.prisma)
    const questions = await database.prisma.question.findMany({
      orderBy: { order: 'asc' }, include: { options: true },
    })
    payload = {
      passageId: SAMPLE_PASSAGE_ID,
      answers: questions.map(question => ({
        questionId: question.id,
        selectedOptionId: question.options.find(option => option.isCorrect)!.id,
      })),
    }
  })
  afterEach(async () => { await database?.cleanup() })

  it('grades from stored answers, saves snapshots, and persists across client restart', async () => {
    const wrong = await database.prisma.questionOption.findFirstOrThrow({
      where: { questionId: payload.answers[0]!.questionId, isCorrect: false },
    })
    payload.answers[0]!.selectedOptionId = wrong.id
    // The browser cannot determine correctness, even if it supplies a forged flag.
    const result = await submitPassageAnswers({ ...payload, isCorrect: true }, database.prisma)
    expect(result.correctCount).toBe(5)
    expect(result.totalQuestions).toBe(6)
    expect(result.results[0]!.isCorrect).toBe(false)
    expect(result.results[0]!.correctOption.label).toBe('B')
    expect(result.results.every(item => item.explanation && item.evidence)).toBe(true)
    await database.prisma.$disconnect()
    const reopened = createPrismaClient(database.url)
    try {
      const attempts = await reopened.attempt.findMany({ orderBy: { questionId: 'asc' } })
      expect(attempts).toHaveLength(6)
      expect(attempts.filter(attempt => attempt.isCorrect)).toHaveLength(5)
      expect(attempts[0]!.selectedOptionLabel).toBe(wrong.label)
      expect(attempts[0]!.categorySnapshot).toBe('inference')
      expect(attempts.every(attempt => attempt.answeredAt.toISOString() === result.answeredAt)).toBe(true)
    } finally {
      await reopened.$disconnect()
    }
  })

  it('appends new attempts when deliberately solving the same set again', async () => {
    expect((await submitPassageAnswers(payload, database.prisma)).correctCount).toBe(6)
    await submitPassageAnswers(payload, database.prisma)
    expect(await database.prisma.attempt.count()).toBe(12)
  })

  it('rejects incomplete, duplicate, foreign and malformed answers without saving any', async () => {
    const invalidBodies = [
      null, {}, { ...payload, answers: [] },
      { ...payload, answers: payload.answers.slice(0, 5) },
      { ...payload, answers: [payload.answers[0], ...payload.answers.slice(0, 5)] },
      { ...payload, answers: payload.answers.map((answer, index) => index === 0 ? { ...answer, selectedOptionId: payload.answers[1]!.selectedOptionId } : answer) },
      { ...payload, answers: payload.answers.map((answer, index) => index === 5 ? { ...answer, questionId: 'another-passage-question' } : answer) },
      { ...payload, answers: [{ questionId: 123, selectedOptionId: [] }] },
      { ...payload, answers: payload.answers.map(answer => ({ ...answer, selectedOptionId: 'missing' })) },
    ]
    for (const body of invalidBodies) {
      await expect(submitPassageAnswers(body, database.prisma)).rejects.toMatchObject({ statusCode: 400 })
    }
    expect(await database.prisma.attempt.count()).toBe(0)
  })

  it('refuses missing or archived content, including content archived after loading', async () => {
    await expect(submitPassageAnswers({ ...payload, passageId: 'missing' }, database.prisma)).rejects.toMatchObject({ statusCode: 404 })
    await database.prisma.passage.update({ where: { id: SAMPLE_PASSAGE_ID }, data: { isArchived: true } })
    await expect(submitPassageAnswers(payload, database.prisma)).rejects.toMatchObject({ statusCode: 404 })
    await database.prisma.passage.update({ where: { id: SAMPLE_PASSAGE_ID }, data: { isArchived: false } })
    await database.prisma.question.update({ where: { id: payload.answers[0]!.questionId }, data: { isArchived: true } })
    await expect(submitPassageAnswers(payload, database.prisma)).rejects.toMatchObject({ statusCode: 400 })
    expect(await database.prisma.attempt.count()).toBe(0)
  })

  it('rejects invalid answer configuration before writing results', async () => {
    await database.prisma.questionOption.updateMany({
      where: { questionId: payload.answers[5]!.questionId }, data: { isCorrect: false },
    })
    await expect(submitPassageAnswers(payload, database.prisma)).rejects.toMatchObject({ statusCode: 409 })
    expect(await database.prisma.attempt.count()).toBe(0)
  })

  it('rolls back the entire submission if a later insert fails', async () => {
    await database.prisma.$executeRawUnsafe(`CREATE TRIGGER reject_last_attempt BEFORE INSERT ON "Attempt"
      WHEN NEW."questionId" = 'sample-library-of-things-v1-q6'
      BEGIN SELECT RAISE(ABORT, 'simulated storage failure'); END;`)
    await expect(submitPassageAnswers(payload, database.prisma)).rejects.toThrow()
    expect(await database.prisma.attempt.count()).toBe(0)
  })
})
