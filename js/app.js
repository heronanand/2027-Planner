/* ==========================================================================
   Planner 2027 — app shell
   Navigation, theme, header date, settings page, and starting each module.
   Loaded last, after storage.js and every module file.
   ========================================================================== */

(function () {
  'use strict';

  var Storage = window.PlannerStorage;
  var SECTIONS = ['today', 'habits', 'goals', 'settings'];
  var DEFAULT_SECTION = 'today';
  var SETTINGS_KEY = 'settings';
  var THEMES = ['system', 'light', 'dark'];

  /* ---------- Settings helpers ---------- */

  function getSettings() {
    var s = Storage.get(SETTINGS_KEY, {});
    return (s && typeof s === 'object' && !Array.isArray(s)) ? s : {};
  }

  function saveSettings(patch) {
    var s = getSettings();
    Object.keys(patch).forEach(function (k) { s[k] = patch[k]; });
    return Storage.set(SETTINGS_KEY, s);
  }

  /* ---------- Theme ---------- */

  function currentTheme() {
    var t = getSettings().theme;
    return THEMES.indexOf(t) !== -1 ? t : 'system';
  }

  function applyTheme(theme) {
    var root = document.documentElement;
    if (theme === 'light' || theme === 'dark') {
      root.setAttribute('data-theme', theme);
    } else {
      root.removeAttribute('data-theme');
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', getComputedStyle(root).getPropertyValue('--color-bg').trim() || '#f6f7f9');
    }
  }

  /* ---------- Header date ---------- */

  function renderDate() {
    var el = document.getElementById('app-date');
    if (!el) return;
    var now = new Date();
    el.textContent = now.toLocaleDateString(undefined, {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
    el.setAttribute('data-date', Storage.todayKey());
  }

  // Refresh the date when the tab becomes visible again (e.g. after midnight).
  function watchDate() {
    var last = Storage.todayKey();
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && Storage.todayKey() !== last) {
        last = Storage.todayKey();
        renderDate();
      }
    });
    setInterval(function () {
      if (Storage.todayKey() !== last) {
        last = Storage.todayKey();
        renderDate();
      }
    }, 60 * 1000);
  }

  /* ---------- Navigation ---------- */

  function sectionFromHash() {
    var name = (window.location.hash || '').replace(/^#/, '');
    return SECTIONS.indexOf(name) !== -1 ? name : DEFAULT_SECTION;
  }

  function showSection(name) {
    SECTIONS.forEach(function (s) {
      var section = document.getElementById('section-' + s);
      if (section) section.hidden = (s !== name);
    });
    var links = document.querySelectorAll('.app-nav-link');
    for (var i = 0; i < links.length; i++) {
      var active = links[i].getAttribute('data-section') === name;
      links[i].classList.toggle('is-active', active);
      if (active) {
        links[i].setAttribute('aria-current', 'page');
      } else {
        links[i].removeAttribute('aria-current');
      }
    }
    window.scrollTo(0, 0);
  }

  /* ---------- Modules ---------- */

  function showModuleError(container, name, err) {
    console.error('[app] Module "' + name + '" failed to start.', err);
    container.innerHTML = '';
    var card = document.createElement('div');
    card.className = 'card';
    var title = document.createElement('h2');
    title.className = 'card-title';
    title.textContent = 'Something went wrong';
    var text = document.createElement('p');
    text.className = 'card-muted';
    text.textContent = 'The ' + name + ' section could not load. Other sections still work.';
    card.appendChild(title);
    card.appendChild(text);
    container.appendChild(card);
  }

  // Each module is isolated: one failing module never breaks the others.
  function startModules() {
    var modules = window.PlannerModules || {};
    ['today', 'habits', 'goals'].forEach(function (name) {
      var container = document.getElementById('section-' + name);
      if (!container) return;
      var mod = modules[name];
      try {
        if (!mod || typeof mod.init !== 'function') {
          throw new Error('Module is missing an init(container) function.');
        }
        mod.init(container);
      } catch (err) {
        showModuleError(container, name, err);
      }
    });
  }

  /* ---------- Settings page ---------- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function showMessage(box, type, text) {
    box.className = 'message message-' + type;
    box.textContent = text;
    box.hidden = false;
  }

  function downloadJson(obj, filename) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function renderSettings(container) {
    container.innerHTML = '';
    container.appendChild(el('h2', 'section-title', 'Settings'));

    // Theme
    var themeCard = el('div', 'card');
    themeCard.appendChild(el('h3', 'card-title', 'Theme'));
    themeCard.appendChild(el('p', 'settings-hint', 'System follows your device setting.'));
    var group = el('div', 'segmented');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Theme');
    var labels = { system: 'System', light: 'Light', dark: 'Dark' };
    THEMES.forEach(function (theme) {
      var btn = el('button', 'segmented-option', labels[theme]);
      btn.type = 'button';
      btn.setAttribute('data-theme-option', theme);
      btn.setAttribute('aria-pressed', String(theme === currentTheme()));
      btn.addEventListener('click', function () {
        saveSettings({ theme: theme });
        applyTheme(theme);
        var opts = group.querySelectorAll('.segmented-option');
        for (var i = 0; i < opts.length; i++) {
          opts[i].setAttribute('aria-pressed', String(opts[i] === btn));
        }
      });
      group.appendChild(btn);
    });
    themeCard.appendChild(group);
    container.appendChild(themeCard);

    // Backup
    var dataCard = el('div', 'card');
    dataCard.appendChild(el('h3', 'card-title', 'Your data'));
    dataCard.appendChild(el('p', 'settings-hint',
      'Everything is stored only in this browser. Export a backup regularly, ' +
      'and use it to move your data to another device.'));

    var row = el('div', 'btn-row');
    var exportBtn = el('button', 'btn btn-primary', 'Export data');
    exportBtn.type = 'button';
    var importBtn = el('button', 'btn', 'Import data');
    importBtn.type = 'button';
    var fileInput = el('input', 'settings-file-input');
    fileInput.type = 'file';
    fileInput.accept = 'application/json,.json';
    fileInput.tabIndex = -1;
    fileInput.setAttribute('aria-hidden', 'true');
    row.appendChild(exportBtn);
    row.appendChild(importBtn);
    dataCard.appendChild(row);
    dataCard.appendChild(fileInput);

    var msg = el('div', 'message');
    msg.hidden = true;
    msg.setAttribute('role', 'status');
    dataCard.appendChild(msg);
    container.appendChild(dataCard);

    exportBtn.addEventListener('click', function () {
      try {
        var data = Storage.exportAll();
        downloadJson(data, 'planner-2027-backup-' + Storage.todayKey() + '.json');
        var count = Object.keys(data.data).length;
        showMessage(msg, 'success', 'Exported ' + count + ' item' + (count === 1 ? '' : 's') + '.');
      } catch (err) {
        console.error('[app] Export failed.', err);
        showMessage(msg, 'error', 'Export failed: ' + err.message);
      }
    });

    importBtn.addEventListener('click', function () {
      fileInput.value = '';
      fileInput.click();
    });

    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        showMessage(msg, 'error', 'That file is too large to be a planner backup.');
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () {
        showMessage(msg, 'error', 'Could not read the file.');
      };
      reader.onload = function () {
        var parsed;
        try {
          parsed = JSON.parse(String(reader.result).replace(/^﻿/, ''));
        } catch (e) {
          showMessage(msg, 'error', 'That file is not valid JSON.');
          return;
        }
        var check = Storage.validateImport(parsed);
        if (!check.ok) {
          showMessage(msg, 'error', check.error);
          return;
        }
        var when = parsed.exportedAt ? new Date(parsed.exportedAt) : null;
        var whenText = (when && !isNaN(when)) ? when.toLocaleString() : 'an unknown date';
        var ok = window.confirm(
          'Replace ALL current planner data with this backup?\n\n' +
          'Backup from: ' + whenText + '\n' +
          'Contains: ' + (check.keys.length ? check.keys.join(', ') : 'no data') + '\n\n' +
          'This cannot be undone. Export your current data first if you want to keep it.'
        );
        if (!ok) {
          showMessage(msg, 'error', 'Import cancelled. Nothing was changed.');
          return;
        }
        var result = Storage.importAll(parsed);
        if (!result.ok) {
          showMessage(msg, 'error', result.error);
          return;
        }
        showMessage(msg, 'success', 'Import complete. Reloading…');
        setTimeout(function () { window.location.reload(); }, 600);
      };
      reader.readAsText(file);
    });

    container.appendChild(el('p', 'settings-version', 'Planner 2027 · data stays on this device'));
  }

  /* ---------- Start ---------- */

  function start() {
    applyTheme(currentTheme());
    renderDate();
    watchDate();

    var settingsSection = document.getElementById('section-settings');
    try {
      renderSettings(settingsSection);
    } catch (err) {
      showModuleError(settingsSection, 'settings', err);
    }
    startModules();

    showSection(sectionFromHash());
    window.addEventListener('hashchange', function () {
      showSection(sectionFromHash());
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
