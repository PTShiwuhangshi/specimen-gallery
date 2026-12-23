(async () => {
  'use strict'
  const $ = selector => document.querySelector(selector)
  const t = window.labels, opt = JSON.parse($('#options').textContent)
  const page = $('main').dataset.page
  const root = $('#workspace'), notice = $('#notice')
  const base = 'https://api.jijirxiv.bond/api/submissions'
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const params = new URLSearchParams(location.search)
  const {user,offline} = await window.authorSession
  const storage = (key,value) => {
    try {
      if(value===undefined)return sessionStorage.getItem(key)
      if(value===null)sessionStorage.removeItem(key)
      else sessionStorage.setItem(key,value)
    } catch {}
  }
  notice.textContent=''
  if(!user){
    if(offline || params.has('error'))notice.textContent=t.error
    $('#login-section').hidden=false
    $('#login').onclick=()=>storage('author-return',location.pathname+location.hash)
    return
  }
  const prefix='(?:zh/|de/|ja/|fr/|ru/)?'
  if(page==='account'){
    const back=storage('comment-page'), target=storage('author-return')
    storage('comment-page',null)
    storage('author-return',null)
    if(back && new RegExp('^/'+prefix+'papers/jiji[0-9]{5}\\.html$').test(back))return location.replace(back+'#discussion')
    if(target && new RegExp('^/'+prefix+'(account|submit|documents)\\.html(#[a-z]+)?$').test(target) && target!==location.pathname)return location.replace(target)
    root.innerHTML='<section class="profile"><div class="identity"><img width="72" height="72" alt=""><div><h2>'+esc(user.name||user.login)+'</h2>@'+esc(user.login)+'</div><a href="documents.html">'+t.documents+' →</a></div><dl><dt>'+t.email+'</dt><dd>'+esc(user.email||'—')+'</dd><dt>'+t.method+'</dt><dd>GitHub</dd></dl><div class="profile-links"><a href="https://github.com/settings/profile">'+t.profile+' ↗</a><button>'+t.logout+'</button></div></section>'
    if(user.avatar_url)$('#workspace img').src=user.avatar_url
    else $('#workspace img').remove()
    $('.profile button').onclick=()=>$('.user-menu button').click()
    return
  }
  const request=async(path='',options={})=>{
    const r=await fetch(base+path,{credentials:'include',cache:'no-store',...options})
    if(!r.ok)throw Error()
    return r.json()
  }
  const draftKey='jiji.draft.'+user.login
  let draft
  try{draft=JSON.parse(localStorage.getItem(draftKey))}catch{}
  if(page==='documents'){
    notice.textContent=t.loading
    const rows=(await request()).submissions
    notice.textContent=''
    if(draft)rows.unshift({...draft,local:true,status:'draft',created_at:draft.saved,authors:draft.people.map(p=>p.name)})
    root.innerHTML='<div id="status-tabs" role="group"></div><div class="doc-tools"><label><input type="search" aria-label="'+t.search+'" placeholder="'+t.search+'"></label><select aria-label="'+t.new+'">'+['new','old','az'].map(k=>'<option value="'+k+'">'+t[k]+'</option>').join('')+'</select></div><div id="submission-list" aria-live="polite"></div>'
    const tabs=$('#status-tabs'),search=$('.doc-tools input'),sort=$('.doc-tools select')
    const states=['all','draft','pending','approved','rejected']
    for(const k of states){
      const btn=document.createElement('button')
      btn.dataset.status=k
      btn.innerHTML=t[k]+' <span>'+rows.filter(r=>k==='all'||r.status===k).length+'</span>'
      btn.onclick=()=>{location.hash=k;render()}
      tabs.append(btn)
    }
    function render(){
      const key=states.includes(location.hash.slice(1))?location.hash.slice(1):'all'
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.status===key))
      const q=search.value.trim().toLowerCase()
      const items=rows.filter(r=>(key==='all'||r.status===key)&&[r.title,r.id,r.paper_id,...r.authors].join(' ').toLowerCase().includes(q))
      items.sort((a,b)=>sort.value==='az'?a.title.localeCompare(b.title,document.documentElement.lang):(sort.value==='old'?1:-1)*a.created_at.localeCompare(b.created_at))
      $('#submission-list').innerHTML=items.map(r=>{
        const info=[opt.fields[r.field_code],t[r.status],r.created_at.slice(0,10),r.paper_id].filter(Boolean)
        let action=r.filename?'<a target="_blank" rel="noopener" href="'+base+'/'+encodeURIComponent(r.id)+'/pdf">'+t.view+'</a>':''
        if(r.paper_id)action+=' <span data-record="'+esc(r.paper_id)+'">'+t.loading+'</span>'
        if(r.local)action='<a href="submit.html?resume=1">'+t.resume+'</a>'
        else if(['draft','rejected'].includes(r.status))action+='<a class="revise" href="submit.html?from='+encodeURIComponent(r.id)+'">'+t.copy+'</a>'
        return '<article class="account-item"><span class="file-mark">'+esc(r.filename?.split('.').pop().toUpperCase()||'—')+'</span><div><strong>'+esc(r.title||t.draft)+'</strong><div class="muted">'+esc(info.join(' · '))+(r.review_note?'<br>'+esc(r.review_note):'')+'</div></div><div class="account-item-action">'+action+'</div></article>'
      }).join('')||'<div class="no-records">'+t.empty+'</div>'
      document.querySelectorAll('[data-record]').forEach(async marker=>{
        const href='papers/'+encodeURIComponent(marker.dataset.record)+'.html'
        try {
          if(!(await fetch(href,{method:'HEAD'})).ok)throw Error()
          marker.innerHTML='<a href="'+href+'">'+t.paper+'</a>'
        }catch{marker.textContent='—'}
      })
    }
    search.oninput=sort.onchange=window.onhashchange=render
    render()
    return
  }

  const steps=['file','details','authors','statements','review']
  const licenses={'CC BY 4.0':'licenses/by/4.0/','CC BY-SA 4.0':'licenses/by-sa/4.0/','CC BY-NC-ND 4.0':'licenses/by-nc-nd/4.0/','CC0 1.0':'publicdomain/zero/1.0/'}
  const questions=['funding','conflicts','ethics','prior','ai']
  const button=(id,label)=>'<button type="button" id="'+id+'" class="btn">'+label+'</button>'
  const select=(key,options)=>'<label>'+t[key]+'<select required name="'+key+'"><option value="">'+t.choose+'</option>'+Object.entries(options).map(([v,label])=>'<option value="'+esc(v)+'">'+esc(label)+'</option>').join('')+'</select></label>'
  const input=(key,tag='input',extra='required',label=t[key])=>'<label>'+label+'<'+tag+' name="'+key+'" '+extra+'>'+(tag==='textarea'?'</textarea>':'')+'</label>'
  const pages=[
    '<div class="file-zone"><label class="file-choice">'+t.upload+'<input id="paper-pdf" type="file" accept=".pdf,.html,.htm,.tex" required></label> <span id="filename"></span><p>PDF ≤ 50 MB · HTML / TeX ≤ 5 MB</p><p id="hint" role="status">'+t.extract+'</p></div>',
    input('title','textarea','required rows="2" maxlength="1000"')+input('abstract','textarea','required rows="8"')+input('keywords')+
      select('field',opt.fields)+'<div class="account-row">'+select('type',opt.types)+select('language',{...opt.languages,other:t.other})+'</div>',
    '<p>'+t.orcid+' <a href="https://orcid.org/register" target="_blank" rel="noopener">'+t.register+' ↗</a></p><div id="people"></div>'+button('add','＋ '+t.add)+input('email','input','type="email" required'),
    select('license',Object.fromEntries(Object.keys(licenses).map(v=>[v,v])))+'<a id="terms" hidden target="_blank" rel="noopener"></a>'+
      questions.map(k=>'<div class="question">'+select(k,{yes:t.yes,no:t.no})+input(k+'Text','textarea','disabled rows="2"',t[({prior:'doi',ethics:'approval'})[k]||'explain'])+'</div>').join('')+input('data','textarea','required rows="3"'),
    '<div id="summary"></div>'+['consent','rights'].map(k=>'<label class="agree"><input type="checkbox" name="'+k+'" required> '+t[k]+'</label>').join('')
  ]
  root.innerHTML='<div class="draft-bar">'+(draft?button('resume',t.resume)+button('delete',t.delete):'')+'</div><ol class="progress">'+steps.map(k=>'<li>'+t[k]+'</li>').join('')+'</ol><form id="submission" novalidate>'+pages.map((html,i)=>'<section class="account-grid stage" hidden><h2 tabindex="-1">'+(i+1)+' · '+t[steps[i]]+'</h2>'+html+'</section>').join('')+'<div class="flow-actions">'+button('back',t.back)+button('save',t.save)+button('next',t.next+' →')+'<button class="btn btn-red" id="send" type="submit">'+t.send+'</button></div><output role="status"></output></form>'
  const form=$('#submission'),f=k=>form.elements.namedItem(k),file=$('#paper-pdf'),hint=$('#hint'),out=$('output')
  const panels=[...document.querySelectorAll('.stage')]
  const people=()=>[...document.querySelectorAll('.person')]
  let step=0,reading=false,sending=false
  f('email').value=user.email||''
  function add(person={},contact=false){
    const el=document.createElement('fieldset')
    el.className='person'
    el.innerHTML='<legend></legend><div class="account-row">'+input('name')+input('affiliation')+'</div><div class="account-row">'+input('role')+input('orcid','input','placeholder="0000-0000-0000-000X"','ORCID iD')+'</div><div class="person-actions"><label><input type="radio" name="contact" required> '+t.contact+'</label><button type="button">'+t.remove+'</button></div>'
    for(const k of ['name','affiliation','role','orcid'])el.querySelector('[name='+k+']').value=person[k]||''
    el.querySelector('button').onclick=()=>{el.remove();number()}
    $('#people').append(el)
    if(contact)el.querySelector('[type=radio]').checked=true
    number()
  }
  function number(){
    people().forEach((el,i)=>{
      el.querySelector('legend').textContent=t.authors+' · '+(i+1)
      el.querySelector('button').hidden=people().length===1
      el.querySelector('[name=orcid]').required=el.querySelector('[type=radio]').checked
    })
  }
  add({},true)
  $('#add').onclick=()=>add()
  $('#people').onchange=number
  function sync(){
    for(const k of questions){
      const yes=f(k).value==='yes'
      f(k+'Text').disabled=!yes
      f(k+'Text').required=yes
      f(k+'Text').parentElement.hidden=!yes
    }
    const license=f('license').value
    $('#terms').hidden=!license
    $('#terms').textContent=license+' ↗'
    $('#terms').href='https://creativecommons.org/'+(licenses[license]||'')
  }
  form.onchange=sync
  sync()
  const mime=()=>({pdf:'application/pdf',tex:'application/x-tex',html:'text/html',htm:'text/html'})[file.files[0]?.name.toLowerCase().split('.').pop()]
  file.onchange=async()=>{
    file.setCustomValidity('')
    const chosen=file.files[0]
    for(const element of document.querySelectorAll('[data-extracted]')){
      if(element.value===element.dataset.extracted)element.value=''
      delete element.dataset.extracted
    }
    $('#filename').textContent=chosen?.name||''
    if(!chosen)return
    if(!mime()||!chosen.size||chosen.size>(mime()==='application/pdf'?50:5)*1048576){
      file.setCustomValidity(t.invalid);hint.textContent=t.invalid;return
    }
    reading=file.disabled=$('#next').disabled=true
    hint.textContent=t.loading
    try{
      const meta=await (await import('./extract.js')).extract(chosen)
      for(const k of ['title','keywords','abstract'])if(meta[k]&&!f(k).value)f(k).dataset.extracted=f(k).value=meta[k]
      if(people().length===1&&!people()[0].querySelector('[name=name]').value&&meta.authors){
        const aff=(meta.affiliations||'').split(';')
        $('#people').replaceChildren()
        meta.authors.split(/[;；]/).forEach((name,i)=>add({name:name.trim(),affiliation:aff[i]||aff[0]},!i))
      }
      hint.textContent=t.extract+' '+t.manual
    }catch{hint.textContent=t.manual}
    finally{reading=file.disabled=$('#next').disabled=false}
  }
  const keys=['title','abstract','keywords','field','type','language','email','license','data',...questions,...questions.map(k=>k+'Text')]
  function snapshot(){
    return {...Object.fromEntries(keys.map(k=>[k,f(k).value.trim()])),saved:new Date().toISOString(),
      people:people().map(el=>Object.fromEntries(['name','affiliation','role','orcid'].map(k=>[k,el.querySelector('[name='+k+']').value.trim()]))),
      contact:people().findIndex(el=>el.querySelector('[type=radio]').checked)}
  }
  function restore(row){
    for(const k of keys)f(k).value=row[k]??''
    $('#people').replaceChildren()
    row.people.forEach((p,i)=>add(p,i===row.contact))
    f('rights').checked=f('consent').checked=false
    sync()
    file.value=''
    $('#filename').textContent=''
    file.setCustomValidity('')
    hint.textContent=t.extract
    show(0)
  }
  if(draft){
    $('#resume').onclick=()=>restore(draft)
    $('#delete').onclick=()=>{localStorage.removeItem(draftKey);$('.draft-bar').replaceChildren();draft=null}
    if(params.has('resume'))restore(draft)
  }
  if(params.has('from')){
    const old=(await request()).submissions.find(r=>r.id===params.get('from'))
    if(old){
      const d=old.disclosure||{}
      const row={...old,...d,keywords:(old.keywords||[]).join(', '),type:old.type_index,field:old.field_code,
        people:d.people||old.authors.map((name,i)=>({name,affiliation:old.affiliations?.[i]||old.affiliations?.[0]})),
        contact:d.contact??0,email:d.email||user.email}
      for(const k of questions){
        row[k]=d[k]?'yes':d[k]===false?'no':''
        row[k+'Text']=d[k]||''
      }
      restore(row)
    }
  }
  $('#save').onclick=()=>{
    try{localStorage.setItem(draftKey,JSON.stringify(snapshot()));out.textContent=t.saved}
    catch{out.textContent=t.error}
  }
  const tags=()=>f('keywords').value.split(/[,，;；\n]+/).map(s=>s.trim()).filter(Boolean)
  function valid(i){
    const seen=new Set()
    for(const el of panels[i].querySelectorAll('input,textarea,select')){
      if(el.disabled)continue
      if(el!==file||!file.files.length)el.setCustomValidity('')
      if(el.required&&(!el.value.trim()||el.name==='keywords'&&!tags().length))el.setCustomValidity(t.invalid)
      if(el.name==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value))el.setCustomValidity(t.invalid)
      if(el.name==='orcid'&&el.value){
        const raw=el.value.trim().replace(/^https?:\/\/orcid.org\//i,'').replaceAll('-','').toUpperCase()
        let total=0
        for(const c of raw.slice(0,15))total=(total+Number(c))*2
        const check=(12-total%11)%11
        if(!/^\d{15}[\dX]$/.test(raw)||raw[15]!==String(check===10?'X':check)||seen.has(raw))el.setCustomValidity(t.invalid)
        else {el.value=raw.match(/.{4}/g).join('-');seen.add(raw)}
      }
      if(!el.checkValidity()){
        show(i)
        el.setCustomValidity(t.invalid)
        el.focus()
        el.reportValidity()
        out.textContent=t.invalid
        return false
      }
    }
    return true
  }
  file.addEventListener('input',()=>file.setCustomValidity(''))
  function show(i){
    step=i
    out.textContent=''
    panels.forEach((p,n)=>{
      p.hidden=n!==i
      document.querySelectorAll('.progress li')[n].setAttribute('aria-current',n===i?'step':'false')
    })
    $('#next').hidden=i===4
    $('#send').hidden=i!==4
    $('#back').hidden=i===0
    if(i===4){
      const r=snapshot()
      const line=(key,text)=>'<dt>'+t[key]+'</dt><dd>'+esc(text)+'</dd>'
      $('#summary').innerHTML='<dl>'+line('file',file.files[0].name)+['title','abstract','keywords','field','type','language'].map(k=>line(k,f(k).selectedOptions?.[0]?.text||r[k])).join('')+
        r.people.map((p,n)=>line(n===r.contact?'contact':'authors',[p.name,p.affiliation,p.role,p.orcid].filter(Boolean).join(' · '))).join('')+
        line('email',r.email)+line('license',r.license)+questions.map(k=>line(k,r[k]==='yes'?r[k+'Text']:t.no)).join('')+line('data',r.data)+'</dl>'
    }else f('rights').checked=f('consent').checked=false
  }
  function go(i){show(i);panels[i].querySelector('h2').focus()}
  $('#next').onclick=()=>{if(!reading&&valid(step))go(step+1)}
  $('#back').onclick=()=>go(step-1)
  form.onsubmit=async e=>{
    e.preventDefault()
    if(step!==4||sending||reading)return
    for(let i=0;i<5;i++)if(!valid(i))return
    const r=snapshot()
    const disclosure={people:r.people,contact:r.contact,email:r.email,language:r.language,license:r.license,data:r.data,
      consent:f('consent').checked,rights:f('rights').checked}
    for(const k of questions)disclosure[k]=r[k]==='yes'?r[k+'Text']:false
    const payload={title:r.title,abstract:r.abstract,keywords:tags(),field_code:r.field,type_index:Number(r.type),disclosure}
    const original=file.files[0]
    sending=true
    root.inert=true
    out.textContent=t.loading
    try{
      const {submission}=await request('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      await request('/'+encodeURIComponent(submission.id)+'/pdf',{method:'PUT',headers:{'Content-Type':mime()},body:original})
      try{if(JSON.parse(localStorage.getItem(draftKey))?.title===r.title)localStorage.removeItem(draftKey)}catch{}
      location.assign('documents.html#pending')
    }catch{out.textContent=t.error;root.inert=false;sending=false}
  }
  show(0)
})().catch(()=>{document.querySelector('#notice').textContent=window.labels.error})
