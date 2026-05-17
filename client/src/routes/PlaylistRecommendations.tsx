import { useState } from 'react'
import { useLazyGetGameRecommendationsQuery } from '../store/api'
import GameFilters, { DEFAULT_FILTERS, type GameFilterState } from '../components/GameFilters'
import GameCard from '../components/GameCard'
import { parseSpotifyUrl } from '../utils/spotify'
import { buildMatchColors, buildMatchOrder } from '../utils/tagColors'
import layout from './recommendationLayout.module.css'
import styles from './PlaylistRecommendations.module.css'

export default function PlaylistRecommendations() {
  const [url, setUrl] = useState('')
  const [filters, setFilters] = useState<GameFilterState>(DEFAULT_FILTERS)
  const [search, { data, isLoading, isError, error }] = useLazyGetGameRecommendationsQuery()

  const parsed = parseSpotifyUrl(url)
  const urlError = url && !parsed ? 'Enter a valid Spotify playlist or album URL' : null
  const dateError = filters.releasedBefore && !filters.releasedAfter
    ? '"From" date is required when a "To" date is set'
    : null
  const canSearch = url && !urlError && !dateError

  function handleSearch() {
    if (!canSearch || !parsed) return
    search({
      spotifyType: parsed.type,
      spotifyId: parsed.id,
      count: filters.count,
      sources: filters.sources.join(','),
      platforms: filters.platforms.length ? filters.platforms.join(',') : undefined,
      releasedAfter: filters.releasedAfter || undefined,
      releasedBefore: filters.releasedBefore || undefined,
    })
  }

  const serverError = isError && (error as any)?.data?.error

  return (
    <div className={layout.page}>

      <aside className={layout.sidebar}>
        <h2 className={layout.sidebarHeading}>Filters</h2>
        <button
          className={layout.searchButton}
          onClick={handleSearch}
          disabled={isLoading || !canSearch}
        >
          {isLoading ? 'Finding games…' : 'Find games'}
        </button>
        <GameFilters filters={filters} onChange={setFilters} dateError={dateError} hideTimeRange />
      </aside>

      <main className={layout.main}>
        <h1 className={layout.pageTitle}>Playlist / album recommendations</h1>

        <div className={styles.urlSection}>
          <label className={styles.urlLabel}>Spotify playlist or album URL</label>
          <input
            type="url"
            className={styles.urlInput}
            value={url}
            onChange={e => setUrl(e.target.value)}
            placeholder="https://open.spotify.com/playlist/…"
          />
          {urlError && <span className={styles.urlError}>{urlError}</span>}
        </div>

        {!data && !isLoading && !isError && (
          <p className={layout.hint}>
            Paste a Spotify playlist or album link above and click "Find games" to get recommendations.
          </p>
        )}

        {isError && (
          <p className={layout.errorText}>
            {serverError ?? 'Something went wrong. Try again.'}
          </p>
        )}

        {data && (() => {
          const matchColors = buildMatchColors(data.themes, data.keywords)
          const matchOrder = buildMatchOrder(data.themes, data.keywords)
          return (
            <>
              <div className={layout.matchSummary}>
                <span className={layout.matchLabel}>
                  {data.profile.trackCount} track{data.profile.trackCount !== 1 ? 's' : ''} · Matched:
                </span>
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
