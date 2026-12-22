/* ==========================================================================
   Planner 2027 — Today module
   Top 3 priorities, a task list (add / tick / delete) and a short note,
   all stored per local day. Only the Today session edits this file and
   css/today.css. Storage key: "today". CSS class prefix: "today-".
   ========================================================================== */

(function () {
  'use strict';

  var Storage = window.PlannerStorage;
  var KEY = 'today';
  var PRIORITY_COUNT = 3;
  var NOTE_MAX = 500;
  var TASK_MAX = 200;

  window.PlannerModules = window.PlannerModules || {};

  // ---------- Data helpers ----------

  function makeId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // Merge stored data with defaults so old or imported data can't break us.
  function loadState() {
    var raw = Storage.get(KEY, { days: {} });
    var state = { days: {} };
    if (raw && typeof raw === 'object' && raw.days && typeof raw.days === 'object') {
      state.days = raw.days;
    }
    return state;
  }

  function normaliseDay(raw) {
    var day = { priorities: [], tasks: [], note: '' };
    raw = (raw && typeof raw === 'object') ? raw : {};

    var p = Array.isArray(raw.priorities) ? raw.priorities : [];
    for (var i = 0; i < PRIORITY_COUNT; i++) {
      day.priorities.push(typeof p[i] === 'string' ? p[i] : '');
    }

    if (Array.isArray(raw.tasks)) {
      raw.tasks.forEach(function (t) {
        if (t && typeof t.text === 'string' && t.text.trim() !== '') {
          day.tasks.push({
            id: typeof t.id === 'string' && t.id ? t.id : makeId(),
            text: t.text,
            done: t.done === true
          });
        }
      });
    }

    day.note = typeof raw.note === 'string' ? raw.note : '';
    return day;
  }

  // ---------- Small DOM helper ----------

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // ---------- Module ----------

  window.PlannerModules.today = {
    init: function (container) {
      var state = loadState();
      var dateKey = Storage.todayKey();
      var day = normaliseDay(state.days[dateKey]);

      // Static skeleton (no user text here — that's set via textContent/value).
      container.innerHTML =
        '<h2 class="section-title">Today</h2>' +
        '<p class="today-date card-muted"></p>' +
        '<div class="message message-error today-error" role="alert" hidden></div>' +
        '<div class="today-grid">' +
          '<div class="card today-card today-priorities">' +
            '<h3 class="card-title">Top 3 priorities</h3>' +
            '<ol class="today-priority-list"></ol>' +
          '</div>' +
          '<div class="card today-card today-tasks">' +
            '<div class="today-card-head">' +
              '<h3 class="card-title">Tasks</h3>' +
              '<span class="today-count card-muted" aria-live="polite"></span>' +
            '</div>' +
            '<form class="today-add" autocomplete="off">' +
              '<label class="today-visually-hidden" for="today-new-task">New task</label>' +
              '<input class="input today-add-input" id="today-new-task" type="text" ' +
                'maxlength="' + TASK_MAX + '" placeholder="Add a task…">' +
              '<button class="btn btn-primary today-add-btn" type="submit">Add</button>' +
            '</form>' +
            '<ul class="today-task-list"></ul>' +
            '<p class="empty-state today-empty">No tasks yet. Add one above.</p>' +
          '</div>' +
          '<div class="card today-card today-note">' +
            '<div class="today-card-head">' +
              '<h3 class="card-title"><label for="today-note-input">Note</label></h3>' +
              '<span class="today-note-count card-muted"></span>' +
            '</div>' +
            '<textarea class="textarea today-note-input" id="today-note-input" ' +
              'maxlength="' + NOTE_MAX + '" placeholder="Anything to remember today?"></textarea>' +
          '</div>' +
        '</div>';

      var dateEl = container.querySelector('.today-date');
      var errorEl = container.querySelector('.today-error');
      var priorityList = container.querySelector('.today-priority-list');
      var countEl = container.querySelector('.today-count');
      var addForm = container.querySelector('.today-add');
      var addInput = container.querySelector('.today-add-input');
      var taskList = container.querySelector('.today-task-list');
      var emptyEl = container.querySelector('.today-empty');
      var noteInput = container.querySelector('.today-note-input');
      var noteCount = container.querySelector('.today-note-count');

      // ---------- Saving ----------

      function save() {
        state.days[dateKey] = day;
        if (Storage.set(KEY, state)) {
          errorEl.hidden = true;
          errorEl.textContent = '';
        } else {
          errorEl.textContent = 'Could not save — storage may be full.';
          errorEl.hidden = false;
        }
      }

      // ---------- Rendering ----------

      function renderDate() {
        var d = Storage.fromDateKey(dateKey);
        dateEl.textContent = d ? d.toLocaleDateString(undefined, {
          weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
        }) : '';
      }

      function renderPriorities() {
        priorityList.innerHTML = '';
        day.priorities.forEach(function (text, i) {
          var li = el('li', 'today-priority');
          var num = el('span', 'today-priority-num', String(i + 1));
          num.setAttribute('aria-hidden', 'true');
          var input = el('input', 'input today-priority-input');
          input.type = 'text';
          input.maxLength = TASK_MAX;
          input.placeholder = 'Priority ' + (i + 1);
          input.setAttribute('aria-label', 'Priority ' + (i + 1));
          input.value = text;
          input.addEventListener('input', function () {
            day.priorities[i] = input.value;
            save();
          });
          li.appendChild(num);
          li.appendChild(input);
          priorityList.appendChild(li);
        });
      }

      function renderCount() {
        var total = day.tasks.length;
        var done = day.tasks.filter(function (t) { return t.done; }).length;
        countEl.textContent = total ? done + ' of ' + total + ' done' : '';
      }

      function renderTasks() {
        taskList.innerHTML = '';
        day.tasks.forEach(function (task) {
          var li = el('li', 'today-task' + (task.done ? ' today-task-done' : ''));

          var label = el('label', 'today-task-label');
          var box = el('input', 'checkbox today-task-check');
          box.type = 'checkbox';
          box.checked = task.done;
          var text = el('span', 'today-task-text', task.text);
          label.appendChild(box);
          label.appendChild(text);

          var del = el('button', 'btn btn-small today-task-delete', '✕');
          del.type = 'button';
          del.setAttribute('aria-label', 'Delete task: ' + task.text);
          del.title = 'Delete task';

          box.addEventListener('change', function () {
            task.done = box.checked;
            li.classList.toggle('today-task-done', task.done);
            save();
            renderCount();
          });

          del.addEventListener('click', function () {
            day.tasks = day.tasks.filter(function (t) { return t.id !== task.id; });
            save();
            renderTasks();
            addInput.focus();
          });

          li.appendChild(label);
          li.appendChild(del);
          taskList.appendChild(li);
        });

        emptyEl.hidden = day.tasks.length > 0;
        renderCount();
      }

      function renderNoteCount() {
        noteCount.textContent = noteInput.value.length + ' / ' + NOTE_MAX;
      }

      function renderAll() {
        renderDate();
        renderPriorities();
        renderTasks();
        noteInput.value = day.note;
        renderNoteCount();
      }

      // ---------- Events ----------

      addForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var text = addInput.value.trim();
        if (!text) {
          addInput.focus();
          return;
        }
        day.tasks.push({ id: makeId(), text: text.slice(0, TASK_MAX), done: false });
        save();
        addInput.value = '';
        renderTasks();
        addInput.focus();
      });

      noteInput.addEventListener('input', function () {
        day.note = noteInput.value.slice(0, NOTE_MAX);
        save();
        renderNoteCount();
      });

      // If the app stays open past midnight, switch to the new day.
      function checkDayChange() {
        var now = Storage.todayKey();
        if (now === dateKey) return;
        dateKey = now;
        state = loadState();
        day = normaliseDay(state.days[dateKey]);
        renderAll();
      }

      window.addEventListener('focus', checkDayChange);
      window.addEventListener('hashchange', checkDayChange);
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) checkDayChange();
      });

      renderAll();
    }
  };
})();
