export interface CreatedPassage {
  id: string
  title: string | null
}

export type PassagePart = 1 | 2 | 3 | 5

export interface PassageInput {
  part?: PassagePart
  title: string
  text: string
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
    options: { label: string, text: string }[]
  }[]
}
