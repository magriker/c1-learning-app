import { validatePassageInput } from '../../shared/utils/passage-input'
import { isWrittenPart } from '../../shared/utils/open-cloze'
import type { CreatedPassage } from '../../shared/types/materials'
import type { PrismaClient } from '../generated/prisma/client'
import { getPrisma } from '../utils/prisma'

export class MaterialValidationError extends Error {
  constructor(public fieldErrors: Record<string, string>) { super('Invalid passage input.') }
}

export async function createPassage(body: unknown, prisma: PrismaClient = getPrisma()): Promise<CreatedPassage> {
  const validation = validatePassageInput(body)
  if (!validation.valid) throw new MaterialValidationError(validation.errors)
  const input = validation.data
  const isWritten = input.part === 4 || isWrittenPart(input.part)
  // A nested write is atomic: a failed child insert rolls back the entire passage.
  return prisma.passage.create({
    data: {
      part: input.part, title: input.title || null, text: input.text, sourceType: input.sourceType,
      sourceTitle: input.sourceTitle || null, sourceReference: input.sourceReference || null,
      questions: {
        create: input.questions.map((question, index) => ({
          order: index + 1, prompt: question.prompt, category: question.category,
          difficulty: question.difficulty, explanation: question.explanation, evidence: question.evidence || null,
          acceptedWordsJson: isWritten ? JSON.stringify(question.acceptedWords) : null,
          wordStem: input.part === 3 ? question.wordStem : null,
          keyWord: input.part === 4 ? question.keyWord : null,
          targetSentence: input.part === 4 ? question.targetSentence : null,
          options: isWritten ? undefined : {
            create: question.options.map((option, optionIndex) => ({
              label: option.label, text: option.text, order: optionIndex + 1,
              isCorrect: option.label === question.correctOptionLabel,
            })),
          },
        })),
      },
    },
    select: { id: true, title: true },
  })
}

export async function listManagedPassages(prisma: PrismaClient = getPrisma()) {
  const passages = await prisma.passage.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    select: {
      id: true, part: true, title: true, sourceTitle: true, sourceType: true, sourceReference: true,
      createdAt: true, isArchived: true, _count: { select: { questions: true } },
    },
  })
  return passages.map(({ _count, createdAt, ...passage }) => ({
    ...passage, createdAt: createdAt.toISOString(), questionCount: _count.questions,
  }))
}

export async function archivePassage(id: string, prisma: PrismaClient = getPrisma()) {
  // Repeating the same request is safe. No questions, options or attempts are deleted.
  const updated = await prisma.passage.updateMany({ where: { id }, data: { isArchived: true } })
  return updated.count === 0 ? null : { id, isArchived: true as const }
}
