/** Local session helpers — host identity must not be overwritten by guest joins. */

export function loadHostSession(code) {
  try {
    const raw = localStorage.getItem(`santa-host-${code}`)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function saveHostSession(code, data) {
  localStorage.setItem(`santa-host-${code}`, JSON.stringify({ ...data, code }))
}

export function loadMemberSession(code) {
  try {
    const raw = localStorage.getItem(`santa-member-${code}`)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function saveMemberSession(code, { memberToken, name }) {
  localStorage.setItem(
    `santa-member-${code}`,
    JSON.stringify({ memberToken, name, code }),
  )
}

/** Only reuse a prior token when rejoining the same roster name. */
export function priorTokenForName(code, name) {
  const prior = loadMemberSession(code)
  if (!prior?.memberToken || !prior?.name || !name) return null
  if (prior.name.casefold?.() === name.casefold?.()) return prior.memberToken
  if (prior.name.toLowerCase() === name.toLowerCase()) return prior.memberToken
  return null
}
