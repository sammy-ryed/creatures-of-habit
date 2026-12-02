import { build } from 'esbuild'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Produces a distributable that can open directly from a USB drive in a
// modern browser. The engine, UI, and participant files are the normal sources.
const root = fileURLToPath(new URL('../', import.meta.url))
const uiDir = path.join(root, 'ui')
const mime = {
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.gif': 'image/gif',
}
async function sourceText(file) {
  return (await readFile(file, 'utf8')).replace(/\r\n/g, '\n')
}
async function dataUrl(file) {
  const ext = path.extname(file).toLowerCase()
  const type = mime[ext]
  if (!type) throw new Error('Unsupported asset format: ' + file)
  const bytes = ext === '.svg' ? Buffer.from(await sourceText(file)) : await readFile(file)
  return 'data:' + type + ';base64,' + bytes.toString('base64')
}
async function embeddedAssets() {
  const assets = {}
  for (const dir of ['assets/skins', 'ui/icons']) {
    for (const name of (await readdir(path.join(root, dir))).sort()) {
      if (!mime[path.extname(name)]) continue
      const key = dir + '/' + name
      assets[key] = await dataUrl(path.join(root, key))
    }
  }
  return assets
}

// Replace asynchronously by source offsets so equal-looking URLs from
// different directories cannot affect one another.
async function replaceAsync(source, pattern, render) {
  const matches = [...source.matchAll(pattern)]
  const replacements = await Promise.all(matches.map(render))
  let result = ''
  let end = 0
  for (let i = 0; i < matches.length; i++) {
    result += source.slice(end, matches[i].index) + replacements[i]
    end = matches[i].index + matches[i][0].length
  }
  return result + source.slice(end)
}
const relative = input => input.startsWith('./') || input.startsWith('../')
const resolveFromUi = input => path.resolve(uiDir, input)
const escapeScript = text => text.replace(/<\/script/gi, '<\\/script')
const [html, css, assets] = await Promise.all([
  sourceText(path.join(uiDir, 'index.html')),
  sourceText(path.join(uiDir, 'studio.css')),
  embeddedAssets(),
])

const bundle = await build({
  entryPoints: [path.join(uiDir, 'studio.js')],
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022',
  minify: true, write: false, legalComments: 'inline', charset: 'utf8',
  plugins: [{
    name: 'self-contained-assets',
    setup(context) {
      context.onLoad({ filter: /[\\/]assets[\\/]url\.js$/ }, () => ({
        contents: 'const assets = ' + JSON.stringify(assets) +
          '; export function assetURL(path) { return assets[path] }',
        loader: 'js',
      }))
    },
  }],
})
const styles = await replaceAsync(css, /url\(\s*["']?([^"')]+)["']?\s*\)/gi,
  async ([original, src]) => relative(src) ? 'url("' + await dataUrl(resolveFromUi(src)) + '")' : original)
const page = await replaceAsync(html, /\b(src|href)=(["'])([^"']+)\2/gi,
  async ([original, attr, quote, src]) => relative(src) && mime[path.extname(src)]
    ? attr + '=' + quote + await dataUrl(resolveFromUi(src)) + quote : original)
const stylesheet = '<link rel="stylesheet" href="./studio.css">'
const entry = '<script type="module" src="./studio.js"></script>'
if (!page.includes(stylesheet) || !page.includes(entry)) throw new Error('The studio entry tags have changed. Update pack-studio.mjs.')
const licenseFiles = [
  'LICENSE', 'ASSETS.md',
  'ui/icons/LICENSE', 'ui/fonts/Bricolage-LICENSE.txt', 'ui/fonts/DM-Sans-LICENSE.txt',
  'assets/skins/kenney-license.txt', 'assets/fonts/OFL.txt',
]
const licenses = await Promise.all(licenseFiles.map(async file => file + '\n\n' + await sourceText(path.join(root, file))))
const output = page
  .replace(stylesheet, () => '<style>\n' + styles + '\n</style>')
  .replace(entry, () => '<script type="module">\n' + escapeScript(bundle.outputFiles[0].text) + '\n</script>')
  .replace('</body>', () => '<script id="asset-licenses" type="text/plain">\n' + escapeScript(licenses.join('\n\n')) + '\n</script>\n</body>')
await writeFile(path.join(root, 'workshop.html'), output, 'utf8')
console.log('Packed workshop.html (' + (Buffer.byteLength(output) / 1024).toFixed(0) + ' KiB).')
