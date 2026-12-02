# Creatures of Habit

A tiny creature lives above your desktop clock. Feed it, introduce yourself, give it decaf twice and see what happens. Each fork starts with Miso. The habit it develops is up to you.

![Miso and the care studio](docs/studio.png)

## Fork it and type `start`

1. [Fork the starter](https://github.com/sammy-ryed/creatures-of-habit/fork) and clone your fork. You can also use **Code → Download ZIP** and extract it.
2. Open the **whole folder** in Codex. Start a new chat and type **`start`**. The [workshop agent guide](AGENTS.md) prompts you for a look, a habit, what your pet should remember, and a line only your pet would say.
3. Ask for one habit and try it. Your agent edits [the profile](pet/profile.js) and [the habits](pet/habits.js). The first edit can be as small as “When someone offers Clover decaf, remember their name. Next time they offer coffee, ask them to take the first sip.”

## Meet your pet

**Zero-install playground.** [Download the latest standalone workshop](https://github.com/sammy-ryed/creatures-of-habit/releases/latest/download/workshop.html), or double-click `workshop.html` in your extracted fork. Open it in a modern browser to pick a pet, feed it, chat, and train it offline. Use the same browser and file location to keep using its save. Rebuild the copy in your fork to include your own code changes.

**Live browser studio.** With Node.js 22.12 or newer installed, run `npm run studio` from the folder and open the address printed in the terminal. It works straight from the source with no package installation. Refresh the page to try edits. Rebuild the double-click copy after a remix with `npm ci` and `npm run pack:studio`.

**Desktop companion.** Install Node.js 22.12 or newer, then run these commands in the folder. The first launch downloads the Electron runtime, so do this once before the café.

```sh
npm ci
npm start
```

The first launch opens the care studio and a floating pet above the bottom-right corner of your usable screen. Drag the creature to move it. A tap gets a reaction. Double-click the pet or click its speech bubble to open the studio. Its tray menu lets you feed it, bring it back to the corner, or quit. Close the studio to leave the pet on your desktop. After changing the code, right-click the pet and choose **Restart after edits**. When upgrading from the first release, choose **Quit Creatures of Habit**, then run `npm start`. Desktop and browser pets keep separate local saves.

### Chat with Groq

1. Create your own key in the [Groq console](https://console.groq.com/keys).
2. In the **desktop** habitat, open **Pet chat → Connect Groq**, enter the key in the masked field, and choose **Test and connect**. The pet tests it with a short request. The key lasts until you disconnect or quit the app.
3. Ask **“Invent a name for a bakery run by frogs.”** Look for **Groq** on the reply. Then try **“My favorite snack is dosa”** to teach the pet something it remembers locally.

Groq offers a rate-limited free plan. It uses your own Groq account, independently of your workshop Codex credits. The browser playground and the desktop's built-in voice both work offline. [Groq free-plan limits](https://console.groq.com/docs/rate-limits) · [Chat setup and troubleshooting](desktop/CHAT.md)

### Things to try before the swap

| In the studio | Try this |
| --- | --- |
| **Habitat** | Feed, play, nap, or click the creature for a reaction. When fullness drops far enough, it asks for a snack. |
| **Pet chat** | Type “My name is Noor”, then “My favorite snack is dosa”. Reopen the app and ask “What’s my favorite snack?” Change visitor and ask again. |
| **Automatic memory** | Say “I love painting” or “I’m working on a zine”. Ask “What do I like?” or “What am I working on?” After three similar care interactions, ask “What have you noticed about me?” Check the memory book to see where a fact came from, correct it, or forget it. |
| **Tasks** | Type “Add task water my fern tomorrow at 4:30 pm” or “Remind me every 30 minutes to stretch”. Mark it complete in the notebook or say “Finish water my fern”. Each visitor has their own list. Due tasks appear in chat and the desktop bubble while the pet runs and are checked again when it reopens. |
| **Reminders** | Type “Remind me in 10 seconds to stretch” or “Focus 25 minutes”. The pet delivers the reminder in its speech bubble and chat. An overdue reminder arrives on the next tick after you reopen it. |
| **Wardrobe** | Pick one of seven free skins or import your own transparent PNG. Changing the skin keeps the same pet, memories and brain. [Sprite sources and licenses](ASSETS.md) |
| **Brain lab** | Choose Nuzzle, try it, then praise it. Watch its odds change. Repeat with a different reaction and discourage it. Each decision accepts one lesson. |
| **Teach a habit** | In Brain lab, pick “I say a phrase”, enter “tea break”, set the reply, and choose **Add a task** with “Stretch in 10 seconds”. Save and say “tea break” in chat. Change the trigger count to two for a habit that fires every second time per visitor. Share the rules with a friend using **Share or import habits**. |
| **Memories** | Inspect facts and recent moments, add a memory, or forget one. Try **Offer decaf** and **Offer coffee** as two different visitors. |

### What the brain learns

Every pet has a simulated mood and a bond with each visitor. Feeding it, leaving it alone, playing, and giving feedback affect how it feels and how it behaves. The Habitat shows a mood and the reason behind it. Tune sociability, playfulness and sensitivity in **Wardrobe → Personality**.

Twenty inputs describe care needs, context, emotional tone, energy of the mood, trust and time alone. Two hidden layers of 32 and 16 neurons feed six reactions. The 1,302-parameter policy combines these learned preferences with drives such as hunger, then samples an action. Praise and discouragement also revisit an earlier training example to help retain previous lessons. It can choose an occasional reaction during quiet time. A save from the first workshop keeps its 1,174 original parameters and its memories when opened in this version.

### Make the creature your own

Its everyday choices also give it feedback. Feed it shortly after it chooses to ask for food, or tap it after it chooses to nuzzle, and it learns a little from the response. Brain lab shows these care lessons separately. Deliberate praise and discouragement have a stronger effect.

Use the habit editor and personality controls for local changes. To give everyone who forks your pet the same defaults, change the small files in [pet/](pet/). Put exported habit rules in [remix.js](pet/remix.js), name and dialogue in [profile.js](pet/profile.js), personality in [temperament.js](pet/temperament.js), and reusable routines in [tasks.js](pet/tasks.js). For behaviors that need code, [habits.js](pet/habits.js) has hooks for chat, care, tasks and timers. The [agent guide](AGENTS.md) shows how to wire them together.

### The $20 workshop budget

Computing a reaction, training, drawing the pet, remembering a visitor and chatting with the built-in replies use **zero model tokens**. Codex credits pay for the coding conversation. Pick a look for free, describe one change, test it locally, then ask for one correction. The starter works without access to any specific Codex model. Actual coding spend depends on the session.

If you want a working habit to edit by hand, pick the [stretch coach](pet/recipes/stretch-coach.js) or [snack toll](pet/recipes/snack-toll.js). Each recipe opens with the line that switches it on.

For open-ended replies on your own laptop, the desktop pet also supports Ollama. [Local model setup](desktop/CHAT.md#ollama-on-your-own-laptop)

## Workshop host

Run `npm test` for the engine, learning, persistence and provider checks. Run `npm run test:desktop` on a graphical desktop for the two-launch Electron smoke test. The [host run of show](WORKSHOP-PLAN.md) includes a one-minute swap demo. Code is MIT-licensed. Asset and font terms are listed in [ASSETS.md](ASSETS.md).
