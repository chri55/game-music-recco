import { useState } from 'react'
import { useLazyGetGameRecommendationsQuery } from '../store/api'
import GameFilters, { DEFAULT_FILTERS, type GameFilterState } from '../components/GameFilters'
import GameCard from '../components/GameCard'

export default function GameRecommendations() {
  const [filters, setFilters] = useState<GameFilterState>(DEFAULT_FILTERS)
  const [search, { data, isLoading, isError }] = useLazyGetGameRecommendationsQuery()

  const dateError = filters.releasedBefore && !filters.releasedAfter
    ? '"From" date is required when a "To" date is set'
    : null

  function handleSearch() {
    if (dateError) return
    search({
      timeRange: filters.timeRange,
      count: filters.count,
      sources: filters.sources.join(','),
      platforms: filters.platforms.length ? filters.platforms.join(',') : undefined,
      releasedAfter: filters.releasedAfter || undefined,
      releasedBefore: filters.releasedBefore || undefined,
    })
  }

  return (
    <div style={{ display: 'flex', gap: 32, padding: 32, maxWidth: 1200, margin: '0 auto' }}>

      <aside style={{ width: 220, flexShrink: 0 }}>
        <h2 style={{ marginTop: 0, marginBottom: 20 }}>Filters</h2>
        <GameFilters filters={filters} onChange={setFilters} dateError={dateError} />
        <button
          onClick={handleSearch}
          disabled={isLoading || !!dateError}
          style={{ width: '100%', marginTop: 24, padding: '10px 0', cursor: isLoading ? 'wait' : 'pointer' }}
        >
          {isLoading ? 'Finding games…' : 'Find games'}
        </button>
      </aside>

      <main style={{ flex: 1 }}>
        <h1 style={{ marginTop: 0 }}>Game recommendations</h1>

        {!data && !isLoading && !isError && (
          <p style={{ color: '#888' }}>
            Set your filters and click "Find games" to get recommendations based on your Spotify taste profile.
          </p>
        )}

        {isError && (
          <p style={{ color: '#c0392b' }}>Something went wrong. Try again.</p>
        )}

        {data && (
          <>
            <p style={{ color: '#888', marginBottom: 16 }}>
              Matched your taste to <strong>{data.genres.join(', ')}</strong> with tags{' '}
              <strong>{data.tags.join(', ')}</strong>
            </p>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
              gap: 16,
            }}>
              {data.games.map(game => (
                <GameCard key={game.id} game={game} />
              ))}
            </div>
          </>
        )}
      </main>

    </div>
  )
}
