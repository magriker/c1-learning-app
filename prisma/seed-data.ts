import type { PrismaClient } from '../server/generated/prisma/client'

export const SAMPLE_PASSAGE_ID = 'sample-library-of-things-v1'

const questions: {
  prompt: string
  category: string
  options: [string, string, string, string]
  correctLabel: 'A' | 'B' | 'C' | 'D'
  explanation: string
  evidence: string
}[] = [
  {
    prompt: 'What does the writer suggest about the council’s original expectations?',
    category: 'inference',
    options: [
      'It expected residents to reject the idea of borrowing equipment.',
      'It underestimated the work involved in running the service.',
      'It intended to replace conventional libraries with tool libraries.',
      'It believed that the service would immediately become profitable.',
    ],
    correctLabel: 'B',
    explanation: '貸出の手間は小さいという当初の想定に対し、筆者は目立たない運営業務が多いと指摘しています。',
    evidence: 'The proposal treated lending as the easy part, as though objects could circulate with scarcely more attention than books.',
  },
  {
    prompt: 'What is the writer’s main point about the library of things?',
    category: 'main_idea',
    options: [
      'Its success should be measured primarily by the number of objects it owns.',
      'It provides a practical way to eliminate all private ownership.',
      'Its environmental benefits make questions about staffing irrelevant.',
      'Its value depends on reliable support and relationships as well as access to objects.',
    ],
    correctLabel: 'D',
    explanation: '本文全体で、物品の保有や貸出件数だけでなく、運営の信頼性や利用者同士の関係が重要だと述べています。',
    evidence: 'The most valuable thing the library lends may be confidence that help will still be there next week.',
  },
  {
    prompt: 'How does the writer regard the decision to limit the range of equipment?',
    category: 'author_attitude',
    options: [
      'As a sensible acknowledgement of the service’s practical limits.',
      'As an unfortunate surrender to pressure from local businesses.',
      'As evidence that volunteers are unwilling to learn new skills.',
      'As a temporary measure that should be reversed as soon as possible.',
    ],
    correctLabel: 'A',
    explanation: '対象品目を絞った判断を「想像力の欠如」ではなく「約束を現実的にする」判断として肯定しています。',
    evidence: 'This was not a failure of imagination. It was a decision to make a promise the service could actually keep.',
  },
  {
    prompt: 'In paragraph 3, what does “a false economy” mean?',
    category: 'vocabulary',
    options: [
      'A financial forecast based on unusually pessimistic assumptions.',
      'An arrangement that distributes the available money unfairly.',
      'A saving that leads to greater costs or difficulties later.',
      'A purchase whose environmental impact cannot be calculated.',
    ],
    correctLabel: 'C',
    explanation: '整備担当の有給職を削ると、点検の先送りや故障につながります。目先の節約が後でより大きな負担を生むという意味です。',
    evidence: 'Saving the salary would have been a false economy: neglected checks would eventually cost more in repairs and lost trust.',
  },
  {
    prompt: 'Which statement best expresses the point made by the coordinator in paragraph 5?',
    category: 'paraphrasing',
    options: [
      'Residents should be required to borrow an item before attending a workshop.',
      'A successful service may help residents solve a problem without borrowing anything.',
      'Workshops are valuable mainly because they increase the number of loans.',
      'Repair advice should only be offered when replacement equipment is unavailable.',
    ],
    correctLabel: 'B',
    explanation: '自分の持ち物を修理できれば借りる必要がなくなり、貸出件数が増えなくてもサービスの目的は達成されるという発言です。',
    evidence: 'If someone learns to mend the lamp they already own and leaves empty-handed, we have done our job.',
  },
  {
    prompt: 'Why does the writer include the example of the carpet cleaner in paragraph 4?',
    category: 'text_structure',
    options: [
      'To argue that expensive equipment should be reserved for experienced users.',
      'To show why a booking system can remove the need for staff.',
      'To demonstrate that most residents prefer owning equipment to sharing it.',
      'To illustrate how informal help can be an important outcome of a loan.',
    ],
    correctLabel: 'D',
    explanation: '機械の使い方を教え合う具体例によって、貸出件数には表れない利用者同士の支え合いを示しています。',
    evidence: 'What looked in the spreadsheet like a single loan had also created a small exchange of knowledge.',
  },
]

