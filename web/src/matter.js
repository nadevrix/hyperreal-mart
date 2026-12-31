// What everything is made of. Every surface wears a photograph; the light of the building was painted once, offline,
// in three separate parts (lamps, sky, emergency lights), so a blackout or a storm is only a matter of mixing them again.
import * as T from 'three'

export const LAYERS = ['floor', 'concrete', 'asphalt', 'ceiling', 'plaster', 'green', 'wood', 'tiles', 'brick', 'rack', 'peg', 'rail', 'steel', 'alu', 'dark', 'white', 'plastic', 'marble', 'rubber', 'cream', 'red', 'line', 'card', 'lamp', 'black']
// repeats per metre, how much it shines (0-1), how blurred its reflections are, how much relief the photo gives
const SURFACE = { floor: [.55, .55, .035, .10], concrete: [.42, .10, .30, .8], asphalt: [.4, .04, .5, 1.4], ceiling: [.21, .02, .6, .12], plaster: [.45, .05, .5, .22], green: [.5, .26, .16, .06], wood: [.55, .26, .16, .5], tiles: [1.15, .6, .06, .8], brick: [.62, .05, .5, 1.6],
  rack: [.8, .32, .14, .3], peg: [1.6, .25, .2, .3], rail: [1.1, .4, .12, .06], steel: [1.3, .9, .10, .25], alu: [1.1, .7, .14, .25], dark: [1.2, .30, .16, .3], white: [.8, .4, .12, .06], plastic: [1.4, .32, .16, .08], marble: [.8, .6, .05, .1], rubber: [1.5, .08, .4, .8],
  cream: [1.2, .3, .15, .2], red: [1.2, .45, .10, .2], line: [.7, .04, .5, .6], card: [1.6, .05, .5, .6], lamp: [1, 0, .5, 0], black: [.8, .5, .06, .1] }
export const layer = (n) => LAYERS.indexOf(n)

export const light = {
  uPhotos: { value: null }, uProbe: { value: null }, uSurface: { value: LAYERS.map((n) => new T.Vector4(...SURFACE[n])) },
  uLamp: { value: new T.Vector3(1, .955, .87) }, uSky: { value: new T.Vector3(.86, .95, 1.1) }, uEmer: { value: new T.Vector3(0, 0, 0) }, uAmb: { value: new T.Vector3(0, 0, 0) },
  uFire: { value: [0, 1, 2].map(() => new T.Vector4(0, 1, 0, 0)) }, uSmoke: { value: new T.Vector4(0, 3.9, 0, 0) },
  uView: { value: new T.Vector2(1, 1) }, uTone: { value: new T.Vector4(1, .95, .86, .10) }, uExposure: { value: 1 }, uTime: { value: 0 }, uFlash: { value: 0 }, uRuin: { value: 0 }, uGrey: { value: 0 },
}

export const LIGHTING = `
  precision highp float; precision highp sampler2DArray;
  uniform vec3 uLamp,uSky,uEmer,uAmb; uniform vec4 uFire[3],uSmoke; uniform sampler2D uProbe; uniform float uTime,uFlash,uRuin,uGrey;
  bool gone(vec3 p,float y){ return uRuin>.5&&p.y>y&&p.x>1.&&p.x<37.&&p.z>1.&&p.z<27.; }
  vec3 bulbs(vec3 l){ return l.r*uLamp+l.g*(uSky+vec3(.9,.95,1.1)*uFlash)+l.b*uEmer+uAmb; }
  vec3 probe(vec2 xz){ vec3 l=texture2D(uProbe,vec2((xz.x+4.)/46.,(xz.y+6.)/52.)).rgb; return l*l*4.; }
  vec3 flames(vec3 p,vec3 n){ vec3 s=vec3(0.); for(int i=0;i<3;i++){ vec3 d=uFire[i].xyz-p; float q=dot(d,d); s+=uFire[i].w*vec3(1.,.44,.13)*(.4+.6*max(dot(n,d/sqrt(q+.001)),0.))/(1.+q*.45); } return s; }`

