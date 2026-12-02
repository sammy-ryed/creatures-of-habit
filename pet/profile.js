// Start here. A builder can change these values before the first launch.
// Identity and appearance choices made in the studio are kept in the local save.
export default {
  name: 'Miso',
  skin: 'miso',
  phrases: {
    hello: 'Oh hi. I saved you the warm side of the screen.',
    fed: 'A snack for me? I shall write a glowing review.',
    hungry: 'Psst. My tummy is making dial-up noises. Snack?',
    play: 'That was an extremely important little adventure.',
    nap: 'Putting my thoughts in airplane mode. Zzz.',
    wake: 'Back from a very small dream.',
    wave: 'Oh! It’s you. Hi hi hi.',
    sulk: 'I require a dramatic moment by the clock.',
    snack: 'A tiny snack would improve this situation.',
    nuzzle: 'Consider this a very small hug.',
    focus: 'I’ll keep watch. You take the first word.',
    finish: 'Time! Stretch your paws. You earned this.',
    praised: 'Oh! I’ll try to do that again.',
    discouraged: 'Noted. I can try something else next time.',
  },
  brain: {
    enabled: true,
    learningRate: 0.07,
    // Higher values make a reaction more likely before the first lesson.
    startingBias: { wave: 0.2, play: 0.1, nap: 0, sulk: -0.3, snack: -0.1, nuzzle: 0.2 },
  },
}
