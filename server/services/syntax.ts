import { createHash } from 'node:crypto'
import type { PrismaClient } from '../generated/prisma/client'
import type { SyntaxInput, SyntaxPreview } from '../../shared/types/syntax'
import { syntaxMaxLength } from '../../shared/types/syntax'
import { isSyntaxAnalysis } from '../../shared/utils/syntax'
import { requiresCompletedText } from '../../shared/utils/passage-input'
import { getPrisma } from '../utils/prisma'
import { getCompletedClozeText } from './cloze-review'

export class SyntaxError extends Error {
  constructor(public statusCode: number, message: string, public code = 'INVALID_SYNTAX_INPUT') { super(message) }
}
export async function resolveSyntaxInput(body: unknown, prisma: PrismaClient) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new SyntaxError(400, '本文の英文を1文選択してください。')
  const value = body as Record<string, unknown>
  if (typeof value.sentence !== 'string' || !value.sentence.trim() || value.sentence.length > syntaxMaxLength || !/[a-z]/i.test(value.sentence)
    || typeof value.passageId !== 'string' || !value.passageId || value.passageId.length > 100
    || !Number.isInteger(value.paragraphIndex) || !Number.isInteger(value.startOffset) || !Number.isInteger(value.endOffset)) {
    throw new SyntaxError(400, `本文から${syntaxMaxLength}文字以内の英文を選択してください。`)
  }
  const passage = await prisma.passage.findUnique({ where: { id: value.passageId }, select: { id: true, part: true, text: true, title: true, isArchived: true } })
  if (!passage) throw new SyntaxError(404, '出典の教材が見つかりません。', 'SOURCE_NOT_FOUND')
  const input: SyntaxInput = { sentence: value.sentence.trim(), passageId: passage.id, paragraphIndex: value.paragraphIndex as number, startOffset: value.startOffset as number, endOffset: value.endOffset as number }
  const sourceText = requiresCompletedText(passage.part) ? await getCompletedClozeText(passage, prisma) : passage.text
  if (sourceText === null) throw new SyntaxError(403, '全問に回答した後の本文から解説できます。', 'PASSAGE_NOT_COMPLETED')
  const contextText = sourceText.split(/\n\s*\n/)[input.paragraphIndex]
  if (input.paragraphIndex < 0 || !contextText || contextText.length > 6000 || input.startOffset < 0 || input.endOffset <= input.startOffset
    || input.endOffset > contextText.length || contextText.slice(input.startOffset, input.endOffset) !== input.sentence) {
    throw new SyntaxError(400, '選択範囲と元の英文が一致しません。同じ段落内で英文を選び直してください。')
  }
  const sourceKey = createHash('sha256').update(JSON.stringify([input, contextText])).digest('hex')
  return { input, contextText, sourceTitle: passage.title || 'タイトルなしの教材', isArchived: passage.isArchived, passagePart: passage.part, sourceKey }
}

export async function getSyntaxDetail(id: string, prisma: PrismaClient = getPrisma()): Promise<SyntaxPreview | null> {
  const entry = await prisma.syntaxEntry.findUnique({
    where: { id }, include: { passage: { select: { isArchived: true, part: true } } },
  })
  if (!entry) return null
  const saved = entry.analysisJson ? JSON.parse(entry.analysisJson) : null
  return {
    input: { sentence: entry.sentence, passageId: entry.passageId, paragraphIndex: entry.paragraphIndex, startOffset: entry.startOffset, endOffset: entry.endOffset },
    sourceTitle: entry.sourceTitle, contextText: entry.contextText, isArchived: entry.passage.isArchived,
    passagePart: entry.passage.part,
    analysis: saved?.analysis || null, model: saved?.model || null, savedId: entry.id, analysisSaved: !!saved?.analysis,
  }
}
export async function listSyntaxEntries(prisma: PrismaClient = getPrisma()) {
  const entries = await prisma.syntaxEntry.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { id: true, sentence: true, sourceTitle: true, paragraphIndex: true, analysisJson: true } })
  return entries.map(({ analysisJson, ...entry }) => ({ ...entry, hasAnalysis: !!analysisJson }))
}
export async function saveSyntax(body: unknown, prisma: PrismaClient = getPrisma()) {
  const source = await resolveSyntaxInput(body, prisma)
  const analysis = (body as Record<string, unknown>).analysis ?? null
  if (analysis !== null && !isSyntaxAnalysis(analysis)) throw new SyntaxError(400, '解説の形式が不正です。構文解説を再取得してください。', 'INVALID_ANALYSIS')
  const analysisJson = analysis ? JSON.stringify({ model: 'gpt-6-luna', analysis }) : null
  const row = await prisma.syntaxEntry.upsert({
    where: { sourceKey: source.sourceKey }, update: analysisJson ? { analysisJson } : {},
    create: { ...source.input, contextText: source.contextText, sourceTitle: source.sourceTitle, sourceKey: source.sourceKey, analysisJson },
  })
  return (await getSyntaxDetail(row.id, prisma))!
}
