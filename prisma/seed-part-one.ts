import type { PrismaClient } from '../server/generated/prisma/client'
import { optionLabels, validatePassageInput } from '../shared/utils/passage-input'

export const PART_ONE_SAMPLE_ID = 'sample-street-trees-part-one-v1'

const text = `A city can plant thousands of trees and still fail to make its streets noticeably cooler. What matters is whether the trees reach a size at which they can [[1]] shade over the places people actually walk. Yet planting campaigns often draw to a [[2]] just as the most demanding work begins. Young trees depend on regular watering, and their roots need room to spread below ground.

Maintenance teams are often expected to [[3]] the cost of caring for new trees from budgets that were already stretched. In one neighbourhood, a council review [[4]] light on a detail that had gone unnoticed: several trees had been planted over a layer of rubble left by an earlier road repair. The resulting lack of space had [[5]] the growth of their roots, even where the trees looked healthy from above.

The council now takes underground conditions into [[6]] before deciding where to plant. It also asks residents to report early signs of damage so that minor problems do not [[7]] into expensive replacements. The aim is to judge the programme by the shade it provides over time. That may [[8]] for fewer new trees in some years, but the trees that are planted stand a better chance of surviving.`

const gaps = [
  { options: ['cast', 'lay', 'set', 'place'], correctOptionLabel: 'A', explanation: 'cast shade は「日陰をつくる」という自然な組み合わせです。' },
  { options: ['finish', 'close', 'deadline', 'completion'], correctOptionLabel: 'B', explanation: 'draw to a close は「終わりに近づく」という決まった表現です。' },
  { options: ['settle', 'withstand', 'bear', 'own'], correctOptionLabel: 'C', explanation: 'bear the cost は「費用を負担する」という組み合わせです。' },
  { options: ['put', 'set', 'released', 'shed'], correctOptionLabel: 'D', explanation: 'shed light on は「それまで知られていなかった点を明らかにする」という表現です。' },
  { options: ['deprived', 'shrunk', 'stunted', 'sealed'], correctOptionLabel: 'C', explanation: 'stunt the growth は、育つはずのものが十分に育たなくなることを表します。ここでは根の発育が妨げられたことを指します。' },
  { options: ['account', 'notice', 'regard', 'thought'], correctOptionLabel: 'A', explanation: 'take something into account は「〜を考慮に入れる」という表現です。' },
  { options: ['extend', 'rise', 'expand', 'escalate'], correctOptionLabel: 'D', explanation: 'escalate は問題が深刻になることを表します。この文では小さな不具合が交換を要する事態に悪化することを指します。' },
  { options: ['insist', 'call', 'demand', 'require'], correctOptionLabel: 'B', explanation: 'call for は「〜を必要とする」という句動詞です。ここでは植える本数を減らす必要があるという意味です。' },
]

export async function seedPartOneSample(prisma: PrismaClient) {
  const input = validatePassageInput({
    part: 1,
    title: 'Giving street trees a chance',
    text,
    sourceTitle: '学習用の自作サンプル（公式問題ではありません）',
    questions: gaps.map(({ options, ...gap }) => ({
      ...gap, category: 'vocabulary', difficulty: 'medium',
      options: options.map((text, index) => ({ text, label: optionLabels[index] })),
    })),
  })
  if (!input.valid) throw new Error(JSON.stringify(input.errors))
  const { questions, ...passage } = input.data
  return prisma.passage.upsert({
    where: { id: PART_ONE_SAMPLE_ID },
    update: {},
    create: {
      ...passage, id: PART_ONE_SAMPLE_ID,
      questions: {
        create: questions.map(({ options, correctOptionLabel, ...question }, index) => ({
          ...question, order: index + 1,
          options: {
            create: options.map((option, index) => ({
              ...option, order: index + 1, isCorrect: option.label === correctOptionLabel,
            })),
          },
        })),
      },
    },
  })
}
