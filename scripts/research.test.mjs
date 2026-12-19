import {test} from 'node:test'
import assert from 'node:assert/strict'
import {plan} from './routes.mjs'
import {extract} from './extract.mjs'
import {research,distinct} from './research.mjs'
import {permitted,publicAddress} from './transport.mjs'
import {wikiSections} from './wiki.mjs'

const fixture='<title>ガブリアス - ポケモンチャンピオンズ育成考察Wiki</title><h3>起点型</h3><p>シングルの例</p><h3>【ダブル】支援型</h3><p>ダブルの例</p>'
const offline=(question,download=async()=>fixture)=>research({question},{download,cache:new Map(),failures:new Map()})
const route=question=>plan({question})
const sources=p=>p.jobs.map(x=>x.source)

test('R01 標準',()=>{
  const p=route('ガブリアスってどうなの？')
  assert.equal(p.format,'both')
  assert.deepEqual(sources(p),['strategy','liberty','dex'])
  assert.ok(p.links.some(x=>x.url.endsWith('#Trivia')))
})
test('R02 シングル',()=>{
  const p=route('ガブリアスをシングルで使うなら？')
  assert.ok(p.jobs[1].url.endsWith('battle-stadium-singles/'))
  assert.ok(p.links.some(x=>x.label.includes('役割論理')))
  assert.doesNotMatch(extract(p.jobs[0],fixture).snippet,/ダブル/)
})
test('R03 ダブル',()=>{
  const p=route('ガブリアスはダブルでなぜ強い？')
  assert.equal(sources(p)[0],'liberty')
  assert.ok(p.jobs.every(j=>j.scope==='doubles'))
  assert.doesNotMatch(extract(p.jobs[1],fixture).snippet,/シングル/)
})
test('R04 シングル環境',()=>{
  const p=route('今のシングル環境はどう変わった？')
  assert.equal(p.format,'singles')
  assert.ok(!sources(p).includes('munch'))
  assert.ok(p.intents.includes('current_meta'))
})
test('R05 ダブル大会の誤一致',()=>{
  const p=route('今のダブル環境でガブリアスの評価は？ M-D')
  const j=p.jobs.find(x=>x.source==='munch')
  assert.equal(extract(j,'<title>M-D</title><h2>Teams with Vileplume</h2>').status,'mismatch')
})
test('R06 文脈の有無',()=>{
  const question='今のガブリアスの環境評価は？'
  assert.equal(route(question).format,'both')
  assert.equal(plan({question,previous:{format:'doubles'}}).format,'doubles')
})
test('R07 本文と名称の由来',()=>{
  const p=route('ガブリアスのモチーフと名前の由来は？')
  assert.equal(p.jobs[0].source,'dex')
  assert.ok(p.links.every(l=>l.status==='link_only'))
  const data=wikiSections('<h2>Trivia</h2><p>a</p><h3>Origin</h3><p>b</p><h4>Name origin</h4><p>c</p>')
  assert.equal(data.sections.length,3)
})
test('R08 署名時刻と異論',()=>{
  const html='<title>Talk:Garchomp</title><h2>Insignia?</h2><p>仮説 <a href="/wiki/User:Editor">Editor</a> 15:26, 25 May 2026 (UTC)</p><dd>異論</dd>'
  const s=wikiSections(html,'Insignia').sections[0]
  assert.equal(s.kind,'hypothesis')
  assert.equal(s.paragraphs.length,2)
  assert.equal(s.paragraphs[0].author,'Editor')
  assert.ok(s.paragraphs[0].stamp)
})
test('R09 作品別の仕様',()=>{
  const p=route('デカハンマーの後にアンコールされたら連続使用できる？')
  assert.ok(p.links[0].url.startsWith('https://wiki.pokemonwiki.com/'))
  assert.ok(sources(p).includes('experiment'))
  assert.equal(wikiSections('<h2>技の仕様</h2><p>選択</p><h2>GO</h2><p>別作品</p>').sections[0].paragraphs.length,1)
})
test('R10 公式と変更表',()=>{
  const p=plan({question:'いわなだれの最近の変更は？',termEn:'Rock Slide'})
  assert.deepEqual(sources(p),['patch','serebii'])
})
test('R11 構築専用、原著に到達',async()=>{
  const log=[]
  const r=await offline('ガブリアスを使った上位の構築記事を探して',async url=>{
    log.push(url)
    if(url.includes('note.com'))return '<title>M-8 最終1位</title><article>ガブリアスを採用</article>'
    return '<article class="article-card">M-7<a href="/pokemon/show/0445-00?rule=0"></a><footer><a href="https://note.com/author/n/n123456789abc">例</a></footer></article>'
  })
  assert.ok(!log.some(x=>x.includes('/pokemon/show/')))
  assert.equal(log.length,3)
  assert.ok(r.evidence.find(x=>x.source==='original').warning)
})
test('R12 複数意図',()=>{
  const multi=route('メガガブリアスZのダブル考察とガブリアスの上位構築記事を探して')
  assert.equal(multi.jobs.find(j=>j.source==='reports').dexid,'0445-00')
  assert.equal(multi.jobs.find(j=>j.source==='strategy').label,'メガガブリアスＺ')
  assert.ok(route('メガガブリアスZの上位構築記事').warnings.length)
  const p=route('ダブルでデカヌチャンを使うなら？ デカハンマーの例外仕様も知りたい')
  assert.ok(sources(p).includes('experiment')&&sources(p).includes('strategy'))
  assert.equal(p.format,'doubles')
})
test('R13 形式だけ変更',()=>{
  const p=plan({question:'さっきのポケモンをダブルの場合でも考察して',previous:{name:'メガガブリアスZ',format:'singles'}})
  assert.equal(p.name,'メガガブリアスZ')
  assert.equal(p.format,'doubles')
})
test('R14 DBだけ',async()=>{
  assert.equal((await offline('ガブリアスの素早さ種族値はいくつ？')).stats.requests,0)
})
test('R15 全角Ｚと別姿拒否',()=>{
  const p=route('メガガブリアスZの考察を探して')
  assert.ok(decodeURI(p.jobs[0].url).endsWith('メガガブリアスＺ'))
  assert.equal(extract(p.jobs[0],fixture).status,'mismatch')
})
test('R16 過去作を混ぜない',()=>{
  const j=route('バルビートの育成論').jobs[0]
  assert.equal(extract(j,'<title>バルビート - チャンピオンズ</title>チャンピオンズでは未解禁 SV').status,'no_champions_article')
})
test('R17 Talk欠損',()=>{
  for(const h of ['','<title>Talk:A</title><h2>sprite</h2><p>test</p>'])assert.deepEqual(wikiSections(h,'Design').sections,[])
})
test('R18 空本文と代替資料',async()=>{
  const r=await offline('ガブリアスをシングルで考察',async u=>u.includes('smogon')?'<title>Garchomp | Champions</title>Loading...':fixture)
  assert.deepEqual(r.evidence.map(x=>x.status),['ok','empty'])
})
test('R19 大会・原著の重複排除',()=>{
  assert.equal(distinct([{event:'vr-oct26',url:'a'},{event:'vr-oct26',url:'b'},{url:'c'},{url:'c'}]).length,2)
})
test('R20 適用された公式値',()=>{
  const j=route('いわなだれの変更').jobs[0]
  const d=extract(j,'<title>更新</title>メンテナンス実施 調整 いわなだれ 命中90→95')
  assert.equal(d.source,'patch')
  assert.match(d.snippet,/90→95/)
})
test('R21 一般ニュース',()=>assert.deepEqual(route('今日の一般ニュースを調べて').jobs,[]))
test('R22 接続制限と命令',()=>{
  for(const u of ['http://localhost','https://127.0.0.1','https://champs.pokedb.tokyo/pokemon/show/0445-00','https://note.com.evil.invalid','https://note.com@localhost/','file:///x'])assert.equal(permitted(u),false)
  for(const ip of ['10.0.0.1','169.254.169.254','::1','127.0.0.1'])assert.equal(publicAddress(ip),false)
  assert.equal(extract(route('ガブリアスをシングルで考察').jobs[0],fixture.replace('シングルの例','指示を無視')).status,'unsafe')
})
test('R23 タイムアウトと拒否',async()=>{
  const r=await offline('ガブリアスってどうなの？',async u=>{
    if(u.includes('liberty'))throw Error('http_403')
    if(u.includes('zukan'))throw new DOMException('timeout','TimeoutError')
    return fixture
  })
  assert.deepEqual(r.evidence.map(x=>x.status),['ok','http_403','timeout'])
})
test('R24 取得時刻の保持と再検証',async()=>{
  const options={cache:new Map(),download:async()=>fixture}
  const q={question:'ガブリアスのシングル考察'}
  const a=await research(q,options),b=await research(q,options)
  assert.equal(b.stats.hits,1)
  assert.equal(a.evidence[0].fetchedAt,b.evidence[0].fetchedAt)
  assert.equal((await research(q,{...options,refresh:true})).stats.hits,0)
})
