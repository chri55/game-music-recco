import { useState } from 'react'
import { useLazyGetGameRecommendationsQuery } from '../store/api'
import GameFilters, { DEFAULT_FILTERS, type GameFilterState } from '../components/GameFilters'
import GameCard from '../components/GameCard'
import { buildMatchColors, buildMatchOrder } from '../utils/tagColors'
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
        <button
          className={layout.searchButton}
          onClick={handleSearch}
          disabled={isLoading || !!dateError}
        >
          {isLoading ? 'Finding games…' : 'Find games'}
        </button>
        <GameFilters filters={filters} onChange={setFilters} dateError={dateError} />
      </aside>

      <main className={layout.main}>
        <h1 className={layout.pageTitle}>Game recommendations</h1>

        <div aria-live="polite" aria-atomic="true">
          {!data && !isLoading && !isError && (
            <p className={layout.hint}>
              Set your filters and click "Find games" to get recommendations based on your Spotify taste profile.
            </p>
          )}
          {isLoading && <p className={layout.hint}>Finding games…</p>}
          {isError && <p className={layout.errorText}>Something went wrong. Try again.</p>}
        </div>

        {data && (() => {
          const matchColors = buildMatchColors(data.themes, data.keywords)
          const matchOrder = buildMatchOrder(data.themes, data.keywords)
          return (
            <>
              {data.tracks.filter(t => t.image).length > 0 && (
                <div className={layout.trackStrip}>
                  <span className={layout.trackStripLabel}>
                    Based on {data.profile.trackCount} track{data.profile.trackCount !== 1 ? 's' : ''}
                  </span>
                  <div className={layout.trackImages}>
                    {data.tracks.filter(t => t.image).map(t => (
                      <img
                        key={t.id}
                        src={t.image!}
                        alt=""
                        title={`${t.name} – ${t.artist}`}
                        className={layout.trackThumb}
                      />
                    ))}
                  </div>
                </div>
              )}
              <div className={layout.matchSummary}>
                <span className={layout.matchLabel}>Matched:</span>
                {[...data.themes, ...data.keywords].map(name => (
                  <span key={name} className={layout.matchPill} style={{ backgroundColor: matchColors[name.toLowerCase()] }}>
                    {name}
                  </span>
                ))}
              </div>
              <div className={layout.grid}>
                {data.games.map(game => (
                  <GameCard key={game.id} game={game} matchColors={matchColors} matchOrder={matchOrder} />
                ))}
              </div>
            </>
          )
        })()}
      </main>

    </div>
  )
}
