(() => {
  const icon = document.querySelector('link[rel="apple-touch-icon"]');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const update = () => {
    icon.href = dark.matches ? '/apple-touch-icon-dark.png' : '/apple-touch-icon.png';
  };
  update();
  dark.addEventListener('change', update);
})();
