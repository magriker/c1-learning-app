import type { PrismaClient } from '../server/generated/prisma/client'

export const PART_TWO_SAMPLE_ID = 'sample-poster-archive-part-two-v1'

const text = `When a small theatre decided to catalogue the posters in its basement, what interested the volunteers most [[1]] not their artistic value, but what they revealed about the town. It was not [[2]] we moved a pile of boxes that we discovered an envelope from a touring company. It contained a letter in [[3]] its manager complained that the theatre's name was impossible to pronounce.

Much of the archive had survived by chance. Neither the theatre's staff [[4]] its regular visitors had thought to record who had designed the posters. We asked residents to participate [[5]] the search by sharing photographs and memories. One woman remembered seeing her father's name on a poster but could not say whether [[6]] not he had actually performed.

Rather [[7]] treating an uncertain memory as a fact, we put it alongside the documents that supported or contradicted it. For [[8]] first time, visitors could see how the catalogue had been assembled. They could also suggest corrections. The most useful entries now tell readers what is still unknown, as well as what we have managed to establish.`

const gaps: { words: string[]; explanation: string }[] = [
  { words: ['was'], explanation: 'what interested the volunteers most が主語で、not ... but ... が補語です。過去の出来事なので was が入ります。' },
  { words: ['until', 'till'], explanation: 'It was not until（または till）... that ... は「…して初めて〜した」という強調構文です。' },
  { words: ['which'], explanation: 'in which は in the letter を表します。前置詞 in の後ろで、人ではない先行詞を受けるので which を使います。' },
  { words: ['nor'], explanation: 'neither A nor B は「AもBも〜ない」を表す組み合わせです。' },
  { words: ['in'], explanation: 'participate in ... は「…に参加する」という組み合わせです。' },
  { words: ['or'], explanation: 'whether or not ... は「…かどうか」を表します。' },
  { words: ['than'], explanation: 'rather than doing ... は「…する代わりに」「…するよりも」を表します。' },
  { words: ['the'], explanation: 'for the first time は「初めて」という決まった表現です。' },
]

export function seedPartTwoSample(prisma: PrismaClient) {
  return prisma.passage.upsert({
    where: { id: PART_TWO_SAMPLE_ID },
    update: {},
    create: {
      id: PART_TWO_SAMPLE_ID,
      part: 2,
      title: 'What the posters left behind',
      text,
      sourceTitle: '学習用の自作サンプル（公式問題ではありません）',
      questions: {
        create: gaps.map((gap, index) => ({
          order: index + 1,
          prompt: `Gap ${index + 1}`,
          category: 'grammar',
          explanation: gap.explanation,
          acceptedWordsJson: JSON.stringify(gap.words),
        })),
      },
    },
  })
}
