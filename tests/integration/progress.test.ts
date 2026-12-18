import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SAMPLE_PASSAGE_ID, seedSample } from '../../prisma/seed-data'
import { getAttemptHistory, getLearningSummary } from '../../server/services/progress'
import { createPrismaClient } from '../../server/utils/create-prisma'
import { createTestDatabase } from '../helpers/database'

describe('saved history and learning progress', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>
  const questionId = `${SAMPLE_PASSAGE_ID}-q1`
  beforeEach(async () => {
    database = await createTestDatabase()
    await seedSample(database.prisma)
  })
  afterEach(async () => { await database?.cleanup() })

  it('returns explicit zero/unknown accuracy and all six categories when unanswered', async () => {
    const summary = await getLearningSummary(database.prisma)
    expect(summary.totalAttempts).toBe(0)
    expect(summary.correctAttempts).toBe(0)
    expect(summary.accuracy).toBeNull()
    expect(summary.categories).toHaveLength(6)
    expect(summary.categories.every(category => category.attemptCount === 0 && category.accuracy === null)).toBe(true)
    expect(summary.recentAttempts).toEqual([])
    expect(await getAttemptHistory(1, database.prisma)).toMatchObject({ entries: [], totalAttempts: 0, hasNextPage: false })
  })

  it('counts repeated answers, weights accuracy by answers and uses category snapshots', async () => {
    await database.prisma.attempt.createMany({ data: [
      { questionId, selectedOptionLabel: 'B', isCorrect: true, categorySnapshot: 'inference' },
      { questionId, selectedOptionLabel: 'A', isCorrect: false, categorySnapshot: 'inference' },
      { questionId, selectedOptionLabel: 'B', isCorrect: true, categorySnapshot: 'vocabulary' },
    ] })
    await database.prisma.question.update({ where: { id: questionId }, data: { category: 'main_idea' } })
    const summary = await getLearningSummary(database.prisma)
    expect(summary).toMatchObject({ totalAttempts: 3, correctAttempts: 2, accuracy: 66.7 })
    expect(summary.categories.find(category => category.category === 'inference')).toMatchObject({ attemptCount: 2, correctCount: 1, accuracy: 50 })
    expect(summary.categories.find(category => category.category === 'vocabulary')).toMatchObject({ attemptCount: 1, correctCount: 1, accuracy: 100 })
    expect(summary.categories.find(category => category.category === 'main_idea')!.attemptCount).toBe(0)
  })

  it('retains archived records after reconnecting and exposes only history display fields', async () => {
    await database.prisma.attempt.create({ data: {
      questionId, selectedOptionLabel: 'A', isCorrect: false, categorySnapshot: 'inference',
    } })
    await database.prisma.question.update({ where: { id: questionId }, data: { isArchived: true } })
    await database.prisma.passage.update({ where: { id: SAMPLE_PASSAGE_ID }, data: { isArchived: true } })
    await database.prisma.$disconnect()
    const reopened = createPrismaClient(database.url)
    try {
      const history = await getAttemptHistory(1, reopened)
      expect(history.entries[0]).toMatchObject({ questionId, selectedOptionLabel: 'A', isCorrect: false, isArchived: true })
      expect(history.entries[0]!.passageTitle).toBeTruthy()
      expect(history.entries[0]!.prompt).toBeTruthy()
      expect(Object.keys(history.entries[0]!).sort()).toEqual([
        'answeredAt', 'categorySnapshot', 'id', 'isArchived', 'isCorrect', 'passageId',
        'passagePart', 'passageTitle', 'prompt', 'questionId', 'questionOrder', 'selectedOptionLabel',
      ])
      expect((await getLearningSummary(reopened)).totalAttempts).toBe(1)
    } finally { await reopened.$disconnect() }
  })

  it('paginates with a deterministic tie break and keeps summary totals independent of pagination', async () => {
    await database.prisma.attempt.createMany({ data: Array.from({ length: 24 }, (_, index) => ({
      id: `history-${String(index).padStart(3, '0')}`, questionId,
      selectedOptionLabel: 'A', isCorrect: false, categorySnapshot: 'inference',
      answeredAt: new Date('2026-11-13T00:00:00Z'),
    })) })
    const first = await getAttemptHistory(1, database.prisma)
    const second = await getAttemptHistory(2, database.prisma)
    expect(first.entries).toHaveLength(20)
    expect(first.entries[0]!.id).toBe('history-023')
    expect(first.hasNextPage).toBe(true)
    expect(second.entries.map(entry => entry.id)).toEqual(['history-003', 'history-002', 'history-001', 'history-000'])
    expect(second.hasNextPage).toBe(false)
    expect((await getAttemptHistory(3, database.prisma)).entries).toEqual([])
    const summary = await getLearningSummary(database.prisma)
    expect(summary).toMatchObject({ totalAttempts: 24, correctAttempts: 0, accuracy: 0 })
    expect(summary.recentAttempts.map(entry => entry.id)).toEqual(first.entries.slice(0, 5).map(entry => entry.id))
  })

  it('sorts by submission time before id and preserves previously used custom categories', async () => {
    await database.prisma.attempt.createMany({ data: [
      { id: 'z-old', questionId, selectedOptionLabel: 'A', isCorrect: false, categorySnapshot: 'legacy_category', answeredAt: new Date('2026-11-12T00:00:00Z') },
      { id: 'a-new', questionId, selectedOptionLabel: 'B', isCorrect: true, categorySnapshot: 'inference', answeredAt: new Date('2026-11-13T00:00:00Z') },
    ] })
    expect((await getAttemptHistory(1, database.prisma)).entries.map(entry => entry.id)).toEqual(['a-new', 'z-old'])
    expect((await getLearningSummary(database.prisma)).categories.find(category => category.category === 'legacy_category')).toMatchObject({ attemptCount: 1, accuracy: 0 })
    await expect(getAttemptHistory(-1, database.prisma)).rejects.toThrow(RangeError)
  })
})
