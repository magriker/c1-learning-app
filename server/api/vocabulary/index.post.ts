import { saveVocabulary } from '../../services/vocabulary'
import { vocabularyHandler } from '../../utils/vocabulary-handler'
export default defineEventHandler(async event => {
  const body: unknown = await readBody(event)
  return vocabularyHandler(async () => {
    const word = await saveVocabulary(body)
    setResponseStatus(event, 201)
    return word
  })
})
