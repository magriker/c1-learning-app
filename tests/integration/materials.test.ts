import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPassage, archivePassage, listManagedPassages, MaterialValidationError } from '../../server/services/materials'
import { getPracticePassage, listPracticePassages } from '../../server/services/passages'
import { submitPassageAnswers } from '../../server/services/attempts'
import { getAttemptHistory, getLearningSummary } from '../../server/services/progress'
import { createPrismaClient } from '../../server/utils/create-prisma'
import { createTestDatabase } from '../helpers/database'
import { makePassageInput } from '../helpers/material'

describe('register and archive learning materials', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>
  beforeEach(async () => { database = await createTestDatabase() })
  afterEach(async () => { await database?.cleanup() })

  it('preserves pasted Part 5 text exactly through saving and practice retrieval', async () => {
    const input = { ...makePassageInput(), text: '  Original article.\r\nA line.\r\n\r\nNext paragraph.  \n', sourceType: 'other' }
    const created = await createPassage(input, database.prisma)
    const stored = await database.prisma.passage.findUniqueOrThrow({ where: { id: created.id } })
    expect(stored.text).toBe(input.text)
    const practice = await getPracticePassage(created.id, database.prisma)
    expect(practice!.text).toBe(input.text)
    expect(JSON.stringify(practice)).not.toMatch(/"(?:isCorrect|explanation|evidence)"\s*:/)
  })

  it('stores a complete ordered set and derives one correct option per question', async () => {
    const input = makePassageInput()
    input.title = '  My passage  '
    // Input flags, IDs and order are ignored. Labels determine order and correctness.
    const hostileInput = {
      ...input, id: 'client-id', isArchived: true,
      questions: input.questions.map(question => ({
        ...question, order: 99, options: [...question.options].reverse().map(option => ({ ...option, isCorrect: true })),
      })),
    }
    const created = await createPassage(hostileInput, database.prisma)
    expect(created.title).toBe('My passage')
    expect(created.id).not.toBe('client-id')
    expect(Object.keys(created).sort()).toEqual(['id', 'title'])
    const stored = await database.prisma.passage.findUniqueOrThrow({
      where: { id: created.id }, include: { questions: { orderBy: { order: 'asc' }, include: { options: { orderBy: { order: 'asc' } } } } },
    })
    expect(stored.isArchived).toBe(false)
    expect(stored.questions.map(question => question.order)).toEqual([1, 2, 3, 4, 5, 6])
    for (const question of stored.questions) {
      expect(question.options.map(option => option.label)).toEqual(['A', 'B', 'C', 'D'])
      expect(question.options.filter(option => option.isCorrect).map(option => option.label)).toEqual(['B'])
    }
    expect((await listPracticePassages(database.prisma))[0]!.id).toBe(created.id)
    const practice = await getPracticePassage(created.id, database.prisma)
    expect(practice!.questions).toHaveLength(6)
    expect(JSON.stringify(practice)).not.toMatch(/"(?:isCorrect|explanation|evidence)"\s*:/)
  })

  it('rejects incomplete or malformed content before saving any records', async () => {
    const valid = makePassageInput()
    const badQuestion = (changes: Record<string, unknown>) => ({ ...valid, questions: valid.questions.map((question, index) => index === 5 ? { ...question, ...changes } : question) })
    const invalid = [
      null, {}, { ...valid, text: '   ' }, { ...valid, text: 42 }, { ...valid, text: 'x'.repeat(50001) },
      { ...valid, questions: valid.questions.slice(0, 5) }, { ...valid, questions: [...valid.questions, valid.questions[0]] },
      badQuestion({ prompt: '' }), badQuestion({ explanation: '' }), badQuestion({ category: 'constructor' }),
      badQuestion({ difficulty: 'expert' }), badQuestion({ correctOptionLabel: '' }), badQuestion({ correctOptionLabel: ['A', 'B'] }),
      badQuestion({ options: valid.questions[0]!.options.slice(0, 3) }),
      badQuestion({ options: valid.questions[0]!.options.map(() => ({ label: 'A', text: 'duplicate' })) }),
      badQuestion({ options: valid.questions[0]!.options.map(option => ({ ...option, text: '' })) }),
      { ...valid, sourceType: 'unknown' }, { ...valid, sourceReference: {} },
    ]
    for (const body of invalid) {
      await expect(createPassage(body, database.prisma)).rejects.toBeInstanceOf(MaterialValidationError)
    }
    expect(await database.prisma.passage.count()).toBe(0)
    expect(await database.prisma.question.count()).toBe(0)
    expect(await database.prisma.questionOption.count()).toBe(0)
  })

  it('accepts optional blank fields and rolls back all rows if an option insert fails', async () => {
    await database.prisma.$executeRawUnsafe(`CREATE TRIGGER reject_option BEFORE INSERT ON "QuestionOption"
      WHEN NEW."label" = 'D' AND (SELECT "order" FROM "Question" WHERE "id" = NEW."questionId") = 6
      BEGIN SELECT RAISE(ABORT, 'simulated insert failure'); END;`)
    await expect(createPassage(makePassageInput(), database.prisma)).rejects.toThrow()
    expect(await database.prisma.passage.count()).toBe(0)
    expect(await database.prisma.question.count()).toBe(0)
    expect(await database.prisma.questionOption.count()).toBe(0)
    await database.prisma.$executeRawUnsafe('DROP TRIGGER reject_option;')
    const input = makePassageInput()
    input.title = input.sourceTitle = input.sourceReference = ''
    input.questions.forEach(question => { question.evidence = '' })
    const created = await createPassage(input, database.prisma)
    const stored = await database.prisma.passage.findUniqueOrThrow({ where: { id: created.id } })
    expect(stored.title).toBeNull()
    expect(stored.sourceReference).toBeNull()
    expect((await database.prisma.question.findFirstOrThrow()).evidence).toBeNull()
  })

  it('archives idempotently, excludes practice, and preserves history after reconnecting', async () => {
    const created = await createPassage(makePassageInput(), database.prisma)
    const practice = (await getPracticePassage(created.id, database.prisma))!
    const submission = {
      passageId: created.id,
      answers: practice.questions.map(question => ({ questionId: question.id, selectedOptionId: question.options[1]!.id })),
    }
    await submitPassageAnswers(submission, database.prisma)
    await archivePassage(created.id, database.prisma)
    expect(await archivePassage(created.id, database.prisma)).toEqual({ id: created.id, isArchived: true })
    expect(await getPracticePassage(created.id, database.prisma)).toBeNull()
    expect(await listPracticePassages(database.prisma)).toEqual([])
    await expect(submitPassageAnswers(submission, database.prisma)).rejects.toMatchObject({ statusCode: 404 })
    await database.prisma.$disconnect()
    const reopened = createPrismaClient(database.url)
    try {
      expect((await listManagedPassages(reopened))[0]).toMatchObject({ id: created.id, isArchived: true, questionCount: 6 })
      expect((await getAttemptHistory(1, reopened)).entries.every(entry => entry.isArchived)).toBe(true)
      expect((await getLearningSummary(reopened)).totalAttempts).toBe(6)
      expect(await reopened.question.count()).toBe(6)
      expect(await reopened.questionOption.count()).toBe(24)
    } finally { await reopened.$disconnect() }
  })

  it('lists metadata without answers and returns null for missing archives', async () => {
    expect(await listManagedPassages(database.prisma)).toEqual([])
    expect(await archivePassage('missing', database.prisma)).toBeNull()
    const created = await createPassage(makePassageInput(), database.prisma)
    const list = await listManagedPassages(database.prisma)
    expect(list[0]).toMatchObject({ id: created.id, sourceTitle: 'Original test material', sourceReference: 'Page 1', isArchived: false })
    expect(Object.keys(list[0]!).sort()).toEqual(['createdAt', 'id', 'isArchived', 'part', 'questionCount', 'sourceReference', 'sourceTitle', 'sourceType', 'title'])
  })
})
