// Distinct palette for highlighting matched themes/keywords on game cards.
// Each selected theme/keyword gets the next color in the list; the same color
// appears on both the summary pill and the matching tag on each card.
export const TAG_COLORS = [
  '#c0392b', // crimson
  '#27ae60', // emerald
  '#8e44ad', // purple
  '#d35400', // pumpkin
  '#16a085', // teal
  '#2980b9', // cobalt
]

// Keys are lowercase so matching is case-insensitive.
export function buildMatchColors(themes: string[], keywords: string[]): Record<string, string> {
  const map: Record<string, string> = {}
  ;[...themes, ...keywords].forEach((name, i) => {
    map[name.toLowerCase()] = TAG_COLORS[i % TAG_COLORS.length]
  })
  return map
}

// Ordered lowercase names; index = rank (0 = best match).
export function buildMatchOrder(themes: string[], keywords: string[]): string[] {
  return [...themes, ...keywords].map(n => n.toLowerCase())
}
