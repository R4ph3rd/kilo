/* global window, document */
// Placeholder page (K-PLT-101). The real UI is K-PLT-102. Never display or log the setup token.
const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;
const el = document.getElementById('state');
listen('kilo://status', (e) => {
  el.textContent =
    e.payload.type === 'status' ? `État : ${e.payload.state}` : `Erreur : ${e.payload.message}`;
});
listen('kilo://exit', () => {
  el.textContent = 'Serveur arrêté';
});
invoke('start_server', {}).catch((err) => {
  el.textContent = `Erreur : ${err}`;
});
