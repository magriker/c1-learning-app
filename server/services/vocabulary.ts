import { createHash } from 'node:crypto'
import type { PrismaClient } from '../generated/prisma/client'
import type { VocabularyDetail, VocabularyExplanation, VocabularyPreview } from '../../shared/types/vocabulary'
import { vocabularyLimits } from '../../shared/types/vocabulary'
import { isVocabularyExplanation, isVocabularyGeneral, normalizeVocabularyTerm } from '../../shared/utils/vocabulary'
import { getPrisma } from '../utils/prisma'
import { readPassageTranslations } from '../utils/passage-translations'
import { requiresCompletedText } from '../../shared/utils/passage-input'
import { getCompletedClozeText } from './cloze-review'

export class VocabularyError extends Error {
  constructor(public statusCode: number, message: string, public code = 'INVALID_VOCABULARY') { super(message) }
}

export async function resolveVocabularyInput(body: unknown, prisma: PrismaClient) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new VocabularyError(400, '単語・表現を入力してください。')
  const input = body as Record<string, unknown>
  if (typeof input.term !== 'string' || !input.term.trim() || input.term.length > vocabularyLimits.term
    || input.term.trim().split(/\s+/).length > 10 || /[\x00-\x1f]/.test(input.term)) {
    throw new VocabularyError(400, '単語・短い表現を100文字・10語以内で入力してください。')
  }
  const term = input.term.trim().replace(/\s+/g, ' ')
  let text = '', passageId: string | null = null, sourceTitle: string | null = null
  let isArchived = false
  let passagePart: number | undefined
  let paragraphTranslation: string | null = null
  let paragraphIndex: number | null = null, startOffset: number | null = null, endOffset: number | null = null
  if (input.passageId !== undefined) {
    if (typeof input.passageId !== 'string' || !input.passageId || input.passageId.length > 100
      || !Number.isInteger(input.paragraphIndex) || !Number.isInteger(input.startOffset) || !Number.isInteger(input.endOffset)) {
      throw new VocabularyError(400, '本文の単語・表現を選び直してください。')
    }
    const passage = await prisma.passage.findUnique({ where: { id: input.passageId }, select: { id: true, part: true, title: true, text: true, isArchived: true, translationJson: true } })
    if (!passage) throw new VocabularyError(404, '出典の教材が見つかりません。')
    paragraphIndex = input.paragraphIndex as number
    startOffset = input.startOffset as number; endOffset = input.endOffset as number
    const sourceText = requiresCompletedText(passage.part) ? await getCompletedClozeText(passage, prisma) : passage.text
    if (sourceText === null) throw new VocabularyError(403, '全問に回答した後の本文から解説できます。', 'PASSAGE_NOT_COMPLETED')
    const paragraph = sourceText.split(/\n\s*\n/)[paragraphIndex]
    if (paragraphIndex < 0 || !paragraph || startOffset < 0 || endOffset <= startOffset || endOffset > paragraph.length
      || normalizeVocabularyTerm(paragraph.slice(startOffset, endOffset)) !== normalizeVocabularyTerm(term)) {
      throw new VocabularyError(400, '選択した文字と教材の本文が一致しません。選び直してください。')
    }
    text = paragraph; passageId = passage.id; sourceTitle = passage.title || 'タイトルなしの教材'
    isArchived = passage.isArchived
    passagePart = passage.part
    if (passage.part === 5) paragraphTranslation = readPassageTranslations(passage.text, passage.translationJson)?.[paragraphIndex] || null
  } else {
    if (input.paragraphIndex !== undefined || input.startOffset !== undefined || input.endOffset !== undefined) throw new VocabularyError(400, '出典の指定が不正です。')
    if (input.contextText !== undefined && typeof input.contextText !== 'string') throw new VocabularyError(400, '前後の英文を文字列で入力してください。')
    text = typeof input.contextText === 'string' ? input.contextText.trim() : ''
    if (text && !normalizeVocabularyTerm(text).includes(normalizeVocabularyTerm(term))) {
      throw new VocabularyError(400, '前後の英文に、入力した単語・表現を含めてください。')
    }
  }
  if (text.length > vocabularyLimits.context) throw new VocabularyError(400, '前後の英文は6000文字以内にしてください。')
  const source = { text, passageId, sourceTitle, paragraphIndex, startOffset, endOffset }
  const contextKey = createHash('sha256').update(JSON.stringify([passageId, paragraphIndex, startOffset, endOffset, text])).digest('hex')
  return { term, normalizedTerm: normalizeVocabularyTerm(term), source, contextKey, isArchived, paragraphTranslation, passagePart }
}

