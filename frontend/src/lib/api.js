const rawBase = import.meta.env.VITE_API_URL
export const BASE =
  rawBase !== undefined
    ? rawBase.replace(/\/+$/, '')
    : import.meta.env.DEV
      ? 'http://localhost:4000'
      : ''

export class ApiError extends Error {
  constructor(message, status, fieldErrors) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  let res
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      credentials: 'include', // sends and receives the session cookie
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('Cannot reach the server. Please try again.', 0)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong.', res.status, data.errors)
  return data
}