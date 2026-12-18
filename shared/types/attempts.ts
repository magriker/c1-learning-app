export interface AnswerOption {
  id: string
  label: string
  text: string
}

export interface SubmissionResult {
  passageId: string
  answeredAt: string
  totalQuestions: number
  correctCount: number
  completedText?: string
  results: {
    questionId: string
    selectedOption: AnswerOption
    correctOption: AnswerOption
    isCorrect: boolean
    explanation: string
    evidence: string | null
  }[]
}