export async function getVocabularyDetail(id: string, prisma: PrismaClient = getPrisma()): Promise<VocabularyDetail | null> {
  const word = await prisma.vocabularyWord.findUnique({ where: { id }, include: { contexts: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: { passage: { select: { isArchived: true, part: true, text: true, translationJson: true } } } } } })
  if (!word) return null
  return {
    id: word.id, term: word.term, general: word.generalJson ? JSON.parse(word.generalJson) : null, model: word.model,
    contexts: word.contexts.map(context => ({
      id: context.id, text: context.text, passageId: context.passageId, sourceTitle: context.sourceTitle,
      paragraphIndex: context.paragraphIndex, startOffset: context.startOffset, endOffset: context.endOffset,
      isArchived: context.passage?.isArchived || false,
      passagePart: context.passage?.part,
      explanation: context.explanationJson ? JSON.parse(context.explanationJson) : null,
      paragraphTranslation: context.passage && context.paragraphIndex !== null && context.passage.text.split(/\n\s*\n/)[context.paragraphIndex] === context.text
        ? readPassageTranslations(context.passage.text, context.passage.translationJson)?.[context.paragraphIndex] || null : null,
    })),
  }
}

export async function listVocabulary(prisma: PrismaClient = getPrisma()) {
  const words = await prisma.vocabularyWord.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: {
    id: true, term: true, generalJson: true, _count: { select: { contexts: true } },
    contexts: {
      where: { explanationJson: { not: null } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 1,
      select: { explanationJson: true },
    },
  } })
  return words.map(word => {
    const general = word.generalJson ? JSON.parse(word.generalJson) as VocabularyPreview['general'] : null
    const contextJson = word.contexts[0]?.explanationJson
    const context = contextJson ? JSON.parse(contextJson) as VocabularyExplanation : null
    const meaning = general?.senses[0]?.meaning.trim() || context?.meaning.trim() || ''
    return { id: word.id, term: word.term, meaning, contextCount: word._count.contexts }
  })
}

export async function saveVocabulary(body: unknown, prisma: PrismaClient = getPrisma()) {
  const input = await resolveVocabularyInput(body, prisma)
  const payload = body as Record<string, unknown>
  const general = payload.general ?? null, explanation = payload.explanation ?? null
  if ((general !== null && !isVocabularyGeneral(general)) || (explanation !== null && (!input.source.text || !isVocabularyExplanation(explanation)))) {
    throw new VocabularyError(400, '解説の形式が不正です。もう一度解説を取得してください。')
  }
  const id = await prisma.$transaction(async tx => {
    const word = await tx.vocabularyWord.upsert({
      where: { normalizedTerm: input.normalizedTerm }, update: {},
      create: { term: input.term, normalizedTerm: input.normalizedTerm, generalJson: general ? JSON.stringify(general) : null, model: general ? 'gpt-6-luna' : null },
    })
    // Preserve an existing shared explanation; only fill missing content on a retry.
    if (general && !word.generalJson) await tx.vocabularyWord.update({ where: { id: word.id }, data: { generalJson: JSON.stringify(general), model: 'gpt-6-luna' } })
    if (input.source.text) {
      await tx.vocabularyContext.upsert({
        where: { wordId_contextKey: { wordId: word.id, contextKey: input.contextKey } },
        update: explanation ? { explanationJson: JSON.stringify(explanation), model: 'gpt-6-luna' } : {},
        create: { wordId: word.id, contextKey: input.contextKey, ...input.source, explanationJson: explanation ? JSON.stringify(explanation) : null, model: explanation ? 'gpt-6-luna' : null },
      })
    }
    return word.id
  })
  return (await getVocabularyDetail(id, prisma))!
}
