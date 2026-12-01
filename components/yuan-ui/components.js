class YuanScrollSteps extends HTMLElement {
  connectedCallback() {
    const panels = [...this.querySelectorAll('[data-yuan-step]')];
    const links = [...this.querySelectorAll('[data-yuan-step-link]')];
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const setCurrent = id => links.forEach(link => {
      if (link.dataset.yuanStepLink === id) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    });
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setCurrent(visible.target.dataset.yuanStep);
    }, { threshold: [0.35, 0.7] });
    panels.forEach(panel => observer.observe(panel));
    links.forEach(link => link.addEventListener('click', event => {
      event.preventDefault();
      const target = this.querySelector(`[data-yuan-step="${CSS.escape(link.dataset.yuanStepLink)}"]`);
      if (target) target.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' });
      setCurrent(link.dataset.yuanStepLink);
    }));
    this._yuanObserver = observer;
  }
  disconnectedCallback() { this._yuanObserver?.disconnect(); }
}

class YuanCta extends HTMLElement {
  connectedCallback() {
    const button = this.querySelector('button');
    const status = this.querySelector('[data-yuan-cta-status]');
    if (!button || !status) return;
    this.button = button;
    this.status = status;
    this.setState(button.dataset.state || 'idle');
    this.onClick = () => {
      if (button.disabled) return;
      this.setState('loading', this.dataset.loadingMessage || '正在处理…');
      this.dispatchEvent(new CustomEvent('yuan-cta-request', { bubbles: true, detail: { cta: this } }));
      const delay = Number(this.dataset.demoDelay);
      if (Number.isFinite(delay) && delay >= 0) {
        window.setTimeout(() => this.setState('success', this.dataset.successMessage || '操作已完成。'), delay);
      }
    };
    button.addEventListener('click', this.onClick);
  }
  setState(state, message) {
    if (!this.button || !this.status) return;
    const allowed = ['idle', 'loading', 'success', 'error', 'disabled'];
    const next = allowed.includes(state) ? state : 'idle';
    this.button.dataset.state = next;
    this.button.disabled = next === 'loading' || next === 'disabled';
    this.button.setAttribute('aria-busy', String(next === 'loading'));
    this.status.textContent = message || this.status.textContent;
    this.dataset.state = next;
  }
  disconnectedCallback() { this.button?.removeEventListener('click', this.onClick); }
}

class YuanFooter extends HTMLElement {}
class YuanShaderSurface extends HTMLElement {
  connectedCallback() {
    this.canvas = this.querySelector('canvas') || document.createElement('canvas');
    if (!this.canvas.parentNode) this.append(this.canvas);
    this.fallback = this.querySelector('.yuan-shader-surface__fallback');
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.visible = true;
    this.hidden = document.visibilityState === 'hidden';
    this.io = new IntersectionObserver(entries => { this.visible = entries[0]?.isIntersecting ?? true; this.sync(); }, { threshold: 0.01 });
    this.io.observe(this);
    this.onVisibility = () => { this.hidden = document.visibilityState === 'hidden'; this.sync(); };
    document.addEventListener('visibilitychange', this.onVisibility);
    this.start();
  }
  start() {
    if (this.hasAttribute('data-force-fallback')) { if (this.frame) cancelAnimationFrame(this.frame); this.frame = 0; this.dataset.state = 'fallback'; this.dataset.paused = 'true'; return; }
    this.gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (this.reduced.matches || !this.gl) { this.dataset.state = 'fallback'; this.dataset.paused = 'true'; return; }
    const gl = this.gl;
    const compile = (type, source) => { const shader = gl.createShader(type); if (!shader) return null; gl.shaderSource(shader, source); gl.compileShader(shader); if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteShader(shader); return null; } return shader; };
    const program = gl.createProgram();
    const vertex = compile(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main(){gl_Position=vec4(p,0.,1.);}');
    const fragment = compile(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform float t; out vec4 c; void main(){vec2 p=gl_FragCoord.xy/vec2(900.,500.); float wave=.5+.5*sin(t+p.x*5.+sin(p.y*8.)); c=vec4(.12+.55*wave,.25+.62*p.y,.18+.35*(1.-p.x),1.); }');
    if (!vertex || !fragment) { this.dataset.state = 'fallback'; this.dataset.paused = 'true'; return; }
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { this.dataset.state = 'fallback'; this.dataset.paused = 'true'; return; }
    gl.useProgram(program);
    const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
    const location = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(location); gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
    this.timeLocation = gl.getUniformLocation(program, 't'); this.frame = 0; this.sync();
  }
  resize() { const rect = this.getBoundingClientRect(); const cap = Number(this.dataset.maxDpr || this.getAttribute('max-dpr') || 2); const dpr = Math.min(window.devicePixelRatio || 1, Number.isFinite(cap) && cap > 0 ? cap : 2); this.canvas.width = Math.max(1, Math.round(rect.width * dpr)); this.canvas.height = Math.max(1, Math.round(rect.height * dpr)); this.gl?.viewport(0, 0, this.canvas.width, this.canvas.height); }
  sync() { const paused = !this.visible || this.hidden; this.dataset.paused = String(paused); if (!this.gl || this.reduced.matches || paused) { if (this.frame) cancelAnimationFrame(this.frame); this.frame = 0; if (this.reduced.matches || !this.gl) this.dataset.state = 'fallback'; return; } this.dataset.state = 'webgl'; this.resize(); this.frame = requestAnimationFrame(() => { this.gl.uniform1f(this.timeLocation, performance.now() / 1000); this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4); this.sync(); }); }
  disconnectedCallback() { this.io?.disconnect(); document.removeEventListener('visibilitychange', this.onVisibility); if (this.frame) cancelAnimationFrame(this.frame); }
}
customElements.define('yuan-scroll-steps', YuanScrollSteps);
customElements.define('yuan-cta', YuanCta);
customElements.define('yuan-footer', YuanFooter);
customElements.define('yuan-shader-surface', YuanShaderSurface);
if (typeof window !== 'undefined') window.YuanUI = { YuanScrollSteps, YuanCta, YuanFooter, YuanShaderSurface };
