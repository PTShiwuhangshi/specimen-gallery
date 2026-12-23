/* JIJIRxiv registry — plain JS, no dependencies. */
(function () {
  'use strict';

  var papers = Array.isArray(window.JIJI_PAPERS) ? window.JIJI_PAPERS.slice() : [];
  var strings = window.JIJI_STRINGS || {};
  var fields = window.JIJI_FIELDS || {};
  var fieldCount = Object.keys(fields).length;
  var listEl = document.getElementById('paper-list');
  var countEl = document.getElementById('result-count');
  var searchEl = document.getElementById('q');
  var filtersEl = document.getElementById('field-filters');
  var resetEl = document.getElementById('reset');
  var summaryEl = document.getElementById('filter-summary');
  var drawerEl = filtersEl ? filtersEl.querySelector('.filter-drawer') : null;

  if (!listEl || !countEl || !searchEl || !filtersEl) {
    return;
  }

  var state = { query: '', field: 'all' };

  function t(key, fallback) {
    return strings[key] || fallback;
  }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function matches(p) {
    if (state.field !== 'all' && p.field_code !== state.field) {
      return false;
    }
    var q = state.query.trim().toLowerCase();
    if (!q) {
      return true;
    }
    var haystack = [
      p.id,
      p.title,
      (p.authors || []).join(' '),
      p.field_name,
      p.type,
      (p.keywords || []).join(' '),
      p.abstract
    ].join(' ').toLowerCase();
    return haystack.indexOf(q) !== -1;
  }

  function renderRow(p) {
    var authorSep = strings.author_sep || ', ';
    var authors = (p.authors || []).map(esc).join(authorSep) || '—';
    var bits = [p.date, p.type, p.version].filter(Boolean).map(function (v) {
      return '<span>' + esc(v) + '</span>';
    }).join('');
    var tags = (p.keywords || []).slice(0, 3).map(function (k) {
      return '<span class="tag">' + esc(k) + '</span>';
    }).join('');
    return (
      '<article class="paper-row">' +
        '<div class="paper-id">' + esc(p.id) +
          '<small>' + esc(p.field_code) + ' · ' + esc(p.field_name) + '</small></div>' +
        '<div class="paper-body">' +
          '<h3 class="paper-title"><a href="' + esc(p.page) + '">' + esc(p.title) + '</a></h3>' +
          '<p class="paper-byline">' + authors + '</p>' +
          '<div class="paper-meta">' + bits + tags + '</div>' +
        '</div>' +
        '<div class="paper-actions">' +
          '<a class="btn btn-red btn-sm" href="' + esc(p.page) + '">' +
            esc(t('preview', 'Preview')) + '</a>' +
          '<a class="btn btn-sm" href="' + esc(p.pdf) + '" download>' +
            esc(p.format && p.format !== 'pdf' ? '↓ '+p.format.toUpperCase() : t('download', 'Download PDF')) + '</a>' +
        '</div>' +
      '</article>'
    );
  }

  function render() {
    var rows = papers.filter(matches);
    if (rows.length) {
      listEl.innerHTML = rows.map(renderRow).join('');
    } else {
      var message = papers.length ? t('no_match', 'No matching entries.') : t('empty', 'No entries.');
      listEl.innerHTML = '<div class="empty-state">' + esc(message) + '</div>';
    }
    var pattern = t('showing', 'Showing {x} of {y}');
    countEl.textContent = pattern.replace('{x}', String(rows.length)).replace('{y}', String(papers.length));
  }

  function updateSummary() {
    if (!summaryEl) {
      return;
    }
    if (state.field === 'all') {
      var label = t('fields', 'Fields');
      summaryEl.textContent = fieldCount ? label + ' (' + fieldCount + ')' : label;
    } else {
      summaryEl.textContent = fields[state.field] || state.field;
    }
  }

  function syncUrl() {
    try {
      var url = new URL(window.location.href);
      if (state.field === 'all') {
        url.searchParams.delete('field');
      } else {
        url.searchParams.set('field', state.field);
      }
      window.history.replaceState(null, '', url.toString());
    } catch (e) {
      /* file:// or old browsers: ignore */
    }
  }

  function setField(field, closeDrawer) {
    state.field = field;
    var buttons = filtersEl.querySelectorAll('.filter');
    Array.prototype.forEach.call(buttons, function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-field') === field);
    });
    updateSummary();
    syncUrl();
    if (closeDrawer && drawerEl) {
      drawerEl.open = false;
    }
  }

  searchEl.addEventListener('input', function () {
    state.query = searchEl.value || '';
    render();
  });

  filtersEl.addEventListener('click', function (event) {
    var target = event.target;
    while (
      target &&
      target !== filtersEl &&
      !(target.classList && target.classList.contains('filter'))
    ) {
      target = target.parentNode;
    }
    if (target && target.classList && target.classList.contains('filter')) {
      setField(target.getAttribute('data-field') || 'all', true);
      render();
    }
  });

  if (resetEl) {
    resetEl.addEventListener('click', function () {
      searchEl.value = '';
      state.query = '';
      setField('all', true);
      render();
    });
  }

  try {
    var initial = new URLSearchParams(window.location.search).get('field');
    if (initial && fields[initial]) {
      setField(initial, false);
    } else {
      updateSummary();
    }
  } catch (e) {
    updateSummary();
  }

  render();
})();
