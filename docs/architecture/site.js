'use strict'
const data = window.tezisArchitecture
const snapshots = window.tezisSource
const select = selector => document.querySelector(selector)
const lanes = select('#lanes')
const board = select('#diagram')
const svg = select('#connections')
const inspector = select('#inspector')
const detail = select('#source-dialog')
let mode = 'overview'
let currentNode = 'input'
let currentStep = -1
let timer = null
const stepNode = i => data.steps[i]?.node
const byId = id => data.nodes.find(node => node.id === id)

function element(tag,text,className) {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (className) node.className = className
  return node
}

function button(text,action,className) {
  const control = element('button',text,className)
  control.type = 'button'
  control.addEventListener('click',action)
  return control
}

function codeBlock(value) {
  return element('pre',typeof value === 'string' ? value : JSON.stringify(value,null,2))
}

function sourceLinks(files = []) {
  const box = element('div',undefined,'source-links')
  for (const [file,needle] of files) {
    box.append(button(file,()=>openSource(file,needle),'source-link'))
  }
  return box
}

function sourceLines(file,needle) {
  const lines = snapshots[file].replace(/\r/g,'').split('\n')
  return {lines,highlight:Math.max(0,lines.findIndex(line=>line.includes(needle)))}
}

function openSource(file,needle) {
  const {lines,highlight} = sourceLines(file,needle)
  const code = select('#source-code')
  select('#source-title').textContent = file
  select('#source-location').textContent = 'Снимок исходника · строка '+(highlight+1)
  const rendered = lines.map((line,index)=>{
    const row = element('span',undefined,index===highlight?'code-line highlight':'code-line')
    const number = element('span',String(index+1))
    number.setAttribute('aria-hidden','true')
    row.append(number,line || ' ')
    return row
  })
  code.replaceChildren(...rendered)
  detail.showModal()
  code.scrollTop = Math.max(0,rendered[highlight].offsetTop-code.offsetTop-45)
}

select('#close-source').onclick = () => detail.close()
detail.addEventListener('click',event=>{ if (event.target===detail) detail.close() })

const nodeButtons = new Map()
for (const [[title,subtitle],laneIndex] of data.lanes.map((lane,index)=>[lane,index])) {
  const lane = element('div',undefined,'lane')
  const heading = element('div',title,'lane-title')
  heading.append(element('small',subtitle))
  lane.append(heading)
  const nodes = data.nodes.filter(node=>node.lane===laneIndex)
  for (const node of nodes) {
    const control = button(undefined,()=>{
      stop()
      currentNode = node.id
      currentStep = -1
      renderSelection()
    },'node'+(node.id==='router'?' optional':'')+(node.id==='import'?' offline':''))
    control.dataset.node = node.id
    control.style.gridRow = node.row
    control.append(element('strong',node.name),element('small',node.short))
    nodeButtons.set(node.id,control)
    lane.append(control)
  }
  lanes.append(lane)
}

function svgPart(tag,attributes) {
  const part = document.createElementNS('http://www.w3.org/2000/svg',tag)
  for (const [key,value] of Object.entries(attributes)) part.setAttribute(key,value)
  return part
}

