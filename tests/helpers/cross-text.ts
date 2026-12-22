import { emptyPassageInput } from '../../shared/utils/passage-input'

export function makeCrossTextInput(title = 'Registered cross-text practice') {
  const input = emptyPassageInput(6)
  input.title = title
  const background = 'The museum is considering how to make its collection available to people who have never visited the building before.'
  const opinions = [
    'I believe online collections should encourage physical visits, but donations cannot provide dependable funding.',
    'Online engagement is valuable independently of a visit, while donations are too unpredictable to replace admission fees.',
    'I prioritise physical visits, though regular donations from many members could provide a dependable operating budget.',
    'Online access should be valued independently, and guaranteed public funding is preferable to voluntary donations.',
  ]
  input.texts = opinions.map(opinion => `${Array.from({ length: 6 }, () => background).join(' ')} ${opinion}`)
  const prompts = [
    "Which writer agrees with writer A about the role of online collections?",
    "Which writer shares writer B's opinion of online engagement?",
    'Which writer has a different opinion from the others about the reliability of donations?',
    "Which writer disagrees with writer D about the priority given to physical visits?",
  ]
  input.questions.forEach((question, index) => {
    question.prompt = prompts[index]!
    question.correctOptionLabel = ['C', 'D', 'C', 'A'][index]!
    question.explanation = '本文中の筆者の意見を比較して判断します。'
    question.evidence = 'AとCは実際の来館を重視し、BとDはオンラインでの利用自体に価値を認めています。'
  })
  return input
}
