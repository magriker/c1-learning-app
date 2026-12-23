import { emptyPassageInput } from '../../shared/utils/passage-input'

export function makeGappedTextInput(title = 'Registered Part 7') {
  const input = emptyPassageInput(7)
  input.title = title
  const paragraph = 'The residents considered how their observations could contribute to a more reliable public record of the changing neighbourhood. They wanted the project to reflect different perspectives without concealing its limitations.'
  const retained = Array.from({ length: 7 }, (_, index) => `Stage ${index + 1}. ${paragraph} ${paragraph}`)
  input.text = retained.flatMap((text, index) => index < 6 ? [text, `[[${index + 1}]]`] : [text]).join('\n\n')
  input.paragraphOptions!.forEach(option => { option.text = `Candidate ${option.label}. ${paragraph} ${paragraph}` })
  input.questions.forEach((question, index) => {
    question.correctOptionLabel = ['E', 'B', 'G', 'A', 'D', 'F'][index]!
    question.explanation = '前段落の問いを受け、後段落の指示表現につながります。'
    question.evidence = '前後の段落のつながりを確認します。'
  })
  return input
}
