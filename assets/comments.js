(async function () {
  const box = document.querySelector('#discussion')
  const zh = document.documentElement.lang === 'zh'
  const tr = (en,cn) => zh ? cn : en
  const endpoint = 'https://api.jijirxiv.bond/api/papers/'+box.dataset.id+'/comments'
  const list = box.querySelector('div'), form = box.querySelector('form'), note = box.querySelector('output')
  const login = box.querySelector('a')
  login.onclick = () => {
    try { sessionStorage.setItem('comment-page',location.pathname) } catch {}
  }
  const message = (body, parent=list, tag='p') => {
    const el = document.createElement(tag)
    el.textContent = body
    parent.append(el)
    return el
  }
  try {
    const response = await fetch(endpoint)
    if(!response.ok) throw Error()
    const {comments} = await response.json()
    if(!comments.length) message(tr('No published comments yet.','还没有公开评论。'))
    for (const item of comments) {
      const entry = message('', list, 'article')
      message('@'+item.login+' · '+item.created_at.slice(0,10),entry,'strong')
      message(item.body,entry)
    }
  } catch { message(tr('Unable to load comments.','评论加载失败。')) }
  try {
    const me = await fetch('https://api.jijirxiv.bond/auth/me',{credentials:'include'})
    if (!me.ok) return
    const {user} = await me.json()
    login.hidden = true
    form.hidden = false
    form.querySelector('label').textContent = '@'+user.login+tr(' · Comments are public after moderation.',' · 评论审核后实名显示 GitHub 用户名。')
  } catch { return }
  form.onsubmit = async event => {
    event.preventDefault()
    const button=form.querySelector('button')
    button.disabled=true
    try {
      const response=await fetch(endpoint,{credentials:'include',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({body:form.elements.body.value.trim()})})
      if(!response.ok) throw Error((await response.json()).error)
      form.reset()
      note.textContent=tr('Sent for review.','评论已送审。')
    } catch(e) { note.textContent=tr('Unable to submit · ','提交失败 · ')+e.message }
    finally {button.disabled=false}
  }
})()
