const USER = 'aakde.user'
const USED = 'aakde.freeDemos.v1'
const EVENT = 'aakde:auth'
const ADMIN_PATH = 'aakde.lastAdminPath'
const ALLOWED_ADMIN_PATHS = new Set([
  '/admin/enquiries',
  '/admin/questions',
  '/admin/students',
  '/admin/nps',
])

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

// Tells React components that the signed-in user changed
const notify = () => window.dispatchEvent(new Event(EVENT))

// True once the first "who am I?" answer from the server has arrived
let ready = false
export const isAuthReady = () => ready
export const markAuthReady = () => { ready = true; notify() }

export const isLoggedIn = () => !!read(USER, null)
export const signIn = (user = {}) => {
  localStorage.setItem(USER, JSON.stringify(user))
  notify()
}
export const signOut = () => {
  localStorage.removeItem(USER)
  try { sessionStorage.removeItem(ADMIN_PATH) } catch {}
  notify()
}

// Used by useAuth: the raw stored text stays the same until the user really changes
export const getUserRaw = () => localStorage.getItem(USER)
export function subscribeAuth(callback) {
  window.addEventListener(EVENT, callback)
  window.addEventListener('storage', callback) // sign-in or sign-out in another tab
  return () => {
    window.removeEventListener(EVENT, callback)
    window.removeEventListener('storage', callback)
  }
}

export const hasUsedFreeDemo = (examId) => read(USED, []).includes(examId)

export function markFreeDemoUsed(examId) {
  const used = read(USED, [])
  if (!used.includes(examId)) localStorage.setItem(USED, JSON.stringify([...used, examId]))
}

export const canTakeDemo = (examId) => isLoggedIn() || !hasUsedFreeDemo(examId)

export const rememberAdminPath = (path) => {
  try {
    if (typeof path !== 'string') return
    const clean = path.split('?')[0].split('#')[0]
    if (ALLOWED_ADMIN_PATHS.has(clean)) {
      sessionStorage.setItem(ADMIN_PATH, clean)
    } else {
      sessionStorage.removeItem(ADMIN_PATH)
    }
  } catch {}
}

export const lastAdminPath = () => {
  try {
    const saved = sessionStorage.getItem(ADMIN_PATH)
    return saved && ALLOWED_ADMIN_PATHS.has(saved) ? saved : '/admin/enquiries'
  } catch {
    return '/admin/enquiries'
  }
}