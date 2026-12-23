import {copyFile,cp,mkdir} from 'node:fs/promises'
import {files} from '../assets.js'

const root = new URL('../',import.meta.url)
const output = new URL('dist/',root)
await mkdir(output,{recursive:true})
await Promise.all(Object.entries(files).map(([route,file]) =>
  copyFile(new URL(file,root),new URL(route === '/' ? 'index.html' : route.slice(1),output))
))
await cp(new URL('docs/architecture/',root),new URL('architecture/',output),{
  recursive:true,
  filter:file=>!file.endsWith('preview.mjs')
})
