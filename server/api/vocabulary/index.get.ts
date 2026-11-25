import { listVocabulary } from '../../services/vocabulary'
import { vocabularyHandler } from '../../utils/vocabulary-handler'
export default defineEventHandler(() => vocabularyHandler(() => listVocabulary()))
