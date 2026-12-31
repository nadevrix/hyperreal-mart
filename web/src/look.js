// The last step of every frame. A security camera, like the ones the AI depends on, or a clean film. The spectator chooses;
// when the AI itself looks through a camera, the picture is always the camera's, with its full bend.
import * as T from 'three'

const pass = (frag, uniforms) => new T.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `precision highp float; varying vec2 vU; ${frag}` })
export const BEND = .13   // how much the wide lens of the camera bends the picture

export class Look {
  constructor(gl) {
    this.gl = gl; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene = new T.Scene(); this.scene.add(this.quad)
    const rt = (o = {}) => new T.WebGLRenderTarget(4, 4, { depthBuffer: false, generateMipmaps: false, ...o }); this.full = rt({ depthBuffer: true, samples: 4 }); this.a = rt(); this.b = rt(); this.c = rt(); this.d = rt(); this.on = 0
    this.bright = pass('uniform sampler2D uPic; uniform vec2 uPx; void main(){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ vec2 o=(vec2(float(i&1),float(i>>1))-.5)*uPx*2.; vec3 c=texture2D(uPic,vU+o).rgb; float l=max(c.r,max(c.g,c.b)); s+=c*smoothstep(.80,1.,l); } gl_FragColor=vec4(s*.25,1.); }', { uPic: { value: null }, uPx: { value: new T.Vector2() } })
    this.blur = pass('uniform sampler2D uPic; uniform vec2 uWay; void main(){ vec3 s=texture2D(uPic,vU).rgb*.227; s+=(texture2D(uPic,vU+uWay*1.385).rgb+texture2D(uPic,vU-uWay*1.385).rgb)*.316; s+=(texture2D(uPic,vU+uWay*3.231).rgb+texture2D(uPic,vU-uWay*3.231).rgb)*.070; gl_FragColor=vec4(s,1.); }', { uPic: { value: null }, uWay: { value: new T.Vector2() } })
    this.last = pass(`uniform sampler2D uPic,uGlow,uWide; uniform vec2 uSize; uniform float uCctv,uTick,uFree;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 q=vU-.5; vec3 c;
        if(uCctv<.5){ vec2 e=q*dot(q,q)*.0038; c=vec3(texture2D(uPic,vU+e).r,texture2D(uPic,vU).g,texture2D(uPic,vU-e).b);   // a lens is never perfect at its edges
          vec3 g=texture2D(uGlow,vU).rgb*.24+texture2D(uWide,vU).rgb*.20; c=1.-(1.-c)*(1.-g*vec3(1.,.95,.86)); }
        else { float k=mix(${BEND.toFixed(3)},.05,uFree),r=dot(q,q); vec2 u=q*(1.+k*r*4.)/(1.+k*(1.+uFree))+.5; float w=mix(960.,1280.,uFree); vec2 n=vec2(w,w*uSize.y/uSize.x),px=1./n; vec2 v=(floor(u*n)+.5)/n; vec2 z=mix(u,v,.75);  // an ordinary camera: fewer dots, a hard edge added by its own electronics
          c=texture2D(uPic,z).rgb; vec3 near=(texture2D(uPic,z+vec2(px.x,0.)).rgb+texture2D(uPic,z-vec2(px.x,0.)).rgb+texture2D(uPic,z+vec2(0.,px.y)).rgb+texture2D(uPic,z-vec2(0.,px.y)).rgb)*.25; c+=(c-near)*.75;
          vec2 b=floor(u*n/8.); c+=(hash(b+uTick)-.5)*.018+(hash(floor(u*n)+uTick)-.5)*.045; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,.66)*vec3(.95,1.02,1.); c=pow(max(c,0.),vec3(.90))*1.04; c*=1.-mix(.55,.38,uFree)*smoothstep(.16,.46,r); if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) c=vec3(0.); }
        gl_FragColor=vec4(c,1.); }`, { uPic: { value: null }, uGlow: { value: null }, uWide: { value: null }, uSize: { value: new T.Vector2() }, uCctv: { value: 0 }, uTick: { value: 0 }, uFree: { value: 0 } })
  }
  size(w, h) { this.full.setSize(w, h); const q = [w >> 2, h >> 2], e = [w >> 4, h >> 4]; this.a.setSize(...q); this.b.setSize(...q); this.c.setSize(...e); this.d.setSize(...e); this.bright.uniforms.uPx.value.set(1 / w, 1 / h); this.last.uniforms.uSize.value.set(w, h); this.q = q; this.e = e }
  run(mat, to) { this.quad.material = mat; this.gl.setRenderTarget(to); this.gl.render(this.scene, this.cam) }
  smooth(from, by, w, h) { const u = this.blur.uniforms; u.uPic.value = from.texture; u.uWay.value.set(1 / w, 0); this.run(this.blur, by); u.uPic.value = by.texture; u.uWay.value.set(0, 1 / h); this.run(this.blur, from) }
  draw(scene, camera, cctv, time, free = false) {
    const { gl } = this; gl.setRenderTarget(this.full); gl.render(scene, camera); this.calls = gl.info.render.calls; const L = this.last.uniforms; L.uPic.value = this.full.texture; L.uCctv.value = cctv ? 1 : 0; L.uFree.value = free ? 1 : 0; L.uTick.value = Math.floor(time * 12) % 97
    if (!cctv) { this.bright.uniforms.uPic.value = this.full.texture; this.run(this.bright, this.a); this.smooth(this.a, this.b, ...this.q); this.blur.uniforms.uPic.value = this.a.texture; this.blur.uniforms.uWay.value.set(1 / this.e[0], 0); this.run(this.blur, this.c); this.smooth(this.c, this.d, ...this.e); this.smooth(this.c, this.d, ...this.e); L.uGlow.value = this.a.texture; L.uWide.value = this.c.texture }
    this.run(this.last, null)
  }
}
/** Where a point of the picture ends up after the lens bends it. */
export function bent(x, y) { let u = x - .5, v = y - .5; const X = u, Y = v; for (let i = 0; i < 6; i++) { const k = (1 + BEND) / (1 + BEND * (u * u + v * v) * 4); u = X * k; v = Y * k } return [u + .5, v + .5] }
