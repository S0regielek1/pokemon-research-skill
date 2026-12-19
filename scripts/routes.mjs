// URLと作品・版の対応をここで管理する。日付のない最新扱いはしない。
export const season = { id:'M-9', regulation:'M-D', from:'2026-12-02T00:00:00+09:00', until:'2027-01-06T10:59:00+09:00', article:884 }
const labels = {'メガガブリアスZ':'メガガブリアスＺ','メガリザードンX':'メガリザードンＸ','メガリザードンY':'メガリザードンＹ'}
const known = {
  'ガブリアス': ['Garchomp',445,'0445-00'], 'メガガブリアスZ':['Garchomp',445], 'メガガブリアス':['Garchomp',445],
  'デカヌチャン':['Tinkaton',959,'0959-00'], 'イルミーゼ':['Illumise',314,'0314-00'], 'バルビート':['Volbeat',313,'0313-00'],
  'ニドラン♀':['Nidoran♀',29,'0029-00'], 'ニドラン♂':['Nidoran♂',32,'0032-00'], 'ウォッシュロトム':['Rotom',479,'0479-02']
}
const hammer = 'https://t-pokeiku.com/%E3%80%90%E3%83%81%E3%83%A3%E3%83%B3%E3%83%94%E3%82%AA%E3%83%B3%E3%82%BA%E3%80%91%E3%83%87%E3%82%AB%E3%83%8F%E3%83%B3%E3%83%9E%E3%83%BC%E3%82%92%E3%82%A2%E3%83%B3%E3%82%B3%E3%83%BC%E3%83%AB%E3%81%95'
const patchMoves = ['いわなだれ','いやなおと','はがねのつばさ','きんぞくおん','こおりのいぶき','もらいび','すじがねいり']
const enc = encodeURIComponent
const validName = value=>typeof value === 'string' && /^[\p{Script=Katakana}\p{Script=Hiragana}ーA-Za-z0-9♀♂・]{1,22}$/u.test(value)
export function classify(question, previous={}) {
  const q = question.normalize('NFKC')
  const intents = []
  const single = /シングル|singles?|BSS/i.test(q), double = /ダブル|doubles?|VGC/i.test(q)
  if (/構築記事|構築レポ|上位構築|構築を探|team report/i.test(q)) intents.push('reports')
  if (/環境|メタゲーム|最新.*(大会|ランク|ルール)|今の.*評価|今期|current meta/i.test(q)) intents.push('current_meta')
  if (/使うなら|強い|強み|弱点対策|対策|考察|立ち回り|相性|育成論|役割|戦術|選出|構築を組|strategy|build/i.test(q)) intents.push('strategy')
  if (/仕様|変更|調整|例外|連続|挙動|発動|重複|タイミング|倍率|処理順|アンコールされた|公式と一致|矛盾|弱体化|mechanic|patch/i.test(q)) intents.push('mechanics')
  if (/由来|モチーフ|珍しい説|トリビア|設定|デザイン|生態|豆知識|元ネタ|trivia|origin|talk/i.test(q)) intents.push('trivia')
  if (/歴史|歴代|過去作|昔の|世代別|変遷|history/i.test(q)) intents.push('historical')
  if (!intents.length && /種族値|素早さ|威力|覚える|習得|両立|特性|検索|比較|唯一|一覧|何位|採用率|タイプ|base stat/i.test(q)) intents.push('internal')
  if (!intents.length) intents.push(single||double?'strategy':'balanced')
  const battle = intents.some(x=>['reports','strategy','balanced','current_meta'].includes(x))
  const format = single && double ? 'both' : single ? 'singles' : double ? 'doubles' : !battle ? 'not_applicable' :
    ['singles','doubles'].includes(previous.format) ? previous.format : 'both'
  return {intents,format}
}

