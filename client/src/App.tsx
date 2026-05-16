import { Redirect, Route, Switch } from 'wouter'
import { useGetHealthQuery } from './store/api'
import Login from './routes/Login'
import GameRecommendations from './routes/GameRecommendations'

export default function App() {
  const { data, isLoading } = useGetHealthQuery()

  if (isLoading) return null
  if (!data?.authed) return <Login />

  return (
    <Switch>
      <Route path="/games" component={GameRecommendations} />
      <Route path="/"> {/* Default for now */}
        <Redirect to="/games" />
      </Route>
    </Switch>
  )
}
