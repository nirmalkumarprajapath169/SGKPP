import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';

export function InstallApp() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  useEffect(() => {
    const isIosDevice = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIos(isIosDevice);
    setInstalled(window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true);
    const beforeInstall = event => { event.preventDefault(); setInstallPrompt(event); };
    const installedEvent = () => { setInstalled(true); setInstallPrompt(null); };
    window.addEventListener('beforeinstallprompt', beforeInstall);
    window.addEventListener('appinstalled', installedEvent);
    return () => {
      window.removeEventListener('beforeinstallprompt', beforeInstall);
      window.removeEventListener('appinstalled', installedEvent);
    };
  }, []);
  async function install() {
    if (installPrompt) {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
      return;
    }
    setHelpOpen(true);
  }
  if (installed) return null;
  return <div className="install-app">
    <button type="button" className="btn secondary compact install-button" aria-expanded={helpOpen} aria-controls="pwa-install-help" onClick={install}><Download size={16}/> Install App</button>
    <details id="pwa-install-help" className="install-help" open={helpOpen} hidden={!ios && !helpOpen} onToggle={event => { if (!ios) setHelpOpen(event.currentTarget.open); }}>
      <summary>{ios ? 'Add to Home Screen' : 'Install instructions'}</summary>
      <p>{ios
        ? <>Tap your browser&apos;s Share button, choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</>
        : <>Open the browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. In Chrome or Edge on a computer, use the install icon in the address bar or the browser menu.</>}</p>
    </details>
  </div>;
}
