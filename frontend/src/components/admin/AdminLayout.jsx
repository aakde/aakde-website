import { useEffect } from 'react'
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom'
import useAuth from '../../hooks/useAuth'
import logo from '../../assets/aakde_logo.png'
import { rememberAdminPath } from '../../lib/access'

const ADMIN_TABS = new Set([
  '/admin/enquiries',
  '/admin/questions',
  '/admin/students',
  '/admin/nps',
])

const tab = ({ isActive }) =>
  `border-b-2 py-5 text-sm font-medium transition ${
    isActive ? 'border-accent text-main' : 'border-transparent text-main/60 hover:text-main'
  }`

export default function AdminLayout({ children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const { pathname } = useLocation()
  useEffect(() => {
    if (ADMIN_TABS.has(pathname)) {
      rememberAdminPath(pathname)
    }
  }, [pathname])

  const handleLogout = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <div data-theme="light" className="min-h-svh bg-paper text-main">
      <header data-theme="dark" className="bg-navy text-main">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-6">
          <Link to="/admin/enquiries" className="shrink-0">
            <img src={logo} alt="AAKDE" className="my-3 h-10 w-auto" />
          </Link>
          <nav aria-label="Admin sections" className="order-last flex w-full gap-6 md:order-none md:w-auto">
            <NavLink to="/admin/enquiries" className={tab}>Enquiries</NavLink>
            <NavLink to="/admin/questions" className={tab}>Questions</NavLink>
            <NavLink to="/admin/students" className={tab}>Students</NavLink>
            <NavLink to="/admin/nps" className={tab}>NPS</NavLink>
            <NavLink to="/admin/careers" className={tab}>Careers</NavLink>
          </nav>
          <div className="flex items-center gap-4 text-sm">
            {(user?.name || user?.email) && (
            <span className="hidden text-main/80 sm:inline">{user.name || user.email}</span>
            )}
            <button type="button" onClick={handleLogout} className="text-main/70 transition hover:text-main">
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="wrap py-10 md:py-14">{children}</main>
    </div>
  )
}