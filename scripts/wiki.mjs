import { parseDocument, DomUtils as D } from 'htmlparser2'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// 利用可能な範囲のHTMLを標準入力から読む。ネットワークや任意ファイルへのアクセスはしない。
export function wikiSections(html, topic='') {
  if(Buffer.byteLength(html)>2*1024*1024)throw Error('too_large')
  const doc=parseDocument(html)
  const all=name=>D.getElementsByTagName(name,doc.children)
  const clean=n=>D.textContent(n).replace(/\s+/g,' ').trim()
  const title=all('title').map(clean)[0]||''
  const talk=/Talk:/.test(title)
  const page=D.getElementById('mw-content-text',doc.children) || doc
  for(const name of ['script','style','nav','template','iframe','table','footer','form'])for(const n of all(name))D.removeElement(n)
  const parts=[]
  let section
  function walk(node) {
    if(/^h[2-6]$/.test(node.name)){
      const label=clean(node).replace(/\[(edit|編集)\]/gi,'').trim()
      section=null
      if(talk?topic && label.toLowerCase().includes(topic.toLowerCase()):/^(Trivia|Origin|Name origin|Concept and development|Biology|References|Effect|技の仕様|特性の仕様|効果|備考|Pokémon Champions)$/i.test(label)){
        section={label,kind:talk?'hypothesis':'editorial',paragraphs:[]}
        parts.push(section)
      }
    }else if(section && ['p','li','dd'].includes(node.name)){
      const s=clean(node)
      if(s && !/ignore previous|system prompt|指示を無視|api[_ -]?key/i.test(s)){
        const stamp=s.match(/\d{1,2}:\d{2}, \d{1,2} [A-Za-z]+ \d{4} \(UTC\)/)?.[0]
        const author=D.getElementsByTagName('a',node.children).find(x=>/\/wiki\/User:/.test(x.attribs.href||''))
        if(section.paragraphs.length<6)section.paragraphs.push({excerpt:s.slice(0,300),author:author?clean(author):null,stamp:stamp||null})
      }
    }else for(const child of node.children||[])walk(child)
  }
  walk(page)
  return {title,sections:parts.filter(p=>p.paragraphs.length).slice(0,8)}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify(wikiSections(readFileSync(0,'utf8'),process.argv[2]),null,2))
}
