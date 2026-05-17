import type { GameResult } from '@game-music-rec/shared'
import styles from './GameCard.module.css'

interface Props {
  game: GameResult
  matchColors?: Record<string, string>  // lowercase keys → color
  matchOrder?: string[]                 // ordered lowercase names, index = rank
}

function sortByMatch(tags: string[], matchOrder: string[]): string[] {
  return [...tags].sort((a, b) => {
    const ra = matchOrder.indexOf(a.toLowerCase())
    const rb = matchOrder.indexOf(b.toLowerCase())
    if (ra !== -1 && rb !== -1) return ra - rb
    if (ra !== -1) return -1
    if (rb !== -1) return 1
    return 0
  })
}

export default function GameCard({ game, matchColors = {}, matchOrder = [] }: Props) {
  const year = game.released ? game.released.slice(0, 4) : 'TBA'

  const sortedThemes = sortByMatch(game.themeTags, matchOrder).slice(0, 5)
  const sortedKeywords = sortByMatch(game.keywordTags, matchOrder).slice(0, 5)

  return (
    <div className={styles.card}>
      {game.image && (
        <img src={game.image} alt={game.name} className={styles.image} />
      )}
      <div className={styles.body}>
        <div className={styles.title}>{game.name}</div>
        <div className={styles.meta}>{year} · ★ {game.rating.toFixed(1)}</div>
        <div className={styles.tags}>
          {sortedThemes.map(t => {
            const color = matchColors[t.toLowerCase()]
            return (
              <span
                key={t}
                className={`${styles.tag} ${styles.tagTheme}`}
                style={color ? { backgroundColor: color } : undefined}
              >
                {t}
              </span>
            )
          })}
          {sortedKeywords.map(t => {
            const color = matchColors[t.toLowerCase()]
            return (
              <span
                key={t}
                className={`${styles.tag} ${styles.tagKeyword}`}
                style={color ? { borderColor: color, color } : undefined}
              >
                {t}
              </span>
            )
          })}
        </div>
      </div>
    </div>
  )
}
