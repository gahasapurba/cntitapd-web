// Same rule as src/lib/theme.ts, applied before first paint to avoid a theme flash.
(function () {
  var theme = '';
  try { theme = localStorage.getItem('cnt_theme_choice') || ''; } catch (e) {}
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
