export interface HistoryEntry {
  id: string
  answeredAt: string
  selectedOptionLabel: string | null
  enteredWord?: string
  isCorrect: boolean
  categorySnapshot: string
  questionId: string
  questionOrder: number
  prompt: string
  passageId: string
  passagePart: number
  passageTitle: string | null
  isArchived: boolean
}

export interface HistoryPage {
  entries: HistoryEntry[]
  page: number
  pageSize: number
  totalAttempts: number
  hasNextPage: boolean
}

export interface CategoryPerformance {
  category: string
  attemptCount: number
  correctCount: number
  accuracy: number | null
}

export interface LearningSummary {
  totalAttempts: number
  correctAttempts: number
  accuracy: number | null
  categories: CategoryPerformance[]
  recentAttempts: HistoryEntry[]
}