const FILM = `
  uniform vec2 uView; uniform vec4 uTone; uniform float uExposure;
  vec3 haze(vec3 c,vec3 at){ float d=distance(at,cameraPosition),y=max(at.y,cameraPosition.y); float k=(1.-exp(-d*uSmoke.x))*smoothstep(uSmoke.y-1.1,uSmoke.y+.5,mix(at.y,y,.35)); return mix(c,vec3(.055,.05,.047)*(1.+6.*uFire[0].w*.02),clamp(k,0.,.96)); }
  // The look of the film: a soft shoulder, colours that lean to one tone, dark corners and a grain that does not move.
  vec3 film(vec3 c){ c*=uExposure; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=clamp(c,0.,1.);
    c=mix(1.055*pow(c,vec3(1./2.4))-.055,c*12.92,step(c,vec3(.0031308)));
    float l=dot(c,vec3(.30,.59,.11)); c=mix(c,l*uTone.rgb,uTone.a); c=mix(c,c*c*(3.-2.*c),.18); c*=mix(uTone.rgb,vec3(1.),smoothstep(0.,.6,l))*.35+.65;
    vec2 q=gl_FragCoord.xy/uView-vec2(.5,.53); q.x*=.9; c*=1.-.40*smoothstep(.12,.46,dot(q,q));
    float n=fract(sin(dot(floor(gl_FragCoord.xy*.7),vec2(12.9898,78.233)))*43758.5453); return c+(n-.5)*.028*(1.-.6*l); }`

// What a polished surface sees: the ceiling with its lamps, the bright windows, and shelves in the way.
const MIRROR = `
  vec3 mirror(vec3 p,vec3 r,float blur){
    if(p.z>28.3||p.x<-.2||p.x>38.2) return (uSky+uFlash)*mix(vec3(.10,.10,.09),vec3(.42,.46,.52),smoothstep(-.1,.5,r.y));
    vec3 lamp=uLamp,sky=uSky+vec3(uFlash); float b=blur;
    vec3 room=bulbs(vec3(.20,.03,.05)); vec3 c=room*mix(.45,1.,smoothstep(-.4,.6,r.y));
    if(r.y>.02){ float t=(3.9-p.y)/r.y; vec2 q=p.xz+r.xz*t; float w=b*t+.03; vec2 g=(q-vec2(1.2,1.9))/vec2(3.6,3.02); vec2 d=abs(fract(g+.5)-.5)*vec2(3.6,3.02)-vec2(.3,.6);
      float in1=step(0.,q.x)*step(q.x,37.6)*step(0.,q.y)*step(q.y,28.); vec2 s=smoothstep(vec2(w),vec2(-w),d); c+=lamp*s.x*s.y*in1*3.4*min(1.,.42/w); }
    if(r.z>.02){ float t=(28.-p.z)/r.z; vec2 q=vec2(p.x+r.x*t,p.y+r.y*t); float w=b*t*.8+.06; c+=sky*.95*smoothstep(-w,w,q.y-.5)*smoothstep(-w,w,2.72-q.y); }
    // shelves between here and what is mirrored
    if(p.z>4.6&&p.z<17.4){ float t=(1.95-p.y)/max(r.y,.05); float a=floor((p.x-9.)/3.6),e=floor((p.x+r.x*min(t,30.)-9.)/3.6); float z=p.z+r.z*min(t,30.)*.5; if(a!=e&&p.x>8.&&p.x<31.4&&z>4.6&&z<17.4) c=mix(c,room*.55,.85); }
    return c; }`

const PHOTO = `
  uniform sampler2DArray uPhotos; uniform vec4 uSurface[${LAYERS.length}];
  vec3 photo(vec3 p,vec3 n,float k,float s){ vec3 w=pow(abs(n),vec3(6.)); w/=w.x+w.y+w.z; vec3 c=vec3(0.); p*=s;
    if(w.x>.02) c+=texture(uPhotos,vec3(p.z,p.y,k)).rgb*w.x; if(w.y>.02) c+=texture(uPhotos,vec3(p.x,p.z,k)).rgb*w.y; if(w.z>.02) c+=texture(uPhotos,vec3(p.x,p.y,k)).rgb*w.z; return c; }
  // Light and dark in the photo become relief.
  vec3 relief(vec3 n,vec3 p,float h,float k){ vec3 a=dFdx(p),b=dFdy(p),r1=cross(b,n),r2=cross(n,a); float d=dot(a,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*n-g*k); }`

