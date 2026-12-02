export function setupChatSettings() {
  const $ = id => document.getElementById(id)
  const bridge = window.companion
  const desktop = typeof bridge?.connectGroq === 'function'
  const settings = $('groq-dialog')
  const open = $('provider')
  const feedback = $('groq-feedback')
  let busy = false
  let active = {}

  if (desktop) {
    $('groq-controls').append($('groq-controls-template').content.cloneNode(true))
    $('groq-desktop-help').hidden = false
    $('groq-form').addEventListener('submit', event => {
      event.preventDefault()
      run('Testing your key with Groq…', () => {
        const input = $('groq-key')
        try { return bridge.connectGroq(input.value.trim()) }
        finally { input.value = '' }
      })
    })
    $('groq-test').addEventListener('click', () => run('Testing the connection…', () => bridge.connectGroq('')))
    $('groq-disconnect').addEventListener('click', () => run('Disconnecting…', () => bridge.disconnectChat()))
  } else {
    $('groq-browser-help').hidden = Boolean(bridge)
  }
  open.addEventListener('click', () => {
    settings.showModal()
    if (desktop && !$('groq-form').hidden && !busy) $('groq-key').focus()
  })
  $('groq-close').addEventListener('click', () => settings.close())
  settings.addEventListener('close', () => {
    if (desktop) $('groq-key').value = ''
    if (!busy) feedback.textContent = ''
  })

  async function run(progress, command) {
    if (busy) return
    busy = true
    feedback.classList.remove('form-error')
    feedback.textContent = progress
    render(active)
    try {
      const result = await command()
      feedback.textContent = result.message
      feedback.classList.toggle('form-error', !result.ok)
    } catch {
      feedback.classList.add('form-error')
      feedback.textContent = 'The desktop app could not check the connection. Try again.'
    } finally {
      busy = false
      render(active)
      if (settings.open) ($('groq-form').hidden ? $('groq-test') : $('groq-key')).focus()
    }
  }

  function render(provider) {
    active = provider
    const useGroq = provider.id === 'groq' && provider.configured
    const useOllama = provider.id === 'ollama' && provider.configured
    const label = useGroq ? 'Groq settings' : useOllama ? 'Ollama · Groq setup' : 'Connect Groq'
    open.querySelector('span').textContent = label
    $('groq-example').hidden = !useGroq
    $('status-example').hidden = useGroq
    if (!desktop) {
      $('groq-status').textContent = bridge
        ? 'Choose “Restart after edits” in the desktop pet menu to load Groq setup.'
        : 'This browser habitat uses built-in replies.'
      return
    }
    const status = useGroq ? (provider.verified ? 'Groq connection verified' : 'Groq configured')
      : useOllama ? 'Using Ollama' : 'Using built-in replies'
    $('groq-status').textContent = (useGroq || useOllama) && provider.model ? status + ' · ' + provider.model : status
    $('groq-form').hidden = useGroq
    $('groq-connected-actions').hidden = !useGroq
    for (const control of $('groq-controls').querySelectorAll('button, input')) control.disabled = busy
  }
  return render
}
