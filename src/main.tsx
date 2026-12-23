import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><App /></React.StrictMode>,
)

declare global {
  interface Window {
    deferredBuenoGustoInstall?: BeforeInstallPromptEvent
  }
  interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
  }
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  let registration: ServiceWorkerRegistration | undefined
  let refreshing = false
  const hadController = Boolean(navigator.serviceWorker.controller)

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !refreshing) {
      refreshing = true
      window.location.reload()
    }
  })

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(reg => {
        registration = reg
        const announceUpdate = () => window.dispatchEvent(new Event('bg:update-ready'))
        if (reg.waiting && navigator.serviceWorker.controller) announceUpdate()
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) announceUpdate()
          })
        })
        reg.update().catch(() => undefined)
      })
      .catch(error => console.error('Bueno Gusto offline setup failed', error))
  })

  window.addEventListener('bg:apply-update', () => registration?.waiting?.postMessage({ type: 'SKIP_WAITING' }))
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  window.deferredBuenoGustoInstall = event as BeforeInstallPromptEvent
  window.dispatchEvent(new Event('bg:install-available'))
})

window.addEventListener('appinstalled', () => {
  window.deferredBuenoGustoInstall = undefined
  window.dispatchEvent(new Event('bg:install-complete'))
})

window.addEventListener('bg:install', async () => {
  const promptEvent = window.deferredBuenoGustoInstall
  if (!promptEvent) return
  await promptEvent.prompt()
  const choice = await promptEvent.userChoice
  if (choice.outcome === 'accepted') window.deferredBuenoGustoInstall = undefined
})
