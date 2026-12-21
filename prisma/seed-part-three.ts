import type { PrismaClient } from '../server/generated/prisma/client'

export const PART_THREE_SAMPLE_ID = 'sample-museum-catalogue-part-three-v1'

const text = `Making a museum's catalogue freely [[1]] to the public sounds like a straightforward exercise in transparency. Yet once a collection goes online, records originally written for specialists acquire an audience that the cataloguers could not have anticipated. A date pencilled on the back of a photograph, for example, may refer to the day it was printed rather than the day it was taken. Without that distinction, an apparently precise record can be deeply [[2]].

When a regional museum digitised its photographic collection, a striking [[3]] emerged: different staff had used the same date field for different purposes. As a result, searching by year produced [[4]] results: repeat searches returned a different sequence of events depending on whose notes had been used. The museum could have hidden the uncertainty. Instead, it made the [[5]] between recorded facts and later inferences explicit and published a short explanation of how each record had been compiled.

That decision mattered because wider [[6]] of a record makes it harder to correct once it is quoted elsewhere. The museum now invites readers to suggest changes, but every amendment is logged to ensure [[7]] for editorial decisions. It also treats the long-term [[8]] of earlier versions as part of its duty to the collection. A trustworthy catalogue, the team concluded, is one whose readers can see how and why it has changed.`

const gaps = [
  { stem: 'ACCESS', answer: 'accessible', explanation: 'make + 目的語 + 形容詞の形です。access に -ible を付けた accessible が、catalogue を「誰でも利用できる」状態として説明します。' },
  { stem: 'LEAD', answer: 'misleading', explanation: 'be deeply の後ろには、record の性質を表す形容詞が入ります。mis- は「誤って」、misleading は「誤解を招く」という意味です。' },
  { stem: 'CONSIST', answer: 'inconsistency', explanation: 'a striking と動詞 emerged の間に単数の名詞が必要です。同じ項目の使い方が統一されていなかったため、「不一致」を表す inconsistency になります。' },
  { stem: 'RELY', answer: 'unreliable', explanation: 'results を修飾する形容詞が必要です。結果が資料によって変わるので reliable に否定の un- を付け、unreliable とします。' },
  { stem: 'DISTINCT', answer: 'distinction', explanation: 'the の直後に名詞が必要です。distinction between A and B は「AとBの区別」という意味です。' },
  { stem: 'DISSEMINATE', answer: 'dissemination', explanation: 'wider に修飾され、of a record が続くので、行為を表す名詞 dissemination が入ります。「記録の広範な普及」を指します。' },
  { stem: 'ACCOUNT', answer: 'accountability', explanation: 'ensure の目的語に名詞が必要です。編集の判断を記録することで説明責任を果たせるので、accountable の名詞形 accountability が適切です。' },
  { stem: 'PRESERVE', answer: 'preservation', explanation: 'long-term に修飾され、of earlier versions が続くので、「保存」を表す名詞 preservation を使います。' },
]

export function seedPartThreeSample(prisma: PrismaClient) {
  return prisma.passage.upsert({
    where: { id: PART_THREE_SAMPLE_ID },
    update: {},
    create: {
      id: PART_THREE_SAMPLE_ID,
      part: 3,
      title: 'What a catalogue can tell us',
      text,
      sourceTitle: '学習用の自作サンプル（公式問題ではありません）',
      questions: {
        create: gaps.map((gap, index) => ({
          order: index + 1,
          prompt: `Gap ${index + 1}`,
          category: 'vocabulary',
          explanation: gap.explanation,
          wordStem: gap.stem,
          acceptedWordsJson: JSON.stringify([gap.answer]),
        })),
      },
    },
  })
}
