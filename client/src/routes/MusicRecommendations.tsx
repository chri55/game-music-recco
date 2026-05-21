import { useState, useRef } from 'react'
import type { ArtistResult, AlbumResult, GameInfo, RankedGame, DiscoveryMode, MusicRecommendResponse } from '@game-music-rec/shared'
import { useLazySearchGameQuery, useLazyGetMusicRecommendationsQuery } from '../store/api'
import styles from './MusicRecommendations.module.css'

function gameInfoToRanked(game: GameInfo, rank: number): RankedGame {
  return {
    igdbId: game.id,
    name: game.name,
    rank,
    themes: (game.themes ?? []).slice(0, 10).map(t => t.name),
    genres: (game.genres ?? []).slice(0, 10).map(g => g.name),
    keywords: (game.keywords ?? []).slice(0, 10).map(k => k.name),
  }
}

function genreHue(genre: string): number {
  let hash = 0
  for (let i = 0; i < genre.length; i++) {
    hash = genre.charCodeAt(i) + ((hash << 5) - hash)
  }
  return Math.abs(hash) % 360
}

function genreTagStyle(genre: string): React.CSSProperties {
  const hue = genreHue(genre)
  return {
    background: `hsl(${hue}, var(--genre-tag-bg-saturation), var(--genre-tag-bg-lightness))`,
    color: `hsl(${hue}, var(--genre-tag-text-saturation), var(--genre-tag-text-lightness))`,
  }
}

function GenreTag({ genre }: { genre: string }) {
  return <span className={styles.genreTag} style={genreTagStyle(genre)}>{genre}</span>
}

function ArtistCard({ artist }: { artist: ArtistResult }) {
  return (
    <a href={artist.url} target="_blank" rel="noreferrer" className={styles.card} aria-label={`${artist.name} on Spotify (opens in new tab)`}>
      {artist.image
        ? <img src={artist.image} alt={artist.name} className={styles.cardImage} />
        : <div className={styles.cardImagePlaceholder}>♪</div>}
      <div className={styles.cardBody}>
        <div className={styles.cardName}>{artist.name}</div>
        {artist.matchedGenre && (
          <div className={styles.cardMatchedGenre}>
            <GenreTag genre={artist.matchedGenre} />
          </div>
        )}
        {artist.genres.length > 0 && (
          <div className={styles.cardGenres}>
            {artist.genres.slice(0, 3).map(g => (
              <span key={g} className={styles.cardGenreText}>{g}</span>
            ))}
          </div>
        )}
      </div>
    </a>
  )
}

function AlbumCard({ album }: { album: AlbumResult }) {
  const year = album.releaseDate?.slice(0, 4) ?? ''
  return (
    <a href={album.url} target="_blank" rel="noreferrer" className={styles.card} aria-label={`${album.name} by ${album.artist} on Spotify (opens in new tab)`}>
      {album.image
        ? <img src={album.image} alt={album.name} className={styles.cardImage} />
        : <div className={styles.cardImagePlaceholder}>♫</div>}
      <div className={styles.cardBody}>
        <div className={styles.cardName}>{album.name}</div>
        <div className={styles.cardSub}>
          {album.artistUrl
            ? <a
                href={album.artistUrl}
                target="_blank"
                rel="noreferrer"
                className={styles.artistLink}
                onClick={e => e.stopPropagation()}
                aria-label={`${album.artist} on Spotify (opens in new tab)`}
              >{album.artist}</a>
            : album.artist}
          {year && <span> · {year}</span>}
        </div>
        {album.matchedGenre && (
          <div className={styles.cardMatchedGenre}>
            <GenreTag genre={album.matchedGenre} />
          </div>
        )}
        {album.totalTracks != null && (
          <div className={styles.cardMeta}>{album.totalTracks} tracks</div>
        )}
      </div>
    </a>
  )
}

