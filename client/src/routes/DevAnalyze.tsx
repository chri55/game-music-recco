import { useState } from 'react'
import { useLazyGetDevAnalysisQuery, useLazyGetDevGameQuery } from '../store/api'
import type { DevAnalysisResponse, GameInfo, ScorerEntry } from '@game-music-rec/shared'

const TIME_RANGES = [
  { value: 'short_term',  label: 'Last 4 weeks' },
  { value: 'medium_term', label: 'Last 6 months' },
  { value: 'long_term',   label: 'All time' },
] as const

function FeatureBar({ label, value, raw }: { label: string; value: number; raw?: string }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 2 }}>
        <span style={{ fontWeight: 500 }}>{label}</span>
        <span style={{ color: '#888' }}>{raw ?? value.toFixed(3)}</span>
      </div>
      <div style={{ height: 8, background: '#eee', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${value * 100}%`, background: '#1db954', borderRadius: 4 }} />
      </div>
    </div>
  )
}

function ScorerTable({ title, entries, selectedIds }: {
  title: string
  entries: ScorerEntry[]
  selectedIds: number[]
}) {
  const max = entries[0]?.score ?? 1
  return (
    <div>
      <h3 style={{ marginTop: 0, marginBottom: 12, fontSize: 14, textTransform: 'uppercase', letterSpacing: 1, color: '#555' }}>
        {title}
      </h3>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <tbody>
          {entries.map(e => {
            const selected = selectedIds.includes(e.id)
            return (
              <tr key={e.id} style={{ background: selected ? '#f0faf4' : 'transparent' }}>
                <td style={{ padding: '5px 8px', fontWeight: selected ? 700 : 400, color: selected ? '#1db954' : 'inherit' }}>
                  {selected ? '▶ ' : ''}{e.name}
                </td>
                <td style={{ padding: '5px 8px', width: 160 }}>
                  <div style={{ height: 6, background: '#eee', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{
                      height: '100%',
                      width: `${(e.score / max) * 100}%`,
                      background: selected ? '#1db954' : '#aaa',
                      borderRadius: 3,
                    }} />
                  </div>
                </td>
                <td style={{ padding: '5px 8px', color: '#888', textAlign: 'right', width: 60 }}>
                  {e.score.toFixed(3)}
                </td>
                <td style={{ padding: '5px 8px', color: '#bbb', textAlign: 'right', width: 50, fontSize: 11 }}>
                  #{e.id}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// Build human-readable tuning suggestions for a scorer the mapper missed
function buildSuggestions(entry: ScorerEntry, currentScore: number, targetScore: number, profile: DevAnalysisResponse['profile']): string[] {
  const gap = targetScore - currentScore
  const sorted = Object.entries(entry.sensitivities)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 4)

  const lines: string[] = [`Score gap: ${currentScore.toFixed(3)} → needs ~${targetScore.toFixed(3)} (gap: +${gap.toFixed(3)})`]
  lines.push('Strongest levers:')

  for (const [feat, sens] of sorted) {
    const val = (profile as any)[feat] as number
    if (sens > 0.05 && val < 0.4) {
      lines.push(`  ↑ ${feat} (sensitivity +${sens.toFixed(2)}, current ${val.toFixed(2)}) - increasing weight here helps`)
    } else if (sens > 0.05 && val >= 0.4) {
      lines.push(`  ✓ ${feat} (sensitivity +${sens.toFixed(2)}, current ${val.toFixed(2)}) - already contributing`)
    } else if (sens < -0.05 && val > 0.6) {
      lines.push(`  ↓ ${feat} (sensitivity ${sens.toFixed(2)}, current ${val.toFixed(2)}) - high value is hurting this scorer`)
    } else if (Math.abs(sens) > 0.02) {
      lines.push(`  · ${feat} (sensitivity ${sens.toFixed(2)}, current ${val.toFixed(2)})`)
    }
  }

  return lines
}

interface CategoryTag {
  id?: number
  name: string
  slug?: string
  matchStatus: 'hit' | 'gap' | 'extra'
}

function GameComparison({ analysis }: { analysis: DevAnalysisResponse }) {
  const [gameSearch, setGameSearch] = useState('')
  const [gameSource, setGameSource] = useState<'igdb' | 'rawg'>('igdb')
  const [selectedGame, setSelectedGame] = useState<GameInfo | null>(null)
  const [fetchGame, { data: gameResults, isLoading: gameLoading, isError: gameError }] = useLazyGetDevGameQuery()

  function handleSearch() {
    if (!gameSearch.trim()) return
    setSelectedGame(null)
    fetchGame({ search: gameSearch.trim(), source: gameSource })
  }

  // Build annotated category lists with match status
  function annotate(
    items: Array<{ id?: number; name: string; slug?: string }>,
    selectedIds: number[]
  ): CategoryTag[] {
    return items.map(item => ({
      ...item,
      matchStatus: item.id != null && selectedIds.includes(item.id) ? 'hit' : 'gap',
    }))
  }

  // Find scorer entries for gap categories so we can show suggestions
  function findScorerEntry(id: number | undefined, scorerList: ScorerEntry[]): ScorerEntry | null {
    if (id == null) return null
    return scorerList.find(e => e.id === id) ?? null
  }

  // Threshold: lowest score among currently selected entries in a group
  function selectionThreshold(scorerList: ScorerEntry[], selectedIds: number[]): number {
    const selected = scorerList.filter(e => selectedIds.includes(e.id))
    if (!selected.length) return 0
    return Math.min(...selected.map(e => e.score))
  }

  const genreAnnotated = selectedGame ? annotate(selectedGame.genres, analysis.selectedGenreIds) : []
  const themeAnnotated = selectedGame ? annotate(selectedGame.themes, analysis.selectedThemeIds) : []
  const keywordAnnotated = selectedGame ? annotate(selectedGame.keywords, analysis.selectedKeywordIds) : []

  // Extra (false positive): in selected but not in game
  const extraGenreIds = analysis.selectedGenreIds.filter(id => !selectedGame?.genres.some(g => g.id === id))
  const extraThemeIds = analysis.selectedThemeIds.filter(id => !selectedGame?.themes.some(t => t.id === id))
  const extraKeywordIds = analysis.selectedKeywordIds.filter(id => !selectedGame?.keywords.some(k => k.id === id))

  const genreThreshold = selectionThreshold(analysis.genreScores, analysis.selectedGenreIds)
  const themeThreshold = selectionThreshold(analysis.themeScores, analysis.selectedThemeIds)
  const keywordThreshold = selectionThreshold(analysis.keywordScores, analysis.selectedKeywordIds)

  function tagColor(status: 'hit' | 'gap' | 'extra') {
    if (status === 'hit') return { bg: '#1db954', color: '#fff' }
    if (status === 'gap') return { bg: '#e74c3c', color: '#fff' }
    return { bg: '#bbb', color: '#fff' }
  }

  return (
    <div style={{ marginTop: 40, borderTop: '1px solid #eee', paddingTop: 32 }}>
      <h2 style={{ marginTop: 0, fontSize: 16 }}>Ground-truth comparison</h2>
      <p style={{ color: '#888', fontSize: 13, marginBottom: 16 }}>
        Search for a game to see its real genres/themes/keywords vs what the mapper selected for this soundtrack.
        <br />
        <span style={{ display: 'inline-flex', gap: 12, marginTop: 6 }}>
          <span style={{ background: '#1db954', color: '#fff', padding: '1px 8px', borderRadius: 4, fontSize: 12 }}>hit</span>
          <span style={{ background: '#e74c3c', color: '#fff', padding: '1px 8px', borderRadius: 4, fontSize: 12 }}>gap - in game, not selected</span>
          <span style={{ background: '#bbb', color: '#fff', padding: '1px 8px', borderRadius: 4, fontSize: 12 }}>extra - selected, not in game</span>
        </span>
      </p>

      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginBottom: 16 }}>
        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: 13 }}>Source</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {(['igdb', 'rawg'] as const).map(src => (
              <label key={src} style={{ fontSize: 13 }}>
                <input type="radio" checked={gameSource === src} onChange={() => setGameSource(src)} style={{ marginRight: 4 }} />
                {src.toUpperCase()}
              </label>
            ))}
          </div>
        </div>
        <div style={{ flex: 1 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: 13 }}>Game name</label>
          <input
            type="text"
            value={gameSearch}
            onChange={e => setGameSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
            placeholder="e.g. Elden Ring"
            style={{ width: '100%', boxSizing: 'border-box', fontSize: 13, padding: '4px 8px' }}
          />
        </div>
        <button onClick={handleSearch} disabled={gameLoading || !gameSearch.trim()} style={{ padding: '6px 20px', fontSize: 13 }}>
          {gameLoading ? 'Searching…' : 'Search'}
        </button>
      </div>

      {gameError && <p style={{ color: '#c0392b', fontSize: 13 }}>Error searching for game.</p>}

      {gameResults && !selectedGame && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 12, color: '#888', marginBottom: 8 }}>Click a result to compare:</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {gameResults.length === 0 && <span style={{ color: '#888', fontSize: 13 }}>No results found.</span>}
            {gameResults.map(g => (
              <button
                key={g.id}
                onClick={() => setSelectedGame(g)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px',
                  border: '1px solid #ddd', borderRadius: 6, background: '#fafafa',
                  cursor: 'pointer', textAlign: 'left', fontSize: 13,
                }}
              >
                {g.cover && <img src={g.cover} alt="" style={{ width: 32, height: 42, objectFit: 'cover', borderRadius: 3 }} />}
                <div>
                  <div style={{ fontWeight: 600 }}>{g.name}</div>
                  <div style={{ color: '#888', fontSize: 12 }}>{g.source.toUpperCase()} · {g.genres.map(x => x.name).join(', ') || '-'}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {selectedGame && (
        <div>
          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', marginBottom: 20 }}>
            {selectedGame.cover && (
              <img src={selectedGame.cover} alt="" style={{ width: 60, height: 80, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }} />
            )}
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                <strong style={{ fontSize: 15 }}>{selectedGame.name}</strong>
                <span style={{ fontSize: 11, color: '#888', background: '#eee', padding: '1px 6px', borderRadius: 4 }}>
                  {selectedGame.source.toUpperCase()}
                </span>
                <button
                  onClick={() => setSelectedGame(null)}
                  style={{ marginLeft: 'auto', fontSize: 12, color: '#888', background: 'none', border: 'none', cursor: 'pointer' }}
                >
                  ✕ change
                </button>
              </div>

              {/* Tag lists */}
              {[
                { label: 'Genres',   tags: genreAnnotated,   extraIds: extraGenreIds,   scorers: analysis.genreScores,   selectedIds: analysis.selectedGenreIds,   threshold: genreThreshold },
                { label: 'Themes',   tags: themeAnnotated,   extraIds: extraThemeIds,   scorers: analysis.themeScores,   selectedIds: analysis.selectedThemeIds,   threshold: themeThreshold },
                { label: 'Keywords', tags: keywordAnnotated, extraIds: extraKeywordIds, scorers: analysis.keywordScores, selectedIds: analysis.selectedKeywordIds, threshold: keywordThreshold },
              ].map(({ label, tags, extraIds, scorers }) => {
                const extraEntries = scorers.filter(e => extraIds.includes(e.id))
                return (
                  <div key={label} style={{ marginBottom: 10 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: '#666', marginRight: 8 }}>{label}:</span>
                    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4 }}>
                      {tags.map((t, i) => {
                        const c = tagColor(t.matchStatus)
                        return (
                          <span key={i} style={{
                            background: c.bg, color: c.color,
                            padding: '2px 8px', borderRadius: 12, fontSize: 12,
                          }}>
                            {t.name}{t.id != null ? ` #${t.id}` : ''}
                          </span>
                        )
                      })}
                      {extraEntries.map(e => (
                        <span key={`extra-${e.id}`} style={{
                          background: '#bbb', color: '#fff',
                          padding: '2px 8px', borderRadius: 12, fontSize: 12,
                        }}>
                          {e.name} #{e.id}
                        </span>
                      ))}
                      {tags.length === 0 && extraEntries.length === 0 && (
                        <span style={{ color: '#aaa', fontSize: 12 }}>none</span>
                      )}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Suggestions for gap categories (only IGDB has scorer IDs) */}
          {selectedGame.source === 'igdb' && (() => {
            const allGaps: { label: string; entry: ScorerEntry; threshold: number }[] = []
            for (const g of genreAnnotated) {
              if (g.matchStatus === 'gap' && g.id != null) {
                const entry = findScorerEntry(g.id, analysis.genreScores)
                if (entry) allGaps.push({ label: `Genre: ${g.name}`, entry, threshold: genreThreshold })
              }
            }
            for (const t of themeAnnotated) {
              if (t.matchStatus === 'gap' && t.id != null) {
                const entry = findScorerEntry(t.id, analysis.themeScores)
                if (entry) allGaps.push({ label: `Theme: ${t.name}`, entry, threshold: themeThreshold })
              }
            }
            for (const k of keywordAnnotated) {
              if (k.matchStatus === 'gap' && k.id != null) {
                const entry = findScorerEntry(k.id, analysis.keywordScores)
                if (entry) allGaps.push({ label: `Keyword: ${k.name}`, entry, threshold: keywordThreshold })
              }
            }

            if (!allGaps.length) {
              return (
                <div style={{ padding: 12, background: '#f0faf4', borderRadius: 6, fontSize: 13, color: '#1db954' }}>
                  All game categories are selected - mapper agrees with this game.
                </div>
              )
            }

            return (
              <div>
                <h3 style={{ marginTop: 0, marginBottom: 12, fontSize: 14, textTransform: 'uppercase', letterSpacing: 1, color: '#555' }}>
                  Tuning suggestions
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {allGaps.map(({ label, entry, threshold }) => {
                    const suggestions = buildSuggestions(entry, entry.score, threshold, analysis.profile)
                    return (
                      <div key={entry.id} style={{
                        padding: 12, background: '#fff5f5', borderLeft: '3px solid #e74c3c',
                        borderRadius: '0 6px 6px 0', fontSize: 12, fontFamily: 'monospace',
                      }}>
                        <div style={{ fontWeight: 700, marginBottom: 6 }}>{label} #{entry.id}</div>
                        {suggestions.map((line, i) => <div key={i} style={{ color: i === 0 ? '#e74c3c' : '#444' }}>{line}</div>)}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })()}

          {selectedGame.source === 'rawg' && (
            <p style={{ color: '#888', fontSize: 12 }}>
              RAWG results are shown as reference only - scorer IDs aren't available for automated gap analysis.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default function DevAnalyze() {
  const [mode, setMode] = useState<'history' | 'url'>('history')
  const [timeRange, setTimeRange] = useState<'short_term' | 'medium_term' | 'long_term'>('medium_term')
  const [url, setUrl] = useState('')
  const [analyze, { data, isLoading, isError, error }] = useLazyGetDevAnalysisQuery()

  function handleAnalyze() {
    if (mode === 'url' && url) {
      analyze({ playlistUrl: url })
    } else {
      analyze({ timeRange })
    }
  }

  const serverError = isError && ((error as any)?.data?.error ?? 'Something went wrong')

  return (
    <div style={{ padding: 32, maxWidth: 960, margin: '0 auto', fontFamily: 'monospace' }}>
      <h1 style={{ marginTop: 0, fontSize: 18 }}>Dev: Taste Profile Analyzer</h1>
      <p style={{ color: '#888', fontSize: 13 }}>
        Analyze any game soundtrack or your own Spotify history to see how scorer weights fire.
        Use <code>/api/v1/dev/keywords?search=&lt;term&gt;</code> to look up IGDB keyword IDs.
      </p>

      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-end', marginBottom: 24 }}>
        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: 13 }}>Source</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <label style={{ fontSize: 13 }}>
              <input type="radio" checked={mode === 'history'} onChange={() => setMode('history')} style={{ marginRight: 4 }} />
              My history
            </label>
            <label style={{ fontSize: 13 }}>
              <input type="radio" checked={mode === 'url'} onChange={() => setMode('url')} style={{ marginRight: 4 }} />
              Playlist / Album URL
            </label>
          </div>
        </div>

        {mode === 'history' ? (
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: 13 }}>Time range</label>
            <select value={timeRange} onChange={e => setTimeRange(e.target.value as typeof timeRange)} style={{ fontSize: 13 }}>
              {TIME_RANGES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
        ) : (
          <div style={{ flex: 1 }}>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: 13 }}>Spotify URL</label>
            <input
              type="url"
              value={url}
              onChange={e => setUrl(e.target.value)}
              placeholder="https://open.spotify.com/playlist/…"
              style={{ width: '100%', boxSizing: 'border-box', fontSize: 13, padding: '4px 8px' }}
            />
          </div>
        )}

        <button onClick={handleAnalyze} disabled={isLoading || (mode === 'url' && !url)} style={{ padding: '6px 20px', fontSize: 13 }}>
          {isLoading ? 'Analyzing…' : 'Analyze'}
        </button>
      </div>

      {serverError && <p style={{ color: '#c0392b', fontSize: 13 }}>{String(serverError)}</p>}

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 32 }}>

            {/* Left: profile feature values */}
            <div>
              <h3 style={{ marginTop: 0, marginBottom: 12, fontSize: 14, textTransform: 'uppercase', letterSpacing: 1, color: '#555' }}>
                Profile ({data.profile.trackCount} tracks)
              </h3>
              <FeatureBar label="energy"           value={data.profile.energy} />
              <FeatureBar label="valence"          value={data.profile.valence} />
              <FeatureBar label="danceability"     value={data.profile.danceability} />
              <FeatureBar label="acousticness"     value={data.profile.acousticness} />
              <FeatureBar label="instrumentalness" value={data.profile.instrumentalness} />
              <FeatureBar label="tempo"            value={data.profile.tempo} raw={`${Math.round(data.profile.tempoRaw)} BPM`} />
              <FeatureBar label="loudness"         value={data.profile.loudness} raw={`${data.profile.loudnessRaw.toFixed(1)} dB`} />
              <FeatureBar label="liveness"         value={data.profile.liveness} />
              <FeatureBar label="speechiness"      value={data.profile.speechiness} />

              <div style={{ marginTop: 16, fontSize: 12, color: '#888' }}>
                {Object.entries(data.description).map(([k, v]) => (
                  <div key={k}><strong>{k}:</strong> {v}</div>
                ))}
              </div>
            </div>

            {/* Right: scorer rankings */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
              <ScorerTable title="Genres" entries={data.genreScores} selectedIds={data.selectedGenreIds} />
              <ScorerTable title="Themes" entries={data.themeScores} selectedIds={data.selectedThemeIds} />
              <ScorerTable title="Keywords" entries={data.keywordScores} selectedIds={data.selectedKeywordIds} />
            </div>

          </div>

          <GameComparison analysis={data} />
        </>
      )}
    </div>
  )
}
