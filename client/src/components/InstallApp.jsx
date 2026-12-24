import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';

export function InstallApp() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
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
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }
  if (installed) return null;
  return <div className="install-app">
    {installPrompt && <button type="button" className="btn secondary compact install-button" onClick={install}><Download size={16}/> Install App</button>}
    {ios && <details className="install-help"><summary>Add to Home Screen</summary>
      <p>In Safari, tap the Share button, choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</p>
    </details>}
  </div>;
}
