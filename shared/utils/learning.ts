export const categoryLabels: Record<string, string> = {
  inference: '推論（Inference）',
  main_idea: '主旨（Main Idea）',
  author_attitude: '筆者の態度（Author’s Attitude）',
  vocabulary: '語彙（Vocabulary）',
  paraphrasing: '言い換え（Paraphrasing）',
  text_structure: '文章構成（Text Structure）',
}

export function formatAccuracy(accuracy: number | null) {
  return accuracy === null ? '—' : `${accuracy}%`
}

export function formatAnsweredAt(answeredAt: string) {
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(new Date(answeredAt))
}