export function plan(input) {
  const {question='', previous={}, move, ability} = input
  const name = input.name || (Object.keys(known).sort((a,b)=>b.length-a.length).find(k=>question.includes(k))) || previous.name
  const [english,number,dex] = Object.hasOwn(known,name) ? known[name] : []
  const en = input.english || english
  const no = input.number || number
  const dexid = input.dexid === undefined ? dex : input.dexid
  const remainingText=name?question.replaceAll(name,''):question
  const second=Object.keys(known).sort((a,b)=>b.length-a.length).find(k=>remainingText.includes(k))
  const reportTarget=input.reportTarget || (second && /構築記事|上位構築/.test(remainingText.slice(remainingText.indexOf(second))) ?
    {name:second,dexid:known[second][2]}:{name,dexid})
  const {intents,format}=classify(question,previous)
  const has = i=>intents.includes(i)
  const jobs=[], links=[]
  const add = (source,url,scope='none',extra={})=>jobs.push({source,url,scope,...extra})
  const link = (label,url)=>links.push({label,url,status:'link_only'})
  const term = patchMoves.find(x=>question.includes(x)) || (question.includes('デカハンマー')?'デカハンマー':null) || move || ability || null
  const current = Date.now() >= Date.parse(season.from) && Date.now()<Date.parse(season.until)
  const reg = question.match(/M-[A-Z]\b/i)?.[0].toUpperCase() || (current?season.regulation:null)
  const form = !!input.alternate || /^メガ/.test(name) || (dexid && !dexid.endsWith('-00'))
  const safe = validName(name)
  const latin = /^[A-Za-z0-9-]{2,28}$/.test(en||'')
  const slug = latin && !form ? en.toLowerCase() : null
  const label = Object.hasOwn(labels,name)?labels[name]:name
  const wanted = scope=>format==='both'||format===scope
  const deep = /詳し|深掘|検証|大会|珍しい|比較|複数/.test(question)
  if (has('current_meta') && current) add('season','https://champions-news.pokemon-home.com/ja/page/'+season.article+'.html')
  if (has('current_meta') && !current) link('対象期間を再確認','https://champions-news.pokemon-home.com/ja/list')
  if (has('mechanics')) {
    if (validName(term)) link('ポケモンWiki・仕様','https://wiki.pokemonwiki.com/wiki/'+enc(term))
    if (patchMoves.includes(term)) add('patch','https://champions-news.pokemon-home.com/ja/page/882.html','none',{term})
    if (term==='デカハンマー' || /デカハンマー/.test(question)) {
      add('experiment',hammer)
      if (name!=='デカヌチャン' || !has('strategy')) add('mechanics','https://champions.pokewiki.net/'+enc('デカヌチャン'),'none',{label:'デカヌチャン'})
    } else {
      const englishTerm=input.termEn || ({'いわなだれ':'Rock Slide','さめはだ':'Rough Skin','もらいび':'Flash Fire','すじがねいり':'Stalwart'})[term]
      if (typeof englishTerm==='string' && /^[A-Za-z -]{2,44}$/.test(englishTerm)) {
        add('serebii','https://www.serebii.net/pokemonchampions/updated'+(ability||['さめはだ','もらいび','すじがねいり'].includes(term)?'abilities':'attacks')+'.shtml','none',{term:englishTerm})
      }
    }
  }
  if (has('reports')) {
    if (/^\d{4}-\d{2}$/.test(reportTarget.dexid||'')) for(const [scope,rule] of [['singles',0],['doubles',1]]) {
      if (wanted(scope)) add('reports','https://champs.pokedb.tokyo/article/search?rule='+rule,scope,{dexid:reportTarget.dexid,label:reportTarget.name})
    }
  }
  if (safe && (has('strategy')||has('balanced')||has('current_meta'))) {
    const wiki=()=>add('strategy','https://champions.pokewiki.net/'+enc(label),format,{label})
    if(wanted('singles')||name!=='ガブリアス') wiki()
    if(wanted('doubles')){
      if(name==='ガブリアス') add('liberty','https://liberty-note.com/2026/07/03/garchomp-mb-double/','doubles',{label,regulation:'M-B'})
      else if(!has('mechanics')) add('liberty_search','https://liberty-note.com/?s='+enc(label),'doubles',{label})
      if((has('current_meta')||deep) && latin && !form && reg) add('munch','https://www.munchstats.com/limitless/'+reg+'/25/'+en,'doubles',{en,regulation:reg})
      if(/大会|VGC/i.test(question)&&name==='ガブリアス') add('victory','https://victoryroad.pro/vr-oct26/','doubles',{en,regulation:'M-C',event:'vr-oct26'})
      if(name==='ガブリアス' && format==='doubles' && !deep && !has('current_meta')) wiki()
    }
    if(wanted('singles') && name==='ガブリアス') link('役割論理・独自戦術','https://w.atwiki.jp/yakuwarironri66/pages/43.html')
    if(slug && (has('strategy')||deep) && !has('mechanics')){
      const scope = wanted('singles')?'singles':'doubles'
      add('smogon','https://www.smogon.com/dex/champions/pokemon/'+slug+'/'+(scope==='singles'?'battle-stadium-singles':'vgc26-regulation-m-c')+'/',scope,{en,regulation:scope==='doubles'?'M-C':null})
    }
  }
  if (safe && (has('trivia')||has('historical')||has('balanced'))) {
    if(Number.isInteger(no) && no>0 && no<10000 && (!form||name==='ウォッシュロトム'))
      add('dex','https://zukan.pokemon.co.jp/detail/'+String(no).padStart(4,'0')+(name==='ウォッシュロトム'?'-2':''),'none',{label:name})
    if(en && /^[a-zA-Z0-9 .’':♀♂-]{1,35}$/.test(en)){
      const base='https://bulbapedia.bulbagarden.net/wiki/', title=enc(en.replaceAll(' ','_'))+'_(Pok%C3%A9mon)'
      link('Bulbapedia・本文（種単位）',base+title+'#Trivia')
      link('Origin',base+title+'#Origin')
      link('Talk・署名と反論を確認',base+'Talk:'+title)
    }
    link('ポケモンWiki', 'https://wiki.pokemonwiki.com/wiki/'+enc(label))
  }
  if (has('current_meta') && !name && wanted('doubles')) link('大会結果の探索','https://victoryroad.pro/')
  const limit = has('reports')||deep ? 5 : intents.length>1||has('balanced')||has('current_meta')||format==='doubles'?3:2
  const warnings=[]
  if(has('reports')&&!jobs.some(j=>j.source==='reports'))warnings.push('記事検索用の姿IDが不明です。通常形に置き換えず別途確認してください。')
  if(!jobs.length&&!links.length&&!has('internal'))warnings.push('直接取得できる対象がありません。正式な名称と対象形式を確認し、必要なら一般検索を使ってください。')
  return {name,term,intents,format,regulation:reg,limit,jobs:jobs.slice(0,has('reports')?3:limit),links,warnings}
}
