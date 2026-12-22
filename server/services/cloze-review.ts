import { clozeMarker, requiresCompletedText } from '../../shared/utils/passage-input'
import { isWrittenPart, normalizeOpenClozeWord } from '../../shared/utils/open-cloze'
import { normalizeTransformationAnswer, transformationGap } from '../../shared/utils/key-word-transformation'
import type { PrismaClient } from '../generated/prisma/client'
import { getPrisma } from '../utils/prisma'

export function completeClozeText(text: string, answers: ReadonlyMap<number, string>) {
  const gaps = Array.from(text.matchAll(clozeMarker), match => match[1])
  if (gaps.length !== 8 || gaps.some((gap, index) => gap !== String(index + 1) || !answers.has(index + 1))) {
    return null
  }
  return text.replace(clozeMarker, (_marker, order) => answers.get(Number(order))!)
}

export function readAcceptedWords(json: string | null, normalize = normalizeOpenClozeWord): string[] | null {
  if (!json) return null
  try {
    const words: unknown = JSON.parse(json)
    if (Array.isArray(words) && words.length && words.every(word => normalize(word))) {
      return words.map((word: string) => word.trim())
    }
  } catch {
    // Malformed answer keys cannot be used for grading or review.
  }
  return null
}

export async function getCompletedClozeText(passage: { id: string, part: number, text: string }, prisma: Pick<PrismaClient, 'question'> = getPrisma()) {
  if (!requiresCompletedText(passage.part)) return null
  const questions = await prisma.question.findMany({
    where: { passageId: passage.id, isArchived: false },
    select: {
      order: true,
      acceptedWordsJson: true,
      keyWord: true,
      targetSentence: true,
      attempts: { select: { id: true }, take: 1 },
      options: { where: { isCorrect: true }, select: { text: true } },
    },
  })
  // A local learner unlocks review only after every question has a saved answer.
  if (questions.some(question => !question.attempts.length)) return null
  if (passage.part === 4) return completeTransformationText(questions)
  if (questions.length !== 8) return null
  const answers = new Map<number, string>()
  for (const q of questions) {
    if (!q.attempts.length) return null
    const answer = isWrittenPart(passage.part)
      ? readAcceptedWords(q.acceptedWordsJson)?.[0]
      : q.options.length === 1 ? q.options[0]?.text : undefined
    if (!answer) return null
    answers.set(q.order, answer)
  }
  return completeClozeText(passage.text, answers)
}

export function completeTransformationText(questions: {
  order: number, keyWord: string | null, targetSentence: string | null, acceptedWordsJson: string | null
}[]) {
  if (questions.length !== 6) return null
  const sentences: string[] = []
  for (const question of [...questions].sort((a, b) => a.order - b.order)) {
    const target = question.targetSentence
    const answer = readAcceptedWords(question.acceptedWordsJson, input => normalizeTransformationAnswer(input, question.keyWord))?.[0]
    if (question.order !== sentences.length + 1 || !target || target.split(transformationGap).length !== 2 || !answer) return null
    const sentence = target.replace(transformationGap, answer).replace(/\s+/g, ' ').trim()
    if (sentence.includes('[[') || sentence.includes(']]')) return null
    sentences.push(sentence)
  }
  return sentences.join('\n\n')
}
