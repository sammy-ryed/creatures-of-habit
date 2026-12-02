# Give your pet another voice

The desktop pet can use Groq for open-ended conversation. Memory, tasks, care, and the trainable brain run on your laptop. The browser playground uses the built-in voice.

### Groq in the habitat

1. Open the desktop app with `npm start` in the project folder. Run `npm ci` first if this is your first launch. If the pet is already on your desktop, double-click it.
2. Under **Pet chat**, choose **Connect Groq → Get a key**. Sign in to your own Groq account and create an API key. [Groq key console](https://console.groq.com/keys)
3. Paste the key into **Your Groq API key** and choose **Test and connect**. The app sends a short test prompt. **Groq connection verified** means the selected model actually answered. The key stays in the desktop app’s memory until you disconnect or quit.
4. Close the dialog and choose **Invent a moon snack.** Look for **Groq** beside the answer. Ask **What do you remember?** for a **Built-in** reply from the pet’s local memory.

For open-ended replies, Groq receives the current message, pet name, mood and a short instruction. Requests use your Groq account and its limits. The desktop app defaults to `openai/gpt-oss-20b`, which Groq lists on its free plan. For a laptop swap, choose **Groq settings → Disconnect** to switch back to the built-in voice. [Free-plan limits](https://console.groq.com/docs/rate-limits) · [Groq model](https://console.groq.com/docs/model/openai/gpt-oss-20b)

| What you see | What to do |
| --- | --- |
| Browser setup instructions | Open the project folder in a terminal, run `npm ci` once and then `npm start`. Connect from the desktop habitat. |
| Key rejected or access denied | Check that your Groq project allows the selected model. To replace a previously connected key, choose **Disconnect** and connect again with an active key. |
| Rate limit or connection error | The pet uses its built-in voice. Once your quota resets or the connection returns, choose **Groq settings → Test connection** if already connected. Otherwise, choose **Connect Groq** again. |
| A **Built-in** reply after a successful test | Care commands, habits, memories, and tasks answer locally. Try **Invent a moon snack.** for an open-ended reply. |

### Start Groq from a terminal

If you already manage keys through your shell, quit the running pet and set `PET_CHAT_PROVIDER=groq` and `GROQ_API_KEY` in the environment where you start it. You can also set `GROQ_MODEL` to another available Groq chat model. **Test connection** checks the model with your existing configuration. A terminal-supplied key can enable Groq again on the next launch. [Available models](https://console.groq.com/docs/models)

On Windows, PowerShell can take the key at a hidden prompt.

```powershell
$env:PET_CHAT_PROVIDER = 'groq'
$petKey = Read-Host 'Groq API key' -AsSecureString
$env:GROQ_API_KEY = [System.Net.NetworkCredential]::new('', $petKey).Password
npm start
```

On macOS with zsh, use the shell’s hidden prompt.

```sh
read -rs 'GROQ_API_KEY?Groq API key: '
export GROQ_API_KEY
PET_CHAT_PROVIDER=groq npm start
```

### Ollama on your own laptop

Install and open Ollama, then download a model once. Quit the running pet before starting it from the terminal with the settings below. The suggested 1B model takes about 1.3 GB of disk space. [Ollama download](https://ollama.com/download) · [Llama 3.2 model sizes](https://ollama.com/library/llama3.2)

```sh
ollama pull llama3.2:1b
```

On Windows PowerShell:

```powershell
$env:PET_CHAT_PROVIDER = 'ollama'
$env:OLLAMA_MODEL = 'llama3.2:1b'
npm start
```

On macOS or Linux:

```sh
PET_CHAT_PROVIDER=ollama OLLAMA_MODEL=llama3.2:1b npm start
```

You can substitute the exact name of another already-installed local model. The app contacts the Ollama service at `127.0.0.1:11434`. If Ollama is running in another terminal, keep it open while chatting. [Local chat API](https://docs.ollama.com/api/chat)
