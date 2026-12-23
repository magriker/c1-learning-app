import type { AnswerResult, SubmissionResult } from '../../shared/types/attempts'
import { isWrittenPart, normalizeOpenClozeWord } from '../../shared/utils/open-cloze'
import { normalizeTransformationAnswer, transformationAnswerMaxLength } from '../../shared/utils/key-word-transformation'
import type { PrismaClient } from '../generated/prisma/client'
import { getPrisma } from '../utils/prisma'
import { isClozePart } from '../../shared/utils/passage-input'
import { paragraphLabels, hasSixParagraphGaps } from '../../shared/utils/gapped-text'
import { sectionLabels, minimumSections, maximumSections } from '../../shared/utils/multiple-matching'
import { completeClozeText, completeTransformationText, readAcceptedWords } from './cloze-review'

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
    if (answer.selectedOptionId === undefined && typeof answer.enteredWord === 'string'
      && answer.enteredWord.length <= transformationAnswerMaxLength && answer.enteredWord.trim()) {
      return { questionId: answer.questionId, enteredWord: answer.enteredWord }
    }
    throw new SubmissionError(400, '回答の形式が正しくありません。')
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
            id: true, order: true, category: true, explanation: true, evidence: true, acceptedWordsJson: true, keyWord: true, targetSentence: true,
            options: { select: { id: true, label: true, text: true, isCorrect: true } },
          },
        },
      },
    })
    if (!passage) throw new SubmissionError(404, 'この教材は現在利用できません。')
    const sectionCount = passage.text.split(/\n\s*\n/).length
    const matchingLabels = sectionLabels.slice(0, sectionCount)
    if (passage.part === 8 && (passage.questions.length !== 10 || sectionCount < minimumSections || sectionCount > maximumSections
      || passage.questions.some((question, index) => question.order !== index + 1))) {
      throw new SubmissionError(409, 'Part 8の本文・10問の設問設定を確認する必要があります。')
    }
    if (passage.part === 7 && (passage.questions.length !== 6 || !hasSixParagraphGaps(passage.text))) {
      throw new SubmissionError(409, 'Part 7の空欄・設問設定を確認する必要があります。')
    }
    if (passage.part === 6 && passage.questions.length !== 4) throw new SubmissionError(409, 'Part 6の教材には4問の設問が必要です。')
    const selected = new Map(submission.answers.map(answer => [answer.questionId, answer]))
    if (!passage.questions.length || submission.answers.length !== passage.questions.length
      || passage.questions.some(question => !selected.has(question.id))) {
      throw new SubmissionError(400, 'この文章のすべての問題に1つずつ回答してください。教材が変更された場合は再読み込みしてください。')
    }
    const results = passage.questions.map((question): AnswerResult => {
      const answer = selected.get(question.id)!
      const details = { questionId: question.id, explanation: question.explanation, evidence: question.evidence }
      const isTransformation = passage.part === 4
      if (isTransformation || isWrittenPart(passage.part)) {
        const normalize = isTransformation
          ? (input: unknown) => normalizeTransformationAnswer(input, question.keyWord)
          : normalizeOpenClozeWord
        const acceptedWords = readAcceptedWords(question.acceptedWordsJson, normalize)
        if (!acceptedWords) throw new SubmissionError(409, '教材の正答設定を確認する必要があります。')
        const normalized = normalize(answer.enteredWord)
        if (answer.enteredWord === undefined || !normalized) {
          throw new SubmissionError(400, isTransformation
            ? '各空欄には指定語を変えずに使い、英語で3〜6語を入力してください。'
            : '空欄には英単語を1語ずつ入力してください。')
        }
        return { ...details, enteredWord: answer.enteredWord.trim(), acceptedWords, isCorrect: acceptedWords.some(word => normalize(word) === normalized) }
      }
      const selectedOption = question.options.find(option => option.id === answer.selectedOptionId)
      if (!selectedOption) throw new SubmissionError(400, '選択肢が回答対象の問題に属していません。')
      const correctOptions = question.options.filter(option => option.isCorrect)
      if (question.options.length !== (passage.part === 8 ? sectionCount : passage.part === 7 ? 7 : 4) || correctOptions.length !== 1) {
        throw new SubmissionError(409, '教材の正答設定を確認する必要があります。')
      }
      if (passage.part === 8 && !matchingLabels.every(label => question.options.some(option => option.label === label && option.text === `Section ${label}`))) {
        throw new SubmissionError(409, 'Part 8のセクションの選択肢を確認する必要があります。')
      }
      if (passage.part === 7 && !paragraphLabels.every(label => {
        const option = question.options.find(item => item.label === label)
        return option && option.text === passage.questions[0]!.options.find(item => item.label === label)?.text
      })) throw new SubmissionError(409, 'Part 7の段落候補を確認する必要があります。')
      if (passage.part === 6 && !['A', 'B', 'C', 'D'].every(label => question.options.some(option => option.label === label))) {
        throw new SubmissionError(409, '教材の筆者の選択肢を確認する必要があります。')
      }
      const correctOption = correctOptions[0]!
      return {
        ...details,
        selectedOption: { id: selectedOption.id, label: selectedOption.label, text: selectedOption.text },
        correctOption: { id: correctOption.id, label: correctOption.label, text: correctOption.text },
        isCorrect: selectedOption.id === correctOption.id,
      }
    })
    if (passage.part === 7) {
      const choices = results.map(result => 'selectedOption' in result ? result.selectedOption.label : '')
      const correct = results.map(result => 'correctOption' in result ? result.correctOption.label : '')
      if (new Set(correct).size !== 6) throw new SubmissionError(409, 'Part 7の正答設定を確認する必要があります。')
      if (new Set(choices).size !== 6) throw new SubmissionError(400, '同じ段落を複数の空欄に使うことはできません。')
    }
    const isCloze = isClozePart(passage.part)
    const completedText = passage.part === 4 ? completeTransformationText(passage.questions) : isCloze ? completeClozeText(passage.text, new Map(results.map((result, index) => [
      passage.questions[index]!.order, 'acceptedWords' in result ? result.acceptedWords[0]! : result.correctOption.text,
    ]))) : null
    if (isCloze && (results.length !== 8 || completedText === null)) {
      throw new SubmissionError(409, '教材の空欄設定を確認する必要があります。')
    }
    if (passage.part === 4 && completedText === null) throw new SubmissionError(409, '教材の空欄設定を確認する必要があります。')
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
