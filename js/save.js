/* Fort Conquer – save-game persistence (localStorage).
 * In the Windows (Electron) build this lives in the app's user-data
 * folder and survives restarts. Wrapped in try/catch so file:// or
 * private-mode contexts simply degrade to "no save".
 */
window.Save = (function () {
  'use strict';
  var KEY = 'fortconquer_save_v1';
  function read() {
    try {
      var s = localStorage.getItem(KEY);
      return s ? JSON.parse(s) : null;
    } catch (e) { return null; }
  }
  function write(obj) {
    try { localStorage.setItem(KEY, JSON.stringify(obj)); } catch (e) {}
  }
  function clear() {
    try { localStorage.removeItem(KEY); } catch (e) {}
  }
  function exists() { return !!read(); }
  return { read: read, write: write, clear: clear, exists: exists };
})();
