import { Link, Redirect, Route, Switch, useRoute } from 'wouter'
import { useGetHealthQuery } from './store/api'
import { useTheme } from './context/theme'
import moonIcon from './assets/moon-solid-full.svg'
import sunIcon from './assets/sun-solid-full.svg'
import Login from './routes/Login'
import GameRecommendations from './routes/GameRecommendations'
import PlaylistRecommendations from './routes/PlaylistRecommendations'
import MusicRecommendations from './routes/MusicRecommendations'
import DevAnalyze from './routes/DevAnalyze'
import DevTune from './routes/DevTune'
import DevMusicDebug from './routes/DevMusicDebug'
import styles from './App.module.css'

function Nav() {
  const [onGames] = useRoute('/games')
  const [onPlaylist] = useRoute('/playlist')
  const [onMusic] = useRoute('/music')
  const { theme, toggle } = useTheme()

  async function logout() {
    await fetch('/api/v1/auth/logout', { method: 'POST' })
    window.location.href = '/'
  }

  return (
    <nav className={styles.nav}>
      <Link href="/games" className={[styles.navLink, onGames ? styles.active : ''].filter(Boolean).join(' ')}>
        My listening history
      </Link>
      <Link href="/playlist" className={[styles.navLink, onPlaylist ? styles.active : ''].filter(Boolean).join(' ')}>
        Music to Games
      </Link>
      <Link href="/music" className={[styles.navLink, onMusic ? styles.active : ''].filter(Boolean).join(' ')}>
        Games to Music
      </Link>
      <span className={styles.navSpacer} />
      <button className={styles.themeToggle} onClick={toggle}>
        <img src={theme === 'dark' ? sunIcon : moonIcon} alt="" className={styles.themeIcon} />
        {theme === 'dark' ? 'Light mode' : 'Dark mode'}
      </button>
      <button className={styles.logoutButton} onClick={logout}>
        Log out
      </button>
    </nav>
  )
}

export default function App() {
  const { data, isLoading } = useGetHealthQuery()

  if (isLoading) return null
  if (!data?.authed) return <Login />

  return (
    <>
      <a href="#main-content" className={styles.skipLink}>Skip to content</a>
      <Nav />
      <main id="main-content">
        <Switch>
          <Route path="/games" component={GameRecommendations} />
          <Route path="/playlist" component={PlaylistRecommendations} />
          <Route path="/music" component={MusicRecommendations} />
          <Route path="/dev/analyze" component={DevAnalyze} />
          <Route path="/dev/tune" component={DevTune} />
          <Route path="/dev/music" component={DevMusicDebug} />
          <Route path="/">
            <Redirect to="/games" />
          </Route>
        </Switch>
      </main>
    </>
  )
}
