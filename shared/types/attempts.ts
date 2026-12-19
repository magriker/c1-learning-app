export interface AnswerOption {
  id: string
  label: string
  text: string
}

interface BaseAnswerResult {
  questionId: string
  isCorrect: boolean
  explanation: string
  evidence: string | null
}

export type AnswerResult = BaseAnswerResult & (
  | { selectedOption: AnswerOption; correctOption: AnswerOption }
  | { enteredWord: string; acceptedWords: string[] }
)

export interface SubmissionResult {
  passageId: string
  answeredAt: string
  totalQuestions: number
  correctCount: number
  completedText?: string
  results: AnswerResult[]
}
