/* ==========================================================================
   Planner 2027 — shared storage
   A small, safe wrapper around localStorage. Every module uses its own key.
   Exposed globally as window.PlannerStorage (no ES modules, so the app
   works when index.html is opened straight from disk).
   ========================================================================== */

(function () {
  'use strict';

  var PREFIX = 'planner2027:';
  var APP_ID = 'planner-2027';
  var EXPORT_VERSION = 1;
  var KEY_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;

  // Some browsers throw on any localStorage access (private mode, blocked
  // site data). Fall back to an in-memory store so the app still runs.
  var memoryStore = {};
  var backend = (function () {
    try {
      var test = PREFIX + '__test__';
      window.localStorage.setItem(test, '1');
      window.localStorage.removeItem(test);
      return window.localStorage;
    } catch (e) {
      console.warn('[storage] localStorage unavailable, using memory only.', e);
      return {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(memoryStore, k) ? memoryStore[k] : null; },
        setItem: function (k, v) { memoryStore[k] = String(v); },
        removeItem: function (k) { delete memoryStore[k]; },
        key: function (i) { return Object.keys(memoryStore)[i] || null; },
        get length() { return Object.keys(memoryStore).length; }
      };
    }
  })();

  function checkKey(key) {
    if (typeof key !== 'string' || !KEY_PATTERN.test(key)) {
      throw new Error('[storage] Invalid key "' + key + '". Use lowercase letters, numbers, "-" or "_".');
    }
  }

  function clone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  }

  /**
   * Read a value. Returns `fallback` when the key is missing or the stored
   * data is corrupt (corrupt data is logged and left in place).
   */
  function get(key, fallback) {
    checkKey(key);
    var raw;
    try {
      raw = backend.getItem(PREFIX + key);
    } catch (e) {
      console.error('[storage] Could not read "' + key + '".', e);
      return clone(fallback);
    }
    if (raw === null || raw === undefined) return clone(fallback);
    try {
      return JSON.parse(raw);
    } catch (e) {
      console.error('[storage] Corrupt data in "' + key + '", using fallback.', e);
      return clone(fallback);
    }
  }

  /**
   * Save a JSON-serialisable value. Returns true on success, false on
   * failure (e.g. storage full).
   */
  function set(key, value) {
    checkKey(key);
    try {
      backend.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.error('[storage] Could not save "' + key + '".', e);
      return false;
    }
  }

  function remove(key) {
    checkKey(key);
    try {
      backend.removeItem(PREFIX + key);
    } catch (e) {
      console.error('[storage] Could not remove "' + key + '".', e);
    }
  }

  /** All planner keys currently stored (without the prefix). */
  function keys() {
    var result = [];
    try {
      for (var i = 0; i < backend.length; i++) {
        var full = backend.key(i);
        if (full && full.indexOf(PREFIX) === 0) result.push(full.slice(PREFIX.length));
      }
    } catch (e) {
      console.error('[storage] Could not list keys.', e);
    }
    return result.sort();
  }

  /** Snapshot of all planner data, ready to be saved as a JSON file. */
  function exportAll() {
    var data = {};
    keys().forEach(function (key) {
      if (!KEY_PATTERN.test(key)) return;
      var value = get(key, undefined);
      if (value !== undefined) data[key] = value;
    });
    return {
      app: APP_ID,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      data: data
    };
  }

  /**
   * Check that an object looks like a planner export.
   * Returns { ok: true, keys: [...] } or { ok: false, error: '...' }.
   */
  function validateImport(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return { ok: false, error: 'The file does not contain a JSON object.' };
    }
    if (obj.app !== APP_ID) {
      return { ok: false, error: 'This file is not a Planner 2027 backup.' };
    }
    if (typeof obj.version !== 'number' || obj.version > EXPORT_VERSION) {
      return { ok: false, error: 'This backup was made by a newer or unknown version of the app.' };
    }
    if (!obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) {
      return { ok: false, error: 'The backup has no data section.' };
    }
    var dataKeys = Object.keys(obj.data);
    for (var i = 0; i < dataKeys.length; i++) {
      if (!KEY_PATTERN.test(dataKeys[i])) {
        return { ok: false, error: 'The backup contains an invalid key: "' + dataKeys[i] + '".' };
      }
    }
    return { ok: true, keys: dataKeys.sort() };
  }

  /**
   * Replace ALL planner data with the contents of an export.
   * Validates first; on a failed write, restores the previous data.
   * Returns { ok: true } or { ok: false, error: '...' }.
   */
  function importAll(obj) {
    var check = validateImport(obj);
    if (!check.ok) return check;

    var backup = exportAll();
    keys().forEach(function (key) { remove(key); });

    for (var i = 0; i < check.keys.length; i++) {
      var key = check.keys[i];
      if (!set(key, obj.data[key])) {
        keys().forEach(function (k) { remove(k); });
        Object.keys(backup.data).forEach(function (k) { set(k, backup.data[k]); });
        return { ok: false, error: 'Could not save "' + key + '" (storage may be full). Your previous data was restored.' };
      }
    }
    return { ok: true };
  }

  /* ---------- Local date helpers (never use UTC for calendar days) ---------- */

  function pad(n) {
    return (n < 10 ? '0' : '') + n;
  }

  /** Local calendar date as "YYYY-MM-DD". */
  function toDateKey(date) {
    var d = date || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /** Today's local date as "YYYY-MM-DD". */
  function todayKey() {
    return toDateKey(new Date());
  }

  /** Parse "YYYY-MM-DD" into a local Date at midnight. Returns null if invalid. */
  function fromDateKey(key) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '');
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return toDateKey(d) === key ? d : null;
  }

  window.PlannerStorage = {
    get: get,
    set: set,
    remove: remove,
    keys: keys,
    exportAll: exportAll,
    validateImport: validateImport,
    importAll: importAll,
    toDateKey: toDateKey,
    todayKey: todayKey,
    fromDateKey: fromDateKey
  };
})();
