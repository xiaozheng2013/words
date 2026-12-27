// Settings_Manager — Merriam-Webster API key (the only shared, all-user setting)
// Dependencies: none (leaf module — reads/writes localStorage directly)

window.getMWKey = function () {
  return localStorage.getItem('mw_api_key') || '';
};

window.saveMWKey = function () {
  var key = document.getElementById('mw-key-input').value.trim();
  var msg = document.getElementById('mw-key-msg');
  if (!key) { msg.style.color = 'red'; msg.textContent = 'Please enter a key.'; return; }
  localStorage.setItem('mw_api_key', key);
  msg.style.color = 'green';
  msg.textContent = 'Key saved!';
  setTimeout(function () { msg.textContent = ''; }, 2000);
};

// --- Learning-set cap (per user) ---
// Stored as a raw number string under wm_cap_<username>. 0 means "no cap".
// The value is how many immature words may be in the active learning set at once;
// a brand-new word enters only after one of those reaches mature (interval >= 21).
// Values are clamped to 1..1000; a missing/invalid value falls back to the default.
// The control itself lives on the user's own Stats page (js/stats.js renderCapControl);
// only the read/write helpers stay here so this module remains a dependency-free leaf.

window.getSessionCap = function () {
  if (!currentUser) return defaultSessionCap;
  var raw = localStorage.getItem(capKey());
  if (raw === null || raw === '') return defaultSessionCap;
  var n = parseInt(raw, 10);
  if (isNaN(n) || n < 0) return defaultSessionCap;
  return n;
};

window.saveSessionCap = function () {
  var input = document.getElementById('cap-input');
  var msg = document.getElementById('cap-msg');
  var n = parseInt(input.value, 10);
  if (isNaN(n) || n < 1 || n > 1000) {
    msg.style.color = 'red';
    msg.textContent = 'Enter a number between 1 and 1000.';
    return;
  }
  localStorage.setItem(capKey(), String(n));
  msg.style.color = 'green';
  msg.textContent = 'Cap saved!';
  setTimeout(function () { msg.textContent = ''; }, 2000);
  // Re-render so the scope note restates the new number and the projection updates
  renderStats();
};
