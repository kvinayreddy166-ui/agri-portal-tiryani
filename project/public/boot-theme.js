// Apply dark mode and appearance before React loads to prevent flash of unstyled content
(function () {
  try {
    var p = window.location.pathname.replace(/\/+$/, '') || '/';
    if (
      p === '/' ||
      p === '/home' ||
      p === '/landing' ||
      p === '/login' ||
      p === '/register' ||
      p === '/officer-register' ||
      p === '/forgot-password' ||
      p === '/disclaimer' ||
      p === '/privacy-policy' ||
      p === '/terms-conditions' ||
      p === '/security-trust'
    ) {
      document.documentElement.removeAttribute('data-appearance');
      return;
    }
    var appearance = localStorage.getItem('tiryani-portal-appearance');
    if (appearance !== 'classic') {
      document.documentElement.setAttribute('data-appearance', 'modern');
    }
    var theme = localStorage.getItem('tiryani-portal-theme');
    var isDark =
      theme === 'dark' ||
      (!theme && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (isDark) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
