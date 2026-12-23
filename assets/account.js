/* JIJIRxiv account and submission page. */
(function () {
  'use strict';

  var API_BASE = 'https://api.jijirxiv.bond';
  var state = { user: null, fields: [], types: [] };
  var statusEl = document.getElementById('account-status');
  var loginSection = document.getElementById('login-section');
  var userSection = document.getElementById('user-section');
  var uploadSection = document.getElementById('upload-section');
  var submissionsSection = document.getElementById('submissions-section');
  var form = document.getElementById('upload-form');
  var formStatus = document.getElementById('form-status');
  var submitButton = document.getElementById('submit-button');
  var fieldSelect = document.getElementById('paper-field');
  var typeSelect = document.getElementById('paper-type');
  var listEl = document.getElementById('submission-list');

  function show(element, visible) {
    if (element) element.hidden = !visible;
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function splitList(value, pattern) {
    return String(value || '')
      .split(pattern)
      .map(function (item) { return item.trim(); })
      .filter(Boolean);
  }

  async function api(path, options) {
    var response = await fetch(API_BASE + path, Object.assign({ credentials: 'include' }, options || {}));
    var data = null;
    try { data = await response.json(); } catch (e) { data = null; }
    if (!response.ok) {
      var error = new Error((data && (data.error || data.message)) || ('HTTP ' + response.status));
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  function fieldName(code) {
    for (var i = 0; i < state.fields.length; i += 1) {
      if (state.fields[i].code === code) return state.fields[i].en || code;
    }
    return code;
  }

  function fillFields(data) {
    state.fields = data.fields || [];
    state.types = data.types || [];
    fieldSelect.innerHTML = '';
    state.fields.forEach(function (field) {
      var option = document.createElement('option');
      option.value = field.code;
      option.textContent = field.code + ' · ' + (field.en || field.zh || field.code);
      fieldSelect.appendChild(option);
    });
    typeSelect.innerHTML = '';
    state.types.forEach(function (item) {
      var option = document.createElement('option');
      option.value = item.key;
      option.textContent = item.en || item.zh || item.key;
      typeSelect.appendChild(option);
    });
  }

  function renderSubmissions(submissions) {
    if (!submissions.length) {
      listEl.innerHTML = '<p class="muted">No submissions yet.</p>';
      return;
    }
    listEl.innerHTML = submissions.map(function (item) {
      var canOpen = item.status !== 'draft';
      var title = escapeHtml(item.title);
      var meta = escapeHtml(fieldName(item.field_code)) + ' · ' + escapeHtml(item.status) + ' · ' + escapeHtml((item.created_at || '').slice(0, 10));
      var link = canOpen
        ? '<a href="' + API_BASE + '/api/submissions/' + encodeURIComponent(item.id) + '/pdf" target="_blank" rel="noopener">Open PDF</a>'
        : '<span class="muted">No PDF</span>';
      return '<article class="account-item">' +
        '<div><strong>' + title + '</strong><div class="muted">' + meta + '</div></div>' +
        '<div class="account-item-action">' + link + '</div>' +
        '</article>';
    }).join('');
  }

  async function loadSubmissions() {
    try {
      var data = await api('/api/submissions');
      renderSubmissions(data.submissions || []);
    } catch (error) {
      listEl.innerHTML = '<p class="muted">' + escapeHtml(error.message) + '</p>';
    }
  }

  function uploadPdf(submissionId, file) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('PUT', API_BASE + '/api/submissions/' + encodeURIComponent(submissionId) + '/pdf');
      xhr.withCredentials = true;
      xhr.setRequestHeader('Content-Type', 'application/pdf');
      xhr.upload.onprogress = function (event) {
        if (event.lengthComputable) {
          formStatus.textContent = 'Uploading… ' + Math.round((event.loaded / event.total) * 100) + '%';
        }
      };
      xhr.onload = function () {
        var data = null;
        try { data = JSON.parse(xhr.responseText || '{}'); } catch (e) { data = {}; }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          reject(new Error((data && data.error) || ('Upload failed: HTTP ' + xhr.status)));
        }
      };
      xhr.onerror = function () { reject(new Error('Upload failed')); };
      xhr.send(file);
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    var title = document.getElementById('paper-title').value.trim();
    var authors = splitList(document.getElementById('paper-authors').value, /[;；\n]+/);
    var affiliations = splitList(document.getElementById('paper-affiliations').value, /[;；\n]+/);
    var keywords = splitList(document.getElementById('paper-keywords').value, /[,，;；\n]+/);
    var abstractText = document.getElementById('paper-abstract').value.trim();
    var fieldCode = fieldSelect.value;
    var type = typeSelect.value;
    var file = document.getElementById('paper-pdf').files[0];

    if (!file) {
      formStatus.textContent = 'Please choose a PDF file.';
      return;
    }
    if (file.type && file.type !== 'application/pdf') {
      formStatus.textContent = 'The file must be a PDF.';
      return;
    }

    submitButton.disabled = true;
    formStatus.textContent = 'Creating submission…';
    var submissionId = null;
    try {
      var created = await api('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title,
          authors: authors,
          affiliations: affiliations,
          abstract: abstractText,
          keywords: keywords,
          field_code: fieldCode,
          type: type
        })
      });
      submissionId = created.submission.id;
      formStatus.textContent = 'Uploading PDF…';
      await uploadPdf(submissionId, file);
      formStatus.textContent = 'Submitted for review.';
      form.reset();
      await loadSubmissions();
    } catch (error) {
      formStatus.textContent = 'Error: ' + error.message;
      if (submissionId) {
        await loadSubmissions();
      }
    } finally {
      submitButton.disabled = false;
    }
  }

  async function init() {
    try {
      var fieldsData = await api('/fields');
      fillFields(fieldsData);
    } catch (error) {
      statusEl.textContent = 'Unable to load fields: ' + error.message;
      return;
    }

    var params = new URLSearchParams(window.location.search);
    var loginError = params.get('error');
    var user = null;
    try {
      var me = await api('/auth/me');
      user = me.user;
    } catch (error) {
      if (error.status !== 401) {
        statusEl.textContent = 'Unable to check session: ' + error.message;
        return;
      }
    }

    if (!user) {
      show(userSection, false);
      show(uploadSection, false);
      show(submissionsSection, false);
      show(loginSection, true);
      statusEl.textContent = loginError ? 'Sign-in failed: ' + loginError : 'Not signed in.';
      return;
    }

    state.user = user;
    show(loginSection, false);
    show(userSection, true);
    show(uploadSection, true);
    show(submissionsSection, true);
    document.getElementById('user-login').textContent = '@' + (user.login || '');
    document.getElementById('user-name').textContent = user.name || user.login || 'GitHub user';
    var avatar = document.getElementById('user-avatar');
    if (user.avatar_url) {
      avatar.src = user.avatar_url;
      show(avatar, true);
    }
    statusEl.textContent = 'Signed in.';
    await loadSubmissions();
  }

  document.getElementById('logout-button').addEventListener('click', async function () {
    try {
      await fetch(API_BASE + '/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      window.location.reload();
    }
  });

  form.addEventListener('submit', handleSubmit);
  init();
})();
