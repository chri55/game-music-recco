import { useState } from 'react'
import { useLazyGetGameRecommendationsQuery } from '../store/api'
import GameFilters, { DEFAULT_FILTERS, type GameFilterState } from '../components/GameFilters'
import GameCard from '../components/GameCard'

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
    <div style={{ display: 'flex', gap: 32, padding: 32, maxWidth: 1200, margin: '0 auto' }}>

      <aside style={{ width: 220, flexShrink: 0 }}>
        <h2 style={{ marginTop: 0, marginBottom: 20 }}>Filters</h2>
        <GameFilters filters={filters} onChange={setFilters} dateError={dateError} hideTimeRange />
        <button
          onClick={handleSearch}
          disabled={isLoading || !canSearch}
          style={{ width: '100%', marginTop: 24, padding: '10px 0', cursor: isLoading ? 'wait' : 'pointer' }}
        >
          {isLoading ? 'Finding games…' : 'Find games'}
        </button>
      </aside>

      <main style={{ flex: 1 }}>
        <h1 style={{ marginTop: 0 }}>Playlist / album recommendations</h1>

        <div style={{ marginBottom: 24 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
            Spotify playlist or album URL
          </label>
          <input
            type="url"
            value={url}
            onChange={e => setUrl(e.target.value)}
            placeholder="https://open.spotify.com/playlist/…"
            style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', fontSize: 14 }}
          />
          {urlError && (
            <span style={{ fontSize: 12, color: '#c0392b' }}>{urlError}</span>
          )}
        </div>

        {!data && !isLoading && !isError && (
          <p style={{ color: '#888' }}>
            Paste a Spotify playlist or album link above and click "Find games" to get recommendations.
          </p>
        )}

        {isError && (
          <p style={{ color: '#c0392b' }}>
            {serverError ?? 'Something went wrong. Try again.'}
          </p>
        )}

        {data && (
          <>
            <p style={{ color: '#888', marginBottom: 16 }}>
              Matched{' '}
              <strong>{data.profile.trackCount} track{data.profile.trackCount !== 1 ? 's' : ''}</strong>{' '}
              to <strong>{data.genres.join(', ')}</strong> with tags{' '}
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
