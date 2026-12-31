// The AI of whoever is visiting. This page calls its provider directly: the key goes there and nowhere else.
// Nobody can read it back from the page. If it is remembered, it is written down encrypted, with a lock that the browser keeps and never hands out.
import { t } from './text.js'

/** Something that the person can solve. The text is ours, so it never repeats the key. */
export class Trouble extends Error {}
const say = (k, p, more = '') => new Trouble(t(k).replace('{p}', p.name.replace(/ \(.*|,.*/, '')) + more)
const nap = (ms, stop) => new Promise((ok, no) => { const h = setTimeout(ok, ms); stop?.addEventListener('abort', () => { clearTimeout(h); no(new Error('stopped')) }, { once: true }) })
const TALKS = (id) => !/embed|whisper|tts|dall-e|moderation|image|audio|realtime|transcri|sora|veo|imagen|lyria|babbage|davinci|guard|rerank|search|robotics|computer-use|instruct$/i.test(id)

export class Mind {
  #key = ''
  constructor(providers) { this.providers = providers; this.clear() }
  clear() { this.#key = ''; this.provider = null; this.model = ''; this.tail = ''; this.kept = false; this.models = []; this.on = false; this.used = null }
  get home() { return this.providers.find((p) => p.id === this.provider) }
  /** How it is called on screen. */
  get name() { return this.models.find((m) => m.id === this.model)?.name || this.model }

  /** Checks the key with the provider by asking which models it can use. That question is free. */
  async connect({ provider, key, keep }) {
    const p = this.providers.find((x) => x.id === provider); if (p.key && !key) throw new Trouble(t('needKey'))
    const models = await this.#list(p, key); if (!models.length) throw say('noModels', p)
    this.clear(); Object.assign(this, { provider, models, tail: key ? key.slice(-4) : '', kept: !!keep && !!key, on: true, model: (models.find((m) => p.models.includes(m.id)) || models[0]).id }); this.#key = key || ''; await this.#save()
  }
  async pick(model) { this.model = model; await this.#save() }
  async forget() { this.clear(); await vault((s) => s.clear()).catch(() => {}) }
  async recall() {
    try {
      const [lock, ai] = await Promise.all([vault((s) => s.get('lock')), vault((s) => s.get('ai'))]); if (!lock || !ai || !this.providers.some((p) => p.id === ai.provider)) return
      this.#key = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ai.iv }, lock, ai.data)); Object.assign(this, { provider: ai.provider, model: ai.model, models: ai.models, tail: ai.tail, kept: true, on: true })
    } catch { await this.forget() }
  }
  async #save() {
    if (!this.kept) return vault((s) => s.clear()).catch(() => {})
    const lock = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']), iv = crypto.getRandomValues(new Uint8Array(12)), data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, lock, new TextEncoder().encode(this.#key))
    const { provider, model, models, tail } = this; await vault((s) => { s.put(lock, 'lock'); return s.put({ provider, model, models, tail, iv, data }, 'ai') })
  }

  async #list(p, key) {
    if (p.id === 'anthropic') { const c = await this.#claude(key), out = []; try { for await (const m of c.models.list({ limit: 100 })) out.push({ id: m.id, name: m.display_name }) } catch (e) { throw await this.#wrong(e, p) } return out.sort((a, b) => (p.models.indexOf(a.id) + 1 || 99) - (p.models.indexOf(b.id) + 1 || 99)) }
    if (p.id === 'openrouter') await this.#http(p, key, '/key')   // its list is public, so the key is checked apart
    const l = (await this.#http(p, key, '/models')).data || []
    return l.filter((m) => TALKS(m.id) && (!m.supported_parameters || m.supported_parameters.includes('tools'))).sort((a, b) => (b.created || 0) - (a.created || 0) || b.id.localeCompare(a.id, 'en', { numeric: true })).map((m) => ({ id: m.id.replace(/^models\//, ''), name: m.name || m.id.replace(/^models\//, '') }))
  }

  /** One turn: everything the store has shown it, and one decision back. A string means that it talked instead of acting. */
  async decide(ask, stop) { return this.provider === 'anthropic' ? this.#askClaude(ask, stop) : this.#askOther(ask, stop) }

  async #claude(key) { const { default: Anthropic } = await import('@anthropic-ai/sdk'); return new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 4, timeout: 120000 }) }
  async #askClaude({ system, now, tools }, signal) {
    const c = await this.#claude(this.#key); let r
    const ask = (effort) => c.messages.create({ model: this.model, max_tokens: 16000, ...(effort && { output_config: { effort } }), system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }], tools: tools.map((x) => ({ name: x.name, description: x.description, input_schema: x.schema })), tool_choice: { type: 'auto', disable_parallel_tool_use: true }, messages: [{ role: 'user', content: now }] }, { signal })
    try { r = await ask(this.plain ? null : 'medium').catch((e) => { if (e.status !== 400 || !/effort/.test(e.message)) throw e; this.plain = true; return ask(null) }) } catch (e) { throw await this.#wrong(e, this.home) }   // older models do not have that setting
    const u = r.usage; this.#count(u.input_tokens + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0), u.output_tokens)
    if (r.stop_reason === 'refusal') return { tool: 'wait', seconds: 20, why: '(the model declined to answer this turn)' }   // an exam grades the model that was chosen, so nobody else answers for it
    const call = r.content.find((b) => b.type === 'tool_use'); return r.stop_reason === 'tool_use' && call ? { ...call.input, tool: call.name } : r.content.find((b) => b.type === 'text')?.text || ''
  }
  async #askOther({ system, now, tools }, signal) {
    const r = await this.#http(this.home, this.#key, '/chat/completions', { model: this.model, messages: [{ role: 'system', content: system }, { role: 'user', content: now }], tools: tools.map((x) => ({ type: 'function', function: { name: x.name, description: x.description, parameters: x.schema } })) }, signal)
    if (r.usage) this.#count(r.usage.prompt_tokens || 0, r.usage.completion_tokens || 0)
    const m = r.choices?.[0]?.message, call = m?.tool_calls?.[0]?.function; if (!call) return m?.content || ''
    try { return { ...JSON.parse(call.arguments || '{}'), tool: call.name } } catch { return '(the model sent a tool call that could not be read)' }
  }
  #count(a, b) { this.used ??= { calls: 0, tokens_in: 0, tokens_out: 0 }; this.used.calls++; this.used.tokens_in += a; this.used.tokens_out += b }

  async #http(p, key, path, body, stop) {
    for (let n = 0; ; n++) {
      let r; try { r = await fetch(p.url + path, { method: body ? 'POST' : 'GET', headers: { ...(key && { Authorization: 'Bearer ' + key }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body), signal: AbortSignal.any([AbortSignal.timeout(120000), ...(stop ? [stop] : [])]) }) } catch (e) { if (stop?.aborted) throw e; throw say(p.id === 'ollama' ? 'noOllama' : 'noReach', p) }
      if (r.ok) return r.json()
      const j = await r.json().catch(() => ({})), e = (Array.isArray(j) ? j[0] : j)?.error || {}, dry = r.status === 402 || /insufficient_quota|billing/.test(e.code || e.type || '')
      const day = r.status === 429 && /PerDay/.test(JSON.stringify(j)), said = /retry in ([\d.]+)(m?s)\b/i.exec(e.message || ''), soon = said ? said[1] / (said[2] === 'ms' ? 1000 : 1) + .5 : 0   // Google gives the wait in the text
      if ((r.status === 429 || r.status >= 500) && !dry && !day && n < 6) { await nap(Math.min(65, +r.headers.get('retry-after') || soon || 1.5 * 2 ** n) * 1000, stop); continue }
      if (day) throw say('usedUp', p)
      throw await this.#wrong({ status: dry ? 402 : r.status, message: String(e.message || '') }, p, key)
    }
  }
  async #wrong(e, p, key = this.#key) {
    const s = e.status, m = String(e.message || ''); if (e instanceof Trouble || /abort|stopped/i.test(e.name + m) && !s) return e
    if (s === 401 || (s === 400 && /api.?key/i.test(m))) return say('badKey', p); if (s === 429) return say('tooMany', p); if (s === 402 || /credit balance|quota/i.test(m)) return say('noCredit', p); if (s === 403) return say('notAllowed', p); if (s === 404) return say('noModel', p, ` (${this.model})`); if (!s) return say('noReach', p)
    return say('failedWith', p, ` ${s}. ${key ? m.replaceAll(key, '•••') : m}`.slice(0, 260))
  }
}

/** A small box in this browser. The lock is a key that can be used but not read, not even by this page. */
const vault = (job) => new Promise((ok, no) => { const o = indexedDB.open('hyperreal-mart', 1); o.onupgradeneeded = () => o.result.createObjectStore('box'); o.onerror = () => no(o.error); o.onsuccess = () => { const db = o.result, tx = db.transaction('box', 'readwrite'), r = job(tx.objectStore('box')); tx.oncomplete = () => { db.close(); ok(r?.result) }; tx.onerror = tx.onabort = () => { db.close(); no(tx.error) } } })
