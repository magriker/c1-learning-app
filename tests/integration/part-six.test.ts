import { expect, it } from 'vitest'
import { seedPartSixSample } from '../../prisma/seed-part-six'
import { getPracticePassage } from '../../server/services/passages'
import { submitPassageAnswers } from '../../server/services/attempts'
import { getAttemptHistory } from '../../server/services/progress'
import { archivePassage, createPassage, MaterialValidationError } from '../../server/services/materials'
import { createTestDatabase } from '../helpers/database'
import { makeCrossTextInput } from '../helpers/cross-text'

it('saves four Part 6 matches atomically, allows repeated writers, and retains their history', async () => {
  const database = await createTestDatabase()
  try {
    const { id } = await seedPartSixSample(database.prisma)
    const practice = (await getPracticePassage(id, database.prisma))!
    expect(practice.part).toBe(6)
    expect(practice.text.split('\n\n')).toHaveLength(4)
    expect(practice.questions).toHaveLength(4)
    expect(JSON.stringify(practice)).not.toMatch(/"(?:isCorrect|acceptedWordsJson|explanation|evidence)"\s*:/)
    const labels = ['C', 'D', 'C', 'B']
    const answers = practice.questions.map((question, index) => ({ questionId: question.id, selectedOptionId: question.options.find(option => option.label === labels[index])!.id }))
    for (const invalid of [
      answers.slice(0, 3), [...answers, answers[0]],
      [{ ...answers[0], selectedOptionId: answers[1]!.selectedOptionId }, ...answers.slice(1)],
      [{ questionId: answers[0]!.questionId, enteredWord: 'C' }, ...answers.slice(1)],
    ]) {
      await expect(submitPassageAnswers({ passageId: id, answers: invalid }, database.prisma)).rejects.toMatchObject({ statusCode: 400 })
    }
    expect(await database.prisma.attempt.count()).toBe(0)
    const result = await submitPassageAnswers({ passageId: id, answers }, database.prisma)
    expect(result).toMatchObject({ totalQuestions: 4, correctCount: 3 })
    expect(result.results[0]).toMatchObject({ isCorrect: true, correctOption: { label: 'C' }, evidence: expect.stringContaining('A:') })
    expect(result.results[2]).toMatchObject({ isCorrect: true, correctOption: { label: 'C' } })
    expect(result.results[3]).toMatchObject({ isCorrect: false, correctOption: { label: 'A' }, explanation: expect.stringContaining('Dは') })
    expect(await database.prisma.attempt.count()).toBe(4)
    // The seed must preserve both content and saved attempts when run again.
    await seedPartSixSample(database.prisma)
    expect(await database.prisma.question.count()).toBe(4)
    await archivePassage(id, database.prisma)
    const history = await getAttemptHistory(1, database.prisma)
    expect(history.entries).toHaveLength(4)
    expect(history.entries.every(entry => entry.passagePart === 6 && entry.isArchived)).toBe(true)
    expect(history.entries.filter(entry => entry.selectedOptionLabel === 'C')).toHaveLength(2)
    expect(await getPracticePassage(id, database.prisma)).toBeNull()
  } finally { await database.cleanup() }
}, 60000)

it('registers four texts and four questions, validates the entire input and derives writer options on the server', async () => {
  const database = await createTestDatabase()
  try {
    const input = makeCrossTextInput()
    const badQuestion = (change: Record<string, unknown>) => ({ ...input, questions: [{ ...input.questions[0], ...change }, ...input.questions.slice(1)] })
    for (const invalid of [
      { ...input, texts: undefined }, { ...input, texts: input.texts!.slice(0, 3) },
      { ...input, texts: [...input.texts!, 'Extra text'] }, { ...input, texts: ['', ...input.texts!.slice(1)] },
      { ...input, texts: [42, ...input.texts!.slice(1)] },
      { ...input, questions: input.questions.slice(0, 3) },
      { ...input, questions: [...input.questions, input.questions[0]] },
      badQuestion({ prompt: '' }), badQuestion({ correctOptionLabel: 'E' }),
      badQuestion({ explanation: '' }), badQuestion({ evidence: '' }),
    ]) await expect(createPassage(invalid, database.prisma)).rejects.toBeInstanceOf(MaterialValidationError)
    expect(await database.prisma.passage.count()).toBe(0)
    expect(await database.prisma.question.count()).toBe(0)
    input.texts![0] = input.texts![0]!.replace('The museum', '  The\n\nmuseum')
    const created = await createPassage({ ...input, text: 'Forged combined text', questions: input.questions.map(q => ({ ...q, options: [{ label: 'E', text: 'Forged', isCorrect: true }] })) }, database.prisma)
    const practice = (await getPracticePassage(created.id, database.prisma))!
    expect(practice.text.split('\n\n')).toHaveLength(4)
    expect(practice.text).toContain('The museum')
    expect(practice.text).not.toContain('Forged')
    expect(practice.questions[0]!.options.map(option => option.label)).toEqual(['A', 'B', 'C', 'D'])
    expect(JSON.stringify(practice)).not.toMatch(/"(?:isCorrect|explanation|evidence)"\s*:/)
    const result = await submitPassageAnswers({ passageId: created.id, answers: practice.questions.map((q, index) => ({ questionId: q.id, selectedOptionId: q.options.find(option => option.label === input.questions[index]!.correctOptionLabel)!.id })) }, database.prisma)
    expect(result.correctCount).toBe(4)
    expect((await getAttemptHistory(1, database.prisma)).entries).toHaveLength(4)
  } finally { await database.cleanup() }
}, 60000)

it('refuses incomplete Part 6 question sets and malformed writer labels without saving', async () => {
  const database = await createTestDatabase()
  try {
    const { id } = await seedPartSixSample(database.prisma)
    const questions = await database.prisma.question.findMany({ where: { passageId: id }, include: { options: true } })
    const answers = questions.map(question => ({ questionId: question.id, selectedOptionId: question.options[0]!.id }))
    const question = questions[3]!
    await database.prisma.question.update({ where: { id: question.id }, data: { isArchived: true } })
    await expect(submitPassageAnswers({ passageId: id, answers: answers.slice(0, 3) }, database.prisma)).rejects.toMatchObject({ statusCode: 409 })
    await database.prisma.question.update({ where: { id: question.id }, data: { isArchived: false } })
    await database.prisma.questionOption.update({ where: { id: question.options.find(option => option.label === 'D')!.id }, data: { label: 'E' } })
    await expect(submitPassageAnswers({ passageId: id, answers }, database.prisma)).rejects.toMatchObject({ statusCode: 409 })
    expect(await database.prisma.attempt.count()).toBe(0)
  } finally { await database.cleanup() }
}, 60000)
