// AiOrb: the WebGL "light ring" orb from ai-orb.html as a reusable, framework-free component.
//
//   const orb = new AiOrb(el, { speaking: false });   // fills `el`
//   orb.update({ speaking: true });                    // eases speed and glow up
//   orb.update({ paused: true });                      // stops the render loop (last frame stays)
//   orb.poke();                                        // short reaction burst, e.g. per keystroke
//   orb.destroy();                                     // frees the RAF, observers and the GL context
//
// or in markup:  <ai-orb speaking paused settings='{"size":0.3}'></ai-orb>
//
// The fragment shader (orb.frag) is copied unchanged from ai-orb.html. Defaults are MINE (mode 0 on a light
// background). To keep it cheap it only draws while on screen, the tab is visible and it isn't paused; idles at
// a lower frame rate; caps device pixels; and lowers its resolution if frames start falling behind.
import FRAG from "./orb.frag?raw";

export interface OrbSettings {
  mode: 0 | 1 | 2 | 3; pure: boolean;
  spd: number; swl: number; cflow: number; hcyc: number;
  size: number; thick: number; wob: number; det: number;
  glw: number; bloom: number; refl: number; fres: number; core: number; spec: number; halo: number;
  hue: number; acc: number; spr: number; film: number; sat: number; vig: number; res: number;
  ca: string; cb: string; cc: string; chl: string; cco: string; cbg: string;
  /** No background: the canvas is transparent and the orb is drawn with alpha, so it sits on anything
   *  (even inside a masked or isolated container, where the cbg + mix-blend-mode trick shows a square).
   *  cbg still picks the look: dark (light on dark) or light (ink on light). Read once, when the orb is created. */
  clear?: boolean;
}

/** The saved look from ai-orb.html: light ring on #f3f3f3. */
export const MINE: Readonly<OrbSettings> = Object.freeze({
  mode: 0, pure: true, spd: 1.56, swl: 0.927, cflow: 2.16, hcyc: 0, size: 0.235, thick: 3.33, wob: 1.956, det: 0.4,
  glw: 1.25, bloom: 1.495, refl: 0.886, fres: 1.365, core: 1.643, spec: 0, halo: 0.381, hue: 0, acc: 1.211, spr: 1,
  film: 1.744, sat: 1.09, vig: 0.5, res: 1,
  ca: "#3f6ff0", cb: "#ee4a4a", cc: "#ffffff", chl: "#ffffff", cco: "#ffd98a", cbg: "#f3f3f3",
});

export interface AiOrbProps {
  /** Overrides on top of MINE. */
  settings?: Partial<OrbSettings>;
  /** Eases speed and glow up while the AI talks. */
  speaking?: boolean;
  /** Stops the render loop; the last frame stays on screen. */
  paused?: boolean;
  /** Frame-rate cap while idle (not speaking). Default 30. Speaking runs at the display rate. */
  idleFps?: number;
  /** Device-pixel-ratio cap. Default 2. */
  maxDpr?: number;
  /** Most pixels the canvas may have (width × height). Default 1,000,000. */
  maxPixels?: number;
  /** Accessible label. Default "AI assistant". */
  label?: string;
}

// settings key -> uniform (the shader's float sliders)
const FLOATS: [keyof OrbSettings, string][] = [
  ["swl", "uSwirl"], ["cflow", "uCflow"], ["size", "uSize"], ["thick", "uThick"], ["wob", "uWobble"], ["det", "uDetail"],
  ["bloom", "uBloom"], ["refl", "uRefl"], ["fres", "uFres"], ["core", "uCore"], ["spec", "uSpec"], ["halo", "uHalo"],
  ["acc", "uAccent"], ["film", "uFilm"], ["sat", "uSat"], ["vig", "uVig"],
];
const COLOURS: [keyof OrbSettings, string][] = [
  ["ca", "uA"], ["cb", "uB"], ["cc", "uC"], ["chl", "uHL"], ["cco", "uCoreC"], ["cbg", "uBg"],
];
const VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

