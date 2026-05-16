import { Link, Redirect, Route, Switch, useRoute } from 'wouter'
import { useGetHealthQuery } from './store/api'
import Login from './routes/Login'
import GameRecommendations from './routes/GameRecommendations'
import PlaylistRecommendations from './routes/PlaylistRecommendations'
import DevAnalyze from './routes/DevAnalyze'

function Nav() {
  const [onGames] = useRoute('/games')
  const [onPlaylist] = useRoute('/playlist')
  const linkStyle = (active: boolean): React.CSSProperties => ({
    padding: '8px 16px',
    borderRadius: 6,
    textDecoration: 'none',
    fontWeight: 500,
    fontSize: 14,
    background: active ? '#1db954' : 'transparent',
    color: active ? '#fff' : '#555',
    border: active ? 'none' : '1px solid #ddd',
  })
  return (
    <nav style={{ display: 'flex', gap: 8, padding: '12px 32px', borderBottom: '1px solid #eee' }}>
      <Link href="/games" style={linkStyle(!!onGames)}>My listening history</Link>
      <Link href="/playlist" style={linkStyle(!!onPlaylist)}>Playlist / Album</Link>
    </nav>
  )
}

export default function App() {
  const { data, isLoading } = useGetHealthQuery()

  if (isLoading) return null
  if (!data?.authed) return <Login />

  return (
    <>
      <Nav />
      <Switch>
        <Route path="/games" component={GameRecommendations} />
        <Route path="/playlist" component={PlaylistRecommendations} />
        <Route path="/dev/analyze" component={DevAnalyze} />
        <Route path="/">
          <Redirect to="/games" />
        </Route>
      </Switch>
    </>
  )
}
