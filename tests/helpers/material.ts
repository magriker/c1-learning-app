import { emptyPassageInput } from '../../shared/utils/passage-input'

export function makePassageInput(title = 'A newly registered passage') {
  const draft = emptyPassageInput()
  draft.title = title
  draft.text = Array.from({ length: 6 }, (_, index) => `Paragraph ${index + 1}. The library welcomes people who want to learn a new skill.`).join('\n\n')
  draft.sourceTitle = 'Original test material'
  draft.sourceReference = 'Page 1'
  draft.questions.forEach((question, index) => {
    question.prompt = `What is supported by paragraph ${index + 1}?`
    question.category = 'inference'
    question.correctOptionLabel = 'B'
    question.explanation = 'The paragraph describes an opportunity to learn.'
    question.evidence = 'The library welcomes people who want to learn a new skill.'
    question.options.forEach((option) => { option.text = `Choice ${option.label} for question ${index + 1}` })
  })
  return draft
}
