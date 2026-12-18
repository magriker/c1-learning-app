import { clozeMarker } from '../../shared/utils/passage-input'
import type { PrismaClient } from '../generated/prisma/client'
import { getPrisma } from '../utils/prisma'

export function completeClozeText(text: string, answers: ReadonlyMap<number, string>) {
  const gaps = Array.from(text.matchAll(clozeMarker), match => match[1])
  if (gaps.length !== 8 || gaps.some((gap, index) => gap !== String(index + 1) || !answers.has(index + 1))) {
    return null
  }
  return text.replace(clozeMarker, (_marker, order) => answers.get(Number(order))!)
}

export async function getCompletedClozeText(passage: { id: string, text: string }, prisma: PrismaClient = getPrisma()) {
  const questions = await prisma.question.findMany({
    where: { passageId: passage.id, isArchived: false },
    select: {
      order: true,
      attempts: { select: { id: true }, take: 1 },
      options: { where: { isCorrect: true }, select: { text: true } },
    },
  })
  // A local learner unlocks review only after every gap has a saved answer.
  if (questions.length !== 8 || questions.some(q => !q.attempts.length || q.options.length !== 1)) return null
  return completeClozeText(passage.text, new Map(questions.map(q => [q.order, q.options[0]!.text])))
}
