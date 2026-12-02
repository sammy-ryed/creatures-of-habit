# Give your pet another voice

The desktop pet already answers chat, remembers facts, takes care commands, and learns from your feedback locally. Try **remember that my favorite snack is toast**, **what do you remember?**, or **focus 10 seconds**.

For open-ended conversation, choose one of the two optional providers below. Set the variables in the same terminal where you start the desktop app. Quit the existing pet from its tray icon before relaunching. The browser studio always uses the built-in replies.

### Ollama on your own laptop

Install and open Ollama, then download a model once. The suggested 1B model takes about 1.3 GB of disk space. [Ollama download](https://ollama.com/download) · [Llama 3.2 model sizes](https://ollama.com/library/llama3.2)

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

### Groq with your own key

Create a Groq API key and check the limits on your account. Requests use your Groq account independently of workshop Codex credits. For an open-ended reply, the desktop process sends the current chat message, the pet's name, its simulated mood label, and a short instruction. Its memory book and task list stay on the laptop. The key stays in the desktop process environment. [Groq console](https://console.groq.com/keys) · [Rate limits](https://console.groq.com/docs/rate-limits)

On Windows, use PowerShell and paste the key at the hidden prompt.

```powershell
$env:PET_CHAT_PROVIDER = 'groq'
$petKey = Read-Host 'Groq API key' -AsSecureString
$env:GROQ_API_KEY = [System.Net.NetworkCredential]::new('', $petKey).Password
npm start
```

On macOS with the default zsh shell:

```sh
read -rs 'GROQ_API_KEY?Groq API key: '
export GROQ_API_KEY
PET_CHAT_PROVIDER=groq npm start
```

The default Groq model is `llama-3.1-8b-instant`. You can select another chat model by setting `GROQ_MODEL` in the same terminal. [Available Groq models](https://console.groq.com/docs/models)

### Try it

Send **invent a name for a bakery run by frogs**. Then send **remember that my bakery is called Crumb Pond** and **what do you remember?**. The first message can use your chosen provider. Memory commands and custom matching habits still run locally. A missing model, unreachable service or rate limit falls back to a built-in reply. To return to fully local scripted conversation, set `PET_CHAT_PROVIDER` to `local` and restart.
