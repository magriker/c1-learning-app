import type { VocabularyExplanation, VocabularyGeneral } from '../types/vocabulary'

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown, max = 2500) => typeof value === 'string' && !!value.trim() && value.length <= max
const example = (value: unknown) => record(value) && text(value.english, 1000) && text(value.japanese, 1000)
const array = (value: unknown, min: number, max: number, check: (item: unknown) => boolean) => Array.isArray(value) && value.length >= min && value.length <= max && value.every(check)

export function isVocabularyGeneral(value: unknown): value is VocabularyGeneral {
  return record(value) && array(value.senses, 1, 4, sense => record(sense)
    && text(sense.partOfSpeech, 100) && text(sense.meaning) && text(sense.usage)
    && array(sense.examples, 1, 2, example)
    && array(sense.collocations, 0, 3, item => record(item) && text(item.expression, 200) && text(item.meaning) && example(item.example))
    && array(sense.synonyms, 0, 3, item => record(item) && text(item.word, 100) && text(item.meaning) && text(item.difference) && example(item.example)))
}

export function isVocabularyExplanation(value: unknown): value is VocabularyExplanation {
  return record(value) && text(value.expression, 300)
    && typeof value.kind === 'string' && ['word', 'idiom', 'phrasal_verb', 'collocation', 'other', 'uncertain'].includes(value.kind)
    && text(value.meaning) && (value.translation === undefined || text(value.translation, 10000)) && text(value.explanation, 4000)
    && typeof value.note === 'string' && value.note.length <= 2500
}

export const normalizeVocabularyTerm = (term: string) => term.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()

export function vocabularyErrorMessage(error: unknown, fallback: string) {
  return (error as { data?: { data?: { message?: string } } })?.data?.data?.message || fallback
}
