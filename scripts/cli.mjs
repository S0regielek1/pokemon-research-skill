import {research} from './research.mjs'
import {plan} from './routes.mjs'
import {readFileSync} from 'node:fs'

try {
  const [raw,name,english,no,dexid]=process.argv.slice(2).filter(v=>v!=='--plan')
  const input=raw==='-'?JSON.parse(readFileSync(0,'utf8')):{question:raw,name,english,number:Number(no),dexid}
  if(typeof input.question!=='string'||!input.question.trim())throw Error()
  console.log(JSON.stringify(process.argv.includes('--plan')?plan(input):await research(input),null,2))
} catch {
  console.error('node scripts/cli.mjs "質問" [和名 英名 図鑑番号 姿ID] または - でJSON標準入力')
  process.exitCode=1
}
