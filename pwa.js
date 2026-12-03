let installPrompt;
const installButton = document.querySelector('#installApp');
const installStatus = document.querySelector('#installStatus');
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;

if (standalone()) {
  installStatus.textContent = 'RosterFlow is running as an installed app.';
} else if (window.isSecureContext) {
  installStatus.textContent = 'Use the steps above to add RosterFlow to your home screen.';
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  installButton.classList.remove('hidden');
});
installButton.addEventListener('click', async () => {
  if (!installPrompt) return;
  try {
    await installPrompt.prompt();
    await installPrompt.userChoice;
  } finally {
    installPrompt = null;
    installButton.classList.add('hidden');
  }
});
window.addEventListener('appinstalled', () => {
  installStatus.textContent = 'RosterFlow has been installed. Open it from your home screen.';
  installButton.classList.add('hidden');
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register('./sw.js');
    } catch {
      installStatus.textContent = 'Offline setup could not finish. You can keep using the website and retry when online.';
    }
  });
}
