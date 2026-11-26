import { generatePassageTranslations } from '../../../services/translations'
import { translationHandler } from '../../../utils/translation-handler'
export default defineEventHandler(event => translationHandler(() => generatePassageTranslations(getRouterParam(event, 'id') || '')))
