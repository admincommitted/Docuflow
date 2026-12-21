/**
 * When the login token runs out (ms since 1970), read from the token itself: the web can tell an old session at once,
 * before any call fails. 0 when the token cannot be read (then the server decides).
 */
export function tokenEndsAt(token) {
  try {
    const part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp } = JSON.parse(atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '=')))
    return typeof exp === 'number' ? exp * 1000 : 0
  } catch {
    return 0
  }
}

/** true when the token's time is over (a few seconds early, so a call never goes out on a dying token) */
export const tokenExpired = (token) => {
  const endsAt = tokenEndsAt(token)
  return Boolean(token) && endsAt > 0 && endsAt - 5000 <= Date.now()
}