function drawEdges() {
  const base = board.getBoundingClientRect()
  if (!base.width) return
  svg.setAttribute('viewBox','0 0 '+base.width+' '+base.height)
  svg.replaceChildren()
  const defs = svgPart('defs',{})
  for (const [name,color] of [['normal','#8da5b3'],['alt','#728b95'],['selected','#ffb182']]) {
    const marker = svgPart('marker',{id:'arrow-'+name,viewBox:'0 0 7 8',refX:'6',refY:'4',markerWidth:'6',markerHeight:'7',orient:'auto'})
    marker.append(svgPart('path',{d:'M0 0 L7 4 L0 8 Z',fill:color}))
    defs.append(marker)
  }
  svg.append(defs)
  function bounds(id) {
    const box = nodeButtons.get(id).getBoundingClientRect()
    return {left:box.left-base.left,right:box.right-base.left,top:box.top-base.top,
      bottom:box.bottom-base.top,x:box.left+box.width/2-base.left,y:box.top+box.height/2-base.top}
  }

  for (const [from,to,kind] of data.edges) {
    const a = bounds(from), b = bounds(to)
    const sameLane = byId(from).lane===byId(to).lane
    let d
    if (sameLane) {
      const downward = a.y<b.y
      d = 'M '+a.x+' '+(downward?a.bottom:a.top)+' L '+b.x+' '+(downward?b.top-4:b.bottom+4)
    } else {
      const rightward = a.x < b.x
      const start = rightward ? a.right : a.left
      const end = rightward ? b.left-4 : b.right+4
      let ay = a.y, by = b.y
      if (from==='groq') { ay += 20; by -= 21 }
      if (from==='router') { ay += 13; by += 13 }
      if (to==='router') by -= 15
      if (from==='analysis' && to==='router') ay += 16
      const middle = (start+end)/2 + (from==='analysis' && to==='router' ? 8 : 0)
      d = 'M '+start+' '+ay+' C '+middle+' '+ay+' '+middle+' '+by+' '+end+' '+by
    }
    const selected = currentStep >= 1
      ? stepNode(currentStep-1)===from && stepNode(currentStep)===to || (currentStep===5 && from==='validate' && to==='result')
      : currentNode===from || currentNode===to
    const cls = 'edge'+(kind==='alt'?' optional':'')+(selected?' active':'')
    const marker = selected?'selected':kind==='alt'?'alt':'normal'
    svg.append(svgPart('path',{d,class:cls,'marker-end':'url(#arrow-'+marker+')'}))
  }
}

const stepDots = select('#step-dots')
data.steps.forEach((step,index)=>{
  const control = button('',()=>{stop();setStep(index)})
  control.setAttribute('aria-label',(index+1)+'. '+step.name)
  control.title = step.name
  stepDots.append(control)
})

function renderSelection() {
  const node = byId(currentNode)
  const step = data.steps[currentStep]
  for (const item of data.nodes) {
    const control = nodeButtons.get(item.id)
    control.setAttribute('aria-pressed',String(item.id===currentNode))
    control.lastElementChild.textContent = mode==='technical' ? item.technical : item.short
  }
  inspector.replaceChildren(
    element('h3',step?.name ?? node.name),
    element('p',step ? (mode==='technical' ? step.deep : step.plain) : node.plain)
  )
  if (step) inspector.append(codeBlock(step.example))
  if (mode==='technical') {
    if (!step) {
      const list = element('ul')
      node.deep.forEach(line=>list.append(element('li',line)))
      inspector.append(list)
    }
    inspector.append(sourceLinks(node.files))
  }
  for (const [index,dot] of [...stepDots.children].entries()) {
    if (index===currentStep) dot.setAttribute('aria-current','step')
    else dot.removeAttribute('aria-current')
  }
  select('#step-caption').textContent = currentStep<0 ? '6 этапов' : (currentStep+1)+' / '+data.steps.length
  select('#previous').disabled = currentStep<1
  select('#next').disabled = currentStep===data.steps.length-1
  requestAnimationFrame(drawEdges)
}

function setStep(step) {
  currentStep = step
  currentNode = stepNode(step)
  renderSelection()
  const scroll = select('.map-scroll')
  const active = nodeButtons.get(currentNode).getBoundingClientRect()
  const visible = scroll.getBoundingClientRect()
  if (active.left<visible.left || active.right>visible.right) {
    const center = (active.left+active.right-visible.left-visible.right)/2
    scroll.scrollLeft += center
  }
}
function stop() {
  clearInterval(timer)
  timer = null
  select('#play').textContent = 'Воспроизвести'
}
select('#start').onclick = () => {
  stop()
  setStep(0)
  select('#map').scrollIntoView({block:'start'})
  select('#next').focus({preventScroll:true})
}
select('#previous').onclick = () => {stop(); if (currentStep>0) setStep(currentStep-1)}
select('#next').onclick = () => {stop(); if (currentStep<data.steps.length-1) setStep(currentStep+1)}
select('#play').onclick = () => {
  if (timer) { stop(); return }
  setStep(currentStep<0 || currentStep===data.steps.length-1 ? 0 : currentStep)
  select('#play').textContent = 'Пауза'
  timer = setInterval(()=>{
    if (currentStep===data.steps.length-1) stop()
    else setStep(currentStep+1)
  },3200)
}
document.addEventListener('visibilitychange',()=>{ if (document.hidden) stop() })
for (const control of document.querySelectorAll('[data-mode]')) {
  control.onclick = () => {
    mode = control.dataset.mode
    document.querySelectorAll('[data-mode]').forEach(item=>item.setAttribute('aria-pressed',String(item===control)))
    renderSelection()
  }
}
new ResizeObserver(drawEdges).observe(board)
renderSelection()

