import {reportSections} from './report.js'

function loadScript(path, name) {
  if (globalThis[name]) return Promise.resolve(globalThis[name])
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = path
    script.onload = () => resolve(globalThis[name])
    script.onerror = () => { script.remove(); reject(new Error('Библиотека недоступна')) }
    document.head.append(script)
  })
}

export async function readDocument(buffer, extension) {
  if (extension === 'docx') {
    const mammoth = await loadScript('/mammoth.js','mammoth')
    return (await mammoth.extractRawText({arrayBuffer:buffer})).value
  }
  const pdf = await import('/pdf.mjs')
  pdf.GlobalWorkerOptions.workerSrc = '/pdf.worker.mjs'
  const task = pdf.getDocument({data:buffer, disableFontFace:true, isEvalSupported:false})
  try {
    const document = await task.promise
    const pages = []
    let length = 0
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number)
      const {items} = await page.getTextContent()
      const text = items.map(item => (item.str ?? '') + (item.hasEOL ? '\n' : ' ')).join('').trim()
      page.cleanup()
      if (!text) continue
      pages.push(text)
      length += text.length
      if (length > 20000) break
    }
    return pages.join('\n\n')
  } finally {
    await task.destroy()
  }
}

let pdfAssets
export async function downloadPdf(data) {
  const {demo} = data
  pdfAssets ??= Promise.all([
    loadScript('/jspdf.js','jspdf'),
    fetch('/NotoSans-Regular.ttf').then(response => {
      if (!response.ok) throw new Error('Шрифт недоступен')
      return response.arrayBuffer()
    })
  ]).catch(error => { pdfAssets = null; throw error })
  const [{jsPDF}, font] = await pdfAssets
  const pdf = new jsPDF({unit:'mm',format:'a4',putOnlyUsedFonts:true,compress:true})
  pdf.setProperties({title:'ТЕЗИС — Итоги встречи'})
  let binary = ''
  const bytes = new Uint8Array(font)
  for (let i=0; i<bytes.length; i+=8192) {
    binary += String.fromCharCode(...bytes.subarray(i,i+8192))
  }
  pdf.addFileToVFS('NotoSans-Regular.ttf',btoa(binary))
  pdf.addFont('NotoSans-Regular.ttf','NotoSans','normal')
  pdf.setFont('NotoSans','normal')
  const margin = 19, width = 172, bottom = 267
  let y

  function write(text,x,baseline,size,color,options) {
    pdf.setFontSize(size)
    pdf.setTextColor(color)
    pdf.text(text,x,baseline,options)
  }

  function drawPage(first) {
    pdf.setFillColor('#efefef')
    pdf.rect(0,0,210,297,'F')
    write('ТЕЗИС',margin,23,11,'#505050',{charSpace:0.6})
    if (first) {
      write('Итоги встречи',margin,42,26,'#252525')
      if (demo) write('Демонстрационный пример',margin,51,9,'#565656')
    }
    y = first ? (demo ? 61 : 55) : 33
  }

  function startPage() {
    pdf.addPage()
    drawPage(false)
  }

  function heading(text) {
    write(text,margin,y+5,13,'#303030')
    y += 11
  }

  function card(rows,section) {
    let remaining = rows
    const heightOf = row => row.size <= 9 ? 4.5 : 6
    const fullHeight = rows.reduce((height,row) => height+heightOf(row),13)
    if (fullHeight <= bottom-44 && y+fullHeight > bottom) {
      startPage()
      heading(section)
    }
    while (remaining.length) {
      if (bottom-y < 25) {
        startPage()
        heading(section)
      }
      let height = 13
      let count = 0
      while (count < remaining.length && y+height+heightOf(remaining[count]) <= bottom) {
        height += heightOf(remaining[count++])
      }
      pdf.setFillColor('#dddddd')
      pdf.roundedRect(margin+0.5,y+0.8,width,height,4,4,'F')
      pdf.setFillColor('#fafafa')
      pdf.roundedRect(margin,y,width,height,4,4,'F')
      let baseline = y+9
      for (const row of remaining.slice(0,count)) {
        write(row.text,margin+7,baseline,row.size,row.color)
        baseline += heightOf(row)
      }
      y += height+5
      remaining = remaining.slice(count)
    }
  }

  function lines(text,size,color) {
    pdf.setFontSize(size)
    return pdf.splitTextToSize(text,width-14).map(text => ({text,size,color}))
  }

  drawPage(true)
  for (const [sectionIndex,{title,rows,empty}] of reportSections(data).entries()) {
    if (bottom-y < 36) startPage()
    heading(title)
    if (!rows.length) card(lines(empty,11,'#505050'),title)
    for (const [index,row] of rows.entries()) {
      const text = sectionIndex === 1 ? (index+1)+'. '+row.text : row.text
      card([
        ...lines(text,11,'#282828'),
        ...(row.details ?? []).flatMap(detail => lines(detail,9,'#505050'))
      ],title)
    }
    y += 5
  }

  const pages = pdf.getNumberOfPages()
  for (let page=1; page<=pages; page++) {
    pdf.setPage(page)
    pdf.setDrawColor('#bababa')
    pdf.setLineWidth(0.2)
    pdf.line(margin,276,191,276)
    write(page+' / '+pages,191,283,9,'#565656',{align:'right'})
  }
  pdf.save('Тезис — итоги встречи.pdf')
}
