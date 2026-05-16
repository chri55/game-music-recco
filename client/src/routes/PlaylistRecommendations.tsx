import { useState } from 'react'
import { useLazyGetGameRecommendationsQuery } from '../store/api'
import GameFilters, { DEFAULT_FILTERS, type GameFilterState } from '../components/GameFilters'
import GameCard from '../components/GameCard'
import layout from './recommendationLayout.module.css'
import styles from './PlaylistRecommendations.module.css'

function isValidSpotifyUrl(url: string): boolean {
  return (
    /open\.spotify\.com\/(playlist|album)\/[A-Za-z0-9]+/.test(url) ||
    /^spotify:(playlist|album):[A-Za-z0-9]+$/.test(url)
  )
}

export default function PlaylistRecommendations() {
  const [url, setUrl] = useState('')
  const [filters, setFilters] = useState<GameFilterState>(DEFAULT_FILTERS)
  const [search, { data, isLoading, isError, error }] = useLazyGetGameRecommendationsQuery()

  const urlError = url && !isValidSpotifyUrl(url) ? 'Enter a valid Spotify playlist or album URL' : null
  const dateError = filters.releasedBefore && !filters.releasedAfter
    ? '"From" date is required when a "To" date is set'
    : null
  const canSearch = url && !urlError && !dateError

  function handleSearch() {
    if (!canSearch) return
    search({
      playlistUrl: url,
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
        <GameFilters filters={filters} onChange={setFilters} dateError={dateError} hideTimeRange />
        <button
          className={layout.searchButton}
          onClick={handleSearch}
          disabled={isLoading || !canSearch}
        >
          {isLoading ? 'Finding games…' : 'Find games'}
        </button>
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

        {data && (
          <>
            <p className={layout.matchSummary}>
              Matched{' '}
              <strong>{data.profile.trackCount} track{data.profile.trackCount !== 1 ? 's' : ''}</strong>{' '}
              to <strong>{data.genres.join(', ')}</strong> with tags{' '}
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
