import { getPassageTranslations } from '../../../services/translations'
import { translationHandler } from '../../../utils/translation-handler'
export default defineEventHandler(event => translationHandler(() => getPassageTranslations(getRouterParam(event, 'id') || '')))
