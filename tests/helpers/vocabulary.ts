import type { VocabularyExplanation, VocabularyGeneral } from '../../shared/types/vocabulary'
export const vocabularyGeneral: VocabularyGeneral = {
  senses: [{
    partOfSpeech: '名詞', meaning: '説明・記述', usage: '出来事の経緯を説明するときに使います。',
    examples: [{ english: 'She gave a detailed account of the event.', japanese: '彼女はその出来事を詳しく説明した。' }],
    collocations: [{ expression: 'a detailed account', meaning: '詳しい説明', example: { english: 'He wrote a detailed account.', japanese: '彼は詳しい説明を書いた。' } }],
    synonyms: [{ word: 'description', meaning: '描写', difference: 'account は経緯、description は様子や特徴に焦点を当てます。', example: { english: 'Her description was clear.', japanese: '彼女の描写は明確だった。' } }],
  }],
}
export const vocabularyExplanation: VocabularyExplanation = {
  expression: 'take … into account', kind: 'idiom', meaning: '〜を考慮に入れる',
  translation: '地域の状況を考慮に入れなければならない。', explanation: 'account 単独ではなく、take … into account という表現の一部です。', note: '',
}
