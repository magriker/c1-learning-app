import type { HistoryEntry, HistoryPage, LearningSummary } from '../../shared/types/progress'
import { categoryLabels } from '../../shared/utils/learning'
import type { Prisma, PrismaClient } from '../generated/prisma/client'
import { getPrisma } from '../utils/prisma'

const historySelect = {
  id: true, answeredAt: true, selectedOptionLabel: true, enteredWord: true, isCorrect: true, categorySnapshot: true,
  question: {
    select: {
      id: true, order: true, prompt: true, isArchived: true,
      passage: { select: { id: true, part: true, title: true, isArchived: true } },
    },
  },
} satisfies Prisma.AttemptSelect

type StoredHistoryEntry = Prisma.AttemptGetPayload<{ select: typeof historySelect }>
const newestFirst = [{ answeredAt: 'desc' }, { id: 'desc' }] satisfies Prisma.AttemptOrderByWithRelationInput[]

function historyEntry(attempt: StoredHistoryEntry): HistoryEntry {
  return {
    id: attempt.id,
    answeredAt: attempt.answeredAt.toISOString(),
    selectedOptionLabel: attempt.selectedOptionLabel,
    ...(attempt.enteredWord !== null ? { enteredWord: attempt.enteredWord } : {}),
    isCorrect: attempt.isCorrect,
    categorySnapshot: attempt.categorySnapshot,
    questionId: attempt.question.id,
    questionOrder: attempt.question.order,
    prompt: attempt.question.prompt,
    passageId: attempt.question.passage.id,
    passagePart: attempt.question.passage.part,
    passageTitle: attempt.question.passage.title,
    isArchived: attempt.question.isArchived || attempt.question.passage.isArchived,
  }
}

function accuracy(correct: number, total: number) {
  return total === 0 ? null : Math.round(correct / total * 1000) / 10
}

export async function getAttemptHistory(page = 1, prisma: PrismaClient = getPrisma()): Promise<HistoryPage> {
  if (!Number.isSafeInteger(page) || page < 1 || page > 999999) throw new RangeError('Invalid history page.')
  const pageSize = 20
  return prisma.$transaction(async (transaction) => {
    const totalAttempts = await transaction.attempt.count()
    const attempts = await transaction.attempt.findMany({
      orderBy: newestFirst, skip: (page - 1) * pageSize, take: pageSize, select: historySelect,
    })
    return {
      entries: attempts.map(historyEntry), page, pageSize, totalAttempts,
      hasNextPage: page * pageSize < totalAttempts,
    }
  })
}

export async function getLearningSummary(prisma: PrismaClient = getPrisma()): Promise<LearningSummary> {
  return prisma.$transaction(async (transaction) => {
    // Group the saved category snapshot, not the question's current category.
    const groups = await transaction.attempt.groupBy({
      by: ['categorySnapshot', 'isCorrect'], _count: { _all: true },
    })
    const counts = new Map(Object.keys(categoryLabels).map(category => [category, { attemptCount: 0, correctCount: 0 }]))
    let totalAttempts = 0
    let correctAttempts = 0
    for (const group of groups) {
      const count = group._count._all
      const category = counts.get(group.categorySnapshot) || { attemptCount: 0, correctCount: 0 }
      category.attemptCount += count
      totalAttempts += count
      if (group.isCorrect) {
        category.correctCount += count
        correctAttempts += count
      }
      counts.set(group.categorySnapshot, category)
    }
    const recent = await transaction.attempt.findMany({ orderBy: newestFirst, take: 5, select: historySelect })
    return {
      totalAttempts, correctAttempts, accuracy: accuracy(correctAttempts, totalAttempts),
      categories: [...counts].map(([category, count]) => ({
        category, ...count, accuracy: accuracy(count.correctCount, count.attemptCount),
      })),
      recentAttempts: recent.map(historyEntry),
    }
  })
}
