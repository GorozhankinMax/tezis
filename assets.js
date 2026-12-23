// Shared by the local HTTP server and the Vercel static build.
export const files = {
  '/':'public/index.html', '/style.css':'public/style.css', '/app.js':'public/app.js', '/motion.js':'public/motion.js',
  '/sample.js':'public/sample.js', '/paper.svg':'public/paper.svg',
  '/documents.js':'public/documents.js', '/report.js':'public/report.js',
  '/pdf.mjs':'node_modules/pdfjs-dist/build/pdf.min.mjs',
  '/pdf.worker.mjs':'node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
  '/mammoth.js':'node_modules/mammoth/mammoth.browser.min.js',
  '/jspdf.js':'node_modules/jspdf/dist/jspdf.umd.min.js',
  '/NotoSans-Regular.ttf':'public/NotoSans-Regular.ttf',
  '/NotoSans-LICENSE.txt':'public/NotoSans-LICENSE.txt'
}
for (const lang of ['latin','cyrillic']) {
  files['/'+lang+'.woff2'] = 'node_modules/@fontsource-variable/montserrat/files/montserrat-'+lang+'-wght-normal.woff2'
}
