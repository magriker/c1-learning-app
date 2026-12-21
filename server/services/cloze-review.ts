import { clozeMarker, isClozePart } from '../../shared/utils/passage-input'
import { isWrittenPart, normalizeOpenClozeWord } from '../../shared/utils/open-cloze'
import type { PrismaClient } from '../generated/prisma/client'
import { getPrisma } from '../utils/prisma'

export function completeClozeText(text: string, answers: ReadonlyMap<number, string>) {
  const gaps = Array.from(text.matchAll(clozeMarker), match => match[1])
  if (gaps.length !== 8 || gaps.some((gap, index) => gap !== String(index + 1) || !answers.has(index + 1))) {
    return null
  }
  return text.replace(clozeMarker, (_marker, order) => answers.get(Number(order))!)
}

export function readAcceptedWords(json: string | null): string[] | null {
  if (!json) return null
  try {
    const words: unknown = JSON.parse(json)
    if (Array.isArray(words) && words.length && words.every(word => normalizeOpenClozeWord(word))) {
      return words.map((word: string) => word.trim())
    }
  } catch {
    // Malformed answer keys cannot be used for grading or review.
  }
  return null
}

export async function getCompletedClozeText(passage: { id: string, part: number, text: string }, prisma: Pick<PrismaClient, 'question'> = getPrisma()) {
  if (!isClozePart(passage.part)) return null
  const questions = await prisma.question.findMany({
    where: { passageId: passage.id, isArchived: false },
    select: {
      order: true,
      acceptedWordsJson: true,
      attempts: { select: { id: true }, take: 1 },
      options: { where: { isCorrect: true }, select: { text: true } },
    },
  })
  // A local learner unlocks review only after every gap has a saved answer.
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
