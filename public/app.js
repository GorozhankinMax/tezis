import {sample} from './sample.js'
import {scan} from './motion.js'
import {readDocument,downloadPdf} from './documents.js'
import {reportSections,formatReport} from './report.js'

const $ = selector => document.querySelector(selector)
const input = $('#text')
const form = $('form')
const result = $('article')
const error = $('#error')
const submit = $('#submit')
const limit = 20000
const editor = $('.editor')
const mobile = matchMedia('(max-width:780px)')
const workspace = $('.workspace')
const resultPanel = $('section')
const pageButtons = [...document.querySelectorAll('.mobile-pages button')]
const brand = $('h1').cloneNode(true)
brand.querySelector('#imprint').id = 'mobile-imprint'
brand.querySelectorAll('[filter]').forEach(node=>node.setAttribute('filter','url(#mobile-imprint)'))
$('.mobile-brand').append(...brand.children)
let report = ''
let reportData = null

function showPanel(showResult, animate = false) {
  const active = showResult && mobile.matches
  workspace.classList.toggle('manual-slide',animate && mobile.matches)
  workspace.classList.toggle('show-result',active)
  form.inert = active
  resultPanel.inert = mobile.matches && !active
  for (const button of pageButtons) {
    button.setAttribute('aria-pressed',String((button.dataset.page === 'result') === active))
  }
}
const desktopPlaceholder = input.placeholder
function updateLayout() {
  input.placeholder = mobile.matches ? 'Вставьте расшифровку или загрузите файл' : desktopPlaceholder
  $('#file-help').textContent = mobile.matches
    ? 'нажмите кнопку со стрелкой вверх рядом с заголовком «Речь» и выберите файл'
    : 'перетащите файл в поле «Речь»'
  showPanel(!result.hidden)
}
mobile.addEventListener('change',updateLayout)
updateLayout()

function navigate(showResult) {
  if (!mobile.matches || submit.disabled) return
  const outgoing = showResult ? form : resultPanel
  const moveFocus = outgoing.contains(document.activeElement)
  showPanel(showResult,true)
  if (moveFocus) pageButtons[Number(showResult)].focus({preventScroll:true})
}
for (const button of pageButtons) {
  button.onclick = () => navigate(button.dataset.page === 'result')
}
$('#back-to-speech').onclick = () => {
  navigate(false)
  $('#submit').focus({preventScroll:true})
}

let swipe
workspace.addEventListener('touchstart',event=>{
  swipe = null
  if (!mobile.matches || submit.disabled || event.touches.length !== 1 || event.target.closest('button')) return
  const touch = event.touches[0]
  swipe = {id:touch.identifier,x:touch.clientX,y:touch.clientY}
},{passive:true})
workspace.addEventListener('touchcancel',()=>{swipe = null},{passive:true})
workspace.addEventListener('touchend',event=>{
  const start = swipe
  swipe = null
  if (!start || event.touches.length) return
  const touch = [...event.changedTouches].find(item=>item.identifier === start.id)
  if (!touch) return
  const dx = touch.clientX-start.x
  const dy = touch.clientY-start.y
  if (Math.abs(dx) >= 55 && Math.abs(dx) > Math.abs(dy)*1.4) navigate(dx < 0)
},{passive:true})

const hint = $('#hint')
const copy = $('#copy')
const download = $('#download')
const feedback = $('#result-status')
let timer
$('#help').onclick = () => $('dialog').showModal()
$('#close').onclick = () => $('dialog').close()

function update() {
  result.hidden = true
  hint.hidden = false
  report = ''
  reportData = null
  copy.disabled = true
  download.disabled = true
  feedback.textContent = ''
  clearTimeout(timer)
  error.textContent = ''
  const size = input.value.length
  $('#count').textContent = size.toLocaleString('ru') + ' / 20 000'
  $('#count').classList.toggle('over',size > limit)
  $('#sample').hidden = !!input.value.trim()
  $('#clear').hidden = !$('#sample').hidden
  $('#submit span').textContent = 'Разбор'
}
input.oninput = update
update()

function decodeFile(bytes) {
  const bom = bytes[0]*256 + bytes[1]
  if (bom === 0xfffe || bom === 0xfeff) {
    return new TextDecoder(bom === 0xfffe ? 'utf-16le' : 'utf-16be',{fatal:true}).decode(bytes)
  }
  try {
    return new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  } catch {
    return new TextDecoder('windows-1251').decode(bytes)
  }
}

