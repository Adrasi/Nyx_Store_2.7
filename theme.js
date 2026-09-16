// Wires up the dark-mode toggle button (id="themeToggle") present in the header
// of every page. The initial theme itself is set by a small inline script in
// each page's <head> (before tailwind.css loads) to avoid a flash of the wrong
// theme on load — this file only handles the click + icon.
(function () {
  function sync(btn) {
    btn.textContent = document.documentElement.classList.contains('dark') ? '☀️' : '🌙';
  }

  function init() {
    const btn = document.getElementById('themeToggle');
    if (!btn) return;

    sync(btn);

    btn.onclick = () => {
      document.documentElement.classList.toggle('dark');
      localStorage.setItem(
        'nyxTheme',
        document.documentElement.classList.contains('dark') ? 'dark' : 'light'
      );
      sync(btn);
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
