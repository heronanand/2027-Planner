/* ==========================================================================
   Planner 2027 — Goals module
   Yearly goals with categories, target quarter, progress % and milestones.
   Storage key: "goals". CSS class prefix: "goals-".
   ========================================================================== */

(function () {
  'use strict';

  var Storage = window.PlannerStorage;
  var KEY = 'goals';

  var CATEGORIES = ['Health', 'Career', 'Finance', 'Learning', 'Relationships', 'Personal', 'Other'];
  var QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'];
  var QUARTER_LABELS = {
    Q1: 'Q1 · Jan–Mar',
    Q2: 'Q2 · Apr–Jun',
    Q3: 'Q3 · Jul–Sep',
    Q4: 'Q4 · Oct–Dec',
    '': 'No quarter'
  };

  window.PlannerModules = window.PlannerModules || {};

  /* ---------- Data helpers ---------- */

  function makeId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function clampPercent(n) {
    n = Math.round(Number(n));
    if (!isFinite(n)) return 0;
    return Math.max(0, Math.min(100, n));
  }

  function str(v) {
    return typeof v === 'string' ? v : '';
  }

  // Older or imported data may be missing fields or contain junk: clean it up.
  function normaliseMilestone(m) {
    if (!m || typeof m !== 'object') return null;
    var title = str(m.title).trim();
    if (!title) return null;
    return { id: str(m.id) || makeId(), title: title, done: m.done === true };
  }

  function normaliseGoal(g) {
    if (!g || typeof g !== 'object') return null;
    var title = str(g.title).trim();
    if (!title) return null;
    var milestones = Array.isArray(g.milestones) ? g.milestones.map(normaliseMilestone).filter(Boolean) : [];
    return {
      id: str(g.id) || makeId(),
      title: title,
      category: CATEGORIES.indexOf(g.category) !== -1 ? g.category : 'Other',
      quarter: QUARTERS.indexOf(g.quarter) !== -1 ? g.quarter : '',
      notes: str(g.notes),
      progress: clampPercent(g.progress),
      milestones: milestones,
      createdAt: str(g.createdAt) || Storage.todayKey()
    };
  }

  function loadState() {
    var raw = Storage.get(KEY, { items: [] });
    var items = raw && Array.isArray(raw.items) ? raw.items : [];
    return { items: items.map(normaliseGoal).filter(Boolean) };
  }

  // With milestones, progress = share completed. Without, the manual value.
  function goalProgress(goal) {
    if (goal.milestones.length) {
      var done = goal.milestones.filter(function (m) { return m.done; }).length;
      return Math.round((done / goal.milestones.length) * 100);
    }
    return goal.progress;
  }

  function isDone(goal) {
    return goalProgress(goal) >= 100;
  }

  /* ---------- DOM helpers ---------- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function button(label, className, onClick) {
    var b = el('button', 'btn ' + (className || ''), label);
    b.type = 'button';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }

  function makeSelect(options, value, id) {
    var s = el('select', 'select');
    if (id) s.id = id;
    options.forEach(function (opt) {
      var o = el('option', null, opt.label);
      o.value = opt.value;
      if (opt.value === value) o.selected = true;
      s.appendChild(o);
    });
    return s;
  }

  function field(labelText, control) {
    var wrap = el('div', 'field');
    var label = el('label', 'label', labelText);
    if (control.id) label.htmlFor = control.id;
    wrap.appendChild(label);
    wrap.appendChild(control);
    return wrap;
  }

  function categoryOptions() {
    return CATEGORIES.map(function (c) { return { value: c, label: c }; });
  }

  function quarterOptions() {
    return [{ value: '', label: 'No quarter' }].concat(
      QUARTERS.map(function (q) { return { value: q, label: QUARTER_LABELS[q] }; })
    );
  }

  function progressBar(percent) {
    var bar = el('div', 'goals-progress');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    bar.setAttribute('aria-valuenow', String(percent));
    var fill = el('div', 'goals-progress-fill' + (percent >= 100 ? ' goals-progress-fill-done' : ''));
    fill.style.width = percent + '%';
    bar.appendChild(fill);
    return bar;
  }

  /* ---------- Module ---------- */

  window.PlannerModules.goals = {
    init: function (container) {
      var state = loadState();
      var ui = {
        view: 'all',          // 'all' | 'quarter'
        category: '',         // '' = all categories
        status: 'all',        // 'all' | 'active' | 'done'
        editingId: null,
        message: null         // { type: 'success'|'error', text }
      };

      function save() {
        if (!Storage.set(KEY, state)) {
          ui.message = { type: 'error', text: 'Could not save — storage may be full.' };
          return false;
        }
        return true;
      }

      function findGoal(id) {
        for (var i = 0; i < state.items.length; i++) {
          if (state.items[i].id === id) return state.items[i];
        }
        return null;
      }

      function update(fn) {
        fn();
        save();
        render();
      }

      function visibleGoals() {
        return state.items.filter(function (g) {
          if (ui.category && g.category !== ui.category) return false;
          if (ui.status === 'active' && isDone(g)) return false;
          if (ui.status === 'done' && !isDone(g)) return false;
          return true;
        });
      }

      /* ----- Summary ----- */

      function renderSummary() {
        var card = el('div', 'card goals-summary');
        var total = state.items.length;
        var done = state.items.filter(isDone).length;
        var overall = total
          ? Math.round(state.items.reduce(function (sum, g) { return sum + goalProgress(g); }, 0) / total)
          : 0;

        var stats = el('div', 'goals-stats');
        [
          { value: String(total), label: total === 1 ? 'Goal' : 'Goals' },
          { value: String(done), label: 'Done' },
          { value: overall + '%', label: 'Overall' }
        ].forEach(function (s) {
          var stat = el('div', 'goals-stat');
          stat.appendChild(el('div', 'goals-stat-value', s.value));
          stat.appendChild(el('div', 'goals-stat-label', s.label));
          stats.appendChild(stat);
        });
        card.appendChild(stats);
        card.appendChild(progressBar(overall));
        return card;
      }

      /* ----- Add form ----- */

      function renderAddForm() {
        var card = el('div', 'card');
        card.appendChild(el('h3', 'card-title', 'Add a goal'));

        var form = el('form', 'goals-form');
        form.noValidate = true;

        var title = el('input', 'input');
        title.id = 'goals-new-title';
        title.type = 'text';
        title.maxLength = 120;
        title.placeholder = 'e.g. Run a half marathon';
        title.required = true;

        var category = makeSelect(categoryOptions(), 'Personal', 'goals-new-category');
        var quarter = makeSelect(quarterOptions(), '', 'goals-new-quarter');

        var notes = el('textarea', 'textarea goals-notes-input');
        notes.id = 'goals-new-notes';
        notes.maxLength = 1000;
        notes.placeholder = 'Why it matters, how you will measure it (optional)';

        form.appendChild(field('Goal', title));
        var row = el('div', 'goals-form-row');
        row.appendChild(field('Category', category));
        row.appendChild(field('Target quarter', quarter));
        form.appendChild(row);
        form.appendChild(field('Notes', notes));

        var actions = el('div', 'btn-row');
        var submit = el('button', 'btn btn-primary', 'Add goal');
        submit.type = 'submit';
        actions.appendChild(submit);
        form.appendChild(actions);

        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var t = title.value.trim();
          if (!t) {
            ui.message = { type: 'error', text: 'Give your goal a title.' };
            render();
            var again = container.querySelector('#goals-new-title');
            if (again) again.focus();
            return;
          }
          state.items.unshift(normaliseGoal({
            title: t,
            category: category.value,
            quarter: quarter.value,
            notes: notes.value.trim(),
            progress: 0,
            milestones: []
          }));
          if (save()) ui.message = { type: 'success', text: 'Goal added.' };
          render();
        });

        card.appendChild(form);
        return card;
      }

      /* ----- Toolbar: view + filters ----- */

      function renderToolbar() {
        var bar = el('div', 'goals-toolbar');

        var seg = el('div', 'segmented goals-view-switch');
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', 'View');
        [{ v: 'all', l: 'All goals' }, { v: 'quarter', l: 'By quarter' }].forEach(function (opt) {
          var b = el('button', 'segmented-option', opt.l);
          b.type = 'button';
          b.setAttribute('aria-pressed', ui.view === opt.v ? 'true' : 'false');
          b.addEventListener('click', function () {
            ui.view = opt.v;
            render();
          });
          seg.appendChild(b);
        });
        bar.appendChild(seg);

        var filters = el('div', 'goals-filters');
        var cat = makeSelect(
          [{ value: '', label: 'All categories' }].concat(categoryOptions()),
          ui.category
        );
        cat.setAttribute('aria-label', 'Filter by category');
        cat.addEventListener('change', function () {
          ui.category = cat.value;
          render();
        });

        var status = makeSelect([
          { value: 'all', label: 'All statuses' },
          { value: 'active', label: 'In progress' },
          { value: 'done', label: 'Done' }
        ], ui.status);
        status.setAttribute('aria-label', 'Filter by status');
        status.addEventListener('change', function () {
          ui.status = status.value;
          render();
        });

        filters.appendChild(cat);
        filters.appendChild(status);
        bar.appendChild(filters);
        return bar;
      }

      /* ----- Goal card ----- */

      function renderMilestones(goal) {
        var wrap = el('div', 'goals-milestones');
        wrap.appendChild(el('h4', 'goals-subtitle', 'Milestones'));

        if (goal.milestones.length) {
          var list = el('ul', 'goals-milestone-list');
          goal.milestones.forEach(function (m) {
            var li = el('li', 'goals-milestone' + (m.done ? ' goals-milestone-done' : ''));
            var label = el('label', 'goals-milestone-label');
            var cb = el('input', 'checkbox');
            cb.type = 'checkbox';
            cb.checked = m.done;
            cb.addEventListener('change', function () {
              update(function () { m.done = cb.checked; });
            });
            label.appendChild(cb);
            label.appendChild(el('span', 'goals-milestone-text', m.title));
            li.appendChild(label);

            var del = button('×', 'btn-small goals-icon-btn', function () {
              update(function () {
                goal.milestones = goal.milestones.filter(function (x) { return x.id !== m.id; });
              });
            });
            del.setAttribute('aria-label', 'Delete milestone: ' + m.title);
            li.appendChild(del);
            list.appendChild(li);
          });
          wrap.appendChild(list);
        }

        var form = el('form', 'goals-milestone-form');
        var input = el('input', 'input');
        input.type = 'text';
        input.maxLength = 120;
        input.placeholder = 'Add a milestone';
        input.setAttribute('aria-label', 'New milestone for ' + goal.title);
        var add = el('button', 'btn', 'Add');
        add.type = 'submit';
        form.appendChild(input);
        form.appendChild(add);
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var t = input.value.trim();
          if (!t) return;
          update(function () {
            goal.milestones.push({ id: makeId(), title: t, done: false });
          });
          // Keep focus in the same goal's milestone box for quick entry.
          var card = container.querySelector('[data-goal-id="' + goal.id + '"] .goals-milestone-form .input');
          if (card) card.focus();
        });
        wrap.appendChild(form);
        return wrap;
      }

      function renderManualProgress(goal) {
        var wrap = el('div', 'goals-manual');
        var id = 'goals-range-' + goal.id;
        var label = el('label', 'label', 'Progress');
        label.htmlFor = id;
        var range = el('input', 'goals-range');
        range.type = 'range';
        range.id = id;
        range.min = '0';
        range.max = '100';
        range.step = '5';
        range.value = String(goal.progress);
        var out = el('span', 'goals-range-value', goal.progress + '%');
        range.addEventListener('input', function () {
          out.textContent = range.value + '%';
        });
        range.addEventListener('change', function () {
          update(function () { goal.progress = clampPercent(range.value); });
        });
        wrap.appendChild(label);
        var row = el('div', 'goals-range-row');
        row.appendChild(range);
        row.appendChild(out);
        wrap.appendChild(row);
        wrap.appendChild(el('p', 'goals-hint', 'Add milestones to track progress automatically.'));
        return wrap;
      }

      function renderEditForm(goal) {
        var form = el('form', 'goals-edit');
        var title = el('input', 'input');
        title.id = 'goals-edit-title-' + goal.id;
        title.type = 'text';
        title.maxLength = 120;
        title.value = goal.title;
        var category = makeSelect(categoryOptions(), goal.category, 'goals-edit-category-' + goal.id);
        var quarter = makeSelect(quarterOptions(), goal.quarter, 'goals-edit-quarter-' + goal.id);
        var notes = el('textarea', 'textarea goals-notes-input');
        notes.id = 'goals-edit-notes-' + goal.id;
        notes.maxLength = 1000;
        notes.value = goal.notes;

        form.appendChild(field('Goal', title));
        var row = el('div', 'goals-form-row');
        row.appendChild(field('Category', category));
        row.appendChild(field('Target quarter', quarter));
        form.appendChild(row);
        form.appendChild(field('Notes', notes));

        var actions = el('div', 'btn-row');
        var saveBtn = el('button', 'btn btn-primary btn-small', 'Save');
        saveBtn.type = 'submit';
        actions.appendChild(saveBtn);
        actions.appendChild(button('Cancel', 'btn-small', function () {
          ui.editingId = null;
          render();
        }));
        form.appendChild(actions);

        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var t = title.value.trim();
          if (!t) {
            title.focus();
            return;
          }
          ui.editingId = null;
          update(function () {
            goal.title = t;
            goal.category = category.value;
            goal.quarter = quarter.value;
            goal.notes = notes.value.trim();
          });
        });
        return form;
      }

      function renderGoal(goal) {
        var pct = goalProgress(goal);
        var card = el('article', 'card goals-card' + (pct >= 100 ? ' goals-card-done' : ''));
        card.setAttribute('data-goal-id', goal.id);

        if (ui.editingId === goal.id) {
          card.appendChild(renderEditForm(goal));
          return card;
        }

        var head = el('div', 'goals-card-head');
        head.appendChild(el('h3', 'goals-card-title', goal.title));
        head.appendChild(el('span', 'goals-percent', pct + '%'));
        card.appendChild(head);

        var tags = el('div', 'goals-tags');
        tags.appendChild(el('span', 'goals-tag goals-tag-category', goal.category));
        if (goal.quarter) tags.appendChild(el('span', 'goals-tag', goal.quarter));
        if (pct >= 100) tags.appendChild(el('span', 'goals-tag goals-tag-done', 'Done'));
        card.appendChild(tags);

        card.appendChild(progressBar(pct));

        if (goal.notes) card.appendChild(el('p', 'goals-notes', goal.notes));

        if (!goal.milestones.length) card.appendChild(renderManualProgress(goal));
        card.appendChild(renderMilestones(goal));

        var actions = el('div', 'btn-row goals-card-actions');
        actions.appendChild(button('Edit', 'btn-small', function () {
          ui.editingId = goal.id;
          render();
          var t = container.querySelector('#goals-edit-title-' + goal.id);
          if (t) t.focus();
        }));
        actions.appendChild(button('Delete', 'btn-small btn-danger', function () {
          if (!window.confirm('Delete the goal "' + goal.title + '"? This cannot be undone.')) return;
          update(function () {
            state.items = state.items.filter(function (g) { return g.id !== goal.id; });
          });
        }));
        card.appendChild(actions);
        return card;
      }

      /* ----- Lists ----- */

      function renderList(goals) {
        var wrap = el('div', 'goals-list');
        goals.forEach(function (g) { wrap.appendChild(renderGoal(g)); });
        return wrap;
      }

      function renderQuarterView(goals) {
        var grid = el('div', 'goals-quarters');
        QUARTERS.concat(['']).forEach(function (q) {
          var inQ = goals.filter(function (g) { return g.quarter === q; });
          if (q === '' && !inQ.length) return; // hide "No quarter" when empty

          var col = el('section', 'goals-quarter');
          var head = el('div', 'goals-quarter-head');
          head.appendChild(el('h3', 'goals-quarter-title', QUARTER_LABELS[q]));
          if (inQ.length) {
            var avg = Math.round(inQ.reduce(function (s, g) { return s + goalProgress(g); }, 0) / inQ.length);
            head.appendChild(el('span', 'goals-quarter-meta', inQ.length + ' · ' + avg + '%'));
          }
          col.appendChild(head);

          if (inQ.length) {
            col.appendChild(renderList(inQ));
          } else {
            col.appendChild(el('p', 'goals-quarter-empty', 'No goals'));
          }
          grid.appendChild(col);
        });
        return grid;
      }

      /* ----- Full render ----- */

      function render() {
        container.innerHTML = '';
        container.appendChild(el('h2', 'section-title', 'Goals for 2027'));
        container.appendChild(renderSummary());
        container.appendChild(renderAddForm());

        if (ui.message) {
          var msg = el('div', 'message message-' + ui.message.type, ui.message.text);
          msg.setAttribute('role', ui.message.type === 'error' ? 'alert' : 'status');
          container.appendChild(msg);
          ui.message = null;
        }

        if (!state.items.length) {
          var empty = el('div', 'card');
          empty.appendChild(el('p', 'empty-state', 'No goals yet. Add your first goal for 2027 above.'));
          container.appendChild(empty);
          return;
        }

        container.appendChild(renderToolbar());

        var goals = visibleGoals();
        if (!goals.length) {
          var none = el('div', 'card');
          none.appendChild(el('p', 'empty-state', 'No goals match these filters.'));
          container.appendChild(none);
          return;
        }

        container.appendChild(ui.view === 'quarter' ? renderQuarterView(goals) : renderList(goals));
      }

      render();
    }
  };
})();