// how much speaking adds at full ease
const SPEAK_SPEED = 0.9; // +90 % speed
const SPEAK_GLOW = 0.3; // +30 % glow
const EASE_RATE = 4; // per second
// keystroke reaction (poke): each poke adds energy that decays quickly
const POKE_SPEED = 2.2; // +220 % speed at full energy
const POKE_GLOW = 0.35; // +35 % glow
const POKE_WOBBLE = 1.2; // +120 % rim wobble
const POKE_DECAY = 2.6; // per second
// keystroke size reaction: a damped spring on the element's scale (positive poke grows it, negative shrinks it)
const SCALE_K = 180; // stiffness
const SCALE_DAMP = 14; // damping (ratio ~0.5: a small overshoot, then it settles)
const SCALE_KICK = 1.15; // velocity added per unit of poke strength
const SCALE_MIN = -0.08, SCALE_MAX = 0.14; // 0.92x .. 1.14x

const hex2v = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

const CSS = `
.ai-orb-host{position:relative;overflow:hidden}
ai-orb{display:block;position:relative;overflow:hidden}
.ai-orb-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.ai-orb-fb{position:absolute;inset:0;display:grid;place-items:center}
.ai-orb-fb>i{height:70%;max-width:70%;aspect-ratio:1;border-radius:50%;
  box-shadow:0 0 30px 3px var(--orb-a),inset 0 0 50px 6px var(--orb-b);
  background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.25),transparent 18%),radial-gradient(circle,transparent 60%,color-mix(in srgb,var(--orb-a) 18%,transparent) 70%);
  animation:ai-orb-pulse 4s ease-in-out infinite}
.ai-orb-fb.speaking>i{animation-duration:1.6s}
.ai-orb-fb.paused>i{animation-play-state:paused}
@keyframes ai-orb-pulse{50%{transform:scale(1.03);filter:hue-rotate(40deg)}}
@media (prefers-reduced-motion:reduce){.ai-orb-fb>i{animation:none}}
`;
let cssInjected = false;
function injectCss() {
  if (cssInjected) return;
  cssInjected = true;
  const s = document.createElement("style");
  s.dataset.aiOrb = "";
  s.textContent = CSS;
  document.head.appendChild(s);
}

export class AiOrb {
  private host: HTMLElement;
  private cv: HTMLCanvasElement;
  private fb: HTMLDivElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private buf: WebGLBuffer | null = null;
  private U: Record<string, WebGLUniformLocation | null> = {};

  private S: OrbSettings;
  private clear: boolean;
  private speaking: boolean;
  private paused: boolean;
  private idleFps: number;
  private maxDpr: number;
  private maxPixels: number;

  private t = 0;
  private hueT = 0;
  private ease = 0; // 0 idle .. 1 speaking
  private energy = 0; // 0 .. 1, from poke()
  private scaleX = 0; // scale offset from 1, from poke()
  private scaleV = 0;
  private scaleShown = 0;
  private raf = 0;
  private last = 0;
  private lastDraw = 0;
  private onScreen = true;
  private lost = false;
  private dead = false;
  private failed = false;
  private quality = 1; // drops when frames fall behind
  private slowFrames = 0;
  private reduceMotion: MediaQueryList;
  private dprQuery: MediaQueryList | null = null;
  private ro: ResizeObserver;
  private io: IntersectionObserver;

  constructor(container: HTMLElement, props: AiOrbProps = {}) {
    injectCss();
    this.host = container;
    this.S = { ...MINE, ...props.settings };
    this.clear = !!this.S.clear;
    this.speaking = !!props.speaking;
    this.ease = this.speaking ? 1 : 0;
    this.paused = !!props.paused;
    this.idleFps = props.idleFps ?? 30;
    this.maxDpr = props.maxDpr ?? 2;
    this.maxPixels = props.maxPixels ?? 1e6;

    if (container.tagName !== "AI-ORB" && getComputedStyle(container).position === "static") {
      container.classList.add("ai-orb-host");
    }
    container.setAttribute("role", "img");
    container.setAttribute("aria-label", props.label ?? "AI assistant");

    this.cv = document.createElement("canvas");
    this.cv.className = "ai-orb-cv";
    this.cv.style.background = this.clear ? "transparent" : this.S.cbg;
    container.appendChild(this.cv);

    this.cv.addEventListener("webglcontextlost", this.onLost);
    this.cv.addEventListener("webglcontextrestored", this.onRestored);
    document.addEventListener("visibilitychange", this.kick);
    this.reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
    this.reduceMotion.addEventListener("change", this.kick);
    this.watchDpr();

    this.ro = new ResizeObserver(() => this.resize(true));
    this.ro.observe(this.cv);
    this.io = new IntersectionObserver((es) => {
      this.onScreen = es[es.length - 1].isIntersecting;
      this.kick();
    });
    this.io.observe(container);

    if (this.init()) this.kick();
    else this.fail();
  }

