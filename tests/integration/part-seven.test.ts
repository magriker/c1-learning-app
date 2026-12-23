import { expect, it } from 'vitest'
import { seedPartSevenSample } from '../../prisma/seed-part-seven'
import { getPracticePassage } from '../../server/services/passages'
import { submitPassageAnswers } from '../../server/services/attempts'
import { getAttemptHistory } from '../../server/services/progress'
import { createTestDatabase } from '../helpers/database'

it('grades six unique paragraph choices and saves their results atomically', async () => {
  const database = await createTestDatabase()
  try {
    const { id } = await seedPartSevenSample(database.prisma)
    const practice = (await getPracticePassage(id, database.prisma))!
    expect(practice.questions).toHaveLength(6)
    expect(practice.questions[0]!.options).toHaveLength(7)
    expect(JSON.stringify(practice)).not.toMatch(/"(?:isCorrect|explanation|evidence)"\s*:/)
    const labels = ['B', 'E', 'G', 'A', 'D', 'F']
    const answers = practice.questions.map((q, i) => ({ questionId: q.id, selectedOptionId: q.options.find(o => o.label === labels[i])!.id }))
    for (const invalid of [answers.slice(0, 5), [{ ...answers[0], selectedOptionId: practice.questions[0]!.options.find(o => o.label === 'E')!.id }, ...answers.slice(1)], [{ ...answers[0], selectedOptionId: answers[1]!.selectedOptionId }, ...answers.slice(1)]]) {
      await expect(submitPassageAnswers({ passageId: id, answers: invalid }, database.prisma)).rejects.toMatchObject({ statusCode: 400 })
    }
    expect(await database.prisma.attempt.count()).toBe(0)
    const result = await submitPassageAnswers({ passageId: id, answers }, database.prisma)
    expect(result).toMatchObject({ totalQuestions: 6, correctCount: 4 })
    expect(result.results[0]).toMatchObject({ correctOption: { label: 'E' }, explanation: expect.stringContaining('Those numbers') })
    expect((await getAttemptHistory(1, database.prisma)).entries).toHaveLength(6)
    await seedPartSevenSample(database.prisma)
    expect(await database.prisma.attempt.count()).toBe(6)
  } finally { await database.cleanup() }
}, 60000)

it('rejects inconsistent paragraph candidates without saving any answers', async () => {
  const database = await createTestDatabase()
  try {
    const { id } = await seedPartSevenSample(database.prisma)
    const practice = (await getPracticePassage(id, database.prisma))!
    await database.prisma.questionOption.update({ where: { id: practice.questions[5]!.options[0]!.id }, data: { text: 'Different paragraph' } })
    const labels = ['E', 'B', 'G', 'A', 'D', 'F']
    const answers = practice.questions.map((q, i) => ({ questionId: q.id, selectedOptionId: q.options.find(o => o.label === labels[i])!.id }))
    await expect(submitPassageAnswers({ passageId: id, answers }, database.prisma)).rejects.toMatchObject({ statusCode: 409 })
    expect(await database.prisma.attempt.count()).toBe(0)
  } finally { await database.cleanup() }
}, 60000)
