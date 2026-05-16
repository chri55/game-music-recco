import { ALL_SOURCES, type GameSource } from '@game-music-rec/shared'
import styles from './GameFilters.module.css'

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
      { slug: 'atari-2600',      label: 'Atari 2600' },
      { slug: 'atari-5200',      label: 'Atari 5200' },
      { slug: 'atari-7800',      label: 'Atari 7800' },
      { slug: 'atari-8bit',      label: 'Atari 8-bit' },
      { slug: 'atari-st',        label: 'Atari ST' },
      { slug: 'atari-lynx',      label: 'Atari Lynx' },
      { slug: 'atari-flashback', label: 'Atari Flashback' },
      { slug: 'atari-xegs',      label: 'Atari XEGS' },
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
    if (filters.sources.includes(source) && filters.sources.length === 1) return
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
    <div className={styles.filters}>

      {!hideTimeRange && (
        <div>
          <label className={styles.label}>Listening history</label>
          <select
            className={styles.select}
            value={filters.timeRange}
            onChange={e => set('timeRange', e.target.value as GameFilterState['timeRange'])}
          >
            {TIME_RANGES.map(r => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label className={styles.label}>Sources</label>
        <div className={styles.checkList}>
          {ALL_SOURCES.map(source => {
            const isLast = filters.sources.includes(source) && filters.sources.length === 1
            return (
              <label
                key={source}
                className={`${styles.checkLabel} ${isLast ? styles.checkLabelDisabled : ''}`}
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
        <label className={styles.label}>Platforms</label>
        <div className={styles.platformGroups}>
          {PLATFORM_GROUPS.map(({ group, platforms }) => (
            <div key={group}>
              <div className={styles.platformGroupHeading}>{group}</div>
              <div className={styles.platformList}>
                {platforms.map(p => (
                  <label key={p.slug} className={styles.checkLabel}>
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
        <label className={styles.label}>Release window</label>
        <div className={styles.dateInputs}>
          <label className={styles.dateLabel}>
            From
            <input
              type="date"
              className={styles.dateInput}
              value={filters.releasedAfter}
              onChange={e => set('releasedAfter', e.target.value)}
            />
          </label>
          <label className={styles.dateLabel}>
            To
            <input
              type="date"
              className={styles.dateInput}
              value={filters.releasedBefore}
              onChange={e => set('releasedBefore', e.target.value)}
            />
          </label>
          {dateError && <span className={styles.dateError}>{dateError}</span>}
        </div>
      </div>

      <div>
        <label className={styles.label}>
          Results
          <span className={styles.labelMuted}>{filters.count}</span>
        </label>
        <input
          type="range"
          className={styles.rangeInput}
          min={1}
          max={40}
          value={filters.count}
          onChange={e => set('count', Number(e.target.value))}
        />
      </div>

    </div>
  )
}
