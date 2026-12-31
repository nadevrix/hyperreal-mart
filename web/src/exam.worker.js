// The store itself, running in the browser of whoever is visiting. It is the same Python as the command line, loaded with Pyodide:
// nothing to install, and no server of ours in between.
import { loadPyodide } from 'pyodide'

const files = import.meta.glob('../../src/hyperreal_mart/**/*.py', { query: '?raw', import: 'default', eager: true })
let day = null

const ready = (async () => {
  const py = await loadPyodide({ indexURL: new URL('/py/', self.location.origin).href })
  for (const [path, text] of Object.entries(files)) { const to = '/app/' + path.split('/src/')[1]; py.FS.mkdirTree(to.slice(0, to.lastIndexOf('/'))); py.FS.writeFile(to, text) }
  py.runPython('import sys; sys.path.insert(0, "/app"); from hyperreal_mart.browser import Day')
  return py
})()

const DO = {
  ready: () => null,
  open: (py, m) => { day = py.globals.get('Day')(m.level, m.seed, m.who); return { tools: JSON.parse(day.tools()), news: JSON.parse(day.news()) } },
  ask: () => JSON.parse(day.ask()),
  act: (_, m) => JSON.parse(day.act(JSON.stringify(m.action))),
  play: (_, m) => JSON.parse(day.play(m.agent)),
}
self.onmessage = async ({ data }) => { try { const py = await ready; self.postMessage({ id: data.id, ok: DO[data.do](py, data) }) } catch (e) { self.postMessage({ id: data.id, no: String(e.message || e).slice(-600) }) } }
