import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { seedSample, SAMPLE_PASSAGE_ID } from '../../prisma/seed-data'
import { getPracticePassage, listPracticePassages } from '../../server/services/passages'
import { createTestDatabase } from '../helpers/database'

describe('SQLite-backed reading content', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>
  beforeEach(async () => {
    database = await createTestDatabase()
    await seedSample(database.prisma)
  })
  afterEach(async () => { await database?.cleanup() })

  it('stores six valid questions with four choices, one answer and evidence in the text', async () => {
    const passage = await database.prisma.passage.findUniqueOrThrow({
      where: { id: SAMPLE_PASSAGE_ID },
      include: { questions: { include: { options: true } } },
    })
    expect(passage.questions).toHaveLength(6)
    for (const question of passage.questions) {
      expect(question.options.map(option => option.label).sort()).toEqual(['A', 'B', 'C', 'D'])
      expect(question.options.filter(option => option.isCorrect)).toHaveLength(1)
      expect(passage.text).toContain(question.evidence)
      expect(question.explanation.length).toBeGreaterThan(0)
    }
  })

  it('does not duplicate or overwrite existing content or attempts on repeated seeding', async () => {
    const questionId = `${SAMPLE_PASSAGE_ID}-q1`
    await database.prisma.attempt.create({
      data: { questionId, selectedOptionLabel: 'A', isCorrect: false, categorySnapshot: 'inference' },
    })
    await database.prisma.question.update({ where: { id: questionId }, data: { difficulty: 'hard' } })
    await seedSample(database.prisma)
    await seedSample(database.prisma)
    expect(await database.prisma.passage.count()).toBe(1)
    expect(await database.prisma.question.count()).toBe(6)
    expect(await database.prisma.questionOption.count()).toBe(24)
    expect(await database.prisma.attempt.count()).toBe(1)
    expect((await database.prisma.question.findUniqueOrThrow({ where: { id: questionId } })).difficulty).toBe('hard')
  })

  it('returns stable question/option order and only fields intended for practice', async () => {
    const passage = await getPracticePassage(SAMPLE_PASSAGE_ID, database.prisma)
    expect(passage).not.toBeNull()
    expect(passage!.questions.map(question => question.order)).toEqual([1, 2, 3, 4, 5, 6])
    for (const question of passage!.questions) {
      expect(Object.keys(question).sort()).toEqual(['category', 'difficulty', 'id', 'options', 'order', 'prompt'])
      expect(question.options.map(option => option.label)).toEqual(['A', 'B', 'C', 'D'])
      for (const option of question.options) {
        expect(Object.keys(option).sort()).toEqual(['id', 'label', 'order', 'text'])
      }
    }
    expect(await getPracticePassage('does-not-exist', database.prisma)).toBeNull()
  })

  it('excludes archived questions and counts only active questions in the list', async () => {
    const questionId = `${SAMPLE_PASSAGE_ID}-q6`
    await database.prisma.question.update({ where: { id: questionId }, data: { isArchived: true } })
    expect((await getPracticePassage(SAMPLE_PASSAGE_ID, database.prisma))!.questions).toHaveLength(5)
    expect((await listPracticePassages(database.prisma))[0]!.questionCount).toBe(5)
    await database.prisma.question.update({ where: { id: questionId }, data: { isArchived: false } })
  })

  it('excludes archived passages and passages without any active questions', async () => {
    await database.prisma.attempt.create({
      data: {
        questionId: `${SAMPLE_PASSAGE_ID}-q1`, selectedOptionLabel: 'B',
        isCorrect: true, categorySnapshot: 'inference',
      },
    })
    await database.prisma.passage.create({ data: { id: 'empty', text: 'Not ready for practice.' } })
    expect(await getPracticePassage('empty', database.prisma)).toBeNull()
    await database.prisma.question.updateMany({ data: { isArchived: true } })
    expect(await listPracticePassages(database.prisma)).toEqual([])
    expect(await getPracticePassage(SAMPLE_PASSAGE_ID, database.prisma)).toBeNull()
    await database.prisma.question.updateMany({ data: { isArchived: false } })
    await database.prisma.passage.update({ where: { id: SAMPLE_PASSAGE_ID }, data: { isArchived: true } })
    expect(await listPracticePassages(database.prisma)).toEqual([])
    expect(await getPracticePassage(SAMPLE_PASSAGE_ID, database.prisma)).toBeNull()
    expect(await database.prisma.attempt.count()).toBe(1)
  })
})
