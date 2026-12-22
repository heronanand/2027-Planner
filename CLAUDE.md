# Planner 2027 — notes for Claude sessions

A personal 2027 planner. Plain HTML, CSS and JavaScript: no frameworks, no build step, no external libraries, no ES modules. It must work when `index.html` is opened by double-clicking (`file://`) and on GitHub Pages, so every path is relative.

## Golden rule for module sessions

**A module session edits only its own two files**:

| Module | JS file          | CSS file          | Storage key | CSS prefix |
|--------|------------------|-------------------|-------------|------------|
| Today  | `js/today.js`    | `css/today.css`   | `today`     | `today-`   |
| Habits | `js/habits.js`   | `css/habits.css`  | `habits`    | `habits-`  |
| Goals  | `js/goals.js`    | `css/goals.css`   | `goals`     | `goals-`   |

Do **not** edit `index.html`, `css/base.css`, `js/storage.js`, `js/app.js`, other modules' files, or this file. Every file is already loaded by `index.html`. If you need a change in a shared file, write it down in your final summary instead of making it.

## File structure

```
index.html        Header with date, nav, one <section> per page; loads ALL css/js
css/base.css      Theme variables (light/dark), layout, shared .card/.btn/.input styles, settings styles
css/today.css     Today module styles   (today- prefix)
css/habits.css    Habits module styles  (habits- prefix)
css/goals.css     Goals module styles   (goals- prefix)
js/storage.js     window.PlannerStorage: get/set/export/import + local date helpers
js/today.js       window.PlannerModules.today
js/habits.js      window.PlannerModules.habits
js/goals.js       window.PlannerModules.goals
js/app.js         Navigation, theme, header date, Settings page, starts modules (loaded last)
```

Script load order: `storage.js` → `today.js` → `habits.js` → `goals.js` → `app.js`.

## Module pattern

Each module file is an IIFE that registers itself on `window.PlannerModules`. `app.js` calls `init(container)` once on page load, where `container` is that module's `<section>` (e.g. `#section-habits`). Errors thrown in `init` are caught and shown in that section only.

```js
(function () {
  'use strict';

  var Storage = window.PlannerStorage;
  var KEY = 'habits';

  window.PlannerModules = window.PlannerModules || {};

  window.PlannerModules.habits = {
    init: function (container) {
      var state = Storage.get(KEY, { habits: [], log: {} });
      // Render into `container` only. Never touch elements outside it.
      container.innerHTML = '<h2 class="section-title">Habits</h2>';
    }
  };
})();
```

Rules:
- Keep all variables inside the IIFE. The only globals a module adds are under `window.PlannerModules.<name>`.
- Render only inside the given `container`. Query with `container.querySelector(...)`, not `document`.
- Build text with `textContent` (or escape it) — never put user input straight into `innerHTML`.
- Sections are hidden with the `hidden` attribute when inactive; `init` runs even while hidden.

## Storage (`js/storage.js`)

All data lives in `localStorage` under `planner2027:<key>`. Values are JSON. Keys must be lowercase letters, numbers, `-` or `_`. Each module uses **only its own key** (`today`, `habits`, `goals`). `settings` belongs to `app.js`.

| Function | Description |
|---|---|
| `PlannerStorage.get(key, fallback)` | Returns the stored value, or `fallback` if missing **or corrupt**. Never throws on bad data. |
| `PlannerStorage.set(key, value)` | Saves a JSON-serialisable value. Returns `true`/`false` (false = e.g. storage full). |
| `PlannerStorage.remove(key)` | Deletes a key. |
| `PlannerStorage.keys()` | Lists stored planner keys (without the prefix). |
| `PlannerStorage.exportAll()` | `{ app: 'planner-2027', version: 1, exportedAt, data: { key: value } }` |
| `PlannerStorage.validateImport(obj)` | `{ ok: true, keys }` or `{ ok: false, error }` |
| `PlannerStorage.importAll(obj)` | Validates, then replaces **all** planner data. Restores old data if a write fails. |
| `PlannerStorage.todayKey()` | Today's **local** date as `"YYYY-MM-DD"`. |
| `PlannerStorage.toDateKey(date)` | Any `Date` as a local `"YYYY-MM-DD"`. |
| `PlannerStorage.fromDateKey(str)` | `"YYYY-MM-DD"` → local `Date` at midnight, or `null` if invalid. |

Examples:

```js
var Storage = window.PlannerStorage;

// Read with a safe default (also returned when data is corrupt)
var data = Storage.get('goals', { items: [] });

// Change and save
data.items.push({ id: Date.now().toString(36), title: 'Run a 10k', done: false });
if (!Storage.set('goals', data)) {
  alert('Could not save — storage may be full.');
}

// Data keyed by day
var today = Storage.get('today', { days: {} });
var entry = today.days[Storage.todayKey()] || { tasks: [] };
```

Treat stored data defensively: always merge with defaults, because older or imported data may be missing fields. The Settings page handles export/import for all keys automatically — modules don't need to do anything.

## Dates: always local, never UTC

Calendar days must follow the user's local time zone.

- **Do** use `PlannerStorage.todayKey()`, `toDateKey(date)` and `fromDateKey(str)`.
- **Do** build dates with `new Date(year, monthIndex, day)`.
- **Don't** use `new Date().toISOString().slice(0, 10)` — that's UTC and gives the wrong day in the evening/morning in many time zones.
- **Don't** parse `"YYYY-MM-DD"` with `new Date("2027-01-05")` — that's parsed as UTC midnight.
- Use `toLocaleDateString()` for display.
- `exportedAt` in backups is the only intentional UTC timestamp.

## CSS rules

- Every class in a module CSS file starts with the module prefix: `today-`, `habits-`, `goals-`. No bare element selectors (`button { }`) or unprefixed classes in module files.
- Reuse the shared classes from `base.css` in your markup: `.card`, `.card-title`, `.card-muted`, `.empty-state`, `.section-title`, `.btn`, `.btn-primary`, `.btn-danger`, `.btn-small`, `.btn-row`, `.field`, `.label`, `.input`, `.select`, `.textarea`, `.checkbox`, `.message`, `.message-success`, `.message-error`.
- Use the colour variables (`var(--color-surface)`, `--color-text`, `--color-text-muted`, `--color-border`, `--color-primary`, `--color-danger`, `--color-success`, etc.) and spacing variables (`--space-1` … `--space-6`, `--radius`, …) so light and dark themes both work. Don't hard-code colours.
- Mobile-first: write base styles for phones, then add `@media (min-width: 768px)` for laptops. Touch targets ≥ 44px.
- Base/shell classes use `app-` (shell), `settings-` (settings page) or no prefix (shared components).

## Testing

Open `index.html` directly in a browser. Check both themes (Settings → Theme), phone width (DevTools device mode) and laptop width, and that export → import round-trips your data. Check the console for errors.
