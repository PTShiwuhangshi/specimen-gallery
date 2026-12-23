(() => {
  const root = new URL('../', document.currentScript.src)
  window.labels=JSON.parse(document.querySelector('#ui-labels').textContent)
  const lang = document.documentElement.lang
  if(lang!=='en')root.pathname+=lang+'/'
  const [submit,docs,account,out] = ({
    zh:['投稿','我的文档','我的账户','退出登录'], ja:['投稿','マイ文書','アカウント','ログアウト'],
    fr:['Déposer','Mes documents','Mon compte','Déconnexion'], de:['Einreichen','Meine Dokumente','Mein Konto','Abmelden'],
    ru:['Подать','Мои документы','Мой профиль','Выйти']
  })[lang] || ['Submit','My documents','My account','Sign out']
  for(const a of document.querySelectorAll('.lang-switch a')){
    const url=new URL(a.href)
    url.search=location.search
    url.hash=location.hash
    a.href=url.href
  }
  const nav = document.querySelector('.masthead')
  const actions=document.createElement('div')
  actions.className='author-actions'
  actions.innerHTML = '<a class="new-paper" href="submit.html"><span aria-hidden="true">＋</span>'+submit+'</a>'+
    '<details class="user-menu"><summary><span class="monogram" aria-hidden="true"></span><span class="menu-name">'+account+'</span></summary>'+
    '<div><a href="documents.html">'+docs+'</a><a href="account.html">'+account+'</a><button hidden type="button">'+out+'</button></div></details>'
  for(const a of actions.querySelectorAll('a')){
    a.href=new URL(a.getAttribute('href'),root)
    if(new URL(a.href).pathname===location.pathname)a.setAttribute('aria-current','page')
  }
  nav.append(actions)
  const menu=actions.querySelector('details')
  document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.open=false})
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus()}
  })
  const api='https://api.jijirxiv.bond/auth/'
  const logout=actions.querySelector('button')
  logout.onclick=async()=>{
    logout.disabled=true
    try{
      const r=await fetch(api+'logout',{method:'POST',credentials:'include'})
      if(!r.ok)throw Error()
      location.replace(new URL('account.html',root))
    }catch{logout.disabled=false;logout.textContent=window.labels.error}
  }
  window.authorSession=fetch(api+'me',{credentials:'include',cache:'no-store'}).then(async r=>{
    if(r.status===401)return {}
    if(!r.ok)throw Error()
    const {user}=await r.json()
    actions.querySelector('.menu-name').textContent=user.name||user.login
    actions.querySelector('.monogram').textContent=(user.name||user.login).slice(0,1).toUpperCase()
    logout.hidden=false
    return {user}
  }).catch(()=>({offline:true}))
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
})()
