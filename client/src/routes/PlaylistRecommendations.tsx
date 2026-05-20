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
        <div className={styles.urlSection}>
          <label htmlFor="spotify-url" className={styles.urlLabel}>Spotify playlist or album URL</label>
          <input
            id="spotify-url"
            type="url"
            className={styles.urlInput}
            value={url}
            onChange={e => setUrl(e.target.value)}
            placeholder="https://open.spotify.com/playlist/…"
            aria-describedby={urlError ? 'url-error' : undefined}
            aria-invalid={!!urlError}
          />
          {urlError && <span id="url-error" className={styles.urlError} role="alert">{urlError}</span>}
        </div>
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
        <h1 className={layout.pageTitle}>Game recommendations</h1>

        <div aria-live="polite" aria-atomic="true">
          {!data && !isLoading && !isError && (
            <p className={layout.hint}>
              Paste a Spotify playlist or album link above and click "Find games" to get recommendations.
            </p>
          )}
          {isLoading && <p className={layout.hint}>Finding games…</p>}
          {isError && (
            <p className={layout.errorText}>
              {serverError ?? 'Something went wrong. Try again.'}
            </p>
          )}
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
