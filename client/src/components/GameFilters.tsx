import { ALL_SOURCES, type GameSource } from '@game-music-rec/shared'

export interface GameFilterState {
  timeRange: 'short_term' | 'medium_term' | 'long_term'
  count: number
  sources: GameSource[]
  platforms: string[]
  releasedAfter: string
  releasedBefore: string
}

export const DEFAULT_FILTERS: GameFilterState = {
  timeRange: 'medium_term',
  count: 10,
  sources: [...ALL_SOURCES],
  platforms: [],
  releasedAfter: '',
  releasedBefore: '',
}

const PLATFORM_GROUPS = [
  {
    group: 'PC / Mac / Linux',
    platforms: [
      { slug: 'pc',          label: 'PC' },
      { slug: 'macos',       label: 'macOS' },
      { slug: 'linux',       label: 'Linux' },
      { slug: 'classic-mac', label: 'Classic Macintosh' },
      { slug: 'apple-ii',    label: 'Apple II' },
    ],
  },
  {
    group: 'Mobile',
    platforms: [
      { slug: 'ios',     label: 'iOS' },
      { slug: 'android', label: 'Android' },
    ],
  },
  {
    group: 'PlayStation',
    platforms: [
      { slug: 'ps5',     label: 'PS5' },
      { slug: 'ps4',     label: 'PS4' },
      { slug: 'ps3',     label: 'PS3' },
      { slug: 'ps2',     label: 'PS2' },
      { slug: 'ps1',     label: 'PS1' },
      { slug: 'ps-vita', label: 'PS Vita' },
      { slug: 'psp',     label: 'PSP' },
    ],
  },
  {
    group: 'Xbox',
    platforms: [
      { slug: 'xbox-series', label: 'Xbox Series X/S' },
      { slug: 'xbox-one',    label: 'Xbox One' },
      { slug: 'xbox-360',    label: 'Xbox 360' },
      { slug: 'xbox',        label: 'Xbox (original)' },
    ],
  },
  {
    group: 'Nintendo',
    platforms: [
      { slug: 'switch',   label: 'Switch' },
      { slug: 'wii-u',    label: 'Wii U' },
      { slug: 'wii',      label: 'Wii' },
      { slug: 'gamecube', label: 'GameCube' },
      { slug: 'n64',      label: 'Nintendo 64' },
      { slug: 'snes',     label: 'SNES' },
      { slug: 'nes',      label: 'NES' },
      { slug: '3ds',      label: '3DS' },
      { slug: 'ds',       label: 'DS' },
      { slug: 'dsi',      label: 'DSi' },
      { slug: 'gba',      label: 'Game Boy Advance' },
      { slug: 'gbc',      label: 'Game Boy Color' },
      { slug: 'gameboy',  label: 'Game Boy' },
    ],
  },
  {
    group: 'Atari',
    platforms: [
      { slug: 'atari-2600',     label: 'Atari 2600' },
      { slug: 'atari-5200',     label: 'Atari 5200' },
      { slug: 'atari-7800',     label: 'Atari 7800' },
      { slug: 'atari-8bit',     label: 'Atari 8-bit' },
      { slug: 'atari-st',       label: 'Atari ST' },
      { slug: 'atari-lynx',     label: 'Atari Lynx' },
      { slug: 'atari-flashback', label: 'Atari Flashback' },
      { slug: 'atari-xegs',     label: 'Atari XEGS' },
    ],
  },
  {
    group: 'Other retro',
    platforms: [
      { slug: 'commodore-amiga', label: 'Commodore / Amiga' },
    ],
  },
]

const TIME_RANGES = [
  { value: 'short_term',  label: 'Last 4 weeks' },
  { value: 'medium_term', label: 'Last 6 months' },
  { value: 'long_term',   label: 'All time' },
] as const

interface Props {
  filters: GameFilterState
  onChange: (filters: GameFilterState) => void
  dateError: string | null
  hideTimeRange?: boolean
}

export default function GameFilters({ filters, onChange, dateError, hideTimeRange }: Props) {
  function set<K extends keyof GameFilterState>(key: K, value: GameFilterState[K]) {
    onChange({ ...filters, [key]: value })
  }

  function toggleSource(source: GameSource) {
    if (filters.sources.includes(source) && filters.sources.length === 1) return // keep at least one
    const next = filters.sources.includes(source)
      ? filters.sources.filter(s => s !== source)
      : [...filters.sources, source]
    set('sources', next)
  }

  function togglePlatform(slug: string) {
    const next = filters.platforms.includes(slug)
      ? filters.platforms.filter(p => p !== slug)
      : [...filters.platforms, slug]
    set('platforms', next)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {!hideTimeRange && (
        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
            Listening history
          </label>
          <select
            value={filters.timeRange}
            onChange={e => set('timeRange', e.target.value as GameFilterState['timeRange'])}
            style={{ width: '100%' }}
          >
            {TIME_RANGES.map(r => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
          Sources
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {ALL_SOURCES.map(source => {
            const isLast = filters.sources.includes(source) && filters.sources.length === 1
            return (
              <label
                key={source}
                style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: isLast ? 'not-allowed' : 'pointer', fontSize: 13 }}
              >
                <input
                  type="checkbox"
                  checked={filters.sources.includes(source)}
                  disabled={isLast}
                  onChange={() => toggleSource(source)}
                />
                {source.toUpperCase()}
              </label>
            )
          })}
        </div>
      </div>

      <div>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 8 }}>
          Platforms
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {PLATFORM_GROUPS.map(({ group, platforms }) => (
            <div key={group}>
              <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: '#999', marginBottom: 4 }}>
                {group}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {platforms.map(p => (
                  <label key={p.slug} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={filters.platforms.includes(p.slug)}
                      onChange={() => togglePlatform(p.slug)}
                    />
                    {p.label}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
          Release window
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label style={{ fontSize: 13, color: '#666' }}>
            From
            <input
              type="date"
              value={filters.releasedAfter}
              onChange={e => set('releasedAfter', e.target.value)}
              style={{ display: 'block', width: '100%', marginTop: 2 }}
            />
          </label>
          <label style={{ fontSize: 13, color: '#666' }}>
            To
            <input
              type="date"
              value={filters.releasedBefore}
              onChange={e => set('releasedBefore', e.target.value)}
              style={{ display: 'block', width: '100%', marginTop: 2 }}
            />
          </label>
          {dateError && (
            <span style={{ fontSize: 12, color: '#c0392b' }}>{dateError}</span>
          )}
        </div>
      </div>

      <div>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>
          Results
          <span style={{ fontWeight: 400, color: '#888', marginLeft: 6 }}>{filters.count}</span>
        </label>
        <input
          type="range"
          min={1}
          max={40}
          value={filters.count}
          onChange={e => set('count', Number(e.target.value))}
          style={{ width: '100%' }}
        />
      </div>

    </div>
  )
}
