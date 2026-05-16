import type { GameResult } from '@game-music-rec/shared'

interface Props {
  game: GameResult
}

export default function GameCard({ game }: Props) {
  const year = game.released ? game.released.slice(0, 4) : 'TBA'

  return (
    <div style={{ border: '1px solid #ccc', borderRadius: 8, overflow: 'hidden' }}>
      {game.image && (
        <img
          src={game.image}
          alt={game.name}
          style={{ width: '100%', height: 140, objectFit: 'cover', display: 'block' }}
        />
      )}
      <div style={{ padding: '10px 12px' }}>
        <div style={{ fontWeight: 600, marginBottom: 4 }}>{game.name}</div>
        <div style={{ fontSize: 13, color: '#888', marginBottom: 8 }}>
          {year} · ★ {game.rating.toFixed(1)}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {game.genres.map(g => (
            <span key={g} style={{ fontSize: 11, padding: '2px 6px', background: '#333', borderRadius: 4 }}>
              {g}
            </span>
          ))}
          {game.tags.slice(0, 3).map(t => (
            <span key={t} style={{ fontSize: 11, padding: '2px 6px', background: '#444', color: '#fff', borderRadius: 4 }}>
              {t}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
