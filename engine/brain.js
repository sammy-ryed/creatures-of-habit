import profile from '../pet/profile.js'

// A fully connected policy network. All weights are small plain number arrays
// so the same file can be saved by Electron or the browser without conversion.
export const ACTIONS = [
  { id: 'wave', label: 'Wave', pose: 'happy' },
  { id: 'play', label: 'Play', pose: 'excited' },
  { id: 'nap', label: 'Nap', pose: 'sleepy' },
  { id: 'sulk', label: 'Sulk', pose: 'annoyed' },
  { id: 'snack', label: 'Ask for food', pose: 'hungry' },
  { id: 'nuzzle', label: 'Nuzzle', pose: 'happy' },
]

export const UNITS = [16, 32, 16, ACTIONS.length]
export const PARAMETERS = UNITS.slice(1).reduce((sum, size, i) => sum + size * (UNITS[i] + 1), 0)
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))

function initialLayers() {
  // The same inherited brain goes into each egg. Its owner's feedback shapes it.
  let seed = 1729
  const draw = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  return UNITS.slice(1).map((size, layer) => {
    const inputs = UNITS[layer]
    const scale = Math.sqrt(6 / (inputs + size))
    return Array.from({ length: size }, (_, i) => {
      const row = Array.from({ length: inputs }, () => (2 * draw() - 1) * scale)
      row.push(layer === 2 ? Number(profile.brain?.startingBias?.[ACTIONS[i].id]) || 0 : 0)
      return row
    })
  })
}

function validLayers(layers) {
  return Array.isArray(layers) && layers.length === UNITS.length - 1 &&
    layers.every((layer, i) => Array.isArray(layer) && layer.length === UNITS[i + 1] &&
      layer.every(row => Array.isArray(row) && row.length === UNITS[i] + 1 &&
        row.every(n => Number.isFinite(n) && Math.abs(n) <= 8)))
}

export function restoreBrain(saved) {
  const usable = saved?.version === 1 && validLayers(saved.layers)
  const choice = usable ? saved.lastDecision : null
  const validChoice = choice && Number.isInteger(choice.index) && ACTIONS[choice.index] &&
    Array.isArray(choice.input) && choice.input.length === UNITS[0] &&
    choice.input.every(n => Number.isFinite(n) && n >= 0 && n <= 1)
  return {
    version: 1,
    layers: usable ? saved.layers : initialLayers(),
    lessons: usable && Number.isSafeInteger(saved.lessons) ? Math.max(0, saved.lessons) : 0,
    lastDecision: validChoice ? { index: choice.index, input: choice.input, rated: choice.rated === true } : null,
  }
}

export function features(state, trigger, at) {
  const n = state.needs
  const day = new Date(at).getHours() / 24 * 2 * Math.PI
  return [
    n.fullness / 100, n.energy / 100, n.joy / 100,
    Math.min(state.stats.feeds / 12, 1), Math.min(state.stats.plays / 12, 1),
    Math.min(state.stats.naps / 12, 1), Math.min(state.stats.sprints / 6, 1),
    Number(state.visitor !== 'Friend'), Number(Boolean(state.focus)),
    Number(state.pose === 'sleepy'), Number(trigger === 'tap'), Number(trigger === 'train'),
    Number(trigger === 'chat'), Math.min(state.memories.length / 15, 1),
    (1 + Math.sin(day)) / 2, (1 + Math.cos(day)) / 2,
  ]
}

function forward(brain, input) {
  const activations = [input]
  for (const [i, layer] of brain.layers.entries()) {
    const previous = activations[i]
    const outputs = layer.map(row => {
      let sum = row[previous.length]
      for (let j = 0; j < previous.length; j++) sum += previous[j] * row[j]
      return i === brain.layers.length - 1 ? sum : Math.tanh(sum)
    })
    activations.push(outputs)
  }
  const scores = activations.at(-1)
  const max = Math.max(...scores)
  const exp = scores.map(n => Math.exp(n - max))
  const total = exp.reduce((a, b) => a + b, 0)
  return { activations, probabilities: exp.map(n => n / total) }
}

export function choose(brain, input, random, requestedId) {
  const { probabilities } = forward(brain, input)
  let index = ACTIONS.findIndex(action => action.id === requestedId)
  if (index === -1) {
    let sample = random()
    index = probabilities.length - 1
    for (let i = 0; i < probabilities.length; i++) {
      sample -= probabilities[i]
      if (sample < 0) { index = i; break }
    }
  }
  brain.lastDecision = { index, input, rated: false }
  return ACTIONS[index]
}

export function learn(brain, positive) {
  const step = brain.lastDecision
  if (!step || step.rated) return false
  const { activations, probabilities } = forward(brain, step.input)
  const rate = clamp(Number(profile.brain?.learningRate) || 0.07, 0.001, 0.2)
  let delta = probabilities.map((p, i) => ((i === step.index ? 1 : 0) - p) * (positive ? 1 : -1))
  for (let i = brain.layers.length - 1; i >= 0; i--) {
    const previous = activations[i]
    const layer = brain.layers[i]
    // Propagate through the old weights before changing them.
    const upstream = i > 0 ? previous.map((value, j) =>
      (1 - value * value) * layer.reduce((total, row, k) => total + row[j] * delta[k], 0)) : []
    for (const [k, row] of layer.entries()) {
      for (let j = 0; j < previous.length; j++) {
        row[j] = clamp(row[j] + rate * delta[k] * previous[j], -8, 8)
      }
      row[previous.length] = clamp(row[previous.length] + rate * delta[k], -8, 8)
    }
    delta = upstream
  }
  step.rated = true
  brain.lessons++
  return true
}

export function inspect(brain, currentInput) {
  const last = brain.lastDecision
  const { probabilities } = forward(brain, last?.input ?? currentInput)
  return {
    actions: ACTIONS.map((action, i) => ({ ...action, probability: probabilities[i] })),
    units: [...UNITS], parameters: PARAMETERS, lessons: brain.lessons,
    canRate: Boolean(last && !last.rated), lastAction: last ? ACTIONS[last.index].id : null,
  }
}
