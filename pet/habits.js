// Add an entry to give the studio a new menu action. "when" optionally lists
// chat commands that trigger it. Each visitor's nickname is normalized for you.
export const commands = [
  { id: 'coffee', label: 'Offer coffee', when: ['give coffee', 'coffee'] },
  { id: 'decaf', label: 'Offer decaf', when: ['give decaf', 'decaf'] },
]

// say() handles the event, so a scripted promise always gets the last word.
// Built-in events are listed in AGENTS.md. Helpers include say, pose, remember,
// recall, forget, and startFocus(seconds). Keep new behavior in this file.
export function onEvent(event, pet) {
  const grudge = 'decaf:' + pet.visitorKey
  if (event.type === 'decaf') {
    pet.remember(grudge, true)
    pet.pose('sleepy')
    pet.say('Decaf. I see. I am writing this down, ' + pet.visitor + '.')
  }
  if (event.type === 'coffee') {
    const suspicious = pet.recall(grudge)
    pet.pose(suspicious ? 'annoyed' : 'excited')
    pet.say(suspicious ? 'You drink it first, ' + pet.visitor + '.' : 'For me? Proper coffee royalty.')
  }
}
