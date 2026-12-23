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
    fieldSelect.innerHTML = '<option value="" selected>Choose a field</option>';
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
      listEl.innerHTML = '<div class="no-records"><strong>No documents found</strong><p>Try another status or start a new submission.</p><a href="submit.html">Submit a manuscript →</a></div>';
      return;
    }
    listEl.innerHTML = submissions.map(function (item) {
      var canOpen = item.status !== 'draft';
      var title = escapeHtml(item.title);
      var meta = escapeHtml(fieldName(item.field_code)) + ' · ' + escapeHtml(labels[item.status] || item.status) + ' · ' + escapeHtml((item.created_at || '').slice(0, 10));
      if(item.paper_id) meta += ' · '+escapeHtml(item.paper_id);
      var link = canOpen
        ? '<a href="' + API_BASE + '/api/submissions/' + encodeURIComponent(item.id) + '/pdf" target="_blank" rel="noopener">View file</a>'
        : '<span class="muted">File missing</span>';
      if (item.paper_id) link += ' · <span data-record="' + escapeHtml(item.paper_id) + '">Preparing page</span>';
      if (item.status === 'rejected' || item.status === 'draft')
        link += ' <a class="revise" href="submit.html?from=' + encodeURIComponent(item.id) + '">Copy to new submission →</a>';
      if (item.review_note) meta += '<br>Editor · ' + escapeHtml(item.review_note);
      return '<article class="account-item">' +
        '<span class="file-mark">' + escapeHtml((item.filename || 'draft').split('.').pop().toUpperCase().slice(0,5)) + '</span><div><strong>' + title + '</strong><div class="muted">' + meta + '</div></div>' +
        '<div class="account-item-action">' + link + '</div>' +
        '</article>';
    }).join('');
    for (const marker of listEl.querySelectorAll('[data-record]')) {
      const path = 'papers/' + encodeURIComponent(marker.dataset.record) + '.html';
      fetch(path, {method:'HEAD',cache:'no-cache'}).then(response => {
        if (!response.ok) return;
        const link = document.createElement('a');
        link.href = path;
        link.textContent = 'Paper page';
        marker.replaceWith(link);
      }).catch(() => {});
    }
  }
  const labels={all:'All',draft:'Drafts',pending:'In review',approved:'Published',rejected:'Returned'};
  function documents(rows) {
    const tabs=document.querySelector('#status-tabs');
    const search=document.querySelector('.doc-tools input');
    const sort=document.querySelector('.doc-tools select');
    for(const [key,label] of Object.entries(labels)){
      const btn=document.createElement('button');
      btn.type='button';
      btn.dataset.status=key;
      btn.innerHTML=label+' <span>'+rows.filter(r=>key==='all'||r.status===key).length+'</span>';
      btn.onclick=()=>{location.hash=key;render()};
      tabs.append(btn);
    }
    function render(){
      const hash=location.hash.slice(1);
      const status=Object.hasOwn(labels,hash)?hash:'all';
      for(const btn of tabs.children)btn.setAttribute('aria-pressed',String(btn.dataset.status===status));
      const q=search.value.trim().toLowerCase();
      const items=rows.filter(r=>(status==='all'||r.status===status)&&[r.title,r.paper_id,r.id,...(r.authors||[])].join(' ').toLowerCase().includes(q));
      items.sort((a,b)=>sort.value==='az'?a.title.localeCompare(b.title):(sort.value==='old'?1:-1)*a.created_at.localeCompare(b.created_at));
      renderSubmissions(items);
    }
    search.oninput=sort.onchange=window.onhashchange=render;
    render();
  }

  function uploadPdf(submissionId, file) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('PUT', API_BASE + '/api/submissions/' + encodeURIComponent(submissionId) + '/pdf');
      xhr.withCredentials = true;
      xhr.setRequestHeader('Content-Type', mime(file));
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
      formStatus.textContent = 'Please choose a manuscript.';
      return;
    }
    if (!mime(file) || !title || !authors.length || !abstractText || extracting) {
      formStatus.textContent = 'Check the file, title, authors and abstract.';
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
      formStatus.textContent = 'Uploading file…';
      await uploadPdf(submissionId, file);
      formStatus.textContent = 'Submitted for review.';
      location.assign('documents.html#pending');
    } catch (error) {
      formStatus.textContent = 'Error: ' + error.message;
    } finally {
      submitButton.disabled = false;
    }
  }

  async function init() {
    const {user,offline}=await window.authorSession;
    const params=new URLSearchParams(location.search);
    if (!user) {
      show(loginSection,true);
      statusEl.textContent=offline?'Unable to connect to the account service.':params.has('error')?'Sign-in failed. Please try again.':'';
      loginSection.querySelector('a').onclick=()=>{
        try{sessionStorage.setItem('author-return',location.pathname+location.search+location.hash)}catch{}
      };
      return;
    }
    if(userSection){
      try{
        const back=sessionStorage.getItem('comment-page');
        const target=sessionStorage.getItem('author-return');
        sessionStorage.removeItem('comment-page');
        sessionStorage.removeItem('author-return');
        if(back && /^\/(?:(?:zh|ja|ru|de|fr)\/)?papers\/jiji\d{5}\.html$/.test(back))return location.replace(back+'#discussion');
        if(target && /^\/(?:submit|documents)\.html(?:[?#]|$)/.test(target))return location.replace(target);
      }catch{}
      document.querySelector('#user-name').textContent=user.name||user.login;
      document.querySelector('#user-login').textContent='@'+user.login;
      document.querySelector('#email').textContent=user.email||'Not shared by GitHub';
      const img=document.querySelector('#user-avatar');
      if(user.avatar_url){img.src=user.avatar_url;img.hidden=false}
      document.querySelector('#logout-button').onclick=()=>document.querySelector('.user-menu button').click();
      userSection.hidden=false;
    }else{
      const fields=await api('/fields');
      state.fields=fields.fields;
      if(form)fillFields(fields);
      if(listEl||params.has('from')){
        const rows=(await api('/api/submissions')).submissions;
        if(listEl){
          documents(rows);
          submissionsSection.hidden=false;
        }else{
          const row=rows.find(r=>r.id===params.get('from'));
          if(row){
            for(const key of ['title','authors','affiliations','keywords','abstract','field_code','type']){
              const value=row[key];
              form.elements.namedItem(key).value=Array.isArray(value)?value.join(key==='keywords'?', ':'; '):value||'';
            }
            hint.textContent='Select your revised file and verify the copied details.';
          }
        }
      }
      show(uploadSection,true);
    }
    statusEl.textContent='';
  }

  function mime(file) {
    return new Map([['pdf','application/pdf'],['html','text/html'],['htm','text/html'],['tex','application/x-tex']]).get(file.name.toLowerCase().split('.').pop());
  }
  const picker = document.getElementById('paper-pdf');
  const hint = document.getElementById('extraction');
  let extracting = false;
  const previous = {};
  if(form){
  form.addEventListener('reset', () => { hint.textContent = 'Select a new manuscript to begin.'; });
  picker.onchange = async () => {
    const file = picker.files[0];
    picker.setCustomValidity('');
    formStatus.textContent = '';
    for (const key of Object.keys(previous)) {
      const el = form.elements.namedItem(key);
      if (el.value === previous[key]) el.value = '';
    }
    if (!file) return;
    if (!mime(file) || !file.size || file.size > (/\.pdf$/i.test(file.name)?50:5)*1048576) {
      hint.textContent = 'Check the file format and size.';
      picker.setCustomValidity(hint.textContent);
      return;
    }
    extracting = picker.disabled = submitButton.disabled = true;
    hint.textContent = 'Reading manuscript…';
    try {
      const data = await (await import('./extract.js')).extract(file);
      const filled = [];
      for (const [key,value] of Object.entries(data)) {
        const el = form.elements.namedItem(key);
        if (value && !el.value.trim()) {
          el.value = value.trim();
          previous[key] = el.value;
          filled.push(key);
        }
      }
      hint.textContent = filled.length ? 'Suggested ' + filled.join(', ') + '. Check each field before submitting.' : 'No metadata found. Enter the details below.';
    } catch { hint.textContent = 'Automatic extraction unavailable. Enter the details below.'; }
    finally { extracting = picker.disabled = submitButton.disabled = false; }
  };
  form.addEventListener('submit', handleSubmit);
  }
  init().catch(error=>{statusEl.textContent='Unable to load this page. '+error.message});
})();