  /** Change any props. Settings merge onto the current ones. */
  update(props: AiOrbProps) {
    if (this.dead) return;
    if (props.settings) {
      Object.assign(this.S, props.settings);
      this.cv.style.background = this.clear ? "transparent" : this.S.cbg;
      this.uploadStatic();
      this.resize(true); // `res` may have changed
    }
    if (props.speaking !== undefined) this.speaking = props.speaking;
    if (props.paused !== undefined) this.paused = props.paused;
    if (props.idleFps !== undefined) this.idleFps = props.idleFps;
    if (props.maxDpr !== undefined) this.maxDpr = props.maxDpr;
    if (props.maxPixels !== undefined) this.maxPixels = props.maxPixels;
    if (props.label !== undefined) this.host.setAttribute("aria-label", props.label);
    this.updateFallback();
    this.kick();
  }

  /** A short burst of reaction (e.g. one per keystroke). Bursts stack up to 1 and fade in about a second.
   *  The orb also springs bigger (strength > 0, typing) or smaller (strength < 0, deleting); |strength| about 0..1.6. */
  poke(strength = 1) {
    if (this.dead || this.paused) return;
    this.energy = Math.min(1, this.energy + 0.35 * Math.abs(strength));
    if (!this.reduceMotion.matches) this.scaleV += SCALE_KICK * strength;
    this.kick();
  }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ro.disconnect();
    this.io.disconnect();
    document.removeEventListener("visibilitychange", this.kick);
    this.reduceMotion.removeEventListener("change", this.kick);
    this.dprQuery?.removeEventListener("change", this.onDpr);
    this.cv.removeEventListener("webglcontextlost", this.onLost);
    this.cv.removeEventListener("webglcontextrestored", this.onRestored);
    const gl = this.gl;
    if (gl && !gl.isContextLost()) {
      gl.deleteProgram(this.prog);
      gl.deleteBuffer(this.buf);
      gl.getExtension("WEBGL_lose_context")?.loseContext(); // hand the context back now, not at GC
    }
    this.gl = this.prog = this.buf = null;
    this.cv.remove();
    this.fb?.remove();
    this.host.classList.remove("ai-orb-host");
  }

  // ---- GL setup ----
  private init(): boolean {
    let gl: WebGLRenderingContext | null = null;
    try {
      gl = (this.gl ?? this.cv.getContext("webgl", {
        antialias: false, alpha: !!this.S.clear, depth: false, stencil: false,
        premultipliedAlpha: !!this.S.clear, preserveDrawingBuffer: false, powerPreference: "low-power",
      })) as WebGLRenderingContext | null;
    } catch {
      gl = null;
    }
    if (!gl || gl.isContextLost()) return false;
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl!.createShader(type)!;
      gl!.shaderSource(s, src);
      gl!.compileShader(s);
      if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) {
        console.error(gl!.getShaderInfoLog(s));
        gl!.deleteShader(s);
        return null;
      }
      return s;
    };
    const v = sh(gl.VERTEX_SHADER, VERT), f = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!v || !f) return false;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, v);
    gl.attachShader(prog, f);
    gl.linkProgram(prog);
    gl.deleteShader(v); // freed once the program is
    gl.deleteShader(f);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(prog));
      return false;
    }
    gl.useProgram(prog);
    this.prog = prog;
    this.buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.U = {};
    for (const n of ["uRes", "uT", "uHue", "uOff", "uMode", "uClear", "uPure", "uGlow", "uSpread"]) this.U[n] = gl.getUniformLocation(prog, n);
    for (const [, u] of FLOATS) this.U[u] = gl.getUniformLocation(prog, u);
    for (const [, u] of COLOURS) this.U[u] = gl.getUniformLocation(prog, u);
    this.uploadStatic();
    this.cv.width = this.cv.height = 0; // makes resize() set the viewport and uRes for this program
    this.resize(false);
    return true;
  }

  /** Uniforms that only change with settings, uploaded once rather than every frame. */
  private uploadStatic() {
    const gl = this.gl;
    if (!gl || this.lost || !this.prog) return;
    const S = this.S;
    gl.uniform1f(this.U.uOff, 0);
    gl.uniform1f(this.U.uMode, S.mode);
    gl.uniform1f(this.U.uClear, this.clear ? 1 : 0);
    gl.uniform1f(this.U.uPure, S.pure ? 1 : 0);
    gl.uniform1f(this.U.uSpread, Math.round(S.spr));
    for (const [k, u] of FLOATS) gl.uniform1f(this.U[u], S[k] as number);
    for (const [k, u] of COLOURS) gl.uniform3fv(this.U[u], hex2v(S[k] as string));
    gl.uniform1f(this.U.uHue, (S.hue + this.hueT) * Math.PI / 180);
    gl.uniform1f(this.U.uGlow, S.glw * (1 + SPEAK_GLOW * this.ease));
  }

  private resize(redraw: boolean) {
    const gl = this.gl;
    if (!gl || this.lost) return;
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr) * this.S.res * this.quality;
    let w = this.cv.clientWidth * dpr, h = this.cv.clientHeight * dpr;
    const k = Math.min(1, Math.sqrt(this.maxPixels / Math.max(w * h, 1)));
    w = Math.max(1, Math.round(w * k));
    h = Math.max(1, Math.round(h * k));
    if (this.cv.width !== w || this.cv.height !== h) {
      this.cv.width = w;
      this.cv.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(this.U.uRes, w, h);
      // resizing clears the canvas: repaint now if the loop isn't going to
      if (redraw && !this.raf) this.draw();
    }
  }

  // ---- loop ----
  private get running() {
    return !this.dead && !this.failed && !this.lost && !!this.gl && !this.paused && this.onScreen && !document.hidden;
  }

  private kick = () => {
    if (this.running && !this.raf) {
      this.last = this.lastDraw = performance.now();
      this.slowFrames = 0;
      this.raf = requestAnimationFrame(this.frame);
    } else if (!this.running && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  };

  private frame = (now: number) => {
    this.raf = 0;
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);

    const reduce = this.reduceMotion.matches;
    const active = this.speaking || this.ease > 0.001 || this.energy > 0.001 ||
      Math.abs(this.scaleX) > 0.0005 || Math.abs(this.scaleV) > 0.001;
    const fps = reduce ? Math.min(this.idleFps, 20) : active ? 0 : this.idleFps;
    const interval = fps > 0 ? 1000 / fps : 0;
    if (interval && now - this.lastDraw < interval - 2) return; // skip frames while idle
    const sinceDraw = now - this.lastDraw;
    this.lastDraw = now;

    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    const target = this.speaking ? 1 : 0;
    this.ease += (target - this.ease) * Math.min(1, dt * EASE_RATE);
    if (Math.abs(target - this.ease) < 0.001) this.ease = target;
    this.energy = this.energy > 0.001 ? this.energy * Math.exp(-dt * POKE_DECAY) : 0;
    this.stepScale(dt);

    const S = this.S;
    const speed = S.spd * (reduce ? 0.25 : 1 + SPEAK_SPEED * this.ease + POKE_SPEED * this.energy);
    this.t += dt * speed;
    this.hueT = (this.hueT + dt * S.hcyc) % 360;
    this.draw();

    // adaptive quality: if frames keep arriving much later than wanted, render fewer pixels (never below 50 %)
    const want = interval || 1000 / 60;
    this.slowFrames = sinceDraw > want * 1.6 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
    if (this.slowFrames > 45 && this.quality > 0.5) {
      this.quality = Math.max(0.5, this.quality - 0.15);
      this.slowFrames = 0;
      this.resize(false);
    }
  };

  // Integrate the size spring (semi-implicit Euler, 1/120 s steps) and apply it as a CSS transform on the host,
  // so it costs a compositor update only and also works for the no-WebGL fallback.
  private stepScale(dt: number) {
    if (this.scaleX === 0 && this.scaleV === 0) return;
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.scaleV += (-SCALE_K * this.scaleX - SCALE_DAMP * this.scaleV) * h;
      this.scaleX += this.scaleV * h;
      if (this.scaleX > SCALE_MAX) { this.scaleX = SCALE_MAX; this.scaleV = Math.min(0, this.scaleV); }
      else if (this.scaleX < SCALE_MIN) { this.scaleX = SCALE_MIN; this.scaleV = Math.max(0, this.scaleV); }
    }
    if (Math.abs(this.scaleX) < 0.0005 && Math.abs(this.scaleV) < 0.001) { this.scaleX = 0; this.scaleV = 0; }
    if (this.scaleX === 0) { if (this.scaleShown !== 0) { this.host.style.transform = ""; this.scaleShown = 0; } }
    else if (Math.abs(this.scaleX - this.scaleShown) > 0.0005) {
      this.host.style.transform = `scale(${(1 + this.scaleX).toFixed(4)})`;
      this.scaleShown = this.scaleX;
    }
  }

  private draw() {
    const gl = this.gl;
    if (!gl || this.lost || !this.prog) return;
    const S = this.S;
    gl.uniform1f(this.U.uT, this.t + 20);
    if (S.hcyc) gl.uniform1f(this.U.uHue, (S.hue + this.hueT) * Math.PI / 180);
    gl.uniform1f(this.U.uGlow, S.glw * (1 + SPEAK_GLOW * this.ease + POKE_GLOW * this.energy));
    gl.uniform1f(this.U.uWobble, S.wob * (1 + POKE_WOBBLE * this.energy));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---- context loss, DPR changes, fallback ----
  private onLost = (e: Event) => {
    e.preventDefault(); // allow the browser to restore it
    this.lost = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.prog = this.buf = null; // dead with the context
  };

  private onRestored = () => {
    this.lost = false;
    if (this.init()) {
      this.draw();
      this.kick();
    } else this.fail();
  };

  private watchDpr() {
    this.dprQuery?.removeEventListener("change", this.onDpr);
    this.dprQuery = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    this.dprQuery.addEventListener("change", this.onDpr);
  }

  private onDpr = () => {
    this.watchDpr();
    this.resize(true);
  };

  private fail() {
    this.failed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.cv.style.display = "none";
    if (!this.fb) {
      this.fb = document.createElement("div");
      this.fb.className = "ai-orb-fb";
      this.fb.appendChild(document.createElement("i"));
      this.host.appendChild(this.fb);
    }
    this.updateFallback();
  }

  private updateFallback() {
    const fb = this.fb;
    if (!fb) return;
    if (!this.clear) fb.style.background = this.S.cbg;
    fb.style.setProperty("--orb-a", this.S.ca);
    fb.style.setProperty("--orb-b", this.S.cb);
    fb.classList.toggle("speaking", this.speaking);
    fb.classList.toggle("paused", this.paused);
  }
}

