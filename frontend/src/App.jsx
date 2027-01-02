import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import ScrollToTop from './components/ScrollToTop'
import Home from './pages/Home'
import Login from './pages/Login'
import Register from './pages/Register'
import ContactPage from './pages/ContactPage'
import Sarav from './features/sarav/pages/Sarav'
import TestPage from './features/sarav/pages/TestPage'
import Kaushalya from './features/kaushalya/pages/Kaushalya'
import Paramarsh from './pages/services/Paramarsh'
import Sahyog from './pages/services/Sahyog'
import { api } from './lib/api'
import { signIn, signOut, markAuthReady } from './lib/access'
import Profile from './pages/Profile' 
import RequireStaff from './components/guards/RequireStaff'
import RequireLogin from './components/guards/RequireLogin'
import PythonEbook from './features/kaushalya/pages/PythonEbook'
import Careers from './pages/Careers'


const AdminEnquiries = lazy(() => import('./pages/admin/AdminEnquiries'))
const AdminQuestions = lazy(() => import('./pages/admin/AdminQuestions'))
const AdminStudents = lazy(() => import('./pages/admin/AdminStudents'))
const AdminNps = lazy(() => import('./pages/admin/AdminNps'))
const AdminCareers = lazy(() => import('./pages/admin/AdminCareers'))



export default function App() {
  // On page load, ask the server who is signed in, so the browser never
  // thinks you are logged in after the session cookie has expired.
  useEffect(() => {
    api('/auth/me')
      .then(({ user }) => (user ? signIn(user) : signOut()))
      .catch(() => {}) 
      .finally(markAuthReady)
  }, [])

  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<p role="status" className="p-10 text-soft">Loading…</p>}>
            <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/careers" element={<Careers />} />
        <Route path="/careers/:id" element={<Careers />} />
        <Route path="/services/sarav" element={<Sarav />} />
        <Route path="/services/kaushalya" element={<Kaushalya />} />
        <Route path="/services/paramarsh" element={<Paramarsh />} />
        <Route path="/services/sahyog" element={<Sahyog />} />
        <Route path="/sarav/test/:id" element={<TestPage />} />
        <Route
          path="/ebooks/scientific-python"
          element={<RequireLogin><PythonEbook /></RequireLogin>}
        />
        <Route path="/admin" element={<RequireStaff />}>
          <Route index element={<Navigate to="enquiries" replace />} />
          <Route path="enquiries" element={<AdminEnquiries />} />
          <Route path="questions" element={<AdminQuestions />} />
          <Route path="students" element={<AdminStudents />} />
          <Route path="nps" element={<AdminNps />} />
          <Route path="careers" element={<AdminCareers />} />
          <Route path="*" element={<Navigate to="enquiries" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </>
  )
}