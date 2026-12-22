import { emptyPassageInput } from '../../shared/utils/passage-input'

export function makeTransformationInput(title = 'Part 4 registration practice') {
  const input = emptyPassageInput(4)
  input.title = title
  input.questions = input.questions.map((question, index) => ({
    ...question,
    prompt: `I regret not taking your advice about project ${index + 1}.`,
    keyWord: 'WISH',
    targetSentence: `I [[1]] your advice about project ${index + 1}.`,
    acceptedWords: ['wish I had taken', 'wish that I had taken', "wish I'd taken"],
    explanation: '過去への後悔を wish + 過去完了で表します。that は省略でき、I had は短縮できます。',
  }))
  return input
}
