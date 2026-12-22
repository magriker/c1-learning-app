import { expect, it } from 'vitest'
import { PART_FOUR_SAMPLE_ID, seedPartFourSample } from '../../prisma/seed-part-four'
import { submitPassageAnswers } from '../../server/services/attempts'
import { normalizeTransformationAnswer } from '../../shared/utils/key-word-transformation'
import { createTestDatabase } from '../helpers/database'
import { makeTransformationInput } from '../helpers/transformation'
import { createPassage, MaterialValidationError } from '../../server/services/materials'
import { getPracticePassage } from '../../server/services/passages'

it('validates word count, contractions and the unchanged keyword', () => {
  expect(normalizeTransformationAnswer('  I’d   WISH  ', 'WISH')).toBe("i'd wish")
  expect(normalizeTransformationAnswer('no account are you to disclose', 'ACCOUNT')).toBe('no account are you to disclose')
  expect(normalizeTransformationAnswer('wish that I’d ever really listened', 'WISH')).toBeNull()
  expect(normalizeTransformationAnswer('wish I', 'WISH')).toBeNull()
  expect(normalizeTransformationAnswer('you wished I had', 'WISH')).toBeNull()
  expect(normalizeTransformationAnswer('we can’t leave', 'CAN')).toBeNull()
  expect(normalizeTransformationAnswer('wish I had!', 'WISH')).toBeNull()
})

it('atomically saves six Part 4 answers and grades valid but incorrect phrases as wrong', async () => {
  const database = await createTestDatabase()
  try {
    await seedPartFourSample(database.prisma)
    const entered = [' WISH  that I’d taken ', 'not till the lights', 'prevented me from leaving', 'such a complex lecture that', 'no account are you to disclose', 'isn’t likely to approve']
    const questions = await database.prisma.question.findMany({ where: { passageId: PART_FOUR_SAMPLE_ID }, orderBy: { order: 'asc' } })
    const answers = questions.map((question, index) => ({ questionId: question.id, enteredWord: entered[index]! }))
    expect(answers).toHaveLength(6)
    for (const invalid of [
      answers.slice(0, 5),
      [...answers.slice(0, 5), { ...answers[5], enteredWord: 'is unlikely to approve' }],
      [...answers.slice(0, 5), { ...answers[5], enteredWord: 'likely approval' }],
      [...answers.slice(0, 5), { ...answers[5], enteredWord: 'isn’t particularly likely at all to approve' }],
    ]) {
      await expect(submitPassageAnswers({ passageId: PART_FOUR_SAMPLE_ID, answers: invalid }, database.prisma)).rejects.toMatchObject({ statusCode: 400 })
    }
    expect(await database.prisma.attempt.count()).toBe(0)
    const result = await submitPassageAnswers({ passageId: PART_FOUR_SAMPLE_ID, answers }, database.prisma)
    expect(result).toMatchObject({ totalQuestions: 6, correctCount: 5 })
    expect(result.results[0]).toMatchObject({ enteredWord: entered[0]!.trim(), isCorrect: true, acceptedWords: expect.arrayContaining(['wish I had taken']) })
    expect(result.results[2]).toMatchObject({ isCorrect: false, acceptedWords: ['prevented us from leaving', 'prevented us leaving'] })
    const saved = await database.prisma.attempt.findMany({ select: { enteredWord: true, isCorrect: true, selectedOptionLabel: true } })
    expect(saved).toHaveLength(6)
    expect(saved).toContainEqual({ enteredWord: 'prevented me from leaving', isCorrect: false, selectedOptionLabel: null })
  } finally { await database.cleanup() }
}, 60000)

it('validates Part 4 registration before saving and retains accepted alternatives through grading', async () => {
  const database = await createTestDatabase()
  try {
    const input = makeTransformationInput()
    const changeLast = (changes: Record<string, unknown>) => ({ ...input, questions: input.questions.map((question, index) => index === 5 ? { ...question, ...changes } : question) })
    const invalid = [
      { ...input, questions: input.questions.slice(0, 5) },
      { ...input, questions: [...input.questions, input.questions[0]] },
      changeLast({ prompt: '' }), changeLast({ keyWord: 'TWO WORDS' }),
      changeLast({ keyWord: '' }), changeLast({ explanation: '' }),
      ...['I took your advice.', 'I [[2]] your advice.', 'I [[1]] your [[1]] advice.', 'I [[1]] your [[2]] advice.'].map(targetSentence => changeLast({ targetSentence })),
      ...[[], ['wished I had taken'], ['wish I'], ['wish that I had really taken it'], ['wish I had taken', ' WISH  I HAD TAKEN '], ['wish I had taken', 'not a valid answer']].map(acceptedWords => changeLast({ acceptedWords })),
    ]
    for (const body of invalid) await expect(createPassage(body, database.prisma)).rejects.toBeInstanceOf(MaterialValidationError)
    expect(await database.prisma.passage.count()).toBe(0)
    expect(await database.prisma.question.count()).toBe(0)
    const created = await createPassage(input, database.prisma)
    const practice = (await getPracticePassage(created.id, database.prisma))!
    expect(practice).toMatchObject({ part: 4, text: '' })
    expect(practice.questions[0]).toMatchObject({ keyWord: 'WISH', targetSentence: input.questions[0]!.targetSentence, options: [] })
    expect(JSON.stringify(practice)).not.toMatch(/"(?:acceptedWordsJson|acceptedWords|explanation|evidence)"\s*:/)
    const result = await submitPassageAnswers({ passageId: created.id, answers: practice.questions.map(question => ({ questionId: question.id, enteredWord: 'wish that I had taken' })) }, database.prisma)
    expect(result.correctCount).toBe(6)
    expect(await database.prisma.questionOption.count()).toBe(0)
    expect(await database.prisma.attempt.count()).toBe(6)
  } finally { await database.cleanup() }
}, 60000)
