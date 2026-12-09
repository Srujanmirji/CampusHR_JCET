try {
  const scheme = localStorage.getItem('campushr-color-scheme');
  if (scheme === 'dark' || scheme === 'light') {
    document.querySelector('meta[name="color-scheme"]').content = scheme;
    document.documentElement.classList.toggle('dark', scheme === 'dark');
  }
} catch {
  // A browser that blocks storage uses the default scheme.
}
