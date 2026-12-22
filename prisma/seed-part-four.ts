import type { PrismaClient } from '../server/generated/prisma/client'

export const PART_FOUR_SAMPLE_ID = 'sample-transformations-part-four-v1'

const questions = [
  {
    prompt: 'I regret not taking your advice.',
    keyWord: 'WISH',
    targetSentence: 'I [[1]] your advice.',
    answers: ['wish I had taken', 'wish that I had taken', "wish I'd taken", "wish that I'd taken"],
    explanation: '過去に助言を聞かなかったことへの後悔です。wish の後ろを過去完了（had taken）にすると、実際とは異なる過去を望む気持ちを表せます。that は省略でき、I had は I’d に短縮できます。',
  },
  {
    prompt: 'We only realised the extent of the damage when the lights came on.',
    keyWord: 'NOT',
    targetSentence: 'It was [[1]] came on that we realised the extent of the damage.',
    answers: ['not until the lights', 'not till the lights'],
    explanation: 'only when が示す時点を It was not until … that … で強調します。「明かりがついて初めて」被害の程度に気づいた、という意味です。until の代わりに till も使えます。',
  },
  {
    prompt: 'The heavy snow meant that we could not leave the village.',
    keyWord: 'PREVENTED',
    targetSentence: 'The heavy snow [[1]] the village.',
    answers: ['prevented us from leaving', 'prevented us leaving'],
    explanation: 'prevent + 人 + from + 動詞の -ing 形で「人が〜するのを妨げる」を表します。元の文の主語 we は prevented の目的語になるので us に変わります。イギリス英語では from を省略する形も使えます。',
  },
  {
    prompt: 'The lecture was so complex that few people could follow it.',
    keyWord: 'SUCH',
    targetSentence: 'It was [[1]] few people could follow it.',
    answers: ['such a complex lecture that'],
    explanation: 'so + 形容詞 + that の代わりに such + 名詞句 + that を使います。lecture は単数の可算名詞なので、語順は such a complex lecture です。',
  },
  {
    prompt: 'You must not disclose these records under any circumstances.',
    keyWord: 'ACCOUNT',
    targetSentence: 'On [[1]] these records.',
    answers: ['no account must you disclose', 'no account are you to disclose'],
    explanation: 'On no account は「いかなる理由でも〜してはならない」という意味です。文頭に置くと主語と助動詞が倒置します。must you disclose に加え、禁止を表す are you to disclose も使えます。',
  },
  {
    prompt: 'I doubt that the committee will approve the proposal.',
    keyWord: 'LIKELY',
    targetSentence: 'The committee [[1]] the proposal.',
    answers: ['is not likely to approve', "isn't likely to approve", 'is hardly likely to approve'],
    explanation: 'I doubt that … が表す見込みの低さを、be not likely to + 動詞で表せます。hardly も「ほとんど〜ない」という意味で、同じ位置に使えます。',
  },
]

export function seedPartFourSample(prisma: PrismaClient) {
  return prisma.passage.upsert({
    where: { id: PART_FOUR_SAMPLE_ID },
    update: {},
    create: {
      id: PART_FOUR_SAMPLE_ID,
      part: 4,
      title: 'Key Word Transformations — Sample 1',
      text: '',
      sourceTitle: '学習用の自作サンプル（公式問題ではありません）',
      questions: {
        create: questions.map(({ answers, ...question }, index) => ({
          ...question,
          order: index + 1,
          category: 'paraphrasing',
          acceptedWordsJson: JSON.stringify(answers),
        })),
      },
    },
  })
}
