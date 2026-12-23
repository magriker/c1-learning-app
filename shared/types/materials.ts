export interface CreatedPassage {
  id: string
  title: string | null
}

export type PassagePart = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

export interface PassageInput {
  part?: PassagePart
  title: string
  text: string
  texts?: string[]
  paragraphOptions?: { label: string, text: string }[]
  sourceType: string
  sourceTitle: string
  sourceReference: string
  questions: {
    prompt: string
    category: string
    difficulty: string
    explanation: string
    evidence: string
    correctOptionLabel: string
    acceptedWords?: string[]
    wordStem?: string
    keyWord?: string
    targetSentence?: string
    options: { label: string, text: string }[]
  }[]
}
