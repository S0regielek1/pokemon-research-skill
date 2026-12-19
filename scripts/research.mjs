import { plan } from './routes.mjs'
import { extract } from './extract.mjs'
import { download, permitted } from './transport.mjs'

const failures = new Map()
const cache = new Map()
function remember(map,key,value,ttl) {
  if(map.size>=128)map.delete(map.keys().next().value)
  map.set(key,{value,until:Date.now()+ttl})
}
export function distinct(items) {
  const seen=new Set()
  return items.filter(item=>{
    const key=item.event||item.url
    if(seen.has(key))return false
    seen.add(key)
    return true
  })
}
export async function research(input, options={}) {
  const p=plan(input)
  const {jobs,...route}=p
  const run=options.download||download
  const memo=options.cache||cache
  const negative=options.failures||failures
  const signal=AbortSignal.any([AbortSignal.timeout(options.totalMs??6000),...(options.signal?[options.signal]:[])])
  const pending=new Map()
  const visited=new Set()
  const stats={requests:0,hits:0,bytes:0}
  const start=Date.now()
  let remaining=5*1024*1024
  async function read(job){
    const {url,source,scope}=job
    const error=status=>({source,url,scope,status,fetchedAt:new Date().toISOString()})
    if(!permitted(url))return error('blocked')
    const key=JSON.stringify(job)
    const cached=memo.get(key)
    if(cached?.until>Date.now()&&!options.refresh){stats.hits++;return cached.value}
    const unavailable=negative.get(url)
    if(unavailable?.until>Date.now())return error(unavailable.value)
    if(signal.aborted || visited.size>=p.limit || remaining<=0)return error('budget')
    visited.add(key)
    try{
      stats.requests++
      const timeout=AbortSignal.any([signal,AbortSignal.timeout(options.pageMs??3200)])
      const raw=await run(url,timeout,n=>{stats.bytes+=n;remaining-=n;return remaining>=0})
      const item={...extract(job,raw),fetchedAt:new Date().toISOString()}
      if(item.status==='ok'||item.status==='discovery'){
        // メモリには抽出した短い情報だけを置き、生HTMLは保持しない。
        remember(memo,key,item,['reports','munch','season'].includes(source)?60000:300000)
      }
      return item
    }catch(e){
      const status=signal.aborted||['TimeoutError','AbortError'].includes(e.name)?'timeout':
        /^(http_\d+|blocked|dns_blocked|too_large|not_html)$/.test(e.message)?e.message:'unavailable'
      if(!signal.aborted)remember(negative,url,status,status==='http_403'||status==='http_429'?300000:15000)
      return error(status)
    }
  }
  const docs=[]
  async function batch(list) {
    const queue=distinct(list)
    async function work(){
      while(queue.length){
        const job=queue.shift()
        const host=new URL(job.url).hostname
        const before=pending.get(host)
        const next=(async()=>{if(before)await before;return read(job)})()
        pending.set(host,next)
        docs.push(await next)
      }
    }
    await Promise.all([work(),work()])
  }
  await batch(jobs)
  const children=[]
  for(const doc of docs.filter(x=>x.cards)){
    for(const [i,card] of doc.cards.entries()){
      if(doc.source==='liberty_search')children.push({source:'liberty',scope:doc.scope,url:card.url,label:p.name,i})
      else children.push({source:'original',scope:doc.scope,url:card.url,label:jobs.find(j=>j.url===doc.url)?.label,listing:card.listing,i})
    }
  }
  await batch(distinct(children.sort((a,b)=>a.i-b.i)).slice(0,p.limit-jobs.length))
  const evidence=distinct(docs).map(item=>({...item})).sort((a,b)=>[...jobs,...children].findIndex(j=>j.url===a.url)-[...jobs,...children].findIndex(j=>j.url===b.url))
  for(const item of evidence) {
    if(item.regulation && p.regulation && item.regulation!==p.regulation)item.otherRule=true
  }
  return {...route,evidence,stats:{...stats,elapsedMs:Date.now()-start}}
}
