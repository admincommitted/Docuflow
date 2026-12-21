/** When the login token runs out (ms since 1970), read from the token itself; 0 when it cannot be read. */
export function tokenEndsAt(token) {
  try {
    const part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp } = JSON.parse(atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '=')))
    return typeof exp === 'number' ? exp * 1000 : 0
  } catch {
    return 0
  }
}

/** true when the token's time is over: the app opens on the login page instead of failing calls */
export const tokenExpired = (token) => {
  const endsAt = tokenEndsAt(token)
  return Boolean(token) && endsAt > 0 && endsAt - 5000 <= Date.now()
}
