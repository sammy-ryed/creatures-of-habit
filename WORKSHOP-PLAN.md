# Running Creatures of Habit

Thursday, 3 December 2026 · 4:45–6:30 PM IST. Everyone gets the same desktop pet, an hour to change it with Codex, and a laptop swap to see who can guess what the others taught theirs. [Session listing](https://luma.com/ymhph9vn)

## Before everyone arrives

- Share the [fork link](https://github.com/sammy-ryed/creatures-of-habit/fork). Ask attendees to install Node.js 22.12 or newer, clone their fork and run `npm ci` and `npm start` once while they have good Wi-Fi. The desktop runtime downloads on first use.
- Bring an extracted copy of the repo and its `workshop.html`. That file runs offline in a modern browser by double-clicking. The live source studio, `npm run studio`, needs only Node and is particularly convenient while editing. Start with whichever entry point already works on an attendee’s machine.
- In a clean copy, open Codex, type **start**, and try the remix on the smaller model actually available to an attendee. Record the account balance before and after the edit and one correction. A useful rehearsal target is $10, leaving half of the $20 available for further iterations. The pet’s local runtime uses zero tokens.
- Verify that a tap gets a reaction, that dragging moves the desktop pet above the taskbar, and that the save survives a restart. A Windows desktop smoke check is included. Try the browser path first on a platform you haven’t tested.
- For the Groq demo, have each participant create their own key, open **Pet chat → Connect Groq** in the desktop habitat, and enter it there. Ask “Invent a name for a bakery run by frogs” and check for **Groq** on the reply. Before swapping laptops, participants can disconnect to stop using their account. The built-in chat, memory and tasks continue to work. [Create a key](https://console.groq.com/keys) · [Setup and troubleshooting](desktop/CHAT.md)

## A one-minute mystery pet

1. Introduce yourself using **Visiting as** or “My name is Sam.”
2. Offer regular coffee. Let someone see how friendly the creature is. Then offer decaf. Do something else for a moment.
3. Offer regular coffee again as Sam. The pet asks you to drink it first.
4. Change to a different visitor and offer regular coffee. Ask the room what changed. This also works after closing the app and coming back.

For a second demo, say “I love painting” and ask “What do I like?” Then play together and read the pet's mood on Habitat. Open **Brain lab**, practice Nuzzle and praise it to show how its reaction odds change. For a no-code build, use **Teach a habit** to turn “tea time” into a custom line and a “Stretch in 10 seconds” task. The new item appears in **Tasks**, then the pet speaks up when it comes due.

## Run of show · IST

| Time | What the room does | Finish line |
| --- | --- | --- |
| 4:45–4:55 | Perform the mystery pet and invite guesses. | Everyone knows the game they’ll play at the end. |
| 4:55–5:05 | Fork, launch and choose a sprite. Move anyone stuck on desktop installation into the offline playground. | Everyone can feed or tap their creature. |
| 5:05–5:15 | Open the fork in Codex, type **start**, and answer the opening questions. | Each person has a look, a trigger, a memory and a line of dialogue. |
| 5:15–5:50 | Build one habit with the smaller model. Run it, inspect what actually happened, then ask for one correction if needed. | Each pet has a visible personal behavior. |
| 5:50–6:05 | Test a second visitor or restart. Try a ten-second reminder. Early finishers can train a preference. | A stranger can trigger a reaction in under a minute. |
| 6:05–6:25 | Swap laptops in pairs, or a trio for an odd number. Give one hint about what to try and let the visitor guess. Rotate once. | Each builder hears what someone inferred from their pet. |
| 6:25–6:30 | Reveal the rules. Save the changes in everyone’s forks. | Attendees leave with a pet they can keep using. |

## If someone draws a blank

- **A useful frog.** “When I type ‘writing time’, start a focus timer. When it ends, remember how many sprints I’ve finished. After the second one say ‘That’s two. Uncurl your spine.’”
- **A needy slime.** “Remember how many times the same visitor taps me. On their third tap, ask for a snack. After they feed me, forgive them.”
- **A judgmental cat.** “Remember who gave me decaf. Treat them with suspicion until they apologize in chat.” The fork already knows the first half.

For a small remix, the agent can edit `pet/profile.js` and `pet/habits.js`, run `npm test`, then rebuild the double-click copy with `npm run pack:studio`. A builder close to the budget can change the strings and menu actions in those two files by hand. The [agent guide](AGENTS.md) lists each helper.
