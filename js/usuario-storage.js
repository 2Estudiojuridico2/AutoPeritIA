/* Partición de preferencias locales por cuenta autenticada.
 * La cuenta administradora conserva las claves históricas para no perder su configuración.
 */
(() => {
  'use strict';
  let uid = null;
  let role = null;

  function key(name) {
    const base = String(name || '');
    if (!uid || role === 'admin') return base;
    return 'autoperitia:usuario:' + encodeURIComponent(uid) + ':' + base;
  }

  window.AutoPeritIALocalStorage = Object.freeze({
    setIdentity(nextUid, nextRole) {
      uid = nextUid ? String(nextUid) : null;
      role = nextRole ? String(nextRole) : null;
    },
    getIdentity() { return uid ? { uid, role } : null; },
    key,
    getItem(name) { return localStorage.getItem(key(name)); },
    setItem(name, value) { return localStorage.setItem(key(name), value); },
    removeItem(name) { return localStorage.removeItem(key(name)); }
  });
})();