function makeSelector(host,items,render) {
  const navigation = element('div',undefined,'selector')
  const panel = element('div',undefined,'panel')
  const choices = items.map((item,index)=>button(item.label,()=>choose(index)))
  function choose(index) {
    choices.forEach((choice,i)=>choice.setAttribute('aria-pressed',String(i===index)))
    panel.replaceChildren()
    render(items[index],panel)
  }
  navigation.append(...choices)
  host.append(navigation,panel)
  choose(0)
}

makeSelector(select('#topics'),data.topics,(topic,panel)=>{
  panel.append(element('h3',topic.label),element('p',topic.body))
  const list = element('dl')
  for (const [term,description] of topic.rows) {
    const row = element('div')
    row.append(element('dt',term),element('dd',description))
    list.append(row)
  }
  panel.append(list)
  for (const [label,sample] of topic.examples ?? []) {
    const example = element('details')
    example.append(element('summary',label),codeBlock(sample))
    panel.append(example)
  }
  panel.append(sourceLinks(topic.files))
})

const tree = select('#tree')
const treeNav = element('div',undefined,'selector code-tree')
const treePanel = element('div',undefined,'panel file-preview')
const fileButtons = new Map()
function renderFile(file) {
  const [path,name,what,links,needle] = file
  for (const [other,control] of fileButtons) control.setAttribute('aria-pressed',String(path===other))
  const {lines,highlight} = sourceLines(path,needle)
  const sample = lines.slice(Math.max(0,highlight-1),highlight+10).join('\n')
  const open = button('Открыть файл полностью ↗',()=>openSource(path,needle),'source-link')
  treePanel.replaceChildren(element('h3',name),element('p',what),element('p','Связи — '+links),open,codeBlock(sample))
}
data.tree.forEach(([group,files],i)=>{
  const branch = element('details')
  branch.open = i<2
  branch.append(element('summary',group))
  for (const file of files) {
    const control = button(file[0],()=>renderFile(file))
    fileButtons.set(file[0],control)
    branch.append(control)
  }
  treeNav.append(branch)
})
tree.append(treeNav,treePanel)
renderFile(data.tree[0][1][0])

const filters = [['all','Все требования'],['done','Реализовано'],['check','Уточнить'],['todo','Перед сдачей']]
const requirementTools = element('div',undefined,'requirement-tools')
requirementTools.setAttribute('aria-label','Фильтр требований')
const matrix = element('table',undefined,'matrix')
const tableHead = element('thead')
const headRow = element('tr')
for (const title of ['Требование','Статус','Фактическая реализация']) {
  const cell = element('th',title)
  cell.scope = 'col'
  headRow.append(cell)
}
tableHead.append(headRow)
const tableBody = element('tbody')
matrix.append(tableHead,tableBody)
const filterButtons = new Map()
function renderRequirements(filter) {
  for (const [id,control] of filterButtons) control.setAttribute('aria-pressed',String(id===filter))
  tableBody.replaceChildren(...data.requirements.filter(row=>filter==='all'||row[1]===filter).map(([name,status,what,source])=>{
    const row = element('tr')
    const statusCell = element('td')
    statusCell.append(element('span',filters.find(([id])=>id===status)[1],'state '+status))
    const description = element('td',what)
    if (source) description.append(sourceLinks([source]))
    row.append(element('td',name),statusCell,description)
    return row
  }))
}
for (const [id,title] of filters) {
  const control = button(title,()=>renderRequirements(id))
  filterButtons.set(id,control)
  requirementTools.append(control)
}
select('#requirements').append(requirementTools,matrix)
renderRequirements('all')

makeSelector(select('#prep'),[{label:'Видео · 4:15',script:true},{label:'Вопросы работодателя'}],(item,panel)=>{
  panel.classList.add('prep-list')
  panel.append(element('h3',item.script?'Показ с включённой камерой':'Вероятные вопросы'))
  const list = item.script ? data.script.map(([time,title,body])=>[time+' · '+title,body]) : data.qa
  list.forEach(([title,body],index)=>{
    const row = element('details')
    row.open = index===0
    row.append(element('summary',title),element('p',body))
    panel.append(row)
  })
})
