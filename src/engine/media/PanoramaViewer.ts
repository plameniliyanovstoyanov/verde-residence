const VERTEX = `
attribute vec2 position;
varying vec2 vUv;
void main() {
  vUv = position;
  gl_Position = vec4(position, 0.0, 1.0);
}`;

const FRAGMENT = `
precision highp float;
varying vec2 vUv;
uniform sampler2D pano;
uniform float yaw;
uniform float pitch;
uniform float tanHalfFov;
uniform float aspect;
const float PI = 3.141592653589793;
void main() {
  vec3 dir = normalize(vec3(vUv.x * tanHalfFov * aspect, vUv.y * tanHalfFov, -1.0));
  float cp = cos(pitch), sp = sin(pitch);
  dir = vec3(dir.x, dir.y * cp + dir.z * sp, -dir.y * sp + dir.z * cp);
  float cy = cos(yaw), sy = sin(yaw);
  dir = vec3(dir.x * cy + dir.z * sy, dir.y, -dir.x * sy + dir.z * cy);
  float u = fract(atan(dir.x, -dir.z) / (2.0 * PI) + 0.5);
  float v = acos(clamp(dir.y, -1.0, 1.0)) / PI;
  gl_FragColor = texture2D(pano, vec2(u, v));
}`;

export interface PanoramaView {
  yawDeg: number;
  pitchDeg: number;
  fovDeg: number;
}

export function clampView(view: PanoramaView): PanoramaView {
  return {
    yawDeg: ((((view.yawDeg + 180) % 360) + 360) % 360) - 180,
    pitchDeg: Math.max(-85, Math.min(85, view.pitchDeg)),
    fovDeg: Math.max(35, Math.min(100, view.fovDeg)),
  };
}

export class PanoramaUnsupportedError extends Error {}

/**
 * Minimal equirectangular viewer. Only used for assets declared as genuine 2:1 panoramas;
 * the default experience never depends on it.
 */
export class PanoramaViewer {
  private readonly gl: WebGLRenderingContext;
  private readonly program: WebGLProgram;
  private readonly texture: WebGLTexture;
  private readonly buffer: WebGLBuffer;
  private view: PanoramaView;
  private raf = 0;
  private dragging: { x: number; y: number; view: PanoramaView } | null = null;
  private readonly abort = new AbortController();
  private lost = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    image: HTMLImageElement,
    initial: Partial<PanoramaView> = {},
    private readonly onContextLost: () => void = () => undefined,
  ) {
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) throw new PanoramaUnsupportedError("WebGL is not available");
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    if (image.naturalWidth > max) throw new PanoramaUnsupportedError(`Panorama ${image.naturalWidth}px exceeds GPU texture limit ${max}px`);
    this.gl = gl;
    this.view = clampView({ yawDeg: 0, pitchDeg: 0, fovDeg: 75, ...initial });
    this.program = this.link();
    const buffer = gl.createBuffer();
    const texture = gl.createTexture();
    if (!buffer || !texture) throw new PanoramaUnsupportedError("Could not allocate GPU resources");
    this.buffer = buffer;
    this.texture = texture;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    this.bindInput();
    this.requestRender();
  }

  getView(): PanoramaView {
    return this.view;
  }

  setView(view: Partial<PanoramaView>): void {
    this.view = clampView({ ...this.view, ...view });
    this.requestRender();
  }

  resize(cssWidth: number, cssHeight: number, devicePixelRatio: number): void {
    const dpr = Math.min(devicePixelRatio, 2);
    this.canvas.width = Math.round(cssWidth * dpr);
    this.canvas.height = Math.round(cssHeight * dpr);
    this.requestRender();
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.abort.abort();
    if (!this.lost) {
      this.gl.deleteTexture(this.texture);
      this.gl.deleteBuffer(this.buffer);
      this.gl.deleteProgram(this.program);
    }
  }

  private requestRender(): void {
    if (this.raf || this.lost) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.render();
    });
  }

  private render(): void {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const position = gl.getAttribLocation(this.program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(gl.getUniformLocation(this.program, "yaw"), (this.view.yawDeg * Math.PI) / 180);
    gl.uniform1f(gl.getUniformLocation(this.program, "pitch"), (this.view.pitchDeg * Math.PI) / 180);
    gl.uniform1f(gl.getUniformLocation(this.program, "tanHalfFov"), Math.tan((this.view.fovDeg * Math.PI) / 360));
    gl.uniform1f(gl.getUniformLocation(this.program, "aspect"), this.canvas.width / Math.max(1, this.canvas.height));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private link(): WebGLProgram {
    const gl = this.gl;
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) throw new PanoramaUnsupportedError("Shader allocation failed");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new PanoramaUnsupportedError(gl.getShaderInfoLog(shader) ?? "Shader error");
      return shader;
    };
    const program = gl.createProgram();
    if (!program) throw new PanoramaUnsupportedError("Program allocation failed");
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new PanoramaUnsupportedError(gl.getProgramInfoLog(program) ?? "Link error");
    return program;
  }

  private bindInput(): void {
    const { signal } = this.abort;
    const canvas = this.canvas;
    canvas.addEventListener(
      "pointerdown",
      (event) => {
        canvas.setPointerCapture(event.pointerId);
        this.dragging = { x: event.clientX, y: event.clientY, view: this.view };
      },
      { signal },
    );
    canvas.addEventListener(
      "pointermove",
      (event) => {
        if (!this.dragging) return;
        const degPerPx = this.view.fovDeg / Math.max(1, canvas.clientHeight);
        this.setView({
          yawDeg: this.dragging.view.yawDeg - (event.clientX - this.dragging.x) * degPerPx,
          pitchDeg: this.dragging.view.pitchDeg + (event.clientY - this.dragging.y) * degPerPx,
        });
      },
      { signal },
    );
    const end = () => {
      this.dragging = null;
    };
    canvas.addEventListener("pointerup", end, { signal });
    canvas.addEventListener("pointercancel", end, { signal });
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        this.setView({ fovDeg: this.view.fovDeg + event.deltaY * 0.05 });
      },
      { signal, passive: false },
    );
    canvas.addEventListener(
      "keydown",
      (event) => {
        const step = 5;
        const moves: Record<string, Partial<PanoramaView>> = {
          ArrowLeft: { yawDeg: this.view.yawDeg - step },
          ArrowRight: { yawDeg: this.view.yawDeg + step },
          ArrowUp: { pitchDeg: this.view.pitchDeg + step },
          ArrowDown: { pitchDeg: this.view.pitchDeg - step },
          "+": { fovDeg: this.view.fovDeg - step },
          "-": { fovDeg: this.view.fovDeg + step },
        };
        const move = moves[event.key];
        if (!move) return;
        event.preventDefault();
        this.setView(move);
      },
      { signal },
    );
    canvas.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        this.lost = true;
        this.onContextLost();
      },
      { signal },
    );
  }
}
