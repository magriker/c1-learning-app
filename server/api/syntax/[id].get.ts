import { getSyntaxDetail, SyntaxError } from '../../services/syntax'
import { syntaxHandler } from '../../utils/syntax-handler'
export default defineEventHandler(event => syntaxHandler(async () => {
  const detail = await getSyntaxDetail(getRouterParam(event, 'id') || '')
  if (!detail) throw new SyntaxError(404, '保存した構文解説が見つかりません。', 'NOT_FOUND')
  return detail
}))
