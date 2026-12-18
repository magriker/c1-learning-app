import Database from 'better-sqlite3'
import { readFile } from 'node:fs/promises'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { SAMPLE_PASSAGE_ID, seedSample } from '../../prisma/seed-data'
import { createPassage } from '../../server/services/materials'
import { getPracticePassage } from '../../server/services/passages'
import { getAttemptHistory } from '../../server/services/progress'
import { createTestDatabase } from '../helpers/database'
import { makePassageInput } from '../helpers/material'

let database: Awaited<ReturnType<typeof createTestDatabase>>
beforeEach(async () => { database = await createTestDatabase() })
afterEach(async () => { await database?.cleanup() })

it('classifies existing passages as Part 5 without losing their answers', async () => {
  await seedSample(database.prisma)
  await database.prisma.attempt.create({
    data: { questionId: `${SAMPLE_PASSAGE_ID}-q1`, selectedOptionLabel: 'A', isCorrect: false, categorySnapshot: 'inference' },
  })
  const sqlite = new Database(database.url.slice(5))
  try {
    sqlite.exec('ALTER TABLE "Passage" DROP COLUMN "part";')
    sqlite.exec(await readFile('prisma/migrations/20261217010000_passage_part/migration.sql', 'utf8'))
  } finally { sqlite.close() }
  expect(await getPracticePassage(SAMPLE_PASSAGE_ID, database.prisma)).toMatchObject({ part: 5 })
  const history = await getAttemptHistory(1, database.prisma)
  expect(history.entries).toEqual([expect.objectContaining({ passageId: SAMPLE_PASSAGE_ID, passagePart: 5, selectedOptionLabel: 'A' })])
})

it('validates that Part 1 has eight questions and each gap occurs in order', async () => {
  const base = makePassageInput('Part 1 test')
  const text = Array.from({ length: 8 }, (_, index) => `Text [[${index + 1}]].`).join(' ')
  const input = { ...base, part: 1, text, questions: [...base.questions, ...base.questions.slice(0, 2)] }
  await expect(createPassage({ ...input, questions: base.questions }, database.prisma)).rejects.toMatchObject({
    fieldErrors: { questions: '設問をちょうど8問登録してください。' },
  })
  await expect(createPassage({ ...input, text: text.replace('[[8]]', '[[7]]') }, database.prisma)).rejects.toMatchObject({
    fieldErrors: { text: expect.stringContaining('順番に1回ずつ') },
  })
  const { id } = await createPassage(input, database.prisma)
  const passage = await getPracticePassage(id, database.prisma)
  expect(passage?.part).toBe(1)
  expect(passage?.questions.map(question => question.prompt)).toEqual(
    Array.from({ length: 8 }, (_, index) => `Gap ${index + 1}`),
  )
})
