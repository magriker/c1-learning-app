import { listSyntaxEntries } from '../../services/syntax'
import { syntaxHandler } from '../../utils/syntax-handler'
export default defineEventHandler(() => syntaxHandler(() => listSyntaxEntries()))
