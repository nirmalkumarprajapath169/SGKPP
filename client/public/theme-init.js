(() => {
  const key = 'sgkpp-theme';
  let theme;
  try { theme = localStorage.getItem(key); } catch { theme = null; }
  if (theme !== 'day' && theme !== 'night') {
    theme = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'night' : 'day';
  }
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme === 'day' ? 'light' : 'dark';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'day' ? '#bfe8ff' : '#080715');
})();
