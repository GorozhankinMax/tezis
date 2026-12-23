import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'

const mime = new Map([
  ['/','text/html'],['/index.html','text/html'],['/site.css','text/css'],
  ['/site.js','text/javascript'],['/content.js','text/javascript'],['/source-data.js','text/javascript'],
  ['/icon.svg','image/svg+xml'],['/interview.md','text/markdown'],
  ['/fonts/montserrat-latin.woff2','font/woff2'],['/fonts/montserrat-cyrillic.woff2','font/woff2']
])
const port = Number(process.env.ARCHITECTURE_PORT || 3410)
createServer(async (request,response) => {
  const path = request.url.split('?')[0]
  if (request.method !== 'GET' || !mime.has(path)) {
    response.writeHead(404).end()
    return
  }
  try {
    const file = path === '/' ? 'index.html' : path.slice(1)
    const body = await readFile(new URL(file,import.meta.url))
    const type = mime.get(path)
    response.writeHead(200,{'Content-Type':type.startsWith('text/')?type+'; charset=utf-8':type})
    response.end(body)
  } catch {
    response.writeHead(404).end()
  }
}).listen(port,'127.0.0.1',()=>console.log('Карта архитектуры — http://127.0.0.1:'+port))
