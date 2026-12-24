// Temporary visual copies keep the original text selectable after the transition.
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const px = n => n + 'px'

function layer(parent, name, style = {}) {
  const node = document.createElement('div')
  node.className = name
  node.setAttribute('aria-hidden', 'true')
  Object.assign(node.style, style)
  parent.append(node)
  return node
}

function bounds(parent, field) {
  const base = parent.getBoundingClientRect()
  const rect = field.getBoundingClientRect()
  return {left:px(rect.left-base.left), top:px(rect.top-base.top),
    width:px(rect.width), height:px(rect.height), borderRadius:getComputedStyle(field).borderRadius}
}

// Use browser line breaks and glyph positions, including a scrolled transcript.
function glyphs(element, panel) {
  const box = panel.getBoundingClientRect()
  const range = document.createRange()
  const nodes = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const fragment = document.createDocumentFragment()
  const letters = []
  while (nodes.nextNode()) {
    const node = nodes.currentNode
    if (!node.data.trim() || !node.parentElement.getClientRects().length) continue
    const style = getComputedStyle(node.parentElement)
    const locate = i => {
      range.setStart(node,i)
      range.setEnd(node,i+1)
      return range.getBoundingClientRect()
    }
    // Skip offscreen lines without measuring thousands of characters.
    let low = 0, high = node.length
    while (low < high) {
      const mid = (low + high) >> 1
      if (locate(mid).bottom < box.top) low = mid+1
      else high = mid
    }
    for (let i=low; i<node.length; i++) {
      if (/\s/.test(node.data[i])) continue
      const rect = locate(i)
      if (rect.top >= box.bottom) break
      const char = String.fromCodePoint(node.data.codePointAt(i))
      i += char.length-1
      if (!rect.width || rect.bottom < box.top) continue
      const x = rect.left - box.left
      const y = rect.top - box.top + rect.height/2
      const letter = layer(fragment,'letter',{left:px(x), top:px(y), font:style.font,
        lineHeight:'1', color:style.color, marginTop:px(-parseFloat(style.fontSize)/2)})
      letter.textContent = char
      letters.push({letter,x,y})
    }
  }
  panel.append(fragment)
  return letters
}

function flow(letters, target, incoming) {
  const animations = letters.map(({letter,x,y},i) => {
    const dx = target.x-x, dy = target.y-y
    const t = i / letters.length
    const bend = Math.sin(i*2.4)
    const keyframes = [
      {transform:'none',opacity:1},
      {transform:'translate('+px(dx*.48)+' ,'+px(dy*.34+bend*5)+') scale(.86) rotate('+bend*10+'deg)',opacity:.95,offset:.49},
      {transform:'translate('+px(dx)+' ,'+px(dy)+') scale(.06)',opacity:0}
    ]
    return letter.animate(keyframes,{
      duration:540+36*bend,delay:445*(incoming?t:1-t),
      direction:incoming?'reverse':'normal',easing:'cubic-bezier(.32,0,.65,.32)',fill:'both'
    }).finished
  })
  return Promise.all(animations)
}

// Smooth union of the two recessed edges and a moving drop. Only the small
// strip between the fields is rasterized. The rest of the interface stays live.
const clamp = x => Math.max(0,Math.min(1,x))
function smooth(t) {
  t = clamp(t)
  return t*t*(3-2*t)
}
function join(a,b,k) {
  const overlap = Math.max(k-Math.abs(a-b),0)
  return Math.min(a,b)-overlap*overlap/(4*k)
}

