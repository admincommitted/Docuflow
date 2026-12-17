/**
 * Array methods newer than Chrome 109 (the last Chrome on Windows 7). A library in the menus / selects calls
 * toSorted; without these an old browser stops with "toSorted is not a function". Added only where missing.
 */
const define = (name, method) => {
  if (!Array.prototype[name]) {
    Object.defineProperty(Array.prototype, name, { value: method, writable: true, configurable: true })
  }
}

define('toSorted', function toSorted(compare) {
  return Array.prototype.slice.call(this).sort(compare)
})
define('toReversed', function toReversed() {
  return Array.prototype.slice.call(this).reverse()
})
define('toSpliced', function toSpliced(...args) {
  const copy = Array.prototype.slice.call(this)
  copy.splice(...args)
  return copy
})
define('with', function withItem(index, value) {
  const copy = Array.prototype.slice.call(this)
  copy[index < 0 ? copy.length + index : index] = value
  return copy
})
