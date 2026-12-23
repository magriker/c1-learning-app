import { readFile } from 'node:fs/promises'
import Database from 'better-sqlite3'
import { expect, it } from 'vitest'
import { createPassage, archivePassage, MaterialValidationError } from '../../server/services/materials'
import { getPracticePassage, listPracticePassages } from '../../server/services/passages'
import { submitPassageAnswers } from '../../server/services/attempts'
import { getAttemptHistory, getLearningSummary } from '../../server/services/progress'
import { createTestDatabase } from '../helpers/database'
import { makeMultipleMatchingInput } from '../helpers/multiple-matching'
import { seedPartSevenSample } from '../../prisma/seed-part-seven'

it('registers 2, 4 and 6 sections, hides answers, grades repeated labels and retains archived history', async () => {
  const database = await createTestDatabase()
  try {
    for (const count of [2, 4, 6]) {
      const input = makeMultipleMatchingInput(`Part 8 with ${count} sections`, count)
      input.texts![0] = `  ${input.texts![0]}\r\n\r\nFinal thought. `
      const { id } = await createPassage({ ...input, text: 'Untrusted combined text', questions: input.questions.map(q => ({ ...q, options: [{ label: 'Z', text: 'Untrusted option', isCorrect: true }] })) }, database.prisma)
      const practice = (await getPracticePassage(id, database.prisma))!
      expect(practice).toMatchObject({ part: 8 })
      expect(practice.text.split('\n\n')).toHaveLength(count)
      expect(practice.text).toContain('Final thought.')
      expect(JSON.stringify(practice)).not.toMatch(/Untrusted|"(?:isCorrect|explanation|evidence|correctOptionLabel|acceptedWordsJson)"\s*:/)
      expect(practice.questions).toHaveLength(10)
      expect(practice.questions[0]!.options.map(o => o.label)).toEqual(Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i)))
      const answers = practice.questions.map((q, i) => ({ questionId: q.id, selectedOptionId: q.options.find(o => o.label === input.questions[i]!.correctOptionLabel)!.id }))
      // One deliberate wrong answer, while other repeated selections remain valid.
      answers[9]!.selectedOptionId = practice.questions[9]!.options.find(o => o.id !== answers[9]!.selectedOptionId)!.id
      expect(await submitPassageAnswers({ passageId: id, answers }, database.prisma)).toMatchObject({ totalQuestions: 10, correctCount: 9, results: expect.arrayContaining([expect.objectContaining({ isCorrect: false, explanation: input.questions[9]!.explanation })]) })
      await archivePassage(id, database.prisma)
      expect(await getPracticePassage(id, database.prisma)).toBeNull()
    }
    expect(await database.prisma.attempt.count()).toBe(30)
    expect((await getLearningSummary(database.prisma)).totalAttempts).toBe(30)
    expect((await getAttemptHistory(1, database.prisma)).entries.every(e => e.passagePart === 8 && e.isArchived)).toBe(true)
    expect(await listPracticePassages(database.prisma)).toEqual([])
  } finally { await database.cleanup() }
})

it('rejects malformed registration before saving any passage or question', async () => {
  const database = await createTestDatabase()
  try {
    const input = makeMultipleMatchingInput()
    const changeQuestion = (change: Record<string, unknown>) => ({ ...input, questions: [{ ...input.questions[0], ...change }, ...input.questions.slice(1)] })
    for (const body of [
      { ...input, texts: undefined }, { ...input, texts: input.texts!.slice(0, 1) }, { ...input, texts: Array.from({ length: 7 }, (_, i) => `Section ${i}`) },
      ...['', 42, 'x'.repeat(8001), input.texts![1]].map(text => ({ ...input, texts: [text, ...input.texts!.slice(1)] })),
      { ...input, questions: input.questions.slice(0, 9) }, { ...input, questions: [...input.questions, input.questions[0]] },
      changeQuestion({ correctOptionLabel: 'E' }), changeQuestion({ correctOptionLabel: '__proto__' }), changeQuestion({ prompt: '' }), changeQuestion({ explanation: '' }),
    ]) await expect(createPassage(body, database.prisma)).rejects.toBeInstanceOf(MaterialValidationError)
    expect(await database.prisma.passage.count()).toBe(0)
    expect(await database.prisma.question.count()).toBe(0)
  } finally { await database.cleanup() }
})

