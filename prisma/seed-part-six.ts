import type { PrismaClient } from '../server/generated/prisma/client'

export const PART_SIX_SAMPLE_ID = 'sample-museum-admission-part-six-v1'

const texts = [
  `A museum financed by the public ought to be accessible to the people who finance it. Admission charges undoubtedly discourage some residents, but removing them is only the beginning: people who have never felt welcome will also need reasons to return. Sharing rooms with local groups, even when this reduces exhibition space, makes a museum more accountable to its neighbours. Far from distracting it from its purpose, such activity gives the collection a place in contemporary life. The financial question deserves equal attention. Museums need a dependable public grant, not a hopeful appeal for voluntary gifts whenever a roof needs repairing. A persuasive website can introduce the collection to new audiences, yet its principal achievement should be to encourage a visit. Seeing an object in the company of other visitors provides an encounter that a screen, however sophisticated, cannot reproduce. Free entry should open the door to that encounter, not become an excuse for offering it less often.`,
  `I remain unconvinced that the price of a ticket explains why certain groups seldom enter museums. Removing the charge while leaving the institution's habits intact is unlikely to change its audience substantially. Staff should first examine whose experiences are represented and whether the opening hours suit people who work irregular shifts. A limited charge could fund precisely this work, and I would rather see it retained than replaced by donations whose value fluctuates with public attention. A museum cannot employ an education officer on the strength of a successful appeal one year and a disappointing one the next. Digital access, on the other hand, deserves to be treated as an end in itself. Someone who explores an online exhibition from home has participated meaningfully, whether or not a physical visit follows. Judging that engagement by the number of tickets it eventually sells reduces a valuable service to a marketing exercise.`,
  `Free admission is worthwhile, provided that we resist presenting it as a complete policy for inclusion. A collection can cost nothing to enter and still seem remote to residents whose lives are absent from its displays. Carefully designed programmes, developed with those residents, would do more than a celebratory announcement about ticket prices. I am less pessimistic than many colleagues about replacing ticket income. Modest, regular gifts from a broad membership could provide a dependable operating budget; the important distinction is between an established monthly contribution and an occasional emergency appeal. That approach would give supporters a continuing stake in the institution. Online material also has a place, particularly for people preparing a visit, but should complement the experience of being there. A photograph conveys the appearance of an object while concealing much of its scale and material presence. Preserving opportunities for that direct encounter should remain our priority.`,
  `For households balancing every small expense, an admission fee is the decisive obstacle. Abolishing it would, by itself, bring in the people museums currently struggle to attract; elaborate audience-development programmes are an unnecessary condition to attach to a straightforward reform. The lost income should be replaced by guaranteed public funding. Whatever their enthusiasm, donors cannot be expected to supply the predictable resources on which a permanent collection depends. My reservation concerns the fashionable demand that museums become general-purpose meeting places. Allocating collection rooms to community activities weakens their core responsibility to display and interpret objects, especially when the objects are consequently put into storage. There is a more promising way of extending access. A well-designed digital collection can be the principal way people engage with a museum, rather than merely a preview of its galleries. We should value the remote visitor without insisting that every online encounter culminate in a journey to the building.`,
]

const questions = [
  {
    prompt: "Which writer shares writer A's view on the priority museums should give to physical visits over online access?",
    correct: 'C', category: 'author_attitude',
    explanation: 'Aはウェブサイトを来館につなげるものと考え、実物との出会いを重視しています。Cもオンライン資料は実際の体験を補うもので、直接の体験を優先すべきだと述べています。BとDはオンラインでの鑑賞自体に独立した価値を認めています。',
    evidence: 'A: its principal achievement should be to encourage a visit.\nC: Preserving opportunities for that direct encounter should remain our priority.',
  },
  {
    prompt: 'Which writer takes a different view from writer B about whether removing admission charges is sufficient to attract people who rarely visit museums?',
    correct: 'D', category: 'author_attitude',
    explanation: 'Bは料金をなくしても施設の慣行を変えなければ来館者層は大きく変わらないと述べています。一方Dは無料化だけで新しい来館者を呼び込めると主張しています。Aも無料化は出発点にすぎないとし、Cも地域の人と作るプログラムが必要だと考えています。',
    evidence: "B: Removing the charge while leaving the institution's habits intact is unlikely to change its audience substantially.\nD: Abolishing it would, by itself, bring in the people museums currently struggle to attract",
  },
  {
    prompt: 'Which writer expresses a different view from the others on whether voluntary donations can provide a dependable replacement for admission income?',
    correct: 'C', category: 'inference',
    explanation: 'Cだけが、幅広い会員からの少額の定期寄付なら安定した運営資金になると肯定しています。AとDは安定した公的資金を求め、Bは寄付額の変動を理由に入場料を残す方がよいとしています。Cが単発の緊急募金と定期的な寄付を区別している点が判断の鍵です。',
    evidence: 'A: Museums need a dependable public grant, not a hopeful appeal for voluntary gifts\nB: donations whose value fluctuates with public attention\nC: Modest, regular gifts from a broad membership could provide a dependable operating budget\nD: donors cannot be expected to supply the predictable resources',
  },
  {
    prompt: "Which writer disagrees with writer D about whether allocating collection rooms to community activities compromises a museum's central purpose?",
    correct: 'A', category: 'paraphrasing',
    explanation: 'Dは地域活動に展示室を使うと、収蔵品を展示・解釈する中心的な役割が弱まると考えています。Aは展示スペースが減っても地域のグループと部屋を共有することに賛成し、むしろ収蔵品を現代の暮らしにつなげると述べています。両者は同じ部屋の使い方について反対の立場です。',
    evidence: 'A: Far from distracting it from its purpose, such activity gives the collection a place in contemporary life.\nD: Allocating collection rooms to community activities weakens their core responsibility',
  },
]

export function seedPartSixSample(prisma: PrismaClient) {
  return prisma.passage.upsert({
    where: { id: PART_SIX_SAMPLE_ID }, update: {},
    create: {
      id: PART_SIX_SAMPLE_ID, part: 6, title: 'Opening the museum door', text: texts.join('\n\n'),
      sourceTitle: '学習用の自作サンプル（公式問題ではありません）',
      questions: { create: questions.map(({ correct, ...question }, index) => ({
        ...question, order: index + 1,
        options: { create: ['A', 'B', 'C', 'D'].map((label, order) => ({ label, order: order + 1, text: `Writer ${label}`, isCorrect: label === correct })) },
      })) },
    },
  })
}
