// Runs before the first paint, so a chosen theme does not flash. See src/client/prefs.tsx.
try {
  var theme = JSON.parse(localStorage.getItem("theme"));
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch (e) {}