export default function MusicRecommendations() {
  const [query, setQuery] = useState('')
  const [searchResults, setSearchResults] = useState<GameInfo[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [rankedGames, setRankedGames] = useState<RankedGame[]>([])
  const [covers, setCovers] = useState<Record<number, string | null>>({})
  const [includeHistory, setIncludeHistory] = useState(false)
  const [mode, setMode] = useState<DiscoveryMode>('default')
  const [yearMode, setYearMode] = useState<'any' | 'year' | 'range'>('any')
  const [yearValue, setYearValue] = useState('')
  const [yearFrom, setYearFrom] = useState('')
  const [yearTo, setYearTo] = useState('')
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)
  const [results, setResults] = useState<MusicRecommendResponse | null>(null)
  const [activeTab, setActiveTab] = useState<'albums' | 'artists'>('albums')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rankAnnouncement, setRankAnnouncement] = useState('')
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [searchGame] = useLazySearchGameQuery()
  const [fetchMusic] = useLazyGetMusicRecommendationsQuery()

  function handleSearchChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value
    setQuery(val)
    if (searchTimeout.current) clearTimeout(searchTimeout.current)
    if (!val.trim()) {
      setSearchResults([])
      setShowDropdown(false)
      return
    }
    searchTimeout.current = setTimeout(async () => {
      const result = await searchGame(val.trim())
      if (result.data) {
        setSearchResults(result.data)
        setShowDropdown(true)
      }
    }, 500)
  }

  function addGame(game: GameInfo) {
    if (rankedGames.find(g => g.igdbId === game.id)) return
    const rank = rankedGames.length + 1
    setRankedGames(prev => [...prev, gameInfoToRanked(game, rank)])
    setCovers(prev => ({ ...prev, [game.id]: game.cover }))
    setQuery('')
    setSearchResults([])
    setShowDropdown(false)
  }

  function removeGame(igdbId: number) {
    setRankedGames(prev => {
      const next = prev.filter(g => g.igdbId !== igdbId)
      return next.map((g, i) => ({ ...g, rank: i + 1 }))
    })
    setCovers(prev => { const next = { ...prev }; delete next[igdbId]; return next })
  }

  function moveGame(from: number, to: number) {
    setRankedGames(prev => {
      const next = [...prev]
      const [item] = next.splice(from, 1)
      next.splice(to, 0, item)
      setRankAnnouncement(`${item.name} moved to position ${to + 1} of ${next.length}`)
      return next.map((g, i) => ({ ...g, rank: i + 1 }))
    })
  }

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    if (e.key === 'ArrowUp' && index > 0) {
      e.preventDefault()
      moveGame(index, index - 1)
    } else if (e.key === 'ArrowDown' && index < rankedGames.length - 1) {
      e.preventDefault()
      moveGame(index, index + 1)
    }
  }

  function onDragStart(index: number) { setDragIndex(index) }

  function onDragOver(e: React.DragEvent, index: number) {
    e.preventDefault()
    setDragOverIndex(index)
  }

  function onDrop(targetIndex: number) {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null)
      setDragOverIndex(null)
      return
    }
    setRankedGames(prev => {
      const next = [...prev]
      const [moved] = next.splice(dragIndex, 1)
      next.splice(targetIndex, 0, moved)
      return next.map((g, i) => ({ ...g, rank: i + 1 }))
    })
    setDragIndex(null)
    setDragOverIndex(null)
  }

  async function findMusic() {
    if (!rankedGames.length) return
    setResults(null)
    setError(null)
    setIsLoading(true)
    setActiveTab('albums')
    try {
      const yearParams =
        yearMode === 'year' && yearValue
          ? { yearFrom: parseInt(yearValue), yearTo: parseInt(yearValue) }
          : yearMode === 'range' && yearFrom
          ? { yearFrom: parseInt(yearFrom), yearTo: yearTo ? parseInt(yearTo) : undefined }
          : {}
      const data = await fetchMusic({ games: rankedGames, includeHistory, count: 12, mode, ...yearParams }).unwrap()
      setResults(data)
    } catch (err: any) {
      setError(err?.data?.error ?? 'Unknown error')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className={styles.page}>
      <aside className={styles.sidebar}>
        <h2 className={styles.sidebarHeading}>Your game ranking</h2>

        <div className={styles.searchWrap}>
          <label htmlFor="game-search" className="sr-only">Search for a game</label>
          <input
            id="game-search"
            className={styles.searchInput}
            type="text"
            placeholder="Search for a game…"
            value={query}
            onChange={handleSearchChange}
            onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
            onFocus={() => searchResults.length > 0 && setShowDropdown(true)}
            aria-controls="game-search-dropdown"
            aria-expanded={showDropdown && searchResults.length > 0}
          />
          {showDropdown && searchResults.length > 0 && (
            <div id="game-search-dropdown" role="listbox" aria-label="Game search results" className={styles.searchDropdown}>
              {searchResults.map(game => (
                <div
                  key={game.id}
                  role="option"
                  aria-selected={false}
                  tabIndex={0}
                  className={styles.searchResult}
                  onMouseDown={() => addGame(game)}
                  onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && addGame(game)}
                >
                  {game.cover
                    ? <img src={game.cover} alt={game.name} className={styles.searchResultThumb} />
                    : <div className={styles.searchResultThumbPlaceholder} />}
                  <div className={styles.searchResultInfo}>
                    <span className={styles.searchResultName}>{game.name}</span>
                    {(game.versionTitle || (game.platforms && game.platforms.length > 0)) && (
                      <span className={styles.searchResultMeta}>
                        {[game.versionTitle, game.platforms?.slice(0, 3).join(', ')].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">{rankAnnouncement}</div>

        {rankedGames.length > 0 && (
          <ol className={styles.rankList} aria-label="Ranked games">
            {rankedGames.map((game, index) => (
              <li
                key={game.igdbId}
                className={[styles.rankItem, dragOverIndex === index ? styles.dragOver : ''].filter(Boolean).join(' ')}
                draggable
                tabIndex={0}
                aria-label={`${game.name}, position ${index + 1} of ${rankedGames.length}. Use arrow keys to reorder.`}
                onDragStart={() => onDragStart(index)}
                onDragOver={e => onDragOver(e, index)}
                onDrop={() => onDrop(index)}
                onDragEnd={() => { setDragIndex(null); setDragOverIndex(null) }}
                onKeyDown={e => onKeyDown(e, index)}
              >
                <span className={styles.rankBadge}>{index + 1}</span>
                {covers[game.igdbId]
                  ? <img src={covers[game.igdbId]!} alt={game.name} className={styles.rankCover} />
                  : <div className={styles.rankCoverPlaceholder} />}
                <span className={styles.rankName}>{game.name}</span>
                <button
                  className={styles.rankRemove}
                  onClick={() => removeGame(game.igdbId)}
                  aria-label={`Remove ${game.name}`}
                >×</button>
              </li>
            ))}
          </ol>
        )}

        <label className={styles.historyToggle}>
          <input
            type="checkbox"
            checked={includeHistory}
            onChange={e => setIncludeHistory(e.target.checked)}
          />
          Narrow using my listen history
        </label>

        <div className={styles.modeGroup}>
          <span className={styles.modeLabel}>Mode</span>
          <div className={styles.modeOptions}>
            {([
              ['default', 'Default'],
              ['new',     'New releases'],
              ['hipster', 'Hipster'],
            ] as [DiscoveryMode, string][]).map(([value, label]) => (
              <label key={value} className={styles.modeOption}>
                <input
                  type="radio"
                  name="mode"
                  value={value}
                  checked={mode === value}
                  onChange={() => setMode(value)}
                />
                {label}
              </label>
            ))}
          </div>
        </div>

        <div className={styles.yearGroup}>
          <span className={styles.modeLabel}>Release year (Albums only)</span>
          <div className={styles.modeOptions}>
            {([['any', 'Any'], ['year', 'Year'], ['range', 'Range']] as const).map(([value, label]) => (
              <label key={value} className={styles.modeOption}>
                <input type="radio" name="yearMode" value={value} checked={yearMode === value} onChange={() => setYearMode(value)} />
                {label}
              </label>
            ))}
          </div>
          {yearMode === 'year' && (
            <div className={styles.yearInputs}>
              <input
                type="number"
                className={styles.yearInput}
                placeholder="e.g. 2020"
                min={1950}
                max={new Date().getFullYear()}
                value={yearValue}
                onChange={e => setYearValue(e.target.value)}
                aria-label="Year"
              />
            </div>
          )}
          {yearMode === 'range' && (
            <div className={styles.yearInputs}>
              <input
                type="number"
                className={styles.yearInput}
                placeholder="From"
                min={1950}
                max={new Date().getFullYear()}
                value={yearFrom}
                onChange={e => setYearFrom(e.target.value)}
                aria-label="From year"
              />
              <span className={styles.yearSep}>–</span>
              <input
                type="number"
                className={styles.yearInput}
                placeholder="To"
                min={1950}
                max={new Date().getFullYear()}
                value={yearTo}
                onChange={e => setYearTo(e.target.value)}
                aria-label="To year"
              />
            </div>
          )}
        </div>

        <div className={styles.buttonRow}>
          <button
            className={styles.findButton}
            onClick={findMusic}
            disabled={rankedGames.length === 0 || isLoading}
          >
            {isLoading ? 'Finding…' : 'Find music'}
          </button>
        </div>
      </aside>

      <main className={styles.main}>
        <h1 className={styles.pageTitle}>Music recommendations</h1>

        <div aria-live="polite" aria-atomic="true">
          {!results && !isLoading && !error && (
            <p className={styles.hint}>
              Search for games you love, rank them, and find albums and artists that match their vibe.
              Games at the top carry more weight.
            </p>
          )}

          {isLoading && <p className={styles.loadingText}>Finding music…</p>}

          {error && <p className={styles.errorText}>Could not load results: {error}</p>}
        </div>

        {results && (
          <>
            <div className={styles.seedsBanner}>
              {results.matchedTags.length > 0 && (
                <div className={styles.seedsRow}>
                  <span className={styles.seedsLabel}>From your games</span>
                  <div className={styles.seedsList}>
                    {results.matchedTags.slice(0, 6).map(tag => (
                      <span key={tag} className={styles.matchedTag}>{tag}</span>
                    ))}
                  </div>
                </div>
              )}
              <div className={styles.seedsRow}>
                <span className={styles.seedsLabel}>Searching for</span>
                <div className={styles.seedsList}>
                  {results.genreSeeds.slice(0, 6).map(seed => (
                    <GenreTag key={seed} genre={seed} />
                  ))}
                </div>
              </div>
            </div>

            <div role="tablist" aria-label="Result type" className={styles.tabs}>
              <button
                role="tab"
                id="tab-albums"
                aria-selected={activeTab === 'albums'}
                aria-controls="panel-albums"
                className={[styles.tab, activeTab === 'albums' ? styles.tabActive : ''].filter(Boolean).join(' ')}
                onClick={() => setActiveTab('albums')}
              >
                Albums
                <span className={styles.tabCount}>{results.albums.length}</span>
              </button>
              <button
                role="tab"
                id="tab-artists"
                aria-selected={activeTab === 'artists'}
                aria-controls="panel-artists"
                className={[styles.tab, activeTab === 'artists' ? styles.tabActive : ''].filter(Boolean).join(' ')}
                onClick={() => setActiveTab('artists')}
              >
                Artists
                <span className={styles.tabCount}>{results.artists.length}</span>
              </button>
            </div>

            <section
              role="tabpanel"
              id={activeTab === 'albums' ? 'panel-albums' : 'panel-artists'}
              aria-labelledby={activeTab === 'albums' ? 'tab-albums' : 'tab-artists'}
              className={styles.section}
            >
              <div className={styles.grid}>
                {activeTab === 'albums'
                  ? results.albums.map(album => <AlbumCard key={album.id} album={album} />)
                  : results.artists.map(artist => <ArtistCard key={artist.id} artist={artist} />)
                }
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
