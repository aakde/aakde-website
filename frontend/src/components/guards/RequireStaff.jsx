import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import useAuth from '../../hooks/useAuth'
import AdminLayout from '../admin/AdminLayout'

export default function RequireStaff() {
  const { user, isLoggedIn, ready } = useAuth()
  const location = useLocation()

  if (!ready) return <p role="status" className="p-10 text-soft">Checking your session…</p>
  if (!isLoggedIn) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  if (!['ADMIN', 'STAFF'].includes(user?.role)) {
    return (
      <main data-theme="light" className="grid min-h-svh place-items-center bg-paper p-6 text-center text-main">
        <div>
          <h1 className="text-3xl font-semibold">No access</h1>
          <p className="mt-3 text-soft">This area is for AAKDE staff. Your account is not a staff account.</p>
          <Link to="/" className="btn btn-primary mt-8">Back to the website</Link>
        </div>
      </main>
    )
  }

  return (
    <AdminLayout>
      <Outlet />
    </AdminLayout>
  )
}