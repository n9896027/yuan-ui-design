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
    this.listeners = new AbortController();
    links.forEach(link => link.addEventListener('click', event => {
      event.preventDefault();
      const target = this.querySelector(`[data-yuan-step="${CSS.escape(link.dataset.yuanStepLink)}"]`);
      if (target) target.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' });
      setCurrent(link.dataset.yuanStepLink);
    }, { signal: this.listeners.signal }));
    this._yuanObserver = observer;
  }
  disconnectedCallback() { this._yuanObserver?.disconnect(); this.listeners.abort(); }
}

class YuanCta extends HTMLElement {
  connectedCallback() {
    const button = this.querySelector('button');
    const status = this.querySelector('[data-yuan-cta-status]');
    if (!button || !status) return;
    this.button = button;
    this.status = status;
    this.setState(button.dataset.state || (button.disabled ? 'disabled' : 'idle'));
    this.onClick = () => {
      if (button.disabled) return;
      this.setState('loading', this.dataset.loadingMessage || '正在处理…');
      this.dispatchEvent(new CustomEvent('yuan-cta-request', { bubbles: true, detail: { cta: this } }));
      const delay = Number(this.dataset.demoDelay);
      if (this.isConnected && this.dataset.state === 'loading' && Number.isFinite(delay) && delay >= 0) {
        this.demoTimer = window.setTimeout(() => this.setState('success', this.dataset.successMessage || '操作已完成。'), delay);
      }
    };
    button.addEventListener('click', this.onClick);
  }
  setState(state, message) {
    if (!this.button || !this.status) return;
    clearTimeout(this.demoTimer);
    const allowed = ['idle', 'loading', 'success', 'error', 'disabled'];
    const next = allowed.includes(state) ? state : 'idle';
    this.button.dataset.state = next;
    this.button.disabled = next === 'loading' || next === 'disabled';
    this.button.setAttribute('aria-busy', String(next === 'loading'));
    this.status.textContent = message ?? (next === 'idle' ? '' : this.status.textContent);
    this.dataset.state = next;
  }
  disconnectedCallback() {
    if (this.demoTimer && this.dataset.state === 'loading') this.setState('idle');
    clearTimeout(this.demoTimer);
    this.button?.removeEventListener('click', this.onClick);
  }
}

class YuanFooter extends HTMLElement {}
class YuanShaderSurface extends HTMLElement {
  connectedCallback() {
    this.canvas = this.querySelector('canvas') || document.createElement('canvas');
    if (!this.canvas.parentNode) this.append(this.canvas);
    this.fallback = this.querySelector('.yuan-shader-surface__fallback');
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.visible = false;
    this.pageHidden = document.visibilityState === 'hidden';
    this.io = new IntersectionObserver(entries => { this.visible = entries[0]?.isIntersecting ?? true; this.sync(); }, { threshold: 0.01 });
    this.io.observe(this);
    this.onVisibility = () => { this.pageHidden = document.visibilityState === 'hidden'; this.sync(); };
    document.addEventListener('visibilitychange', this.onVisibility);
    this.onMotion = () => this.start();
    this.reduced.addEventListener('change', this.onMotion);
    this.start();
  }
  start() {
    this.stop();
    if (this.hasAttribute('data-force-fallback') || this.reduced.matches) return;
    const gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) return;
    const compile = (type, source) => { const shader = gl.createShader(type); if (!shader) return null; gl.shaderSource(shader, source); gl.compileShader(shader); if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteShader(shader); return null; } return shader; };
    const program = gl.createProgram();
    if (!program) return;
    const vertex = compile(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main(){gl_Position=vec4(p,0.,1.);}');
    const fragment = compile(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform float t; out vec4 c; void main(){vec2 p=gl_FragCoord.xy/vec2(900.,500.); float wave=.5+.5*sin(t+p.x*5.+sin(p.y*8.)); c=vec4(.12+.55*wave,.25+.62*p.y,.18+.35*(1.-p.x),1.); }');
    if (!vertex || !fragment) {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      gl.deleteProgram(program);
      return;
    }
    for (const shader of [vertex, fragment]) {
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    const buffer = gl.createBuffer();
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) || !buffer) {
      gl.deleteProgram(program);
      if (buffer) gl.deleteBuffer(buffer);
      return;
    }
    this.gl = gl;
    this.program = program;
    this.buffer = buffer;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
    const location = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
    this.timeLocation = gl.getUniformLocation(program, 't');
    this.sync();
  }
  resize() {
    const rect = this.getBoundingClientRect();
    const cap = Number(this.dataset.maxDpr || this.getAttribute('max-dpr') || 2);
    const dpr = Math.min(window.devicePixelRatio || 1, Number.isFinite(cap) && cap > 0 ? cap : 2);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.gl.viewport(0, 0, width, height);
  }
  sync() {
    const paused = !this.gl || !this.visible || this.pageHidden || this.reduced.matches || this.hasAttribute('data-force-fallback');
    this.dataset.paused = String(paused);
    this.dataset.state = paused ? 'fallback' : 'webgl';
    if (paused) {
      cancelAnimationFrame(this.frame);
      this.frame = null;
      return;
    }
    if (this.frame != null) return;
    this.frame = requestAnimationFrame(time => {
      this.frame = null;
      this.resize();
      this.gl.uniform1f(this.timeLocation, time / 1000);
      this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
      this.sync();
    });
  }
  stop() {
    if (this.gl) {
      this.gl.useProgram(null);
      this.gl.deleteBuffer(this.buffer);
      this.gl.deleteProgram(this.program);
      this.gl = null;
    }
    this.sync();
  }
  disconnectedCallback() {
    this.io?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.reduced.removeEventListener('change', this.onMotion);
    this.stop();
  }
}
customElements.define('yuan-scroll-steps', YuanScrollSteps);
customElements.define('yuan-cta', YuanCta);
customElements.define('yuan-footer', YuanFooter);
customElements.define('yuan-shader-surface', YuanShaderSurface);
if (typeof window !== 'undefined') window.YuanUI = { YuanScrollSteps, YuanCta, YuanFooter, YuanShaderSurface };
