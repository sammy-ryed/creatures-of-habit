# Creatures of Habit

A tiny creature lives above your desktop clock. Feed it, introduce yourself, give it decaf twice and see what happens. Each fork starts with Miso. The habit it develops is up to you.

![Miso and the care studio](docs/studio.png)

## Fork it and type `start`

1. [Fork the starter](https://github.com/sammy-ryed/creatures-of-habit/fork) and clone your fork. You can also use **Code → Download ZIP** and extract it.
2. Open the **whole folder** in Codex. Start a new chat and type **`start`**. The [workshop agent guide](AGENTS.md) prompts you for a look, a habit, what your pet should remember, and a line only your pet would say.
3. Ask for one habit and try it. Your agent edits [the profile](pet/profile.js) and [the habits](pet/habits.js). The first edit can be as small as “When someone offers Clover decaf, remember their name. Next time they offer coffee, ask them to take the first sip.”

## Meet your pet

**Zero-install playground.** [Download the standalone workshop](https://github.com/sammy-ryed/creatures-of-habit/releases/download/workshop-start/workshop.html), or double-click `workshop.html` in your extracted fork. Open it in a modern browser to pick a pet, feed it, chat, and train it offline. Use the same browser and file location to keep using its save. Rebuild the copy in your fork to include your own code changes.

**Live browser studio.** With Node.js 22.12 or newer installed, run `npm run studio` from the folder and open the address printed in the terminal. It works straight from the source with no package installation. Refresh the page to try edits. Rebuild the double-click copy after a remix with `npm ci` and `npm run pack:studio`.

**Desktop companion.** Install Node.js 22.12 or newer, then run these commands in the folder. The first launch downloads the Electron runtime, so do this once before the café.

```sh
npm ci
npm start
```

The first launch opens the care studio and a floating pet above the bottom-right corner of your usable screen. Drag the creature to move it. A tap gets a reaction. Double-click the pet or click its speech bubble to open the studio. Its tray menu lets you feed it, bring it back to the corner, or quit. Close the studio to leave the pet on your desktop. After changing the code, quit the tray pet and run `npm start` again. Desktop and browser pets keep separate local saves.

### Things to try before the swap

| In the studio | Try this |
| --- | --- |
| **Habitat** | Feed, play, nap, or click the creature for a reaction. When fullness drops far enough, it asks for a snack. |
| **Pet chat** | Type “My name is Noor”, then “My favorite snack is dosa”. Reopen the app and ask “What’s my favorite snack?” Change visitor and ask again. |
| **Reminders** | Type “Remind me in 10 seconds to stretch” or “Focus 25 minutes”. The pet delivers the reminder in its speech bubble and chat. An overdue reminder arrives on the next tick after you reopen it. |
| **Wardrobe** | Pick one of seven free skins or import your own transparent PNG. Changing the skin keeps the same pet, memories and brain. [Sprite sources and licenses](ASSETS.md) |
| **Brain lab** | Choose Nuzzle, try it, then praise it. Watch its odds change. Repeat with a different reaction and discourage it. Each decision accepts one lesson. |
| **Memories** | Inspect facts and recent moments, add a memory, or forget one. Try **Offer decaf** and **Offer coffee** as two different visitors. |

### What the brain learns

Every copy starts with the same neural network. Sixteen inputs describe care needs, recent behavior and context. Two hidden layers of 32 and 16 neurons feed six choices: wave, play, nap, sulk, ask for food or nuzzle. Praise and discouragement update all three sets of weights. The pet saves all 1,174 parameters on the laptop. Scripted promises such as timers still run when due. Facts like “Noor likes dosa” live in the pet’s separate memory so it can recall them exactly.

### The $20 workshop budget

Computing a reaction, training, drawing the pet, remembering a visitor and chatting with the built-in replies use **zero model tokens**. Codex credits pay for the coding conversation. Pick a look for free, describe one change, test it locally, then ask for one correction. The starter works without access to any specific Codex model. Actual coding spend depends on the session.

If you want a working habit to edit by hand, pick the [stretch coach](pet/recipes/stretch-coach.js) or [snack toll](pet/recipes/snack-toll.js). Each recipe opens with the line that switches it on.

For open-ended replies, connect an optional **local Ollama model** or your own **Groq API key** to the desktop version. Groq usage follows the limits on your Groq account. The built-in pet works offline and needs neither. [Optional chat setup](desktop/CHAT.md)

## Workshop host

Run `npm test` for the engine, learning, persistence and provider checks. Run `npm run test:desktop` on a graphical desktop for the two-launch Electron smoke test. The [host run of show](WORKSHOP-PLAN.md) includes a one-minute swap demo. Code is MIT-licensed. Asset and font terms are listed in [ASSETS.md](ASSETS.md).
