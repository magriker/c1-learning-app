import type { Prisma, PrismaClient } from '../generated/prisma/client'
import { getPrisma } from '../utils/prisma'

const availablePassage = {
  isArchived: false,
  questions: { some: { isArchived: false } },
} satisfies Prisma.PassageWhereInput

export async function listPracticePassages(prisma: PrismaClient = getPrisma()) {
  const passages = await prisma.passage.findMany({
    where: availablePassage,
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    select: {
      id: true,
      part: true,
      title: true,
      sourceTitle: true,
      _count: { select: { questions: { where: { isArchived: false } } } },
    },
  })
  return passages.map(({ _count, ...passage }) => ({
    ...passage,
    questionCount: _count.questions,
  }))
}

export async function getPracticePassage(id: string, prisma: PrismaClient = getPrisma()) {
  // Select display fields explicitly so answers never enter the API/SSR payload.
  return prisma.passage.findFirst({
    where: { ...availablePassage, id },
    select: {
      id: true,
      part: true,
      title: true,
      text: true,
      sourceTitle: true,
      questions: {
        where: { isArchived: false },
        orderBy: { order: 'asc' },
        select: {
          id: true,
          order: true,
          prompt: true,
          category: true,
          difficulty: true,
          options: {
            orderBy: { order: 'asc' },
            select: { id: true, label: true, text: true, order: true },
          },
        },
      },
    },
  })
}
