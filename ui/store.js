import { createPet } from '../engine/pet.js'
import { skins } from '../assets/skins.js'

const slot = 'creatures-of-habit.studio.v1'

export function availableSkins(state) {
  return state.customSkin ? [...skins, { id: 'custom', name: state.customSkin.name, src: state.customSkin.src, description: 'Your imported artwork' }] : skins
}

export function visiblePose(state) {
  if (state.sleepUntil > Date.now()) return 'sleepy'
  const recent = state.journal.at(-1)
  if (state.feelings && (!recent || Date.now() - recent.at > 12000)) {
    return { Wary:'annoyed', Lonely:'sleepy', Sleepy:'sleepy', Playful:'excited', Affectionate:'excited' }[state.feelings.label] || 'idle'
  }
  return { happy:'excited', sleeping:'sleepy', nap:'sleepy', sulk:'annoyed', wave:'excited' }[state.pose] || state.pose
}

export function petImage(state, showPose = true) {
  const skin = availableSkins(state).find(item => item.id === state.skin) || skins[0]
  const pose = visiblePose(state)
  return (showPose && skin.poses?.[pose]) || skin.src
}

export async function connect(render) {
  if (window.companion) {
    let updates = 0
    const unsubscribe = window.companion.onSnapshot(snapshot => {
      updates++
      render(snapshot)
    })
    const snapshot = await window.companion.getSnapshot()
    if (!updates) render(snapshot)
    window.addEventListener('pagehide', unsubscribe, { once: true })
    return (type, payload = {}) => window.companion.act(type, payload)
  }

  let storageError = ''
  let pet = createPet()
  let lastWrite = null
  function readLatest() {
    try {
      const current = localStorage.getItem(slot)
      if (current !== lastWrite) {
        pet = createPet({ saved: JSON.parse(current || 'null') })
        lastWrite = current
      }
    } catch { storageError = 'Local save unavailable' }
  }
  const show = () => render({ state: pet.state, brain: pet.inspectBrain(), commands: pet.commands, provider: { id: 'local' }, storageError })
  function save() {
    const serialized = JSON.stringify(pet.serialize())
    if (serialized === lastWrite && !storageError) return
    try {
      localStorage.setItem(slot, serialized)
      lastWrite = serialized
      storageError = ''
    } catch { storageError = 'Changes are only saved for this visit' }
  }
  function inOrder(change) {
    const work = () => {
      readLatest()
      change?.()
      save()
      show()
    }
    if (!navigator.locks) return work()
    return navigator.locks.request(slot, work).catch(error => {
      // Some file:// viewers block cross-tab locks while still allowing a
      // locally opened workshop to run in this tab.
      if (error.name === 'SecurityError') return work()
      throw error
    })
  }
  await inOrder()
  function act(type, payload = {}) {
    return inOrder(() => pet.act(type, payload))
  }
  function sync(event) {
    if (event.key !== slot) return
    readLatest()
    show()
  }
  window.addEventListener('storage', sync)
  const timer = window.setInterval(() => {
    if (!document.hidden) act('tick')
  }, 5000)
  window.addEventListener('pagehide', () => {
    window.clearInterval(timer)
    window.removeEventListener('storage', sync)
  }, { once: true })
  return act
}
