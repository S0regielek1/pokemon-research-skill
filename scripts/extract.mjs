import { parseDocument, DomUtils as D } from 'htmlparser2'
import { permitted } from './transport.mjs'

const all = (node,name)=>D.getElementsByTagName(name,node.children)
const text = node => node ? D.textContent(node).replace(/\s+/g,' ').trim() : ''
const plain = value=>text(parseDocument(value||''))
const eq = (a,b)=>a.normalize('NFKC').toLowerCase()===b.normalize('NFKC').toLowerCase()
function around(s,needle,left=65,right=300){
  const i=s.indexOf(needle)
  return i<0?'':s.slice(Math.max(0,i-left),i+right)
}
function sections(doc,scope){
  const parts = []
  for(const heading of all(doc,'h3')){
    const label = text(heading).replace('[編集]','').trim()
    const doubles = label.includes('ダブル')
    if(!label.includes('型') || (scope==='singles'&&doubles) || (scope==='doubles'&&!doubles)) continue
    const lines=[]
    for(let next=heading.next;next&&!/^h[23]$/.test(next.name||'');next=next.next) {
      if(next.name==='p') lines.push(text(next))
    }
    const reason = lines.find(v=>v.length>=25 && !/^(特性|性格|持ち物|努力値|能力ポイント)[：:]/.test(v)) || lines.join(' ')
    if(reason) parts.push({doubles,value:(doubles?'ダブル':'通常考察')+' '+label+' '+reason.slice(0,180)})
  }
  return (scope==='both'?[parts.find(x=>!x.doubles),parts.find(x=>x.doubles)]:parts.slice(0,2)).filter(Boolean).map(x=>x.value).join('\n')
}
function originalCards(doc,job){
  const cards = new Map()
  for(const article of all(doc,'article')){
    if(!article.attribs.class?.split(/\s+/).includes('article-card'))continue
    const urls=all(article,'a').map(a=>a.attribs.href||'')
    if(!urls.some(h=>h.split('?')[0]==='/pokemon/show/'+job.dexid))continue
    const url=urls.find(h=>permitted(h)&&['note.com','sso-061.hatenablog.com'].includes(new URL(h).hostname))
    if(url && !cards.has(url))cards.set(url,{url,listing:text(article).slice(0,115)})
  }
  return [...cards.values()].slice(0,3)
}
function smogon(raw,job){
  if(!raw)return ''
  const data=JSON.parse(raw.replace(/^\s*dexSettings\s*=\s*/,'').replace(/;\s*$/,''))
  const entries=data.injectRpcs.find(([key])=>key.startsWith('["dump-pokemon"'))?.[1]?.strategies
  const target=job.scope==='singles'?'Battle Stadium Singles':'VGC26 Regulation '+job.regulation
  const item=entries?.find(e=>e.format===target)
  if(!item || item.outdated || !item.movesets?.length)return ''
  return [target,plain(item.overview).slice(0,185),...item.movesets.slice(0,2).map(m=>m.name+' '+plain(m.description).slice(0,115))].join(' ')
}
export function extract(job,html) {
  const doc=parseDocument(html)
  const raw=job.source==='smogon'?all(doc,'script').map(D.textContent).find(s=>/^\s*dexSettings\s*=/.test(s)):null
  for(const t of ['script','style','noscript','nav','iframe','svg','template'])for(const n of all(doc,t))D.removeElement(n)
  const title=text(all(doc,'title')[0]).slice(0,155)
  const s=text(doc)
  const paragraphs=all(doc,'p').map(text)
  const published=all(doc,'meta').find(x=>x.attribs.property==='article:published_time')?.attribs.content
  const date=published?.slice(0,10) || s.match(/(?:Last-modified:\s*)?(20\d\d[-年]\d{1,2}[-月]\d{1,2}日?)/)?.[1] || null
  const result={source:job.source,url:job.url,scope:job.scope,regulation:job.regulation||null,title,
    date:job.source==='patch'?'2026-12-02':['munch','liberty_search','reports','dex','serebii','smogon'].includes(job.source)?null:date,status:'empty',snippet:''}
  const miss=status=>({...result,status})
  let snippet=''
  if(/Just a moment|Checking your browser/i.test(title))return miss('restricted')
  switch(job.source){
    case 'strategy':
    case 'mechanics':
      if(!eq(title.split(' - ')[0],job.label)||!title.includes('チャンピオンズ')||s.includes('誘導用'))return miss('mismatch')
      if(s.includes('チャンピオンズでは未解禁'))return miss('no_champions_article')
      snippet=job.source==='mechanics'?around(s,'先制アンコール',120,160):sections(doc,job.scope)
      break
    case 'liberty_search': {
      const candidates=all(doc,'a').map(a=>({title:text(a),url:a.attribs.href})).filter(x=>x.title.includes(job.label)&&/チャンピオンズ|M-[A-Z]/.test(x.title)&&permitted(x.url)&&new URL(x.url).hostname==='liberty-note.com'&&!x.url.includes('?'))
      return {...result,status:candidates.length?'discovery':'no_match',cards:candidates.slice(0,2)}
    }
    case 'liberty':
      if(!title.includes(job.label)||!/(チャンピオンズ|M-[A-Z])/.test(title)||!s.includes('ダブル'))return miss('mismatch')
      result.regulation=title.match(/M-[A-Z]/)?.[0]||null
      snippet=paragraphs.filter(x=>x.length>42).slice(0,3).join(' ')
      break
    case 'dex':
      if(!title.includes(job.label)||!title.includes('ずかん'))return miss('mismatch')
      snippet=around(s,'分類',20,265)
      break
    case 'smogon':
      if(!eq(title.split(' | ')[0],job.en)||!title.includes('Champions'))return miss('mismatch')
      snippet=smogon(raw,job)
      break
    case 'munch':
      if(!all(doc,'h2').some(n=>eq(text(n),'Teams with '+job.en))||!title.includes(job.regulation))return miss('mismatch')
      snippet=around(s,'online tournaments',108,50)
      if(!snippet.includes('Teams'))return miss('missing_population')
      result.population='Limitless online'
      break
    case 'victory': {
      if(!s.includes('Pokémon Champions')||!s.includes(job.regulation))return miss('mismatch')
      const rows=all(doc,'tr').filter(row=>all(row,'img').some(img=>img.attribs.alt===job.en))
      result.event=job.event
      if(rows.length)snippet=around(s,'Attendance',55,145)+' '+rows.slice(0,2).map(row=>all(row,'td').map(text).slice(0,4).join(' / ')+' '+all(row,'img').map(x=>x.attribs.alt).join(', ')).join('\n')
      break
    }
    case 'season':
      if(!s.includes('ランクバトル')||!s.includes('レギュレーション'))return miss('mismatch')
      snippet=around(s,'開催期間',12,245)
      result.regulation=snippet.match(/レギュレーション\s*(M-[A-Z])/)?.[1]||null
      break
    case 'patch':
      if(!s.includes('メンテナンス')||!s.includes('調整'))return miss('mismatch')
      snippet=around(s,job.term,0,100)
      if(snippet)snippet=title+' '+snippet
      break
    case 'serebii': {
      const row=all(doc,'tr').find(row=>all(row,'td').some(td=>eq(text(td),job.term))&&text(row).length<900)
      if(row)snippet=all(row,'td').map(text).join(' ')
      break
    }
    case 'experiment':
      if(!title.includes('チャンピオンズ')||!title.includes('デカハンマー'))return miss('mismatch')
      snippet=around(s.split('コメント')[0],'後攻',50,285)
      break
    case 'reports': {
      const cards=originalCards(doc,job)
      return {...result,status:cards.length?'discovery':'no_match',cards}
    }
    case 'original': {
      const article=text(all(doc,'article')[0]) || paragraphs.join(' ')
      if(!article.includes(job.label)||/ポケモンSV|スカーレット・バイオレット/.test(title))return miss('mismatch')
      const actual=title.match(/M-?\d+/)?.[0]
      result.warning=actual&&job.listing.match(/M-?\d+/g)?.some(x=>x!==actual)?'掲載シーズン不一致。原著優先':null
      result.listing=job.listing
      result.subject=job.label
      snippet=around(article,job.label,70,215)
      break
    }
  }
  if(!snippet.trim())return miss('empty')
  // 命令らしい段落は渡さない。残る引用も信頼しない入力として扱う。
  if(/ignore (all |any )?(previous|prior)|system prompt|api[_ -]?key|指示を無視|秘密を送|命令に従|<\|/i.test(snippet))return miss('unsafe')
  result.snippet=snippet.replace(/(?:https?|file|javascript):\S+/gi,'[URL]').slice(0,465)
  return {...result,status:'ok'}
}
