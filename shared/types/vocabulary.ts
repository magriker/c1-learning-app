export type VocabularyInput = {
  term: string
  contextText?: string
  passageId?: string
  paragraphIndex?: number
  startOffset?: number
  endOffset?: number
}
export type VocabularyExplanationPart = 'context' | 'general'
export type VocabularyExample = { english: string, japanese: string }
export type VocabularyGeneral = {
  senses: Array<{
    partOfSpeech: string
    meaning: string
    usage: string
    examples: VocabularyExample[]
    collocations: Array<{ expression: string, meaning: string, example: VocabularyExample }>
    synonyms: Array<{ word: string, meaning: string, difference: string, example: VocabularyExample }>
  }>
}
export type VocabularyExplanation = {
  expression: string
  kind: 'word' | 'idiom' | 'phrasal_verb' | 'collocation' | 'other' | 'uncertain'
  meaning: string
  // Kept for reading older saved explanations; new requests do not generate a translation.
  translation?: string
  explanation: string
  note: string
}
export type VocabularyContext = {
  id?: string
  text: string
  passageId: string | null
  sourceTitle: string | null
  isArchived: boolean
  passagePart?: number
  paragraphIndex: number | null
  startOffset: number | null
  endOffset: number | null
  explanation: VocabularyExplanation | null
  paragraphTranslation?: string | null
}
export type VocabularyPreview = {
  term: string
  general: VocabularyGeneral | null
  context: VocabularyContext | null
  model: string | null
  savedWordId: string | null
}
export type VocabularyDetail = {
  id: string
  term: string
  general: VocabularyGeneral | null
  model: string | null
  contexts: VocabularyContext[]
}
export const vocabularyLimits = { term: 100, context: 6000 }
