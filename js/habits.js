/* ==========================================================================
   Planner 2027 — Habits module
   Only the Habits session edits this file and css/habits.css.
   Storage key: "habits". CSS class prefix: "habits-".

   Data shape:
   {
     habits: [{ id: "abc123", name: "Read", createdAt: "2026-12-22" }],
     log:    { "abc123": { "2027-01-05": true, ... } }
   }
   ========================================================================== */

(function () {
  'use strict';

  var Storage = window.PlannerStorage;
  var KEY = 'habits';
  var YEAR = 2027;
  var MAX_NAME = 60;

  window.PlannerModules = window.PlannerModules || {};

  // ---------- Data ----------

  // Reads stored data and merges it with defaults, dropping anything malformed.
  function loadState() {
    var raw = Storage.get(KEY, null);
    var state = { habits: [], log: {} };
    if (!raw || typeof raw !== 'object') return state;

    var seen = {};
    if (Array.isArray(raw.habits)) {
      raw.habits.forEach(function (h) {
        if (!h || typeof h.id !== 'string' || !h.id || seen[h.id]) return;
        if (typeof h.name !== 'string' || !h.name.trim()) return;
        seen[h.id] = true;
        state.habits.push({
          id: h.id,
          name: h.name.trim().slice(0, MAX_NAME),
          createdAt: typeof h.createdAt === 'string' ? h.createdAt : Storage.todayKey()
        });
      });
    }

    var rawLog = (raw.log && typeof raw.log === 'object' && !Array.isArray(raw.log)) ? raw.log : {};
    state.habits.forEach(function (h) {
      var days = rawLog[h.id];
      var clean = {};
      if (days && typeof days === 'object' && !Array.isArray(days)) {
        Object.keys(days).forEach(function (k) {
          if (days[k] === true && Storage.fromDateKey(k)) clean[k] = true;
        });
      }
      state.log[h.id] = clean;
    });

    return state;
  }

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // ---------- Dates & streaks ----------

  function addDays(date, n) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
  }

  function daysInMonth(year, monthIndex) {
    return new Date(year, monthIndex + 1, 0).getDate();
  }

  // Days in a row ending today. If today isn't ticked yet, count back from
  // yesterday so the streak doesn't look broken first thing in the morning.
  function currentStreak(days, todayKey) {
    var d = Storage.fromDateKey(todayKey);
    if (!days[todayKey]) d = addDays(d, -1);
    var n = 0;
    while (days[Storage.toDateKey(d)]) {
      n++;
      d = addDays(d, -1);
    }
    return n;
  }

  function bestStreak(days) {
    var keys = Object.keys(days).sort(); // "YYYY-MM-DD" sorts by date
    var best = 0;
    var run = 0;
    var prev = null;
    keys.forEach(function (k) {
      if (prev && Storage.toDateKey(addDays(Storage.fromDateKey(prev), 1)) === k) {
        run++;
      } else {
        run = 1;
      }
      if (run > best) best = run;
      prev = k;
    });
    return best;
  }

  // ---------- DOM helpers ----------

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function button(className, text, action, attrs) {
    var b = el('button', className, text);
    b.type = 'button';
    if (action) b.setAttribute('data-action', action);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) { b.setAttribute(k, attrs[k]); });
    }
    return b;
  }

  // ---------- Module ----------

  window.PlannerModules.habits = {
    init: function (container) {
      var state = loadState();
      var todayKey = Storage.todayKey();
      var today = Storage.fromDateKey(todayKey);
      var viewMonth = today.getFullYear() === YEAR ? today.getMonth() : 0;
      var editingId = null;
      var confirmDeleteId = null;
      var message = null; // { type: 'error' | 'success', text }
      var focusAfterRender = null;

      function findHabit(id) {
        for (var i = 0; i < state.habits.length; i++) {
          if (state.habits[i].id === id) return state.habits[i];
        }
        return null;
      }

      // Applies a change and saves it; rolls back if storage refuses the write.
      function commit(change) {
        var snapshot = JSON.stringify(state);
        change();
        if (!Storage.set(KEY, state)) {
          state = JSON.parse(snapshot);
          message = { type: 'error', text: 'Could not save — storage may be full.' };
          return false;
        }
        return true;
      }

      function toggleDay(id, dateKey) {
        if (!findHabit(id) || !Storage.fromDateKey(dateKey)) return;
        if (dateKey > todayKey) return; // no ticking future days
        commit(function () {
          var days = state.log[id] || (state.log[id] = {});
          if (days[dateKey]) {
            delete days[dateKey];
          } else {
            days[dateKey] = true;
          }
        });
      }

      // ---------- Rendering ----------

      function renderAddCard(draft) {
        var form = el('form', 'card habits-add');
        form.setAttribute('data-form', 'add');
        form.noValidate = true;

        var label = el('label', 'label', 'New habit');
        label.htmlFor = 'habits-new-name';

        var row = el('div', 'habits-add-row');
        var input = el('input', 'input habits-add-input');
        input.type = 'text';
        input.id = 'habits-new-name';
        input.maxLength = MAX_NAME;
        input.placeholder = 'e.g. Read 20 pages';
        input.autocomplete = 'off';
        input.value = draft;
        input.setAttribute('data-focus-key', 'new-name');

        var add = el('button', 'btn btn-primary', 'Add');
        add.type = 'submit';

        row.appendChild(input);
        row.appendChild(add);
        form.appendChild(label);
        form.appendChild(row);

        if (message) {
          var msg = el('p', 'message message-' + message.type + ' habits-message', message.text);
          msg.setAttribute('role', message.type === 'error' ? 'alert' : 'status');
          form.appendChild(msg);
        }
        return form;
      }

      function renderHabitItem(h) {
        var li = el('li', 'habits-item');
        var days = state.log[h.id] || {};

        if (editingId === h.id) {
          var form = el('form', 'habits-edit');
          form.setAttribute('data-form', 'edit');
          form.setAttribute('data-id', h.id);
          form.noValidate = true;
          var input = el('input', 'input');
          input.type = 'text';
          input.maxLength = MAX_NAME;
          input.value = h.name;
          input.setAttribute('aria-label', 'Habit name');
          input.setAttribute('data-focus-key', 'edit-' + h.id);
          var save = el('button', 'btn btn-primary btn-small', 'Save');
          save.type = 'submit';
          var row = el('div', 'btn-row');
          row.appendChild(save);
          row.appendChild(button('btn btn-small', 'Cancel', 'cancel-edit'));
          form.appendChild(input);
          form.appendChild(row);
          li.appendChild(form);
          return li;
        }

        if (confirmDeleteId === h.id) {
          var box = el('div', 'habits-confirm');
          box.appendChild(el('p', 'habits-confirm-text',
            'Delete “' + h.name + '” and all its ticks?'));
          var btns = el('div', 'btn-row');
          btns.appendChild(button('btn btn-danger btn-small', 'Delete', 'confirm-delete',
            { 'data-id': h.id, 'data-focus-key': 'confirm-' + h.id }));
          btns.appendChild(button('btn btn-small', 'Cancel', 'cancel-delete', { 'data-id': h.id }));
          box.appendChild(btns);
          li.appendChild(box);
          return li;
        }

        var check = el('label', 'habits-check');
        var box2 = el('input', 'checkbox habits-checkbox');
        box2.type = 'checkbox';
        box2.checked = !!days[todayKey];
        box2.setAttribute('data-action', 'toggle-today');
        box2.setAttribute('data-id', h.id);
        box2.setAttribute('data-focus-key', 'today-' + h.id);
        check.appendChild(box2);
        check.appendChild(el('span', 'habits-name', h.name));
        li.appendChild(check);

        var cur = currentStreak(days, todayKey);
        var best = bestStreak(days);
        var meta = el('div', 'habits-meta');
        var streak = el('span', 'habits-streak' + (cur > 0 ? ' habits-streak-on' : ''),
          cur > 0 ? '🔥 ' + cur + '-day streak' : 'No streak yet');
        meta.appendChild(streak);
        meta.appendChild(el('span', 'habits-best', 'Best ' + best));
        li.appendChild(meta);

        var actions = el('div', 'btn-row habits-actions');
        actions.appendChild(button('btn btn-small', 'Rename', 'edit',
          { 'data-id': h.id, 'data-focus-key': 'rename-' + h.id, 'aria-label': 'Rename ' + h.name }));
        actions.appendChild(button('btn btn-small', 'Delete', 'delete',
          { 'data-id': h.id, 'data-focus-key': 'delete-' + h.id, 'aria-label': 'Delete ' + h.name }));
        li.appendChild(actions);
        return li;
      }

      function renderTodayCard() {
        var card = el('div', 'card habits-today');
        var head = el('div', 'habits-card-head');
        head.appendChild(el('h3', 'card-title', 'Today'));
        head.appendChild(el('span', 'card-muted habits-date',
          today.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })));
        card.appendChild(head);

        if (!state.habits.length) {
          card.appendChild(el('p', 'empty-state', 'No habits yet — add one above.'));
          return card;
        }

        var list = el('ul', 'habits-list');
        state.habits.forEach(function (h) { list.appendChild(renderHabitItem(h)); });
        card.appendChild(list);
        return card;
      }

      function renderGridCard() {
        var card = el('div', 'card habits-month');
        var head = el('div', 'habits-card-head');
        head.appendChild(el('h3', 'card-title', YEAR + ' at a glance'));
        card.appendChild(head);

        var nav = el('div', 'habits-month-nav');
        var prev = button('btn habits-month-btn', '‹', 'prev-month',
          { 'aria-label': 'Previous month', 'data-focus-key': 'prev' });
        prev.disabled = viewMonth === 0;
        var next = button('btn habits-month-btn', '›', 'next-month',
          { 'aria-label': 'Next month', 'data-focus-key': 'next' });
        next.disabled = viewMonth === 11;

        var select = el('select', 'select habits-month-select');
        select.setAttribute('data-action', 'pick-month');
        select.setAttribute('aria-label', 'Month');
        select.setAttribute('data-focus-key', 'month');
        for (var m = 0; m < 12; m++) {
          var opt = el('option', null,
            new Date(YEAR, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));
          opt.value = String(m);
          if (m === viewMonth) opt.selected = true;
          select.appendChild(opt);
        }
        nav.appendChild(prev);
        nav.appendChild(select);
        nav.appendChild(next);
        card.appendChild(nav);

        if (!state.habits.length) {
          card.appendChild(el('p', 'card-muted habits-grid-empty', 'Add a habit to see the grid.'));
          return card;
        }

        var total = daysInMonth(YEAR, viewMonth);
        var scroll = el('div', 'habits-grid-scroll');
        scroll.setAttribute('data-scroll', 'grid');
        var table = el('table', 'habits-grid');

        var thead = el('thead');
        var hr = el('tr');
        var corner = el('th', 'habits-grid-name habits-grid-corner', 'Habit');
        corner.scope = 'col';
        hr.appendChild(corner);
        for (var d = 1; d <= total; d++) {
          var date = new Date(YEAR, viewMonth, d);
          var key = Storage.toDateKey(date);
          var th = el('th', 'habits-grid-day' + (key === todayKey ? ' habits-grid-today' : ''));
          th.scope = 'col';
          th.appendChild(el('span', 'habits-grid-wd',
            date.toLocaleDateString(undefined, { weekday: 'narrow' })));
          th.appendChild(el('span', 'habits-grid-num', String(d)));
          hr.appendChild(th);
        }
        var doneHead = el('th', 'habits-grid-count', 'Done');
        doneHead.scope = 'col';
        hr.appendChild(doneHead);
        thead.appendChild(hr);
        table.appendChild(thead);

        var tbody = el('tbody');
        state.habits.forEach(function (h) {
          var days = state.log[h.id] || {};
          var tr = el('tr');
          var name = el('th', 'habits-grid-name', h.name);
          name.scope = 'row';
          tr.appendChild(name);
          var count = 0;
          for (var d = 1; d <= total; d++) {
            var date = new Date(YEAR, viewMonth, d);
            var key = Storage.toDateKey(date);
            var on = !!days[key];
            if (on) count++;
            var td = el('td', 'habits-grid-cellwrap' + (key === todayKey ? ' habits-grid-today' : ''));
            var cell = button('habits-cell', on ? '✓' : '', 'toggle-day', {
              'data-id': h.id,
              'data-date': key,
              'data-focus-key': 'cell-' + h.id + '-' + key,
              'aria-pressed': on ? 'true' : 'false',
              'aria-label': h.name + ', ' +
                date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
            });
            if (key > todayKey) cell.disabled = true;
            td.appendChild(cell);
            tr.appendChild(td);
          }
          tr.appendChild(el('td', 'habits-grid-count', count + '/' + total));
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        scroll.appendChild(table);
        card.appendChild(scroll);

        if (today < new Date(YEAR, viewMonth, 1)) {
          card.appendChild(el('p', 'card-muted habits-grid-note',
            'Days in the future can be ticked once they arrive.'));
        }
        return card;
      }

      function render() {
        // Keep the draft, focus and grid scroll position across re-renders.
        var draftInput = container.querySelector('#habits-new-name');
        var draft = draftInput ? draftInput.value : '';
        var active = document.activeElement;
        var focusKey = focusAfterRender ||
          (active && container.contains(active) ? active.getAttribute('data-focus-key') : null);
        var oldScroll = container.querySelector('[data-scroll="grid"]');
        var scrollLeft = oldScroll ? oldScroll.scrollLeft : 0;
        focusAfterRender = null;

        container.textContent = '';
        container.appendChild(el('h2', 'section-title', 'Habits'));
        container.appendChild(renderAddCard(draft));
        container.appendChild(renderTodayCard());
        container.appendChild(renderGridCard());

        var newScroll = container.querySelector('[data-scroll="grid"]');
        if (newScroll) newScroll.scrollLeft = scrollLeft;
        if (focusKey) {
          var target = container.querySelector('[data-focus-key="' + focusKey + '"]');
          if (target) {
            try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); }
            if (target.tagName === 'INPUT' && target.type === 'text' && focusKey !== 'new-name') {
              target.select();
            }
          }
        }
      }

      function changeMonth(m) {
        if (m < 0 || m > 11 || m === viewMonth) return;
        viewMonth = m;
        var scroll = container.querySelector('[data-scroll="grid"]');
        if (scroll) scroll.scrollLeft = 0;
        render();
      }

      // ---------- Events (delegated, inside the container only) ----------

      container.addEventListener('submit', function (e) {
        var form = e.target.closest('[data-form]');
        if (!form || !container.contains(form)) return;
        e.preventDefault();
        message = null;

        if (form.getAttribute('data-form') === 'add') {
          var input = form.querySelector('#habits-new-name');
          var name = input.value.trim().slice(0, MAX_NAME);
          if (!name) {
            message = { type: 'error', text: 'Type a name for the habit first.' };
          } else if (commit(function () {
            var id = newId();
            state.habits.push({ id: id, name: name, createdAt: todayKey });
            state.log[id] = {};
          })) {
            input.value = '';
          }
          focusAfterRender = 'new-name';
          render();
          return;
        }

        if (form.getAttribute('data-form') === 'edit') {
          var id = form.getAttribute('data-id');
          var h = findHabit(id);
          var value = form.querySelector('input').value.trim().slice(0, MAX_NAME);
          if (!h) {
            editingId = null;
          } else if (!value) {
            message = { type: 'error', text: 'A habit needs a name.' };
            focusAfterRender = 'edit-' + id;
          } else if (commit(function () { h.name = value; })) {
            editingId = null;
            focusAfterRender = 'rename-' + id;
          }
          render();
        }
      });

      container.addEventListener('click', function (e) {
        var target = e.target.closest('[data-action]');
        if (!target || !container.contains(target)) return;
        var action = target.getAttribute('data-action');
        var id = target.getAttribute('data-id');

        switch (action) {
          case 'toggle-day':
            message = null;
            toggleDay(id, target.getAttribute('data-date'));
            render();
            break;
          case 'edit':
            message = null;
            editingId = id;
            confirmDeleteId = null;
            focusAfterRender = 'edit-' + id;
            render();
            break;
          case 'cancel-edit':
            message = null;
            focusAfterRender = 'rename-' + editingId;
            editingId = null;
            render();
            break;
          case 'delete':
            message = null;
            confirmDeleteId = id;
            editingId = null;
            focusAfterRender = 'confirm-' + id;
            render();
            break;
          case 'cancel-delete':
            confirmDeleteId = null;
            focusAfterRender = 'delete-' + id;
            render();
            break;
          case 'confirm-delete':
            message = null;
            if (commit(function () {
              state.habits = state.habits.filter(function (h) { return h.id !== id; });
              delete state.log[id];
            })) {
              message = { type: 'success', text: 'Habit deleted.' };
            }
            confirmDeleteId = null;
            render();
            break;
          case 'prev-month':
            changeMonth(viewMonth - 1);
            break;
          case 'next-month':
            changeMonth(viewMonth + 1);
            break;
        }
      });

      container.addEventListener('change', function (e) {
        var target = e.target;
        if (!container.contains(target)) return;
        var action = target.getAttribute('data-action');
        if (action === 'toggle-today') {
          message = null;
          toggleDay(target.getAttribute('data-id'), todayKey);
          render();
        } else if (action === 'pick-month') {
          changeMonth(parseInt(target.value, 10));
        }
      });

      container.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && (editingId || confirmDeleteId)) {
          focusAfterRender = editingId ? 'rename-' + editingId : 'delete-' + confirmDeleteId;
          editingId = null;
          confirmDeleteId = null;
          render();
        }
      });

      // If the tab comes back after midnight, move "today" forward.
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) return;
        var nowKey = Storage.todayKey();
        if (nowKey === todayKey) return;
        todayKey = nowKey;
        today = Storage.fromDateKey(todayKey);
        render();
      });

      render();
    }
  };
})();
