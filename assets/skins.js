import { assetURL } from './url.js'

const png = name => assetURL('assets/skins/' + name + '.png')

function original(id, name, description) {
  const src = png(id)
  const poses = Object.fromEntries(['excited', 'sleepy', 'annoyed'].map(pose => [pose, png(`${id}-${pose}`)]))
  return { id, name, description, src, poses: { ...poses, idle: src }, license: 'CC0', creator: 'Creatures of Habit' }
}

function guest(animal, name, description) {
  const id = `kenney-${animal}`
  return { id, name, description, src: png(id), license: 'CC0', creator: 'Kenney', source: 'https://kenney.nl/assets/animal-pack' }
}

export const skins = [
  original('miso', 'Miso', 'A calico with a crooked little smile.'),
  original('clover', 'Clover', 'A pond frog who loves a slow afternoon.'),
  original('sesame', 'Sesame', 'A charcoal cat with silver whiskers.'),
  original('puddle', 'Puddle', 'A blue raindrop growing a tiny leaf.'),
  guest('rabbit', 'Bun', 'A round rabbit by Kenney.'),
  guest('panda', 'Bao', 'A pocket-sized panda by Kenney.'),
  guest('penguin', 'Pebble', 'A little penguin by Kenney.'),
]
