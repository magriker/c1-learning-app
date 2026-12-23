// These are practice guidelines, not input restrictions or official exam limits.
export const articleWordGuide = { min: 600, max: 850 }

export function countArticleWords(text: string) {
  return text.trim() ? text.trim().split(/\s+/).length : 0
}

export function articleLengthNotice(text: string) {
  const count = countArticleWords(text)
  if (!count) return ''
  if (count < articleWordGuide.min) return '目安より短い本文です。6問分の根拠が十分に含まれるか確認してください。本文を追加せず、そのまま設問を生成します。'
  if (count > articleWordGuide.max) return '目安より長い本文です。演習に時間がかかる可能性があります。要約・切り取りをせず、全文から設問を生成します。'
  return ''
}

export function articleParagraphs(text: string) {
  return text.split(/\r?\n[\t ]*\r?\n/).filter(paragraph => paragraph.trim())
}
