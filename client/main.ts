import { mount } from 'svelte'
import App from './App.svelte'
mount(App, { target: document.getElementById('app')! })

if ('serviceWorker' in navigator && window.isSecureContext) {
  void navigator.serviceWorker.register('./sw.js').catch(() => {
    // Storage can be disabled. Server-backed refresh still works online.
  })
}
