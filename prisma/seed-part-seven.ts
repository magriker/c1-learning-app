import type { PrismaClient } from '../server/generated/prisma/client'

export const PART_SEVEN_SAMPLE_ID = 'sample-orchard-records-part-seven-v1'
const sections = [
  `When a storm damaged the old orchard behind the town library, the council proposed replacing the surviving trees with a lawn. Local residents objected, but their accounts of what grew there were contradictory. Before anyone could argue convincingly for its preservation, someone would have to establish what, exactly, was being preserved. Librarian Maya volunteered to organise the investigation.`,
  '[[1]]',
  `Those numbers made it possible to connect observations made by different volunteers without relying on unreliable descriptions such as "the large tree near the gate". Nevertheless, the first results were disappointing. Several trees that residents confidently named as different varieties produced almost indistinguishable fruit. Maya wondered whether the memories on which the campaign depended were simply mistaken.`,
  '[[2]]',
  `The notebook changed the purpose of the investigation. Instead of compiling a list of varieties, the volunteers began tracing a history of experiments. They photographed each surviving entry and compared its dates with changes visible in the trees. The written evidence was tantalising, but it left a practical question unanswered: how could they test whether the old grafts were still alive?`,
  '[[3]]',
  `This was a slower method than the campaigners had anticipated. They had hoped to present a complete report before the next council meeting, only six weeks away. Now their strongest claims depended on observations that could not be made until another growing season. Some proposed publishing the most likely explanation immediately, fearing that an admission of uncertainty would weaken their case.`,
  '[[4]]',
  `The empty spaces proved unexpectedly persuasive. At the meeting, councillors asked what would be needed to fill them, and the discussion shifted from whether the orchard deserved to survive to how long the investigation would take. The council agreed to postpone the landscaping work for a year, provided that the group explained how other residents could take part.`,
  '[[5]]',
  `That refusal surprised people who had assumed that participation meant receiving a useful task to complete. Gradually, however, the difference became clear. A visitor who noticed that one branch ripened later than its neighbours had made an observation the organisers had never thought to request. Allowing people to formulate questions was producing a richer record than assigning everyone the same checklist.`,
  '[[6]]',
  `When the council reviewed its decision the following autumn, the group still had not identified every variety. It had, however, demonstrated that the orchard contained several generations of practical knowledge, much of it absent from official records. The trees were retained. For Maya, the greater achievement was a public record that showed how conclusions had been reached and left room for them to change.`,
]

const candidates = {
  A: `Maya resisted that suggestion. For the presentation she prepared a large chart which distinguished established facts from plausible interpretations. Where an observation was missing, she deliberately left a blank square rather than filling it with a confident guess. She hoped that making the gaps visible would invite questions instead of bringing the enquiry to a premature end.`,
  B: `An elderly neighbour then brought in a small notebook kept by her grandfather, who had tended the orchard during the 1940s. It recorded branches from several varieties being grafted onto existing trees. What looked like a single tree could therefore contain more than one history, and familiar names might describe the fruit from only one branch.`,
  C: `Another proposal was to sell the fruit through local shops, using the proceeds to pay for pruning. The idea attracted enthusiastic support from traders who hoped to revive the town's autumn market. Organisers began discussing packaging and prices, although nobody could yet say how large a harvest the damaged trees would produce.`,
  D: `The group responded by holding an open afternoon. Visitors were offered the photographs and invited to ask their own questions about particular trees. When a councillor suggested that each person should instead be allocated a branch and a standard form, Maya declined: she wanted residents to decide what was worth noticing, not merely supply measurements somebody else had specified.`,
  E: `Her first step was deliberately modest. With the help of two school pupils, she drew a plan of the orchard and attached a numbered tag to every tree. The tags carried no variety names. Their purpose was to create a shared reference system before the group attempted to decide which of the competing accounts was correct.`,
  F: `The organisers consequently altered their record sheets to include a space for the question behind each observation. Recording that question alongside a measurement meant that later readers could understand why it had been taken. An apparently trivial detail could then be reconsidered when new information emerged, rather than dismissed because it did not answer the original survey.`,
  G: `A retired gardener offered an answer which required patience rather than specialist equipment. The volunteers should mark individual branches and follow their leaves, flowers and fruit through a full year. A photograph taken on one afternoon could suggest a connection, he warned, but only a sequence of observations would reveal whether the branches behaved differently.`,
}
const answers = ['E', 'B', 'G', 'A', 'D', 'F']
const explanations = [
  '前段落でMayaが調査を引き受け、EのHer first stepがその最初の行動を説明します。木に付けた番号が、後段落冒頭のThose numbersの指す内容です。',
  '前段落では木の品種に関する住民の記憶が疑われています。Bの古いノートが接ぎ木という説明を与え、後段落のThe notebookとa history of experimentsにつながります。',
  '直前の「古い接ぎ木が生きているか確かめる方法」という問いに、Gの園芸家が一年を通した観察を提案して答えます。後段落のThis was a slower methodとanother growing seasonもこの提案を受けています。',
  '前段落の推測を今すぐ発表する提案を、AのMaya resisted that suggestionが否定します。空のマスを残した図表が、後段落のThe empty spacesの具体的な指示対象になります。',
  '前段落で市議会が住民の参加方法の説明を求めています。Dが公開イベントとMayaによる定型作業の割り当ての拒否を述べ、後段落のThat refusalと「参加」の意味の再検討につながります。',
  '前段落で決められたチェックリストより住民自身の問いが豊かな記録を生むと分かります。Fのconsequentlyが結果としての記録用紙の変更を示し、最後の段落の結論に至る過程を残す記録につながります。',
]

export function seedPartSevenSample(prisma: PrismaClient) {
  return prisma.passage.upsert({
    where: { id: PART_SEVEN_SAMPLE_ID }, update: {},
    create: {
      id: PART_SEVEN_SAMPLE_ID, part: 7, title: 'Leaving room for questions', text: sections.join('\n\n'),
      sourceTitle: '学習用の自作サンプル（公式問題ではありません）',
      questions: { create: answers.map((answer, index) => ({
        order: index + 1, prompt: `Gap ${index + 1}`, category: 'text_structure', explanation: explanations[index]!,
        evidence: `${sections[index * 2]}\n\n${candidates[answer as keyof typeof candidates]}\n\n${sections[index * 2 + 2]}`,
        options: { create: Object.entries(candidates).map(([label, text], order) => ({ label, text, order: order + 1, isCorrect: label === answer })) },
      })) },
    },
  })
}
