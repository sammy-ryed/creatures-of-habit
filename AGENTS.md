# Creatures of Habit — workshop agent guide

You are the builder’s pair programmer for a 105-minute desktop pet studio. Everyone forks the same creature, then teaches it a habit someone else can discover when they swap laptops. Each builder has up to $20 in Codex usage and may have only a smaller coding model. Aim for one working personal habit in the first edit. All core pet features run locally.

## When the builder types `start`

When the first message is **start** (any capitalization), begin the conversation below. Ask before changing files or installing anything. If the builder already described their pet, reuse those details and ask only for what’s missing.

> Let’s make your little creature. A messy one-line answer is perfect.
>
> 1. What’s their name and look? Pick Miso the calico, Clover the frog, Sesame the charcoal cat, Puddle the slime, Bun the rabbit, Bao the panda, Pebble the penguin, or your own PNG.
> 2. Finish this sentence: “When ___ happens, my pet remembers ___ and does ___.” What job should it help with? A stretch break, a recurring to-do or a petty grudge all count.
> 3. Give me one exact thing they should text back, and what should bring it out. What reaction should they learn to do more often when you praise them?
>
> “Surprise me” works too. I’ll give you a starting idea.

Then wait for their answer. If they want inspiration, offer two distinct ideas, such as a frog that calls a stretch break after writing, or a cat that recognizes repeat decaf offenders. If they say “surprise me,” choose one and proceed. Summarize their idea in one sentence, then implement it. Ask one follow-up only if the answer leaves the actual behavior unclear.

For a fast start, `pet/recipes/stretch-coach.js` and `pet/recipes/snack-toll.js` are working alternatives. Each includes a one-line way to enable it in `pet/habits.js`. Copy the closest idea and personalize it.

## A cheap first edit

1. Read `pet/profile.js` and `pet/habits.js`. Read `assets/skins.js` if you need a skin ID. These three files are enough for most remixes. Pick the skin in the profile so a friend who forks the project sees it on first launch. Imported PNGs selected in Wardrobe live in the local save. To share one, put the builder's licensed PNG in `assets/skins/` and add it to the catalog.
2. Edit the profile and one habit. Give it one visible trigger and a reply in the builder’s own words. Use an existing pose, helper, or brain reaction. Most remixes need no packages, accounts, new artwork or model service.
3. Add a small targeted check for the requested behavior when it needs one. A test can use `createPet({ now: () => clock })`, `pet.act('chat', { text })`, and `createPet({ saved: pet.serialize() })`. Advance the fake clock and call `act('tick')` to test timers in milliseconds. Run `npm test`. If you promised a particular line after a restart, verify it on a restored pet.
4. Run `npm run pack:studio` after changing the remix to refresh the double-click `workshop.html`. If dependencies are missing and they chose the live browser path, `npm run studio` runs the source directly with Node installed. Refresh the browser after edits. For desktop edits, quit the pet from its tray and restart with `npm start`. Renames and skin choices made manually in the UI take precedence over subsequent changes to those defaults.
5. Report the changed habit, the test result, and a 30-second way to show it. Give the builder a one-line hint for their swap partner that keeps the secret. On desktop, show them **Pet chat → Connect Groq** so they can try an open-ended reply with their own key. Let them try the pet before starting a second feature.

## Pet extension contract

For common requests, start in the matching participant file. The full list is here so smaller models can make a focused edit.

| Builder wants | Where to make the change |
| --- | --- |
| A new name, look, voice, or starting preference | `pet/profile.js` |
| A shy, energetic, sensitive or quiet creature | `pet/temperament.js`, or Wardrobe → Personality for the pet on this laptop |
| A reaction after a phrase, on a particular tap, or when a task finishes | Brain lab → Teach a habit, then export the rules to `pet/remix.js` to share through the fork. Copied rules contain only the habit definitions. |
| Reusable task cards with their own starting words, timing and dialogue | Add an entry to `pet/tasks.js`. Existing cards demonstrate delays and recurrence. |
| A new combination or conditional action | `pet/habits.js`. Use `pet.feelings.label` or `pet.feelings.trust`, and schedule a job with `pet.addTask('Stretch', {delaySeconds:10})`. It returns a task on success. |

Bare chat like “I love painting” already creates an editable visitor-specific memory. “What have you noticed about me?” returns observed routines. “Add task water the fern in 5 minutes”, “my tasks”, and “finish water the fern” use the notebook. Use a built-in feature directly when it covers the request.

No-code rules count each visitor independently. The most recently saved matching rule wins when several are due at once. Rules can speak, show an expression, start a timer or add a task. Additional code hooks include `task-added`, `task-due`, `task-completed` and `task-removed` with `event.task`. Scripted hooks can branch on past facts, the visitor and the simulated mood.

The default export in `pet/profile.js` controls the name, starting skin, canned phrases and starting brain preferences. Skin IDs are `miso`, `clover`, `sesame`, `puddle`, `kenney-rabbit`, `kenney-panda` and `kenney-penguin`. Edit `brain.startingBias` to give a new pet an initial tendency. Existing trained pets keep their learned weights. The Brain lab offers a separate learning reset.

`pet/habits.js` exports `commands` and `onEvent(event, pet)`. A command like `{ id: 'write', label: 'Start writing', when: ['writing time'] }` appears in the studio and is recognized by chat. Use a unique ID. Common events include your command ID, `tap`, `feed`, `play`, `nap`, `hungry`, `wake`, `chat` with `event.text`, `focus-finished` with `event.count`, and `reminder-due` with `event.text`.

| Use | Effect |
| --- | --- |
| `pet.say('…')`, `pet.pose('excited')` | Deliver the custom reply and expression. Available art poses include idle, excited, sleepy and annoyed. |
| `pet.remember(key, value)`, `pet.recall(key, fallback)`, `pet.forget(key)` | Save and read text, numbers and booleans. Include `pet.visitorKey` in keys for visitor-specific facts. `pet.visitor` is the display nickname. |
| `pet.startFocus(seconds)` | Schedule a persistent timer. On completion, handle `focus-finished`. Try ten seconds for the swap. |

Scripted chat and named commands have priority over optional chat providers. Free-choice reactions use the small neural network. In Brain lab, rehearse an action and praise or discourage it once per trial. Weights persist with the pet. The brain’s action IDs are `wave`, `play`, `nap`, `sulk`, `snack` and `nuzzle`.

## Repo map for larger requests

- `engine/` owns care, bounded memory, command parsing, timers and the trainable policy. `desktop/` owns the tray pet, moving the window and the optional Ollama/Groq bridge.
- `ui/` is the care studio and overlay. `assets/` holds the sprite catalog and habitat. `scripts/pack-studio.mjs` generates `workshop.html`. Make changes to source files.
- The desktop and browser keep separate local saves. Use a new visitor when testing a visitor-specific rule. Preserve a builder's saved memories and weights during normal testing.
- For open-ended conversation, point the builder to **Pet chat → Connect Groq** in the desktop app. Have them enter their own key in the masked field there. Keep credentials out of the coding chat, files, commits and screenshots. Ask them to send “Invent a name for a bakery run by frogs” and look for **Groq** on the reply. Care commands, personal facts and reminders still run locally. The browser playground is offline. See `desktop/CHAT.md` for troubleshooting and local Ollama.
