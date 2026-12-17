/**
 * Colours for older browsers (Chrome / Edge before 111, e.g. Chrome 109, the last one on Windows 7).
 *
 * Tailwind v4 and our theme build colours with color-mix(...) and oklch(...). Old browsers do not know these, so the
 * colour is dropped: table heads lose their tint and text, "/10" tints become full colour, red / amber turn black.
 * Here, only in such a browser, every rule that uses them is copied into one extra <style> with the colour worked out
 * in plain rgb, in the same @layer / @media so it wins over the rule it replaces. Theme changes, dark mode and pages
 * that bring their own CSS run it again. Modern browsers never run any of this.
 *
 * To try it in a new browser: localStorage.setItem('df-legacy-colors', '1') and reload.
 */

const STYLE_ID = 'df-legacy-colors'
// the build (target chrome109) also writes Tailwind's colours as lab(); Chrome 109 knows none of these
const COLOR_FUNCTIONS = /(color-mix|oklch|oklab|lch|lab)\(/i

const forced = () => {
  try {
    return localStorage.getItem(STYLE_ID) === '1'
  } catch {
    return false
  }
}

export const needsLegacyColors = () =>
  typeof window !== 'undefined' &&
  (forced() || !(window.CSS && CSS.supports('color', 'color-mix(in srgb, red 50%, blue)')))

/* ---------- small text helpers ---------- */

// index of the bracket that closes the one at `open`
function closingIndex(text, open) {
  let depth = 0
  for (let index = open; index < text.length; index += 1) {
    if (text[index] === '(') depth += 1
    else if (text[index] === ')') {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

// split on `separator` outside brackets
function splitTop(text, separator) {
  const parts = []
  let depth = 0
  let start = 0
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (char === '(') depth += 1
    else if (char === ')') depth -= 1
    else if (char === separator && depth === 0) {
      parts.push(text.slice(start, index))
      start = index + 1
    }
  }
  parts.push(text.slice(start))
  return parts
}

class Unresolved extends Error {}

// var(--name, fallback) -> its value on <html>
function resolveVars(text, depth = 0) {
  if (depth > 12) throw new Unresolved()
  let out = ''
  let rest = text
  for (;;) {
    const at = rest.search(/var\(/i)
    if (at < 0) return out + rest
    const open = at + 3
    const close = closingIndex(rest, open)
    if (close < 0) throw new Unresolved()
    const [name, ...fallback] = splitTop(rest.slice(open + 1, close), ',')
    let value = getComputedStyle(document.documentElement).getPropertyValue(name.trim()).trim()
    if (!value && fallback.length) value = fallback.join(',').trim()
    if (!value) throw new Unresolved()
    out += rest.slice(0, at) + resolveVars(value, depth + 1)
    rest = rest.slice(close + 1)
  }
}

/* ---------- colour maths ---------- */

let canvas = null
const known = new Map()

// a colour the browser itself understands (hex, rgb, hsl, names) -> [r, g, b, a] (0-255, alpha 0-1), drawn on a
// 1 x 1 canvas so the answer is always sRGB bytes
function browserColor(text) {
  if (known.has(text)) return known.get(text)
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
  }
  const context = canvas.getContext('2d', { willReadFrequently: true })
  // a colour the canvas cannot read leaves fillStyle unchanged: try it on two different starting colours
  context.fillStyle = '#000'
  context.fillStyle = text
  const first = context.fillStyle
  context.fillStyle = '#fff'
  context.fillStyle = text
  if (first !== context.fillStyle) throw new Unresolved()
  context.clearRect(0, 0, 1, 1)
  context.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data
  const color = [r, g, b, Math.round((a / 255) * 1000) / 1000]
  known.set(text, color)
  return color
}

const toByte = (linear) => {
  const value = linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055
  return Math.round(Math.min(1, Math.max(0, value)) * 255)
}

function oklabToRgb(l, a, b) {
  const l1 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m1 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s1 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    toByte(4.0767416621 * l1 - 3.3077115913 * m1 + 0.2309699292 * s1),
    toByte(-1.2684380046 * l1 + 2.6097574011 * m1 - 0.3413193965 * s1),
    toByte(-0.0041960863 * l1 - 0.7034186147 * m1 + 1.707614701 * s1),
  ]
}

// CIE lab (D50) -> sRGB bytes
function labToRgb(l, a, b) {
  const e = 216 / 24389
  const k = 24389 / 27
  const fy = (l + 16) / 116
  const fx = fy + a / 500
  const fz = fy - b / 200
  const x = (fx ** 3 > e ? fx ** 3 : (116 * fx - 16) / k) * 0.96422
  const y = l > k * e ? fy ** 3 : l / k
  const z = (fz ** 3 > e ? fz ** 3 : (116 * fz - 16) / k) * 0.82521
  // D50 -> D65 (Bradford), then to linear sRGB
  const X = 0.9554734527 * x - 0.0230985369 * y + 0.0632593087 * z
  const Y = -0.028369707 * x + 1.009995458 * y + 0.021041399 * z
  const Z = 0.0123140017 * x - 0.0205076964 * y + 1.3303659366 * z
  return [
    toByte(3.2409699419 * X - 1.5373831776 * Y - 0.4986107603 * Z),
    toByte(-0.9692436363 * X + 1.8759675015 * Y + 0.0415550574 * Z),
    toByte(0.0556300797 * X - 0.2039769589 * Y + 1.0569715142 * Z),
  ]
}

const numberOf = (token, percentScale = 1) =>
  token.endsWith('%') ? (parseFloat(token) / 100) * percentScale : parseFloat(token)

// oklch / oklab (L 0-1) and lch / lab (L 0-100), each as "L x y / A"
function okColor(kind, inside) {
  const [channels, alphaText] = inside.split('/')
  const [first, second, third] = channels.trim().split(/\s+/)
  const cie = kind === 'lab' || kind === 'lch'
  const lightness = cie ? parseFloat(first) : numberOf(first)
  const scale = cie ? (kind === 'lab' ? 125 : 150) : 0.4
  let a = numberOf(second, scale)
  let b = numberOf(third, scale)
  if (kind === 'oklch' || kind === 'lch') {
    const hue = ((parseFloat(third) || 0) * Math.PI) / 180
    const chroma = a
    a = chroma * Math.cos(hue)
    b = chroma * Math.sin(hue)
  }
  const alpha = alphaText ? numberOf(alphaText.trim()) : 1
  return [...(cie ? labToRgb(lightness, a, b) : oklabToRgb(lightness, a, b)), alpha]
}

// "red 40%" -> { color, percent }
function mixPart(part) {
  const text = part.trim()
  const end = text.match(/\s(-?[\d.]+)%$/)
  const start = text.match(/^(-?[\d.]+)%\s/)
  if (end) return { color: text.slice(0, end.index), percent: parseFloat(end[1]) }
  if (start) return { color: text.slice(start[0].length), percent: parseFloat(start[1]) }
  return { color: text, percent: null }
}

// color-mix(in <space>, A p%, B q%) — mixed in sRGB with premultiplied alpha (close enough to oklab for UI tints)
function mixColor(inside) {
  const [, first, second] = splitTop(inside, ',')
  if (!second) throw new Unresolved()
  const one = mixPart(first)
  const two = mixPart(second)
  let p1 = one.percent
  let p2 = two.percent
  if (p1 == null && p2 == null) p1 = p2 = 50
  else if (p1 == null) p1 = 100 - p2
  else if (p2 == null) p2 = 100 - p1
  const sum = p1 + p2
  if (sum <= 0) throw new Unresolved()
  const scale = Math.min(sum, 100) / 100
  const w1 = p1 / sum
  const w2 = p2 / sum
  const c1 = colorOf(one.color)
  const c2 = colorOf(two.color)
  const alpha = c1[3] * w1 + c2[3] * w2
  const channel = (index) => (alpha ? (c1[index] * c1[3] * w1 + c2[index] * c2[3] * w2) / alpha : 0)
  return [Math.round(channel(0)), Math.round(channel(1)), Math.round(channel(2)), alpha * scale]
}

// a colour text (vars already filled in) -> [r, g, b, a]
function colorOf(raw) {
  const text = raw.trim()
  const name = text.match(/^(color-mix|oklch|oklab|lch|lab)\(/i)?.[1].toLowerCase()
  if (!name) return text.toLowerCase() === 'transparent' ? [0, 0, 0, 0] : browserColor(text)
  const close = closingIndex(text, name.length)
  const inside = text.slice(name.length + 1, close)
  return name === 'color-mix' ? mixColor(inside) : okColor(name, inside)
}

const written = ([r, g, b, a]) =>
  a >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${Math.round(a * 1000) / 1000})`

// replaces each color-mix / oklch / oklab in a value by plain rgb
function plainValue(value) {
  let out = ''
  let rest = value
  for (;;) {
    const at = rest.search(COLOR_FUNCTIONS)
    if (at < 0) return out + rest
    const open = rest.indexOf('(', at)
    const close = closingIndex(rest, open)
    if (close < 0) throw new Unresolved()
    out += rest.slice(0, at) + written(colorOf(resolveVars(rest.slice(at, close + 1))))
    rest = rest.slice(close + 1)
  }
}

/* ---------- reading the style sheets ---------- */

let rules = null // [{ selector, wrappers, declarations: [{ name, value, important }] }]

const isColorSupports = (condition) => /color-mix|oklch|oklab|\blch\(|\blab\(|in lab|in oklab/i.test(condition)

function readDeclarations(cssText) {
  return splitTop(cssText, ';')
    .map((part) => {
      const colon = part.indexOf(':')
      if (colon < 0) return null
      let value = part.slice(colon + 1).trim()
      const important = /!important\s*$/i.test(value)
      if (important) value = value.replace(/!important\s*$/i, '').trim()
      return { name: part.slice(0, colon).trim(), value, important }
    })
    .filter((item) => item && item.name && COLOR_FUNCTIONS.test(item.value))
}

function walk(list, wrappers, found) {
  for (const rule of Array.from(list)) {
    if (typeof CSSStyleRule !== 'undefined' && rule instanceof CSSStyleRule) {
      const body = rule.style.cssText
      if (!COLOR_FUNCTIONS.test(body)) continue
      const declarations = readDeclarations(body)
      if (declarations.length) found.push({ selector: rule.selectorText, wrappers, declarations })
    } else if (typeof CSSLayerBlockRule !== 'undefined' && rule instanceof CSSLayerBlockRule) {
      walk(rule.cssRules, rule.name ? [...wrappers, `@layer ${rule.name}`] : wrappers, found)
    } else if (typeof CSSMediaRule !== 'undefined' && rule instanceof CSSMediaRule) {
      walk(rule.cssRules, [...wrappers, `@media ${rule.media.mediaText}`], found)
    } else if (typeof CSSSupportsRule !== 'undefined' && rule instanceof CSSSupportsRule) {
      // a colour feature test is exactly what this browser fails: copy its rules without it
      const condition = rule.conditionText
      walk(rule.cssRules, isColorSupports(condition) ? wrappers : [...wrappers, `@supports ${condition}`], found)
    } else if (typeof CSSImportRule !== 'undefined' && rule instanceof CSSImportRule && rule.styleSheet) {
      const layer = rule.layerName ? [...wrappers, `@layer ${rule.layerName}`] : wrappers
      safeRules(rule.styleSheet, (inner) => walk(inner, layer, found))
    }
  }
}

function safeRules(sheet, onRules) {
  try {
    if (sheet.cssRules) onRules(sheet.cssRules)
  } catch {
    // a sheet from another site (Google fonts) cannot be read; it has no colours of ours
  }
}

function readRules() {
  const found = []
  for (const sheet of Array.from(document.styleSheets)) {
    if (sheet.ownerNode?.id === STYLE_ID) continue
    safeRules(sheet, (list) => walk(list, [], found))
  }
  return found
}

/* ---------- writing the plain colours ---------- */

function styleElement() {
  let element = document.getElementById(STYLE_ID)
  if (!element) {
    element = document.createElement('style')
    element.id = STYLE_ID
  }
  // always last in <head>, after every sheet it replaces
  if (element !== document.head.lastElementChild) document.head.appendChild(element)
  return element
}

function build() {
  const element = styleElement()
  // read the real values, not the ones this sheet wrote for the old theme
  if (element.sheet) element.sheet.disabled = true
  rules ??= readRules()
  const blocks = []
  for (const rule of rules) {
    const lines = []
    for (const declaration of rule.declarations) {
      try {
        lines.push(`${declaration.name}:${plainValue(declaration.value)}${declaration.important ? ' !important' : ''}`)
      } catch {
        // a value that needs the element's own variables: left as it is
      }
    }
    if (!lines.length) continue
    let block = `${rule.selector}{${lines.join(';')}}`
    for (const wrapper of [...rule.wrappers].reverse()) block = `${wrapper}{${block}}`
    blocks.push(block)
  }
  element.textContent = blocks.join('\n')
  if (element.sheet) element.sheet.disabled = false
}

let scheduled = 0

/** Works the colours out again (after a theme change). Does nothing in a browser that knows color-mix. */
export function refreshLegacyColors({ reread = false } = {}) {
  if (!needsLegacyColors()) return
  if (reread) rules = null
  cancelAnimationFrame(scheduled)
  scheduled = requestAnimationFrame(() => {
    try {
      build()
    } catch (failure) {
      console.warn('Old-browser colours could not be set', failure)
    }
  })
}

/** Starts it once: now, and again whenever a page adds its own style sheet. */
export function startLegacyColors() {
  if (!needsLegacyColors()) return
  document.documentElement.dataset.legacyColors = 'on'
  const again = () => refreshLegacyColors({ reread: true })
  new MutationObserver((changes) => {
    for (const change of changes) {
      for (const node of change.addedNodes) {
        if (node.id === STYLE_ID) continue
        if (node.tagName === 'LINK') node.addEventListener('load', again, { once: true })
        if (node.tagName === 'STYLE' || node.tagName === 'LINK') again()
      }
    }
  }).observe(document.head, { childList: true })
  if (document.readyState === 'complete') again()
  else window.addEventListener('load', again, { once: true })
  again()
}
