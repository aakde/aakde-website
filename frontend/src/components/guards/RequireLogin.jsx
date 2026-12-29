import { Navigate, useLocation } from 'react-router-dom'
import useAuth from '../../hooks/useAuth'

export default function RequireLogin({ children }) {
  const { isLoggedIn, ready } = useAuth()
  const location = useLocation()

  if (!ready) return <p className="p-10 text-center">Loading…</p>
  if (!isLoggedIn) {
  return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
}
  return children
}