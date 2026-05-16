import type { GameResult } from '@game-music-rec/shared'
import styles from './GameCard.module.css'

interface Props {
  game: GameResult
}

export default function GameCard({ game }: Props) {
  const year = game.released ? game.released.slice(0, 4) : 'TBA'

  return (
    <div className={styles.card}>
      {game.image && (
        <img src={game.image} alt={game.name} className={styles.image} />
      )}
      <div className={styles.body}>
        <div className={styles.title}>{game.name}</div>
        <div className={styles.meta}>{year} · ★ {game.rating.toFixed(1)}</div>
        <div className={styles.tags}>
          {game.genres.map(g => (
            <span key={g} className={`${styles.tag} ${styles.tagGenre}`}>{g}</span>
          ))}
          {game.tags.slice(0, 3).map(t => (
            <span key={t} className={`${styles.tag} ${styles.tagKeyword}`}>{t}</span>
          ))}
        </div>
      </div>
    </div>
  )
}