const shared = (extra = {}) => ({ ...light, ...extra })
const make = (o) => { const m = new T.ShaderMaterial({ glslVersion: null, ...o }); return m }

/** Walls, floor, shelves: they never move and their light comes from the painted map. */
export function baked(map, { glossy = true } = {}) {
  return make({ side: T.DoubleSide, uniforms: shared({ uMap: { value: map } }),
    vertexShader: `attribute float layer; attribute vec2 uv1; varying vec3 vP,vN; varying vec2 vL; varying float vK;
      void main(){ vP=position; vN=normal; vL=uv1; vK=layer; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `${LIGHTING} ${FILM} ${PHOTO} ${MIRROR} uniform sampler2D uMap; varying vec3 vP,vN; varying vec2 vL; varying float vK;
      void main(){ if(gone(vP,2.45)) discard; int k=int(vK+.5); vec4 s=uSurface[k]; vec3 eye=normalize(cameraPosition-vP),n=normalize(vN); if(dot(n,eye)<0.) n=-n;
        vec3 pic=photo(vP,n,vK,s.x); float h=dot(pic,vec3(.33)); vec3 m=relief(n,vP,h,s.w*.004);
        vec3 l=texture2D(uMap,vL).rgb; l=l*l*4.; if(k==${layer('ceiling')}) l*=1.7; vec3 lit=bulbs(l)*(1.+(dot(m-n,vec3(.25,.7,.35)))*1.6)+flames(vP,m);
        vec3 c=pic*lit;
        ${glossy ? `float f=pow(1.-max(dot(m,eye),0.),5.); vec3 r=reflect(-eye,normalize(mix(n,m,.5))); float shine=s.y*(.055+.6*f); if(k==${layer('steel')}||k==${layer('alu')}) shine=.35+.4*f;
        if(s.y>.12){ vec3 z=mirror(vP,r,s.z+.10*h*s.w); float open=clamp(dot(l,vec3(1.1,1.6,1.)),.12,1.); c=mix(c,z*open*(shine>.3?pic*1.7:vec3(1.)),clamp(shine,0.,.85)); }` : ''}
        gl_FragColor=vec4(film(haze(c,vP)),1.); }` })
}

/** Things made of the same photographs that can move: robot, carts, doors, boxes. Light is read from the probe where they stand. */
export function prop({ instanced = false, glow = false } = {}) {
  return make({ side: T.DoubleSide, uniforms: shared(),
    vertexShader: `attribute float layer; varying vec3 vP,vN,vO,vM; varying float vK; varying vec3 vL; ${LIGHTING}
      void main(){ mat4 m=modelMatrix${instanced ? '*instanceMatrix' : ''}; vec4 w=m*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(m)*normal); vO=position; vM=normal; vK=layer; vec3 p=probe((m*vec4(0.,0.,0.,1.)).xz); vL=p; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${LIGHTING} ${FILM} ${PHOTO} ${MIRROR} varying vec3 vP,vN,vO,vM; varying float vK; varying vec3 vL;
      void main(){ if(gone(vP,3.2)) discard; int k=int(vK+.5); vec4 s=uSurface[k]; vec3 eye=normalize(cameraPosition-vP),n=normalize(vN); if(dot(n,eye)<0.) n=-n;
        vec3 pic=photo(vO+.5,normalize(vM),vK,s.x*1.6); float h=dot(pic,vec3(.33)); vec3 m=relief(n,vP,h,s.w*.003);
        vec3 lit=bulbs(vL)*(.50+.50*m.y+.12*m.z)*mix(.62,1.,smoothstep(0.,.5,vP.y))+flames(vP,m); vec3 c=pic*lit;
        float f=pow(1.-max(dot(m,eye),0.),5.),shine=s.y*(.06+.6*f); if(k==${layer('steel')}||k==${layer('alu')}) shine=.35+.4*f;
        if(s.y>.12) c=mix(c,mirror(vP,reflect(-eye,m),s.z+.1)*(shine>.3?pic*1.7:vec3(1.)),clamp(shine,0.,.8));
        ${glow ? 'c=pic*uLamp*2.;' : ''} gl_FragColor=vec4(film(haze(c,vP)),1.); }` })
}

/** Goods on the shelves: one box or bag, thousands of times, each with its own printed front. */
export function goods(sheet, instanced = true) {
  return make({ uniforms: shared({ uSheet: { value: sheet } }),
    vertexShader: `attribute vec4 aPack; attribute vec3 aSize; varying vec2 vU; varying vec3 vP,vN; varying float vS; varying vec3 vL; ${LIGHTING}
      void main(){ mat4 m=modelMatrix${instanced ? '*instanceMatrix' : ''}; vec4 w=m*vec4(position*aSize,1.); vP=w.xyz; vN=normalize(mat3(m)*normal); vec2 c=vec2(mod(aPack.x,8.),floor(aPack.x/8.)); vU=(c+vec2(uv.x,1.-uv.y)*.985+.0075)/vec2(8.,4.);
        vS=aPack.y*mix(.42,1.,smoothstep(-.5,.5,position.z))*mix(.80,1.,position.y); vL=probe(w.xz+vN.xz*.5); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${LIGHTING} ${FILM} ${MIRROR} uniform sampler2D uSheet; varying vec2 vU; varying vec3 vP,vN; varying float vS; varying vec3 vL;
      void main(){ vec3 eye=normalize(cameraPosition-vP),n=normalize(vN); vec3 pic=texture2D(uSheet,vU).rgb; vec3 c=pic*(bulbs(vL)*vS*(.95+.30*n.y)+flames(vP,n)*vS);
        float f=pow(1.-max(dot(n,eye),0.),4.); c+=mirror(vP,reflect(-eye,n),.22)*(.018+.10*f)*vS; gl_FragColor=vec4(film(haze(c,vP)),1.); }` })
}

/** Scanned things with their own photo: fruit, cans, bottles, bread. */
export function scanned(map, { cut = false, instanced = true, tint = 1 } = {}) {
  return make({ side: cut ? T.DoubleSide : T.FrontSide, alphaToCoverage: cut, uniforms: shared({ uMap: { value: map } }),
    vertexShader: `${instanced ? 'attribute float aShade;' : ''} varying vec2 vU; varying vec3 vP,vN; varying float vS; varying vec3 vL; ${LIGHTING}
      void main(){ mat4 m=modelMatrix${instanced ? '*instanceMatrix' : ''}; vec4 w=m*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(m)*normal); vU=uv; vS=${instanced ? 'aShade' : '1.'}*${tint.toFixed(2)}; vL=probe(w.xz); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${LIGHTING} ${FILM} ${MIRROR} uniform sampler2D uMap; varying vec2 vU; varying vec3 vP,vN; varying float vS; varying vec3 vL;
      void main(){ vec4 t=texture2D(uMap,vU); ${cut ? 'if(t.a<.35) discard; t.rgb/=max(t.a,.5);' : ''} vec3 eye=normalize(cameraPosition-vP),n=normalize(vN); vec3 c=t.rgb*(bulbs(vL)*(.92+.34*n.y+.12*dot(n,eye))+flames(vP,n))*vS;
        ${cut ? '' : 'float f=pow(1.-max(dot(n,eye),0.),4.); c+=mirror(vP,reflect(-eye,n),.18)*(.02+.12*f)*vS;'} gl_FragColor=vec4(film(haze(c,vP)),${cut ? 'smoothstep(.35,.6,t.a)' : '1.'}); }` })
}

/** People. The bones are moved by three.js; the light is the one of the spot where they stand. */
export function skin(map, relief, cut) {
  return make({ side: cut ? T.DoubleSide : T.FrontSide, alphaToCoverage: cut, uniforms: shared({ uMap: { value: map }, uBump: { value: relief }, uLit: { value: new T.Vector3(1, 1, 1) } }), defines: relief ? { BUMP: 1 } : {},
    vertexShader: `#include <common>
      #include <skinning_pars_vertex>
      varying vec2 vU; varying vec3 vP,vN;
      void main(){ vU=uv; #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 w=modelMatrix*vec4(transformed,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*objectNormal); gl_Position=projectionMatrix*viewMatrix*w; }`.replace('vU=uv; #include', 'vU=uv;\n#include'),
    fragmentShader: `${LIGHTING} ${FILM} uniform sampler2D uMap,uBump; uniform vec3 uLit; varying vec2 vU; varying vec3 vP,vN;
      void main(){ vec4 t=texture2D(uMap,vU); ${cut ? 'if(t.a<.3) discard;' : ''} vec3 eye=normalize(cameraPosition-vP),n=normalize(vN);
        #ifdef BUMP
        { vec3 q0=dFdx(vP),q1=dFdy(vP); vec2 a=dFdx(vU),b=dFdy(vU); vec3 x=cross(q1,n)*a.x+cross(n,q0)*b.x,y=cross(q1,n)*a.y+cross(n,q0)*b.y; float d=max(dot(x,x),dot(y,y)); vec3 h=texture2D(uBump,vU).xyz*2.-1.; if(d>0.) n=normalize(mat3(x*inversesqrt(d),y*inversesqrt(d),n)*vec3(h.xy*.8,h.z)); }
        #endif
        vec3 l=bulbs(uLit); float up=n.y*.5+.5; vec3 c=t.rgb*(l*(.40+.62*up*up+.16*max(dot(n,eye),0.))*mix(.70,1.,smoothstep(.0,.7,vP.y))+flames(vP,n));
        float rim=pow(1.-max(dot(n,eye),0.),3.); c+=l*rim*.05*up+l*pow(max(dot(n,normalize(eye+vec3(0.,1.2,0.))),0.),26.)*.05;
        gl_FragColor=vec4(film(haze(c,vP)),${cut ? 'smoothstep(.3,.6,t.a)' : '1.'}); }` })
}

/** Clean glass: you only see what it mirrors. */
export function glass(tint = .06) {
  return make({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: shared(),
    vertexShader: 'varying vec3 vP,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `${LIGHTING} ${FILM} ${MIRROR} varying vec3 vP,vN; void main(){ vec3 eye=normalize(cameraPosition-vP),n=normalize(vN); if(dot(n,eye)<0.) n=-n; float f=pow(1.-max(dot(n,eye),0.),4.);
      vec3 c=mirror(vP,reflect(-eye,n),.03); gl_FragColor=vec4(film(haze(c,vP)),clamp(${tint.toFixed(3)}+.62*f,0.,.8)); }` })
}

/** Lamps, screens and small lights: they give light, they do not receive it. */
export function shining(map, color = '#ffffff', power = { value: 1 }) {
  return make({ side: T.DoubleSide, uniforms: shared({ uMap: { value: map }, uColor: { value: new T.Color(color) }, uPower: power }), defines: map ? { MAP: 1 } : {},
    vertexShader: 'varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `${LIGHTING} ${FILM} uniform sampler2D uMap; uniform vec3 uColor; uniform float uPower; varying vec2 vU; varying vec3 vP; void main(){ vec3 c=uColor*uPower;
      #ifdef MAP
      c*=texture2D(uMap,vU).rgb;
      #endif
      gl_FragColor=vec4(film(haze(c,vP)),1.); }` })
}

/** The world outside: a real photographed sky. */
export function outside(map) {
  return make({ side: T.BackSide, depthWrite: false, uniforms: shared({ uMap: { value: map }, uTurn: { value: 0 }, uDay: { value: new T.Vector3(1, 1, 1) } }),
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.); gl_Position=p.xyww; }',
    fragmentShader: `${LIGHTING} ${FILM} uniform sampler2D uMap; uniform float uTurn; uniform vec3 uDay; varying vec3 vD; void main(){ vec3 d=normalize(vD); vec2 u=vec2(atan(d.z,d.x)/6.2831853+.5+uTurn,asin(clamp(d.y+.02,-1.,1.))/3.1415927+.5);
      vec3 c=textureLod(uMap,u,0.).rgb; c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.86,1.,.88),uGrey)*uDay*(1.+uFlash*1.5); gl_FragColor=vec4(film(c),1.); }` })
}

/** Fire, smoke and spray: pictures on black that always face you. */
export function sprites(sheet, { add = false } = {}) {
  return make({ transparent: true, depthWrite: false, ...(add ? { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor } : {}), uniforms: shared({ uSheet: { value: sheet } }),
    // aAt: place and size; aDo: cell, seed, opacity, turn
    vertexShader: `attribute vec4 aAt,aDo; varying vec2 vU,vQ; varying vec4 vDo; varying vec3 vP; void main(){ vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=${add ? 'vec3(0.,1.,0.)' : 'vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])'}; float a=cos(aDo.w),b=sin(aDo.w); vec2 q=position.xy; q=vec2(a*q.x-b*q.y,b*q.x+a*q.y);
      vP=aAt.xyz+(r*q.x+up*(q.y${add ? '+.42' : ''}))*aAt.w; vQ=position.xy+.5; vU=(vec2(mod(aDo.x,4.),floor(aDo.x/4.))+vec2(vQ.x,1.-vQ.y))/vec2(4.,2.); vDo=aDo; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `${LIGHTING} ${FILM} uniform sampler2D uSheet; varying vec2 vU,vQ; varying vec4 vDo; varying vec3 vP;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 e=smoothstep(vec2(0.),vec2(.1),vQ)*smoothstep(vec2(1.),vec2(.9),vQ);
        ${add ? `float t=uTime*1.9+vDo.y*17.; vec2 w=vec2(ns(vec2(vQ.x*4.,vQ.y*3.-t*1.6))-.5,ns(vec2(vQ.x*4.+9.,vQ.y*3.-t*2.))-.5)*vec2(.20,.13)*smoothstep(0.,.7,vQ.y); vec2 u=clamp(vU+w/vec2(4.,-2.)*e.x*e.y,(floor(vU*vec2(4.,2.))+.02)/vec2(4.,2.),(floor(vU*vec2(4.,2.))+.98)/vec2(4.,2.));
        vec3 c=texture2D(uSheet,u).rgb; c=pow(c,vec3(1.25))*1.25*vDo.z*e.x*e.y; float a=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c,smoothstep(.02,.55,a)*.92);`
        : `float a=dot(texture2D(uSheet,vU).rgb,vec3(.34)); a=smoothstep(.03,.62,a)*vDo.z*e.x*e.y; vec3 c=vDo.y>2.5?vec3(.030,.034,.031)*(.6+vQ.y*.9)+uFlash*.05:bulbs(probe(vP.xz))*(vDo.y>1.?.85:.10)+flames(vP,vec3(0.,1.,0.))*.10; gl_FragColor=vec4(film(c),a);`} }` })
}

/** The photos travel as one tall picture and become one layered texture. */
export async function loadPhotos(url) {
  const img = await createImageBitmap(await (await fetch(url)).blob()), size = img.width, n = img.height / size
  const cv = document.createElement('canvas'); cv.width = size; cv.height = img.height
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); img.close()
  const tex = new T.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, size, size * n).data.buffer), size, size, n)
  Object.assign(tex, { colorSpace: T.SRGBColorSpace, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true })
  tex.onUpdate = () => { tex.image.data = tex.onUpdate = null }
  light.uPhotos.value = tex; cv.width = 0
}

/** Give a geometry one material by name, and drop what the shaders do not use. */
export function wear(geometry, name) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  g.setAttribute('layer', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(layer(name)), 1))
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'layer'].includes(k)) g.deleteAttribute(k)
  return g
}
