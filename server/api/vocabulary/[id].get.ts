import { getVocabularyDetail, VocabularyError } from '../../services/vocabulary'
import { vocabularyHandler } from '../../utils/vocabulary-handler'
export default defineEventHandler(event => vocabularyHandler(async () => {
  const word = await getVocabularyDetail(getRouterParam(event, 'id') || '')
  if (!word) throw new VocabularyError(404, '保存した単語が見つかりません。')
  return word
}))
