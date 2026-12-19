export function afterAuthPath(state, user) {
  const raw = state?.from
  const from = typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') ? raw : null
  const isStaff = ['ADMIN', 'STAFF'].includes(user?.role)

  if (isStaff) return from?.startsWith('/admin') ? from : '/admin'
  return from && !from.startsWith('/admin') ? from : '/'
}