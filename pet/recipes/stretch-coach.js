// To try this recipe, replace pet/habits.js with the following line:
// export { commands, onEvent } from './recipes/stretch-coach.js'
export const commands = [
  { id: 'writing-time', label: 'Start writing', when: ['writing time'] },
  { id: 'quick-sprint', label: 'Try a ten-second sprint', when: ['tiny sprint'] },
]

export function onEvent(event, pet) {
  if (event.type === 'writing-time' || event.type === 'quick-sprint') {
    pet.startFocus(event.type === 'quick-sprint' ? 10 : 25 * 60)
    pet.pose('sleepy')
    pet.say('I have put my paws on silent. Go write.')
  }
  if (event.type === 'focus-finished') {
    pet.remember('writing sprints', event.count)
    pet.pose('excited')
    pet.say(event.count === 2 ? 'That’s two. Uncurl your spine.' : 'Pencils down. Give your shoulders a stretch!')
  }
}
