import { useCallback, useMemo, useState } from 'react'

// Per user, per list (Import / Export), kept in this browser only: which columns show and in what order, and the
// saved views (filters + columns under a name). No server table.

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // a full or blocked storage only loses the preference
  }
}

const columnsKey = (userId, type) => `docuflow-columns-${userId || 'me'}-${type}`
const viewsKey = (userId, type) => `docuflow-views-${userId || 'me'}-${type}`

/**
 * columns: [{ key, header, hiddenByDefault }] that the user may move / hide (S.No, tick and Info stay first).
 * prefs = { order: [key], hidden: [key] }; a column the saved order does not know (new) goes right after the column it follows by default.
 */
export function useColumnPrefs(userId, type, columns) {
  const storageKey = columnsKey(userId, type)
  const [prefs, setPrefsState] = useState(() => read(storageKey, null))
  const setPrefs = useCallback(
    (next) => {
      setPrefsState(next)
      if (next) write(storageKey, next)
      else localStorage.removeItem(storageKey)
    },
    [storageKey],
  )

  const ordered = useMemo(() => {
    const known = new Map(columns.map((column) => [column.key, column]))
    const order = (prefs?.order || []).filter((key) => known.has(key))
    columns.forEach((column, index) => {
      if (!order.includes(column.key))
        order.splice(index ? order.indexOf(columns[index - 1].key) + 1 : 0, 0, column.key)
    })
    const hidden = new Set(prefs?.hidden ?? columns.filter((column) => column.hiddenByDefault).map((c) => c.key))
    // a column added after the prefs were saved keeps its own default
    if (prefs?.hidden)
      for (const column of columns)
        if (column.hiddenByDefault && !(prefs.order || []).includes(column.key)) hidden.add(column.key)
    return order.map((key) => ({ ...known.get(key), visible: !hidden.has(key) }))
  }, [columns, prefs])

  const save = (list) =>
    setPrefs({ order: list.map((column) => column.key), hidden: list.filter((c) => !c.visible).map((c) => c.key) })

  return {
    columns: ordered,
    visibleKeys: ordered.filter((column) => column.visible).map((column) => column.key),
    prefs,
    setPrefs,
    toggle: (key) =>
      save(ordered.map((column) => (column.key === key ? { ...column, visible: !column.visible } : column))),
    move: (from, to) => {
      if (to < 0 || to >= ordered.length || from === to) return
      const list = [...ordered]
      const [moved] = list.splice(from, 1)
      list.splice(to, 0, moved)
      save(list)
    },
    reset: () => setPrefs(null),
  }
}

/** Saved views: [{ name, filters, quickFilter, chips, columns }] newest first. */
export function useSavedViews(userId, type) {
  const storageKey = viewsKey(userId, type)
  const [views, setViews] = useState(() => read(storageKey, []))
  const store = (next) => {
    setViews(next)
    write(storageKey, next)
  }
  return {
    views,
    save: (view) => store([view, ...views.filter((item) => item.name.toLowerCase() !== view.name.toLowerCase())]),
    remove: (name) => store(views.filter((item) => item.name !== name)),
  }
}
