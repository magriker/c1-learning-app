import { getPassageTranslations } from '../../../services/translations'
import { translationHandler } from '../../../utils/translation-handler'
export default defineEventHandler(event => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return translationHandler(() => getPassageTranslations(getRouterParam(event, 'id') || ''))
})
