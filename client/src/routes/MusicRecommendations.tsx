import { useState, useRef } from 'react'
import type { ArtistResult, AlbumResult, GameInfo, RankedGame } from '@game-music-rec/shared'
import { useLazySearchGameQuery, useLazyGetArtistRecommendationsQuery, useLazyGetAlbumRecommendationsQuery } from '../store/api'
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

function ArtistCard({ artist }: { artist: ArtistResult }) {
  return (
    <a href={artist.url} target="_blank" rel="noreferrer" className={styles.card}>
      {artist.image
        ? <img src={artist.image} alt={artist.name} className={styles.cardImage} />
        : <div className={styles.cardImagePlaceholder}>♪</div>}
      <div className={styles.cardBody}>
        <div className={styles.cardName}>{artist.name}</div>
        {artist.genres.length > 0 && (
          <div className={styles.cardGenres}>
            {artist.genres.slice(0, 4).map(g => (
              <span key={g} className={styles.genreTag}>{g}</span>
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
    <a href={album.url} target="_blank" rel="noreferrer" className={styles.card}>
      {album.image
        ? <img src={album.image} alt={album.name} className={styles.cardImage} />
        : <div className={styles.cardImagePlaceholder}>♫</div>}
      <div className={styles.cardBody}>
        <div className={styles.cardName}>{album.name}</div>
        <div className={styles.cardSub}>{album.artist}{year ? ` · ${year}` : ''}</div>
      </div>
    </a>
  )
}

export default function MusicRecommendations() {
  const [query, setQuery] = useState('')
  const [searchResults, setSearchResults] = useState<GameInfo[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [rankedGames, setRankedGames] = useState<RankedGame[]>([])
  // covers are display-only and not sent to the backend
  const [covers, setCovers] = useState<Record<number, string | null>>({})
  const [includeHistory, setIncludeHistory] = useState(false)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [searchGame] = useLazySearchGameQuery()
  const [fetchArtists, { data: artists, isFetching: artistsFetching, error: artistsError }] =
    useLazyGetArtistRecommendationsQuery()
  const [fetchAlbums, { data: albums, isFetching: albumsFetching, error: albumsError }] =
    useLazyGetAlbumRecommendationsQuery()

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

  function onDragStart(index: number) {
    setDragIndex(index)
  }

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

  function findArtists() {
    if (!rankedGames.length) return
    fetchArtists({ games: rankedGames, includeHistory, count: 12 })
  }

  function findAlbums() {
    if (!rankedGames.length) return
    fetchAlbums({ games: rankedGames, includeHistory, count: 12 })
  }

  const hasResults = (artists && artists.length > 0) || (albums && albums.length > 0)
  const isLoading = artistsFetching || albumsFetching

  return (
    <div className={styles.page}>
      <aside className={styles.sidebar}>
        <h2 className={styles.sidebarHeading}>Your game ranking</h2>

        <div className={styles.searchWrap}>
          <input
            className={styles.searchInput}
            type="text"
            placeholder="Search for a game…"
            value={query}
            onChange={handleSearchChange}
            onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
            onFocus={() => searchResults.length > 0 && setShowDropdown(true)}
          />
          {showDropdown && searchResults.length > 0 && (
            <div className={styles.searchDropdown}>
              {searchResults.map(game => (
                <div
                  key={game.id}
                  className={styles.searchResult}
                  onMouseDown={() => addGame(game)}
                >
                  {game.cover
                    ? <img src={game.cover} alt={game.name} className={styles.searchResultThumb} />
                    : <div className={styles.searchResultThumbPlaceholder} />}
                  {game.name}
                </div>
              ))}
            </div>
          )}
        </div>

        {rankedGames.length > 0 && (
          <ol className={styles.rankList}>
            {rankedGames.map((game, index) => (
              <li
                key={game.igdbId}
                className={[styles.rankItem, dragOverIndex === index ? styles.dragOver : ''].filter(Boolean).join(' ')}
                draggable
                onDragStart={() => onDragStart(index)}
                onDragOver={e => onDragOver(e, index)}
                onDrop={() => onDrop(index)}
                onDragEnd={() => { setDragIndex(null); setDragOverIndex(null) }}
              >
                <span className={styles.rankBadge}>{index + 1}</span>
                {covers[game.igdbId]
                  ? <img src={covers[game.igdbId]!} alt={game.name} className={styles.rankCover} />
                  : <div className={styles.rankCoverPlaceholder} />}
                <span className={styles.rankName}>{game.name}</span>
                <button
                  className={styles.rankRemove}
                  onClick={() => removeGame(game.igdbId)}
                  title="Remove"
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

        <div className={styles.buttonRow}>
          <button
            className={styles.findButton}
            onClick={findArtists}
            disabled={rankedGames.length === 0 || artistsFetching}
          >
            {artistsFetching ? 'Finding…' : 'Artists'}
          </button>
          <button
            className={[styles.findButton, styles.secondary].join(' ')}
            onClick={findAlbums}
            disabled={rankedGames.length === 0 || albumsFetching}
          >
            {albumsFetching ? 'Finding…' : 'Albums'}
          </button>
        </div>
      </aside>

      <main className={styles.main}>
        <h1 className={styles.pageTitle}>Music recommendations</h1>

        {!hasResults && !isLoading && (
          <p className={styles.hint}>
            Search for games you love, rank them, and find artists and albums that match their vibe.
            Games at the top carry more weight.
          </p>
        )}

        {artistsError && (
          <p className={styles.errorText}>
            Could not load artists: {(artistsError as any)?.data?.error ?? 'Unknown error'}
          </p>
        )}

        {artists && artists.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Artists</h2>
            <div className={styles.grid}>
              {artists.map(artist => <ArtistCard key={artist.id} artist={artist} />)}
            </div>
          </section>
        )}

        {albumsError && (
          <p className={styles.errorText}>
            Could not load albums: {(albumsError as any)?.data?.error ?? 'Unknown error'}
          </p>
        )}

        {albums && albums.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Albums</h2>
            <div className={styles.grid}>
              {albums.map(album => <AlbumCard key={album.id} album={album} />)}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
