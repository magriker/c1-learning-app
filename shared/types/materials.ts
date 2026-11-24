export interface CreatedPassage {
  id: string
  title: string | null
}

export interface PassageInput {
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
    options: { label: string, text: string }[]
  }[]
}
