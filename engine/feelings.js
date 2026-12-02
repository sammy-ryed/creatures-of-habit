import traits from '../pet/temperament.js'

const minute = 60_000
const unit = (n, fallback) => Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback
const trait = (state, name) => unit(state.temperament?.[name], unit(traits[name], 0.5))
export function cleanTemperament(input) {
  return Object.fromEntries(['sociability', 'playfulness', 'sensitivity']
    .filter(key => Number.isFinite(input?.[key]))
    .map(key => [key, unit(input[key], 0.5)]))
}
const visitorKey = state => state.visitor.trim().normalize('NFKC').toLowerCase()
const events = {
  feed: [0.13, -0.06, 0.05, 'A shared snack made me feel looked after.'],
  play: [0.2, 0.24, 0.045, 'We just played together and I still have the zoomies.'],
  nap: [0.06, -0.3, 0.015, 'I found a quiet spot for a little rest.'],
  wake: [0.06, 0.08, 0, 'I just woke up. Everything feels fresh.'],
  tap: [0.025, 0.055, 0.012, 'A familiar little tap caught my attention.'],
  chat: [0.045, 0.025, 0.018, 'Someone stopped to talk to me.'],
  praise: [0.22, 0.09, 0.06, 'You liked what I tried. I feel braver.'],
  discourage: [-0.25, 0.12, -0.025, 'My last choice did not land. I need a moment.'],
  'focus-finished': [0.14, 0.1, 0.025, 'We finished a focus sprint together.'],
  'task-completed': [0.19, 0.12, 0.035, 'We got something off our list!'],
}

export function restoreFeelings(raw, at) {
  const timestamp = value => Number.isFinite(value) ? Math.min(at, Math.max(0, value)) : at
  return {
    valence: unit(raw?.valence, 0.66), arousal: unit(raw?.arousal, 0.45),
    trust: unit(raw?.trust, 0.32), solitude: unit(raw?.solitude, 0),
    lastContact: timestamp(raw?.lastContact), updatedAt: timestamp(raw?.updatedAt),
    lastImpulse: timestamp(raw?.lastImpulse), eventAt: timestamp(raw?.eventAt),
    eventReason: typeof raw?.eventReason === 'string' ? raw.eventReason.slice(0, 160) : '',
    bonds: Array.isArray(raw?.bonds) ? raw.bonds.slice(-32)
      .filter(b => typeof b?.key === 'string' && Number.isFinite(b.trust))
      .map(b => ({ key: b.key.slice(0, 64), trust: unit(b.trust, 0.32) })) : [],
  }
}

export function updateFeelings(state, at, event) {
  const f = state.feelings
  const key = visitorKey(state)
  const bond = f.bonds.find(b => b.key === key)
  f.trust = bond?.trust ?? 0.32
  const elapsed = Math.max(0, at - f.updatedAt) / minute
  const hoursAlone = Math.max(0, at - f.lastContact) / (60 * minute)
  if (elapsed >= 1 || event) {
    f.solitude = unit(hoursAlone / (3.5 - 2 * trait(state, 'sociability')), 0)
    const weight = 1 - Math.exp(-Math.min(elapsed, 1440) / 38)
    const comfort = (state.needs.joy + state.needs.fullness) / 200
    const baseline = 0.32 + 0.34 * comfort + 0.12 * f.trust - 0.24 * f.solitude
    f.valence += (baseline - f.valence) * weight
    const resting = state.sleepUntil > at
    const energy = resting ? 0.12 : 0.18 + 0.32 * state.needs.energy / 100 + 0.1 * trait(state, 'playfulness')
    f.arousal += (energy - f.arousal) * weight
    f.updatedAt = at
  }
  const impulse = Object.hasOwn(events, event) && events[event]
  if (impulse) {
    const strength = 0.65 + trait(state, 'sensitivity') * 0.7
    f.valence = unit(f.valence + impulse[0] * strength, 0.5)
    f.arousal = unit(f.arousal + impulse[1] * (event === 'play' ? 0.65 + trait(state, 'playfulness') : 1), 0.5)
    f.trust = unit(f.trust + impulse[2], 0.32)
    if (bond || impulse[2]) {
      f.bonds = f.bonds.filter(b => b.key !== key).slice(-31)
      f.bonds.push({ key, trust: f.trust })
    }
    f.eventAt = f.lastContact = at
    f.solitude = 0
    f.eventReason = impulse[3]
  }
  let label = 'Content', reason = 'A full tummy and familiar surroundings feel good.'
  if (state.sleepUntil > at || state.needs.energy < 26) {
    label = 'Sleepy'; reason = state.sleepUntil > at ? 'I am curled up for a nap.' : 'I have used up most of my energy.'
  } else if (state.needs.fullness <= 35) {
    label = 'Hungry'; reason = 'It has been a while since my last snack.'
  } else if (f.solitude > 0.64) {
    label = 'Lonely'; reason = 'Our last visit feels a long time ago.'
  } else if (f.valence < 0.47) {
    label = 'Wary'; reason = 'I am taking a little time to settle.'
  } else if (f.arousal > 0.62 && f.valence > 0.65) {
    label = 'Playful'; reason = 'I have energy to spare and good company.'
  } else if (f.trust >= 0.55 && f.valence >= 0.62) {
    label = 'Affectionate'; reason = 'I am starting to feel at home with ' + state.visitor + '.'
  } else if (f.arousal < 0.34) {
    label = 'Calm'; reason = 'Everything is quiet and I feel settled.'
  }
  f.label = label
  f.reason = f.eventReason && at - f.eventAt < 8 * minute && ['Content', 'Playful', 'Wary', 'Affectionate', 'Calm'].includes(label)
    ? f.eventReason : reason
  return f
}

export function canActOnItsOwn(state, at) {
  const quiet = Number(traits.quietMinutes)
  return !state.focus && state.sleepUntil <= at && Number.isFinite(quiet) && quiet > 0 &&
    at - Math.max(state.feelings.lastContact, state.feelings.lastImpulse) >= Math.max(1, quiet) * minute
}
