const apiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '')

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (!apiUrl) {
    throw new Error('VITE_API_URL is not configured')
  }

  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  const payload = (await response.json()) as T & { error?: string }

  if (!response.ok) {
    throw new Error(payload.error ?? `Request failed (${response.status})`)
  }

  return payload
}
