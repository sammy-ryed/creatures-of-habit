// To try this recipe, replace pet/habits.js with the following line:
// export { commands, onEvent } from './recipes/snack-toll.js'
export const commands = []

export function onEvent(event, pet) {
  const key = 'taps from ' + pet.visitorKey
  if (event.type === 'tap') {
    const taps = pet.recall(key, 0) + 1
    pet.remember(key, taps)
    pet.pose(taps < 3 ? 'excited' : 'annoyed')
    pet.say(taps < 3 ? 'Boop accepted.' : pet.visitor + ', the third boop has a snack toll.')
  }
  if (event.type === 'feed' && pet.recall(key, 0) >= 3) {
    pet.forget(key)
    pet.pose('excited')
    pet.say('Debt forgiven. You may boop again.')
  }
}
