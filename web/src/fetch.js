// Models travel packed (gzip) in the built page and plain while developing. Nothing is lost: the bytes that come out are the same.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const loader = new GLTFLoader()

export async function bytes(url) {
  const r = await fetch(import.meta.env.PROD ? url + '.pack' : url); if (!r.ok) throw new Error(`${url}: ${r.status}`)
  return import.meta.env.PROD ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : r.arrayBuffer()
}
export const model = async (url) => loader.parseAsync(await bytes(url), '')
