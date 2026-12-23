export const paragraphLabels = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const

export function hasSixParagraphGaps(text: string) {
  const gaps = text.split(/\n\s*\n/).filter(paragraph => /^\[\[\d+\]\]$/.test(paragraph))
  return gaps.length === 6 && gaps.every((gap, index) => gap === `[[${index + 1}]]`)
    && (text.match(/\[\[/g)?.length ?? 0) === 6
}
