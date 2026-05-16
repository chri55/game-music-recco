import { useState } from 'react'
import { useLazyGetGameRecommendationsQuery } from '../store/api'
import GameFilters, { DEFAULT_FILTERS, type GameFilterState } from '../components/GameFilters'
import GameCard from '../components/GameCard'
import layout from './recommendationLayout.module.css'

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
    <div className={layout.page}>

      <aside className={layout.sidebar}>
        <h2 className={layout.sidebarHeading}>Filters</h2>
        <GameFilters filters={filters} onChange={setFilters} dateError={dateError} />
        <button
          className={layout.searchButton}
          onClick={handleSearch}
          disabled={isLoading || !!dateError}
        >
          {isLoading ? 'Finding games…' : 'Find games'}
        </button>
      </aside>

      <main className={layout.main}>
        <h1 className={layout.pageTitle}>Game recommendations</h1>

        {!data && !isLoading && !isError && (
          <p className={layout.hint}>
            Set your filters and click "Find games" to get recommendations based on your Spotify taste profile.
          </p>
        )}

        {isError && <p className={layout.errorText}>Something went wrong. Try again.</p>}

        {data && (
          <>
            <p className={layout.matchSummary}>
              Matched your taste to <strong>{data.genres.join(', ')}</strong> with tags{' '}
              <strong>{data.tags.join(', ')}</strong>
            </p>
            <div className={layout.grid}>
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
