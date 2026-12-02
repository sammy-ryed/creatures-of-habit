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

export const UNITS = [20, 32, 16, ACTIONS.length]
export const PARAMETERS = UNITS.slice(1).reduce((sum, size, i) => sum + size * (UNITS[i] + 1), 0)
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const careResponses = {
  snack: { event: 'feed', reason: 'I asked for a snack, and my visitor fed me.' },
  nuzzle: { event: 'tap', reason: 'I nuzzled my visitor, and they tapped me back.' },
}
const learningRate = () => clamp(Number(profile.brain?.learningRate) || 0.07, 0.001, 0.2)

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

function validLayers(layers, inputs = UNITS[0]) {
  return Array.isArray(layers) && layers.length === UNITS.length - 1 &&
    layers.every((layer, i) => Array.isArray(layer) && layer.length === UNITS[i + 1] &&
      layer.every(row => Array.isArray(row) && row.length === (i === 0 ? inputs : UNITS[i]) + 1 &&
        row.every(n => Number.isFinite(n) && Math.abs(n) <= 8)))
}

export function restoreBrain(saved) {
  const legacy = saved?.version === 1 && validLayers(saved.layers, 16)
  const usable = legacy || saved?.version === 2 && validLayers(saved.layers)
  const layers = usable ? [...saved.layers] : initialLayers()
  if (legacy) {
    // Insert four neutral weights before each bias. Every old connection,
    // including its learned bias, keeps exactly the value the visitor trained.
    layers[0] = layers[0].map(row => [...row.slice(0, -1), 0, 0, 0, 0, row.at(-1)])
  }
  const normalize = entry => {
    if (!entry || !Number.isInteger(entry.index) || !ACTIONS[entry.index] ||
        !Array.isArray(entry.input) || entry.input.length !== (legacy ? 16 : UNITS[0]) ||
        !entry.input.every(n => Number.isFinite(n) && n >= 0 && n <= 1)) return null
    return { index: entry.index, input: legacy ? [...entry.input, 0.5, 0.5, 0.32, 0] : [...entry.input] }
  }
  const choice = usable ? normalize(saved.lastDecision) : null
  const pending = choice && !legacy && saved.lastDecision.pendingCare
  const pendingCare = pending && careResponses[ACTIONS[choice.index].id] &&
    Number.isFinite(pending.at) && pending.at >= 0 && typeof pending.visitor === 'string'
    ? { at: pending.at, visitor: pending.visitor.slice(0, 64) } : null
  const experience = usable && Array.isArray(saved.experience) ? saved.experience.slice(-24).flatMap(sample => {
    const valid = normalize(sample)
    return valid && typeof sample.positive === 'boolean' ? [{ ...valid, positive: sample.positive }] : []
  }) : []
  return {
    version: 2, layers, experience,
    lessons: usable && Number.isSafeInteger(saved.lessons) ? Math.max(0, saved.lessons) : 0,
    careLessons: usable && Number.isSafeInteger(saved.careLessons) ? Math.max(0, saved.careLessons) : 0,
    lastCareAction: usable && Object.hasOwn(careResponses, saved.lastCareAction) ? saved.lastCareAction : null,
    lastDecision: choice ? { ...choice, rated: saved.lastDecision.rated === true, pendingCare } : null,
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
    state.feelings.valence, state.feelings.arousal, state.feelings.trust, state.feelings.solitude,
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
  // Bodily drives and social comfort provide a starting instinct. Training
  // learns the residual preference on top of it in this particular situation.
  const [fullness, energy, joy] = input
  const [valence, arousal, trust, solitude] = input.slice(16)
  const instinct = [
    0.3 * solitude, arousal * joy, 1.5 * (1 - energy) + 0.3 * (1 - arousal),
    0.8 * (1 - valence), 1.8 * (1 - fullness) ** 2, 0.8 * trust + 0.5 * solitude,
  ]
  const scores = activations.at(-1).map((score, i) => score + instinct[i])
  const max = Math.max(...scores)
  const exp = scores.map(n => Math.exp(n - max))
  const total = exp.reduce((a, b) => a + b, 0)
  return { activations, probabilities: exp.map(n => n / total) }
}

export function choose(brain, input, random, requestedId, naturalContext) {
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
  const pendingCare = naturalContext && !requestedId && careResponses[ACTIONS[index].id] ? naturalContext : null
  brain.lastDecision = { index, input, rated: false, pendingCare }
  return ACTIONS[index]
}

function updateWeights(brain, step, positive, rate) {
  const { activations, probabilities } = forward(brain, step.input)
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
}

export function learn(brain, positive) {
  const step = brain.lastDecision
  if (!step || step.rated) return false
  const rate = learningRate()
  // Interleave one older context with the new lesson. Cycling through the
  // buffer makes practice reproducible and helps retain earlier preferences.
  if (brain.experience.length) {
    const previous = brain.experience[(brain.lessons * 7) % brain.experience.length]
    updateWeights(brain, previous, previous.positive, rate * 0.15)
  }
  updateWeights(brain, step, positive, rate)
  brain.experience.push({ index: step.index, input: [...step.input], positive })
  if (brain.experience.length > 24) brain.experience.shift()
  step.rated = true
  brain.lessons++
  return true
}

// The visitor gave the pet the particular response its spontaneous gesture
// invited. This weak reinforcement leaves an explicit rating available.
export function learnFromCare(brain, event, visitor, at) {
  const decision = brain.lastDecision
  const pending = decision?.pendingCare
  if (!pending) return false
  if (at < pending.at || at - pending.at > 90_000) {
    decision.pendingCare = null
    return false
  }
  const action = ACTIONS[decision.index].id
  if (pending.visitor !== visitor || careResponses[action]?.event !== event) return false
  updateWeights(brain, decision, true, learningRate() * 0.2)
  brain.careLessons++
  brain.lastCareAction = action
  decision.pendingCare = null
  return true
}

export function inspect(brain, currentInput) {
  const last = brain.lastDecision
  const input = last?.input ?? currentInput
  const { probabilities } = forward(brain, input)
  const recent = brain.experience.at(-1)
  const context = input[0] < 0.35 ? 'low fullness' : input[1] < 0.3 ? 'low energy'
    : input[19] > 0.6 ? 'time alone' : input[16] < 0.47 ? 'feeling wary'
    : input[17] > 0.62 ? 'playful energy' : input[18] > 0.55 ? 'a familiar visitor' : 'a settled mood'
  return {
    actions: ACTIONS.map((action, i) => ({ ...action, probability: probabilities[i] })),
    units: [...UNITS], parameters: PARAMETERS, lessons: brain.lessons,
    canRate: Boolean(last && !last.rated), lastAction: last ? ACTIONS[last.index].id : null,
    context: (last ? 'The last choice reflects ' : 'The current odds reflect ') + context + '.',
    experienceCount: brain.experience.length,
    lastLesson: recent ? ACTIONS[recent.index].label + (recent.positive ? ' was praised.' : ' was discouraged.') : '',
    careLessons: brain.careLessons, lastCareLesson: careResponses[brain.lastCareAction]?.reason ?? '',
  }
}
