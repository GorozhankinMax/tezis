import {parseEnv} from 'node:util'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {analyze, fail} from './analysis.js'
import {files} from './assets.js'

const mime = {html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',svg:'image/svg+xml',woff2:'font/woff2',ttf:'font/ttf',txt:'text/plain'}

function json(res, status, data) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
  res.end(JSON.stringify(data))
}

async function config() {
  if (process.env.VERCEL === '1') return process.env
  try {
    const file = await readFile(new URL('.env',import.meta.url),'utf8')
    return {...parseEnv(file), ...process.env}
  } catch (error) {
    if (error.code === 'ENOENT') return process.env
    throw fail(503,'Не удалось прочитать .env.')
  }
}

export async function handleRequest(req,res) {
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'")
  try {
    const path = req.url.split('?')[0]
    if (req.method === 'GET' && Object.hasOwn(files,path)) {
      const file = files[path]
      const body = await readFile(new URL(file,import.meta.url))
      res.writeHead(200, {'Content-Type':mime[file.split('.').pop()]})
      return res.end(body)
    }
    if (req.method !== 'POST' || path !== '/api/summary') return json(res,404,{error:'Не найдено'})
    const protocol = process.env.VERCEL === '1' || req.socket?.encrypted ? 'https:' : 'http:'
    if (req.headers['content-type']?.split(';')[0] !== 'application/json' ||
        (req.headers.origin && req.headers.origin !== protocol+'//'+req.headers.host)) throw fail(403,'Недопустимый запрос.')
    let raw = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 130000) throw fail(413,'Текст слишком длинный.')
    }
    let body
    try { body = JSON.parse(raw) } catch { throw fail(400,'Не удалось прочитать запрос.') }
    json(res,200,await analyze(body?.text, await config()))
  } catch (error) {
    const message = error.name === 'TimeoutError' ? 'Модель не успела ответить. Попробуйте ещё раз.' : 'Нет связи с сервисом. Проверьте подключение и повторите попытку.'
    json(res,error.status || 502,{error:error.status ? error.message : message})
  }
}

export const server = createServer(handleRequest)

if (import.meta.main) {
  const port = Number(process.env.PORT || 3141)
  server.listen(port,'127.0.0.1',()=>console.log('Тезис. — http://127.0.0.1:'+port))
}






