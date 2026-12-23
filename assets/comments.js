(async function () {
  const box = document.querySelector('#discussion')
  const t=window.labels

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
    if(!comments.length) message(t.nocomment)
    for (const item of comments) {
      const entry = message('', list, 'article')
      message('@'+item.login+' · '+item.created_at.slice(0,10),entry,'strong')
      message(item.body,entry)
    }
  } catch { message(t.error) }
  try {
    const {user}=await window.authorSession
    if (!user) return

    login.hidden = true
    form.hidden = false
    form.querySelector('label').textContent = '@'+user.login+' · '+t.moderation
  } catch { return }
  form.onsubmit = async event => {
    event.preventDefault()
    const button=form.querySelector('button')
    button.disabled=true
    try {
      const response=await fetch(endpoint,{credentials:'include',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({body:form.elements.body.value.trim()})})
      if(!response.ok) throw Error((await response.json()).error)
      form.reset()
      note.textContent=t.sent
    } catch(e) { note.textContent=t.error }
    finally {button.disabled=false}
  }
})()