function membrane(root, startX, startY, gap) {
  const canvas = document.createElement('canvas')
  canvas.className = 'membrane'
  const margin = 34, half = 58, width = Math.ceil(gap)+2*margin
  const ratio = Math.min(1.5,devicePixelRatio)
  canvas.width = Math.round(width*ratio)
  canvas.height = Math.round(half*2*ratio)
  Object.assign(canvas.style,{
    width:px(width),height:px(2*half),left:px(startX-margin),top:px(startY-half)
  })
  root.append(canvas)
  const ctx = canvas.getContext('2d')
  const frame = ctx.createImageData(canvas.width,canvas.height)
  const pixels = frame.data

  function paint(cx,r,stretch,opacity) {
    const rx = r*stretch, ry = r/Math.sqrt(stretch)
    const neck = Math.min(32,gap*.38)
    let i=0
    for(let row=0; row<canvas.height; row++){
      const y = row/ratio-half
      const fadeY = smooth((half-Math.abs(y))/20)*opacity
      const sy = y/ry
      for(let col=0; col<canvas.width; col++,i+=4){
        const x = col/ratio-margin
        const dx = x-cx
        if(Math.abs(dx)>rx+neck+22){ pixels[i+3]=0; continue }
        const sx = dx/rx
        const drop = (Math.sqrt(sx*sx+sy*sy)-1)*r
        const edge = Math.min(x,gap-x)
        const d = join(edge,drop,neck)
        const alpha = fadeY*smooth((margin+edge)/15)*smooth((rx+neck+22-Math.abs(dx))/18)
        const light = x<gap/2 ? 18 : -22
        // Preserve the original light and dark inset bevels up to the moving lip.
        const wall = 218 + light*smooth(1+d/14)
        const pearl = 246 - 11*(sx+sy) - 9*(sx*sx+sy*sy)
        const blend = smooth(.5+(edge-drop)/(neck*1.65))
        const inside = wall+(pearl-wall)*blend
        const shadow = clamp(1-d/11)
        const outside = 220-shadow*shadow*(6+10*clamp(.5+y/30))
        const fill = smooth(.5-d*ratio*.62)
        pixels[i]=pixels[i+1]=pixels[i+2]=outside+(inside-outside)*fill
        pixels[i+3]=255*alpha*(fill+(1-fill)*shadow)
      }
    }
    ctx.putImageData(frame,0,0)
  }

  // Time, centre along the travel axis, radius, stretch, visibility.
  // The small recoil before release keeps the neck attached until the last letters arrive.
  const path = [
    [0,-15,6,1,0], [240,-11,7,1,.35], [610,-3,13,1,1],
    [980,7,18,1,1], [1160,16,17,1.14,1], [1270,12,18,1,1],
    [1480,Math.min(30,gap*.41),16,1.19,1],
    [1620,gap*.5,16,.96,1], [1760,gap-Math.min(30,gap*.41),16,1.16,1],
    [1940,gap-5,18,.84,1], [2090,gap+6,15,1.06,1],
    [2250,gap+16,10,1,0]
  ]
  const start = performance.now()
  let index = 1
  function tick(now) {
    if (!root.isConnected) return
    const elapsed = now-start
    while(index<path.length && elapsed>=path[index][0]) index++
    if (index===path.length) return canvas.remove()
    const a=path[index-1], b=path[index]
    const t=clamp((elapsed-a[0])/(b[0]-a[0]))
    const progress = index>=6 && index<=9 ? t : smooth(t)
    const at = k => a[k]+(b[k]-a[k])*progress
    paint(at(1),at(2),at(3),at(4))
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  return start
}

export function scan(input, output) {
  const skip = {finish: async show => show(),stop(){}}
  if (reduce.matches || !input.animate) return skip
  const space = input.closest('.workspace')
  const root = layer(space,'motion')
  const source = layer(root,'window',bounds(root,input))
  const line = layer(source,'beam')
  let stopped = false
  // Flip the trailing glow while the light is just outside the bottom edge.
  const top = -line.offsetHeight/2 - 7
  const bottom = source.clientHeight + top + 14
  const beamAt = (y,dir) => 'translateY('+px(y)+') scaleY('+dir+')'
  const sweep = 'cubic-bezier(.27,.09,.73,.91)'
  const active = line.animate([
    {transform:beamAt(top,1),opacity:0,offset:0},
    {transform:beamAt(top+12,1),opacity:1,offset:.038,easing:sweep},
    {transform:beamAt(bottom-12,1),opacity:1,offset:.462},
    {transform:beamAt(bottom,1),opacity:0,offset:.499},
    {transform:beamAt(bottom,-1),opacity:0,offset:.501},
    {transform:beamAt(bottom-12,-1),opacity:1,offset:.538,easing:sweep},
    {transform:beamAt(top+12,-1),opacity:1,offset:.962},
    {transform:beamAt(top,-1),opacity:0,offset:1}
  ],{duration:2520})
  const first = active.finished.catch(()=>{})
  let slide
  function stop() {
    stopped = true
    active.cancel()
    slide?.cancel()
    root.getAnimations({subtree:true}).forEach(a=>a.cancel())
    root.remove()
    space.classList.remove('sending','receiving')
    window.removeEventListener('resize',stop)
    reduce.removeEventListener('change',stop)
  }
  window.addEventListener('resize',stop)
  reduce.addEventListener('change',stop)

  async function finish(show) {
    await first
    if (stopped) return show()
    active.cancel()
    line.remove()
    let shown = false
    try {
      const mirror = layer(source,'mirror',{width:px(input.clientWidth),
        padding:getComputedStyle(input).padding,top:px(-input.scrollTop)})
      mirror.textContent = input.value
      const outgoing = glyphs(mirror,source)
      mirror.remove()
      const mobile = matchMedia('(max-width:780px)').matches
      const from = {x:source.clientWidth,y:source.clientHeight*.5}
      const startX = source.offsetLeft+from.x, startY = source.offsetTop+from.y
      const end = bounds(root,output)
      const gap = parseFloat(end.left)-startX
      const started = membrane(root,startX,startY,gap)
      space.classList.add('sending')
      await flow(outgoing,from,false)
      if (stopped) return
      source.replaceChildren()
      space.classList.add('receiving')
      show()
      shown = true
      const dest = layer(root,'window',bounds(root,output))
      const to = {x:8,y:dest.clientHeight*.5}
      if (mobile) {
        slide = space.animate([{transform:'translateX(0)'},{transform:'translateX(-50%)'}],{
          delay:Math.max(0,1410-(performance.now()-started)),
          duration:520,fill:'both',easing:'cubic-bezier(.36,.02,.28,1)'
        })
      }
      // Use the same clock for the membrane and the first characters emerging.
      const wait = Math.max(0,1930-(performance.now()-started))
      await root.animate([{opacity:1},{opacity:1}],{duration:wait}).finished
      if (stopped) return
      const incoming = glyphs(output.querySelector('article'),dest)
      space.classList.remove('sending')
      await flow(incoming,to,true)
    } catch (e) {
      if (!stopped) console.warn('Анимация пропущена',e)
    } finally {
      if (!shown) show()
      stop()
    }
  }
  return {finish,stop}
}