it('requires all 10 matching answers, validates section options and rolls back failed saving', async () => {
  const database = await createTestDatabase()
  try {
    const { id } = await createPassage(makeMultipleMatchingInput(), database.prisma)
    const practice = (await getPracticePassage(id, database.prisma))!
    const answers = practice.questions.map(q => ({ questionId: q.id, selectedOptionId: q.options[0]!.id }))
    for (const invalid of [answers.slice(0, 9), [...answers, answers[0]], [answers[0], ...answers.slice(0, 9)], [{ ...answers[0], selectedOptionId: answers[1]!.selectedOptionId }, ...answers.slice(1)], [{ questionId: answers[0]!.questionId, enteredWord: 'A' }, ...answers.slice(1)]]) {
      await expect(submitPassageAnswers({ passageId: id, answers: invalid }, database.prisma)).rejects.toMatchObject({ statusCode: 400 })
    }
    await database.prisma.question.update({ where: { id: answers[9]!.questionId }, data: { isArchived: true } })
    await expect(submitPassageAnswers({ passageId: id, answers: answers.slice(0, 9) }, database.prisma)).rejects.toMatchObject({ statusCode: 409 })
    await database.prisma.question.update({ where: { id: answers[9]!.questionId }, data: { isArchived: false } })
    const lastOption = practice.questions[9]!.options[3]!
    await database.prisma.questionOption.update({ where: { id: lastOption.id }, data: { label: 'F' } })
    await expect(submitPassageAnswers({ passageId: id, answers }, database.prisma)).rejects.toMatchObject({ statusCode: 409 })
    await database.prisma.questionOption.update({ where: { id: lastOption.id }, data: { label: 'D' } })
    expect(await database.prisma.attempt.count()).toBe(0)
    // The trigger fails the last row of the ten-row write.
    await database.prisma.$executeRawUnsafe(`CREATE TRIGGER reject_tenth_attempt BEFORE INSERT ON "Attempt"
      WHEN (SELECT "order" FROM "Question" WHERE "id" = NEW."questionId") = 10
      BEGIN SELECT RAISE(ABORT, 'simulated storage failure'); END;`)
    await expect(submitPassageAnswers({ passageId: id, answers }, database.prisma)).rejects.toThrow()
    expect(await database.prisma.attempt.count()).toBe(0)
    await database.prisma.$executeRawUnsafe('DROP TRIGGER reject_tenth_attempt')
    expect(await submitPassageAnswers({ passageId: id, answers }, database.prisma)).toMatchObject({ totalQuestions: 10, correctCount: 3 })
  } finally { await database.cleanup() }
})

it('preserves existing Part 7 material and answers when widening the DB part constraint', async () => {
  const database = await createTestDatabase()
  try {
    const { id } = await seedPartSevenSample(database.prisma)
    const practice = (await getPracticePassage(id, database.prisma))!
    await database.prisma.attempt.create({ data: { questionId: practice.questions[0]!.id, selectedOptionLabel: 'E', isCorrect: true, categorySnapshot: 'text_structure' } })
    const sqlite = new Database(database.url.slice(5))
    try { sqlite.exec(await readFile('prisma/migrations/20261217070000_multiple_matching/migration.sql', 'utf8')) } finally { sqlite.close() }
    expect(await getPracticePassage(id, database.prisma)).toEqual(practice)
    expect(await database.prisma.attempt.count()).toBe(1)
    await expect(createPassage(makeMultipleMatchingInput(), database.prisma)).resolves.toHaveProperty('id')
  } finally { await database.cleanup() }
})
