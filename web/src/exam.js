// A day that is being worked right now, by the AI of whoever is visiting or by one of the test scripts.
let next = null

class Store {
  constructor() { this.w = new Worker(new URL('./exam.worker.js', import.meta.url), { type: 'module' }); this.jobs = new Map(); this.n = 0; const fail = (e) => { for (const j of this.jobs.values()) j.no(new Error(e.message || 'the store could not open')); this.jobs.clear() }
    this.w.onerror = fail; this.w.onmessage = ({ data }) => { const j = this.jobs.get(data.id); this.jobs.delete(data.id); if (j) 'no' in data ? j.no(new Error(data.no)) : j.ok(data.ok) } }
  call(what, more) { return new Promise((ok, no) => { this.jobs.set(++this.n, { ok, no }); this.w.postMessage({ id: this.n, do: what, ...more }) }) }
}

/** Starts loading before it is needed, so that the store opens at once. */
export function prepare() { if (!next) { next = new Store(); next.call('ready').catch(() => (next = null)) } return next }

/** order: level, seed and either `mind` (a real AI) or `script` (a test agent). tell(news) gets what happened after each decision. */
export async function work(order, tell, trouble) {
  const store = prepare(), quit = new AbortController(); next = null; order.stop = () => { quit.abort(); store.w.terminate() }
  const { tools, news } = await store.call('open', { level: order.level, seed: order.seed, who: order.mind ? order.mind.model : order.script }); await tell(news)
  let done = news.done
  while (!done && !quit.signal.aborted) {
    let n
    if (order.script) n = await store.call('play', { agent: order.script })
    else {
      const ask = await store.call('ask'); let action
      while (action === undefined) { try { action = await order.mind.decide({ ...ask, tools }, quit.signal) } catch (e) { if (quit.signal.aborted) return; await trouble(e) } }   // the day waits, and goes on from the same moment
      n = await store.call('act', { action })
    }
    if (quit.signal.aborted) return
    done = n.done; await tell(n)
  }
  store.w.terminate()
}
