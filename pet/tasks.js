// Copy a card to teach the pet another job. Times are in seconds. All fields
// after title are optional. A card can be started from Tasks or by its phrase.
export default [
  {
    id: 'stretch-break',
    label: 'Stretch break',
    title: 'Stretch my shoulders',
    triggers: ['stretch break', 'look after my shoulders'],
    delaySeconds: 10,
    dueLine: 'Paw check, {visitor}. Roll those shoulders with me?',
    doneLine: 'Good stretch! My whiskers feel taller already.',
    duePose: 'excited',
  },
  {
    id: 'water-buddy',
    label: 'Water buddy',
    title: 'Take a sip of water',
    triggers: ['be my water buddy'],
    repeatSeconds: 30 * 60,
    dueLine: 'Sip with me, {visitor}. I brought the tiny cup.',
    doneLine: 'Cheers! We’ve done this {count} time(s).',
  },
]