/** <ai-orb speaking paused settings='{"size":0.3}' label="..."></ai-orb> */
export class AiOrbElement extends HTMLElement {
  static observedAttributes = ["speaking", "paused", "settings", "label"];
  private orb: AiOrb | null = null;

  get speaking() { return this.hasAttribute("speaking"); }
  set speaking(v: boolean) { this.toggleAttribute("speaking", v); }
  get paused() { return this.hasAttribute("paused"); }
  set paused(v: boolean) { this.toggleAttribute("paused", v); }
  /** See AiOrb.poke. */
  poke(strength = 1) { this.orb?.poke(strength); }

  private readSettings(): Partial<OrbSettings> | undefined {
    const raw = this.getAttribute("settings");
    if (!raw) return undefined;
    try { return JSON.parse(raw); } catch { console.warn("ai-orb: settings is not valid JSON"); return undefined; }
  }

  connectedCallback() {
    this.orb ??= new AiOrb(this, {
      settings: this.readSettings(), speaking: this.speaking, paused: this.paused,
      label: this.getAttribute("label") ?? undefined,
    });
  }

  disconnectedCallback() {
    this.orb?.destroy();
    this.orb = null;
  }

  attributeChangedCallback(name: string) {
    if (!this.orb) return;
    if (name === "speaking") this.orb.update({ speaking: this.speaking });
    else if (name === "paused") this.orb.update({ paused: this.paused });
    else if (name === "settings") this.orb.update({ settings: { ...MINE, ...this.readSettings() } });
    else if (name === "label") this.orb.update({ label: this.getAttribute("label") ?? undefined });
  }
}

if (!customElements.get("ai-orb")) customElements.define("ai-orb", AiOrbElement);
