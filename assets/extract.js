const clean = s => (s || '').replace(/\s+/g,' ').trim()
function sections(text) {
  return {
    abstract: clean(text.match(/(?:^|\n)\s*(?:abstract|摘\s*要)\s*[:：.—-]?\s*([\s\S]+?)(?=\n\s*(?:key\s*words?|关键词|索引词|(?:1[.、]?\s*)?(?:introduction|引言|绪论))|$)/i)?.[1]),
    keywords: clean(text.match(/(?:key\s*words?|关键词|索引词)\s*[:：.—-]?\s*([^\n]+)/i)?.[1])
  }
}
function html(text) {
  const template = document.createElement('template')
  template.innerHTML = text
  const doc = template.content
  const get = sel => clean(doc.querySelector(sel)?.textContent)
  const meta = (...keys) => [...doc.querySelectorAll('meta[name]')].filter(m=>keys.includes(m.name.toLowerCase())).map(m=>m.content).join('; ')
  doc.querySelectorAll('style,script,noscript').forEach(e=>e.remove())
  const parts = sections([...doc.querySelectorAll('h2,h3,p')].map(e=>e.textContent).join('\n'))
  return {
    title: meta('citation_title') || get('h1') || get('title'),
    authors: meta('citation_author') || meta('author','dc.creator') || get('.authors,.author'),
    affiliations: meta('citation_author_institution') || get('.affiliation'),
    abstract: (meta('citation_abstract') || get('#abstract,.abstract') || parts.abstract || meta('description')).replace(/^(abstract|摘要)\s*[:：]?/i,''),
    keywords: meta('keywords','citation_keywords') || parts.keywords || get('.keywords')
  }
}
function tex(text) {
  text = text.replace(/(?<!\\)%.*$/gm,'')
  function values(key) {
    const matches = text.matchAll(new RegExp('\\\\(?:'+key+')\\s*(?:\\[[^\\]]*\\])?\\s*\\{','g'))
    const list = []
    for (const m of matches) {
      let start=m.index+m[0].length, i=start, depth=1
      for (;i<text.length && depth;i++) {
        if (text[i]==='\\') i++
        else if (text[i]==='{') depth++
        else if (text[i]==='}') depth--
      }
      if (!depth) list.push(clean(text.slice(start,i-1).replace(/\\(?:thanks|email)\{[^}]*\}/g,'').replace(/\\and\b|\\\\/g,'; ').replace(/\\(?:textbf|emph|textit)\{([^}]*)\}/g,'$1')))
    }
    return list.join('; ')
  }
  return {title:values('title'),authors:values('author'),affiliations:values('affil|affiliation|institute'),
    abstract:clean(text.match(/\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/i)?.[1]) || values('abstract'),
    keywords:values('keywords?|Keywords') || clean(text.match(/\\begin\{(?:IEEEkeywords|keywords)\}([\s\S]*?)\\end/i)?.[1])}
}
async function pdf(file) {
  const lib=await import('./pdfjs/pdf.min.mjs')
  lib.GlobalWorkerOptions.workerSrc=new URL('./pdfjs/pdf.worker.min.mjs',import.meta.url).href
  const task=lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false})
  try {
    const doc=await task.promise
    const {info}=await doc.getMetadata()
    const lines=[]
    for(let i=1;i<=Math.min(doc.numPages,2);i++) {
      const page=await doc.getPage(i)
      let line='',y=0,height=0
      for(const item of (await page.getTextContent()).items) {
        if(!item.str) continue
        if(line && Math.abs(item.transform[5]-y)>4) {lines.push({line:clean(line),height});line='';height=0}
        line+=item.str+' '; y=item.transform[5];height=Math.max(height,item.height)
      }
      if(line) lines.push({line:clean(line),height})
    }
    const first=lines.slice(0,16)
    const main=first.slice().sort((a,b)=>b.height-a.height)[0]
    let k=first.indexOf(main), title=main?.line||''
    while(main && first[++k] && Math.abs(first[k].height-main.height)<0.5 && k-first.indexOf(main)<4) title+=' '+first[k].line
    const parts=sections(lines.map(l=>l.line).join('\n').replace(/([a-z])-\s*\n(?=[a-z])/gi,'$1'))
    const candidates=first.slice(k,k+6).map(l=>l.line)
    const institution=/\b(?:lab|university|institute|college|department|laboratory|school)\b|大学|学院|研究所/i
    const affiliations=candidates.find(t=>institution.test(t))?.replace(/^\d+\s*/,'')
    const author=candidates.find(t=>!institution.test(t) && !/abstract|摘要|keywords|@|orcid|e-mail|:|[.。]$/i.test(t)
      && t.length>2 && t.length<120 && (t.split(/\s+/).length<=5 || /[,;，；]/.test(t)))
    return {title:info.Title&&!/untitled|microsoft word/i.test(info.Title)?info.Title:title,
      authors:info.Author || author?.replace(/[\d*†]+$/,'').trim(),affiliations,
      abstract:parts.abstract || info.Subject,keywords:info.Keywords || parts.keywords}
  } finally {await task.destroy()}
}
export async function extract(file) {
  if (/\.pdf$/i.test(file.name)) return pdf(file)
  return /\.tex$/i.test(file.name)?tex(await file.text()):html(await file.text())
}
