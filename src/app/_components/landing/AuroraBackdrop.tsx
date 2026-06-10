'use client'

/*
 * AuroraBackdrop — raw WebGL2 fragment-shader aurora in Skapa forest tones.
 * Zero dependencies (no Three.js — a scene graph for one quad is dead weight).
 * Perf contract: DPR capped at 1.5 AND backing store at 0.6x CSS size (fBm is
 * soft, the upscale is invisible), 30fps tick, pauses off-screen and on hidden
 * tab, static single frame under prefers-reduced-motion, CSS-gradient fallback
 * when WebGL2 is unavailable.
 */

import { useEffect, useRef, useState } from 'react'

const VERT = `#version 300 es
layout(location = 0) in vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;
uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_pointer;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 3; i++) { v += a * noise(p); p *= 2.05; a *= 0.5; }
  return v;
}
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  vec2 p = uv * vec2(u_resolution.x / u_resolution.y, 1.0) * 2.2;
  float t = u_time;
  // gentle pointer parallax sway
  p += (u_pointer - 0.5) * 0.3;
  // one level of domain warping for organic flow
  vec2 w = p + 0.6 * vec2(fbm(p + t * 0.03), fbm(p + 7.3 - t * 0.02));
  float n1 = fbm(w);
  float n2 = fbm(w + vec2(3.1, 1.7) + t * 0.015);

  vec3 deep = vec3(0.078, 0.114, 0.090); /* #141D17 */
  vec3 pine = vec3(0.122, 0.200, 0.149); /* #1F3326 */
  vec3 sage = vec3(0.616, 0.682, 0.624); /* #9DAE9F */
  vec3 bark = vec3(0.369, 0.294, 0.231); /* #5E4B3B */

  vec3 col = mix(deep, pine, smoothstep(0.25, 0.85, n1));
  // sage stays a low-coverage highlight — premium forest, not minty
  col = mix(col, sage, smoothstep(0.55, 0.95, n2) * 0.25);
  // faint warm bark undertone in the lower-left corner
  float corner = (1.0 - uv.x) * (1.0 - uv.y);
  col = mix(col, bark, corner * corner * 0.12);

  outColor = vec4(col, 1.0);
}`

type Props = { style?: React.CSSProperties; className?: string }

export default function AuroraBackdrop({ style, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const gl = canvas.getContext('webgl2', {
      alpha: false, antialias: false, powerPreference: 'low-power', depth: false, stencil: false,
    })
    if (!gl) { setFallback(true); return }

    let program: WebGLProgram | null = null
    let raf = 0
    let running = false
    let visible = true
    let frameToggle = false // 30fps: render every other rAF
    let lost = false
    const start = performance.now()
    const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

    function compile(type: number, src: string) {
      const s = gl!.createShader(type)!
      gl!.shaderSource(s, src)
      gl!.compileShader(s)
      return s
    }

    let uTime: WebGLUniformLocation | null = null
    let uRes: WebGLUniformLocation | null = null
    let uPtr: WebGLUniformLocation | null = null

    function init() {
      const vs = compile(gl!.VERTEX_SHADER, VERT)
      const fs = compile(gl!.FRAGMENT_SHADER, FRAG)
      program = gl!.createProgram()!
      gl!.attachShader(program, vs)
      gl!.attachShader(program, fs)
      gl!.linkProgram(program)
      if (!gl!.getProgramParameter(program, gl!.LINK_STATUS)) { setFallback(true); return false }
      gl!.useProgram(program)
      // single fullscreen triangle — no diagonal seam, no index buffer
      const buf = gl!.createBuffer()
      gl!.bindBuffer(gl!.ARRAY_BUFFER, buf)
      gl!.bufferData(gl!.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl!.STATIC_DRAW)
      gl!.enableVertexAttribArray(0)
      gl!.vertexAttribPointer(0, 2, gl!.FLOAT, false, 0, 0)
      uTime = gl!.getUniformLocation(program, 'u_time')
      uRes = gl!.getUniformLocation(program, 'u_resolution')
      uPtr = gl!.getUniformLocation(program, 'u_pointer')
      return true
    }

    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * 0.6
      const w = Math.max(1, Math.round(canvas!.clientWidth * dpr))
      const h = Math.max(1, Math.round(canvas!.clientHeight * dpr))
      if (canvas!.width !== w || canvas!.height !== h) {
        canvas!.width = w
        canvas!.height = h
        gl!.viewport(0, 0, w, h)
      }
    }

    function draw(t: number) {
      size()
      pointer.x += (pointer.tx - pointer.x) * 0.05
      pointer.y += (pointer.ty - pointer.y) * 0.05
      gl!.uniform1f(uTime, t)
      gl!.uniform2f(uRes, canvas!.width, canvas!.height)
      gl!.uniform2f(uPtr, pointer.x, pointer.y)
      gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    }

    function loop() {
      if (!running || lost) return
      raf = requestAnimationFrame(loop)
      frameToggle = !frameToggle
      if (frameToggle) return
      draw((performance.now() - start) / 1000)
    }

    function play() {
      if (running || lost || !visible || document.hidden) return
      if (reduced.matches) { draw(25.0); return } // one pretty static frame
      running = true
      raf = requestAnimationFrame(loop)
    }
    function pause() {
      running = false
      cancelAnimationFrame(raf)
    }

    if (!init()) return

    const onPointer = (e: PointerEvent) => {
      pointer.tx = e.clientX / window.innerWidth
      pointer.ty = e.clientY / window.innerHeight
    }
    window.addEventListener('pointermove', onPointer, { passive: true })

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) play()
      else pause()
    })
    io.observe(canvas)

    const onVis = () => { if (document.hidden) pause(); else play() }
    document.addEventListener('visibilitychange', onVis)

    const onLost = (e: Event) => { e.preventDefault(); lost = true; pause() }
    const onRestored = () => { lost = false; if (init()) play() }
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)

    const ro = new ResizeObserver(() => { if (reduced.matches) draw(25.0) })
    ro.observe(canvas)

    const onReduced = () => { pause(); play() }
    reduced.addEventListener('change', onReduced)

    play()

    return () => {
      pause()
      io.disconnect()
      ro.disconnect()
      reduced.removeEventListener('change', onReduced)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pointermove', onPointer)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
    }
  }, [])

  const base: React.CSSProperties = {
    position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', ...style,
  }

  if (fallback) {
    return (
      <div aria-hidden className={className} style={{
        ...base,
        background:
          'radial-gradient(900px circle at 75% 20%, rgba(45,69,48,0.5) 0%, transparent 65%),' +
          'radial-gradient(700px circle at 15% 80%, rgba(157,174,159,0.12) 0%, transparent 60%),' +
          '#141D17',
      }} />
    )
  }

  return <canvas ref={canvasRef} aria-hidden className={className} style={base} />
}
