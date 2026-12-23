import { emptyPassageInput } from '../../shared/utils/passage-input'

export function makeMultipleMatchingInput(title = 'Registered Part 8', sectionCount = 4) {
  const input = emptyPassageInput(8)
  input.title = title
  const background = 'The project encouraged participants to reconsider their assumptions about the neighbourhood. Although the changes were initially unsettling, they gradually discovered that listening carefully to unfamiliar perspectives could reveal opportunities they had previously overlooked.'
  const repeats = Math.ceil(680 / (sectionCount * background.split(' ').length))
  input.texts = Array.from({ length: sectionCount }, (_, index) => `Account ${index + 1}. ${Array.from({ length: repeats }, () => background).join(' ')}`)
  input.questions.forEach((question, index) => {
    question.prompt = `Which section describes experience number ${index + 1}?`
    question.correctOptionLabel = String.fromCharCode(65 + index % sectionCount)
    question.explanation = '設問の言い換えと本文の経験が対応しています。'
    question.evidence = `${question.correctOptionLabel}: ${input.texts![index % sectionCount]}`
  })
  return input
}
