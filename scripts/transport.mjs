import { get } from 'node:https'
import { lookup } from 'node:dns'
import { BlockList, isIPv4 } from 'node:net'
import { createGunzip, createBrotliDecompress } from 'node:zlib'

// サイトごとに読み取り可能なパスを限定。利用条件の確認待ちのサイトは含めない。
const paths = new Map([
  ['champions.pokewiki.net', /^\/(?:%[A-F0-9]{2}|[A-Za-z0-9]){1,210}$/],
  ['champions-news.pokemon-home.com', /^\/ja\/page\/\d+\.html$/],
  ['zukan.pokemon.co.jp', /^\/detail\/\d{4}(?:-\d+)?$/],
  ['www.serebii.net', /^\/pokemonchampions\/updated(?:attacks|abilities)\.shtml$/],
  ['www.smogon.com', /^\/dex\/champions\/pokemon\/[a-z0-9-]+\/(?:battle-stadium-singles|vgc\d+-regulation-m-[a-z])\/$/],
  ['liberty-note.com', /^\/(?:\?s=(?:%[A-F0-9]{2}|[a-zA-Z0-9]){1,210}|\d{4}\/\d{2}\/\d{2}\/[a-z0-9_-]+\/)$/],
  ['victoryroad.pro', /^\/[a-z0-9-]+\/$/],
  ['www.munchstats.com', /^\/limitless\/M-[A-Z]\/25\/[A-Za-z0-9-]+$/],
  ['champs.pokedb.tokyo', /^\/article\/search\?rule=[01]$/],
  ['note.com', /^\/[a-zA-Z0-9_]+\/n\/n[a-f0-9]{12}$/],
  ['sso-061.hatenablog.com', /^\/entry\/\d{4}\/\d\d\/\d\d\/\d+$/],
  ['t-pokeiku.com', /^\/(?:%[A-F0-9]{2}){1,230}$/]
])
export function permitted(raw) {
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.hash &&
      !!paths.get(u.hostname)?.test(u.pathname + u.search) &&
      !/[\/\\\x00-\x1f]/.test(decodeURIComponent(u.pathname.split('/').at(-1))) &&
      !/[\x00-\x1f]/.test(decodeURIComponent(u.search))
  } catch { return false }
}
const blocked = new BlockList()
for (const cidr of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16',
  '172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16','198.18.0.0/15',
  '198.51.100.0/24','203.0.113.0/24','224.0.0.0/3']) {
  const [ip,bits] = cidr.split('/')
  blocked.addSubnet(ip, Number(bits))
}
export const publicAddress = ip => isIPv4(ip) && !blocked.check(ip)

// 接続時の名前解決で検査したIPv4だけを渡す。転送・Cookie・プロキシは使用しない。
export function download(url, signal, consume) {
  if (!permitted(url)) return Promise.reject(Error('blocked'))
  return new Promise((resolve, reject) => {
    const req = get(url, { signal, family:4, autoSelectFamily:false,
      lookup(host, opts, done) {
        lookup(host,{family:4},(err,ip)=> {
          if (err || !publicAddress(ip)) return done(Error('dns_blocked'))
          done(null,ip,4)
        })
      },
      headers:{'user-agent':'PokemonResearch/1.0', 'accept-encoding':'gzip, br', accept:'text/html'}
    }, async res => {
      try {
        if (!publicAddress(res.socket.remoteAddress)) throw Error('dns_blocked')
        if (res.statusCode !== 200) throw Error('http_'+res.statusCode)
        if (!/text\/html|application\/xhtml/i.test(res.headers['content-type'] ?? '')) throw Error('not_html')
        const enc = res.headers['content-encoding']
        const input = enc === 'gzip' ? res.pipe(createGunzip()) : enc === 'br' ? res.pipe(createBrotliDecompress()) : res
        if (input !== res) res.on('error', e=>input.destroy(e))
        let size = 0
        const chunks = []
        for await (const chunk of input) {
          size += chunk.length
          if (size > 2097152 || !consume(chunk.length)) throw Error('too_large')
          chunks.push(chunk)
        }
        resolve(Buffer.concat(chunks).toString('utf8'))
      } catch (e) { res.destroy(); reject(e) }
    })
    req.on('error',reject)
  })
}
