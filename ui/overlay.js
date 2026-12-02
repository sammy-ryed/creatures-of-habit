import { connect, petImage } from './store.js'

const bridge = window.companion
const button = document.querySelector('#pet')
const sprite = document.querySelector('#sprite')
const bubble = document.querySelector('#bubble')
const pixelCanvas = document.createElement('canvas')
const context = pixelCanvas.getContext('2d', { willReadFrequently: true })
let dispatch, pointer, active, alpha, lastLine, tapTimer, hideTimer
function openStudio() {
  if (bridge) bridge.openStudio()
  else location.assign('./index.html')
}
function bubbleDuration() {
  clearTimeout(hideTimer)
  bubble.hidden = false
  hideTimer = setTimeout(() => { bubble.hidden = true; setActive(false) }, 11000)
}
function render({ state }) {
  const src = petImage(state)
  if (sprite.getAttribute('src') !== src) sprite.src = src
  button.setAttribute('aria-label', 'Pet ' + state.name)
  if (lastLine !== state.lastLine) {
    lastLine = state.lastLine
    bubble.textContent = lastLine.length > 72 ? lastLine.slice(0, 69) + '…' : lastLine
    bubble.title = lastLine + ' · Open studio'
    button.classList.remove('hello')
    void button.offsetWidth
    button.classList.add('hello')
    bubbleDuration()
  }
}
function setActive(value) {
  if (active === value || pointer) return
  active = value
  bridge?.setInteractive(value)
}
sprite.addEventListener('load', () => {
  const scale = Math.min(1, 256 / Math.max(sprite.naturalWidth, sprite.naturalHeight))
  pixelCanvas.width = Math.max(1, Math.round(sprite.naturalWidth * scale))
  pixelCanvas.height = Math.max(1, Math.round(sprite.naturalHeight * scale))
  try {
    context.drawImage(sprite, 0, 0, pixelCanvas.width, pixelCanvas.height)
    alpha = context.getImageData(0, 0, pixelCanvas.width, pixelCanvas.height)
  } catch { alpha = null }
})
function hitPet(x, y) {
  const bounds = button.getBoundingClientRect()
  if (x < bounds.left || y < bounds.top || x >= bounds.right || y >= bounds.bottom) return false
  if (!alpha) return true
  const scale = Math.min(bounds.width / alpha.width, bounds.height / alpha.height)
  const px = Math.floor((x - bounds.left - (bounds.width - alpha.width * scale) / 2) / scale)
  const py = Math.floor((y - bounds.top - (bounds.height - alpha.height * scale) / 2) / scale)
  return px >= 0 && py >= 0 && px < alpha.width && py < alpha.height && alpha.data[(py * alpha.width + px) * 4 + 3] > 24
}
function hit(x, y) {
  const bounds = bubble.getBoundingClientRect()
  return (!bubble.hidden && x >= bounds.left && x < bounds.right && y >= bounds.top && y < bounds.bottom) || hitPet(x, y)
}
window.addEventListener('mousemove', event => setActive(hit(event.clientX, event.clientY)))
document.addEventListener('mouseleave', () => setActive(false))
bubble.addEventListener('click', openStudio)
button.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openStudio() }
})
button.addEventListener('pointerdown', event => {
  if (pointer || event.button !== 0 || !hitPet(event.clientX, event.clientY)) return
  event.preventDefault()
  button.setPointerCapture(event.pointerId)
  pointer = { id: event.pointerId, x: event.screenX, y: event.screenY, dragged: false }
  bridge?.dragStart()
})
button.addEventListener('pointermove', event => {
  if (pointer?.id !== event.pointerId) return
  if (Math.hypot(event.screenX - pointer.x, event.screenY - pointer.y) >= 4) pointer.dragged = true
  if (pointer.dragged) bridge?.dragMove()
})
function release(event) {
  if (pointer?.id !== event.pointerId) return
  const tapped = !pointer.dragged && event.type === 'pointerup'
  bridge?.dragEnd()
  pointer = undefined
  if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId)
  setActive(hit(event.clientX, event.clientY))
  if (!tapped) return
  if (tapTimer) {
    clearTimeout(tapTimer); tapTimer = undefined; openStudio()
  } else {
    tapTimer = setTimeout(() => { tapTimer = undefined; dispatch?.('tap') }, 260)
  }
}
button.addEventListener('pointerup', release)
button.addEventListener('pointercancel', release)
button.addEventListener('lostpointercapture', release)
window.addEventListener('contextmenu', event => { event.preventDefault(); if (bridge) bridge.showMenu(); else openStudio() })
dispatch = await connect(render)