const text = `When our council announced a library of things, the publicity was irresistible: why buy a drill you might use twice a year when you could borrow one? A disused room beside the conventional library would become a store of useful equipment, from sewing machines to garden tools. The proposal treated lending as the easy part, as though objects could circulate with scarcely more attention than books. A year into the project, I have come to admire the idea more, but the original presentation less. It concealed the patient, largely invisible labour that makes sharing possible.

The first challenge was deciding what not to lend. An early wish list included everything from ladders to industrial saws. Yet every addition brought obligations: someone had to inspect it, explain its use and judge whether it had been returned in a safe condition. The coordinator, Leila, reduced the list to equipment the team could maintain competently. Some supporters complained that the project had lost its ambition. This was not a failure of imagination. It was a decision to make a promise the service could actually keep. A modest collection that works is more useful than an impressive catalogue of unavailable items.

Volunteers remained essential, but enthusiasm could not substitute for a maintenance schedule. When a volunteer with specialist knowledge moved away, several machines sat idle because nobody felt able to check them. The council eventually funded a part-time technician. Saving the salary would have been a false economy: neglected checks would eventually cost more in repairs and lost trust. The technician also trained volunteers, so expertise became less dependent on one person. The lesson was not that voluntary effort had failed, but that it needed a dependable framework. Goodwill is a resource to support, rather than a budget line that can be stretched indefinitely.

The project also produced benefits that its original targets barely captured. One afternoon I watched a resident return a carpet cleaner. He stayed to show the next borrower how to fit an awkward attachment, admitting that he had struggled with it himself. What looked in the spreadsheet like a single loan had also created a small exchange of knowledge. Such encounters were not inevitable; staff made space for them, and nobody was obliged to take part. But they gradually changed the atmosphere from that of a collection point to somewhere people could ask an inexperienced question without embarrassment. For residents who were hesitant to try an unfamiliar task, that distinction mattered.

Measuring this value proved difficult. Loan totals were convenient, and councillors understandably wanted evidence that public money was being used. Yet an exclusive focus on those totals could reward the wrong things. A cheap, unreliable appliance might generate several repeat visits, while a well-run repair workshop might reduce demand for loans altogether. As Leila put it, “If someone learns to mend the lamp they already own and leaves empty-handed, we have done our job.” The team began recording brief, voluntary accounts of what people had managed to do. These stories did not replace the figures, but helped explain what the figures could not.

None of this makes a library of things a universal solution. Some people need equipment too frequently for borrowing to be practical; others cannot reach the building during its opening hours. Nor does a successful local project excuse manufacturers from making products easier to repair. Nevertheless, the library offers a useful correction to the assumption that access is simply a matter of putting objects on shelves. Access has to be sustained through care, clear expectations and people willing to share what they know. The most valuable thing the library lends may be confidence that help will still be there next week.`

export async function seedSample(prisma: PrismaClient) {
  return prisma.passage.upsert({
    where: { id: SAMPLE_PASSAGE_ID },
    // Re-running the seed must preserve existing content and learning records.
    update: {},
    create: {
      id: SAMPLE_PASSAGE_ID,
      title: 'More than a loan: a library of things',
      text,
      sourceType: 'custom',
      sourceTitle: '学習用の自作サンプル（公式問題ではありません）',
      questions: {
        create: questions.map((question, index) => ({
          id: `${SAMPLE_PASSAGE_ID}-q${index + 1}`,
          order: index + 1,
          prompt: question.prompt,
          category: question.category,
          difficulty: 'medium',
          explanation: question.explanation,
          evidence: question.evidence,
          options: {
            create: question.options.map((option, optionIndex) => {
              const label = ['A', 'B', 'C', 'D'][optionIndex]!
              return {
                label,
                text: option,
                order: optionIndex + 1,
                isCorrect: label === question.correctLabel,
              }
            }),
          },
        })),
      },
    },
  })
}
