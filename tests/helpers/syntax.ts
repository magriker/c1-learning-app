import type { SyntaxAnalysis } from '../../shared/types/syntax'
export const syntaxSentence = 'Although the report that Maya wrote was detailed, the committee requested further evidence.'
export const syntaxAnalysis: SyntaxAnalysis = {
  isCompleteSentence: true,
  overview: '譲歩の副詞節が主節の前にあり、その副詞節の中に関係節が入っています。主節の骨格は SVO です。',
  mainClauses: [{ text: 'the committee requested further evidence', subject: 'the committee', verb: 'requested', object: 'further evidence', complement: '', explanation: '委員会が主語、求めたが動詞、さらなる証拠が目的語です。' }],
  clauses: [
    { text: 'Although the report that Maya wrote was detailed', kind: '譲歩の副詞節', role: '詳しい報告書があるにもかかわらず、という主節との対比を表します。' },
    { text: 'that Maya wrote', kind: '関係節', role: '先行詞 report を修飾し、Mayaが書いた報告書であることを示します。' },
  ],
  modifiers: [{ text: 'that Maya wrote', modifies: 'report', explanation: 'どの報告書かを限定しています。' }],
  points: [{ name: '副詞節の中の関係節', explanation: 'Although節の主語となる名詞句の中に、関係節が埋め込まれています。' }],
  examples: [{ english: 'Although the plan that Leo proposed was ambitious, the team accepted it.', japanese: 'Leoが提案した計画は野心的でしたが、チームは受け入れました。', explanation: '譲歩の副詞節の中に、主語となる名詞を修飾する関係節があります。' }],
  note: '',
}