async function importFile(files) {
  if (!files.length || submit.disabled) return
  const file = files[0]
  const extension = file.name.split('.').pop().toLowerCase()
  const document = ['pdf','docx'].includes(extension)
  if (files.length !== 1 || (!document && !['txt','md','csv','srt','vtt'].includes(extension))) {
    error.textContent = 'Выберите один файл TXT, PDF, DOCX, MD, CSV, SRT или VTT.'
    return
  }
  const tooLong = 'Текст не поместится в поле. Сократите его до 20 000 символов.'
  if (file.size > (document ? 20*1024*1024 : limit*4+4)) {
    error.textContent = document ? 'Размер PDF или DOCX должен быть не больше 20 МБ.' : tooLong
    return
  }
  for (const button of form.querySelectorAll('button')) button.disabled = true
  input.readOnly = true
  error.textContent = 'Читаем файл…'
  try {
    const bytes = await file.arrayBuffer()
    const content = document ? await readDocument(bytes,extension) : decodeFile(new Uint8Array(bytes))
    const text = content.replace(/\r\n?/g,'\n')
    if (/[\x00-\x08\x0e-\x1f]/.test(text)) throw new Error('binary')
    const next = input.value.trim() ? input.value+'\n\n'+text : text
    if (!text.trim()) error.textContent = extension === 'pdf'
      ? 'В PDF нет текстового слоя. Для скана сначала распознайте текст.'
      : 'В файле нет текста.'
    else if (next.length > limit) error.textContent = tooLong
    else {
      input.value = next
      update()
      if (!mobile.matches) input.focus()
      input.setSelectionRange(0,0)
      input.scrollTop = 0
    }
  } catch {
    error.textContent = 'Не удалось прочитать файл. Проверьте формат и попробуйте снова.'
  } finally {
    for (const button of form.querySelectorAll('button')) button.disabled = false
    input.readOnly = false
  }
}

const filePicker = $('#file')
$('#upload').onclick = () => filePicker.click()
filePicker.onchange = () => {
  const files = Array.from(filePicker.files)
  filePicker.value = ''
  importFile(files)
}
editor.ondragover = event => {
  if (!event.dataTransfer.types.includes('Files')) return
  event.preventDefault()
  editor.classList.toggle('dragging',!mobile.matches && !submit.disabled)
}
editor.ondragleave = event => {
  if (!editor.contains(event.relatedTarget)) editor.classList.remove('dragging')
}
editor.ondrop = event => {
  editor.classList.remove('dragging')
  if (!event.dataTransfer.files.length) return
  event.preventDefault()
  if (!mobile.matches) importFile(event.dataTransfer.files)
}
$('#sample').onclick = () => {
  input.value = sample
  update()
  input.focus()
}
$('#clear').onclick = () => {
  input.value = ''
  update()
  input.focus()
}

function appendContent(parent,tag,text) {
  const element = document.createElement(tag)
  element.textContent = text
  parent.append(element)
  return element
}

function render(data) {
  reportData = data
  $('#demo').hidden = !data.demo
  const content = $('#report-content')
  content.replaceChildren()
  for (const [index,{title,rows,empty}] of reportSections(data).entries()) {
    appendContent(content,'h3',title)
    if (!rows.length) {
      appendContent(content,'p',empty)
      continue
    }
    const group = index ? appendContent(content,'ul','') : content
    for (const row of rows) {
      const item = appendContent(group,index ? 'li' : 'p',row.text)
      for (const detail of row.details ?? []) appendContent(item,'small',detail)
    }
  }
  report = formatReport(data)
  hint.hidden = true
  result.hidden = false
  $('.output').scrollTop = 0
}

function loading(busy) {
  if (busy) {
    workspace.classList.remove('manual-slide')
    result.hidden = true
    copy.disabled = true
    download.disabled = true
    feedback.textContent = ''
    hint.hidden = false
  }
  hint.textContent = busy ? 'Выделяем главное…' : 'Здесь появятся резюме и список задач'
  input.readOnly = busy
  for (const button of pageButtons) button.disabled = busy
  form.querySelectorAll('button').forEach(button => button.disabled = busy)
  $('#submit span').textContent = busy ? 'Разбираем…' : 'Разбор'
}
form.onsubmit = async event => {
  event.preventDefault()
  if (submit.disabled || form.inert) return
  const text = input.value.trim()
  if (!text || input.value.length > limit) {
    error.textContent = !text ? 'Вставьте текст встречи или выберите пример.' : 'Сократите текст до 20 000 символов.'
    input.focus()
    return
  }
  error.textContent = ''
  loading(true)
  const motion = scan(input, $('.output'))
  try {
    const response = await fetch('/api/summary',{
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({text}),
      signal:AbortSignal.timeout(100000)
    })
    const data = await response.json()
    if (response.ok) {
      await motion.finish(() => render(data))
      copy.disabled = false
      download.disabled = false
      showPanel(true)
      result.focus({preventScroll:true})
    } else error.textContent = data.error
  } catch {
    error.textContent = 'Сервер не ответил. Проверьте соединение и попробуйте снова.'
  } finally {
    motion.stop()
    loading(false)
    if (error.textContent) $('#submit span').textContent = 'Повторить'
  }
}
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(report)
    feedback.textContent = 'Скопировано'
  } catch {
    feedback.textContent = 'Скопируйте вручную'
  }
  clearTimeout(timer)
  timer = setTimeout(()=>feedback.textContent='',2000)
}
download.onclick = async () => {
  const current = reportData
  if (!current) return
  download.disabled = true
  feedback.textContent = ''
  try {
    await downloadPdf(current)
  } catch {
    if (reportData === current) feedback.textContent = 'Не удалось скачать PDF'
  } finally {
    if (reportData === current && !submit.disabled) download.disabled = false
  }
}

document.addEventListener('keydown', event => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) &&
      !$('dialog').open && !submit.disabled && !form.inert) {
    event.preventDefault()
    form.requestSubmit()
  }
})

