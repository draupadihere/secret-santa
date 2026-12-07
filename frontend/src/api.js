const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')

function apiUrl(path) {
  return `${API_BASE}${path}`
}

async function request(path, options = {}) {
  const res = await fetch(apiUrl(path), {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail = data.detail
    const message = Array.isArray(detail)
      ? detail.map((d) => d.msg || JSON.stringify(d)).join('; ')
      : detail || data.message || 'Request failed'
    throw new Error(message)
  }
  return data
}

export function localDraw(names) {
  return request('/api/local-draw', {
    method: 'POST',
    body: JSON.stringify({ names }),
  })
}

export function createRoom(names) {
  return request('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({ names }),
  })
}

export function getRoom(code) {
  return request(`/api/rooms/${encodeURIComponent(code)}`)
}

export function joinRoom(code, name, memberToken) {
  return request(`/api/rooms/${encodeURIComponent(code)}/join`, {
    method: 'POST',
    body: JSON.stringify({ name, memberToken: memberToken || null }),
  })
}

export function drawRoom(code, hostToken) {
  return request(`/api/rooms/${encodeURIComponent(code)}/draw`, {
    method: 'POST',
    body: JSON.stringify({ hostToken }),
  })
}

export function reshuffleRoom(code, hostToken) {
  return request(`/api/rooms/${encodeURIComponent(code)}/reshuffle`, {
    method: 'POST',
    body: JSON.stringify({ hostToken }),
  })
}

export function revealSanta(code, memberToken) {
  return request(`/api/rooms/${encodeURIComponent(code)}/reveal`, {
    method: 'POST',
    body: JSON.stringify({ memberToken }),
  })
}

export function roomSocketUrl(code, role, token) {
  const params = new URLSearchParams({ role, token })
  const path = `/ws/${encodeURIComponent(code)}?${params}`

  if (API_BASE) {
    const base = new URL(API_BASE)
    const proto = base.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${proto}//${base.host}${path}`
  }

  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
  return `${proto}://${window.location.host}${path}`
}
