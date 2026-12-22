/* ==========================================================================
   Planner 2027 — Goals module
   Placeholder. Only the Goals session edits this file and css/goals.css.
   Storage key: "goals". CSS class prefix: "goals-".
   ========================================================================== */

(function () {
  'use strict';

  window.PlannerModules = window.PlannerModules || {};

  window.PlannerModules.goals = {
    init: function (container) {
      container.innerHTML =
        '<h2 class="section-title">Goals</h2>' +
        '<div class="card goals-placeholder">' +
          '<p class="empty-state">Coming soon</p>' +
        '</div>';
    }
  };
})();
