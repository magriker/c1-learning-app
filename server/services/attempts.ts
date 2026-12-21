import type { AnswerResult, SubmissionResult } from '../../shared/types/attempts'
import { isWrittenPart, normalizeOpenClozeWord } from '../../shared/utils/open-cloze'
import type { PrismaClient } from '../generated/prisma/client'
import { getPrisma } from '../utils/prisma'
import { isClozePart } from '../../shared/utils/passage-input'
import { completeClozeText, readAcceptedWords } from './cloze-review'

export class SubmissionError extends Error {
  constructor(public statusCode: 400 | 404 | 409, message: string) {
    super(message)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 200
}

function parseSubmission(body: unknown) {
  if (!isRecord(body) || !isId(body.passageId) || !Array.isArray(body.answers)
    || body.answers.length === 0 || body.answers.length > 100) {
    throw new SubmissionError(400, '文章とすべての回答を指定してください。')
  }
  const answers = body.answers.map((answer: unknown) => {
    if (!isRecord(answer) || !isId(answer.questionId)) {
      throw new SubmissionError(400, '回答の形式が正しくありません。')
    }
    if (answer.enteredWord === undefined && isId(answer.selectedOptionId)) {
      return { questionId: answer.questionId, selectedOptionId: answer.selectedOptionId }
    }
    if (answer.selectedOptionId === undefined && typeof answer.enteredWord === 'string' && normalizeOpenClozeWord(answer.enteredWord)) {
      return { questionId: answer.questionId, enteredWord: answer.enteredWord.trim() }
    }
    throw new SubmissionError(400, '空欄には英単語を1語ずつ入力してください。')
  })
  if (new Set(answers.map(answer => answer.questionId)).size !== answers.length) {
    throw new SubmissionError(400, '同じ問題に複数の回答が指定されています。')
  }
  return { passageId: body.passageId, answers }
}

export async function submitPassageAnswers(body: unknown, prisma: PrismaClient = getPrisma()): Promise<SubmissionResult> {
  const submission = parseSubmission(body)
  // Read, validate and save the whole set together. No partial attempts survive a failure.
  return prisma.$transaction(async (transaction) => {
    const passage = await transaction.passage.findFirst({
      where: { id: submission.passageId, isArchived: false },
      select: {
        id: true,
        part: true,
        text: true,
        questions: {
          where: { isArchived: false },
          orderBy: { order: 'asc' },
          select: {
            id: true, order: true, category: true, explanation: true, evidence: true, acceptedWordsJson: true,
            options: { select: { id: true, label: true, text: true, isCorrect: true } },
          },
        },
      },
    })
    if (!passage) throw new SubmissionError(404, 'この教材は現在利用できません。')
    const selected = new Map(submission.answers.map(answer => [answer.questionId, answer]))
    if (!passage.questions.length || submission.answers.length !== passage.questions.length
      || passage.questions.some(question => !selected.has(question.id))) {
      throw new SubmissionError(400, 'この文章のすべての問題に1つずつ回答してください。教材が変更された場合は再読み込みしてください。')
    }
    const results = passage.questions.map((question): AnswerResult => {
      const answer = selected.get(question.id)!
      const details = { questionId: question.id, explanation: question.explanation, evidence: question.evidence }
      if (isWrittenPart(passage.part)) {
        if (answer.enteredWord === undefined) throw new SubmissionError(400, '空欄に英単語を1語ずつ入力してください。')
        const acceptedWords = readAcceptedWords(question.acceptedWordsJson)
        if (!acceptedWords) throw new SubmissionError(409, '教材の正答設定を確認する必要があります。')
        const normalized = normalizeOpenClozeWord(answer.enteredWord)
        return { ...details, enteredWord: answer.enteredWord, acceptedWords, isCorrect: acceptedWords.some(word => normalizeOpenClozeWord(word) === normalized) }
      }
      const selectedOption = question.options.find(option => option.id === answer.selectedOptionId)
      if (!selectedOption) throw new SubmissionError(400, '選択肢が回答対象の問題に属していません。')
      const correctOptions = question.options.filter(option => option.isCorrect)
      if (question.options.length !== 4 || correctOptions.length !== 1) {
        throw new SubmissionError(409, '教材の正答設定を確認する必要があります。')
      }
      const correctOption = correctOptions[0]!
      return {
        ...details,
        selectedOption: { id: selectedOption.id, label: selectedOption.label, text: selectedOption.text },
        correctOption: { id: correctOption.id, label: correctOption.label, text: correctOption.text },
        isCorrect: selectedOption.id === correctOption.id,
      }
    })
    const isCloze = isClozePart(passage.part)
    const completedText = isCloze ? completeClozeText(passage.text, new Map(results.map((result, index) => [
      passage.questions[index]!.order, 'acceptedWords' in result ? result.acceptedWords[0]! : result.correctOption.text,
    ]))) : null
    if (isCloze && (results.length !== 8 || completedText === null)) {
      throw new SubmissionError(409, '教材の空欄設定を確認する必要があります。')
    }
    const answeredAt = new Date()
    await transaction.attempt.createMany({
      data: results.map((result, index) => ({
        questionId: result.questionId,
        selectedOptionLabel: 'selectedOption' in result ? result.selectedOption.label : null,
        enteredWord: 'enteredWord' in result ? result.enteredWord : null,
        isCorrect: result.isCorrect,
        categorySnapshot: passage.questions[index]!.category,
        answeredAt,
      })),
    })
    return {
      passageId: passage.id,
      answeredAt: answeredAt.toISOString(),
      totalQuestions: results.length,
      correctCount: results.filter(result => result.isCorrect).length,
      ...(completedText !== null ? { completedText } : {}),
      results,
    }
  })
}
