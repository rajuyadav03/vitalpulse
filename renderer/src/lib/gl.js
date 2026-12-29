/** Small helpers for WebGL 2. Programs are made in the background, so the window never stands still. */

// One triangle that covers the whole canvas.
const VERTEX = `#version 300 es
void main() { vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2. - 1., 0, 1); }`;

const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

/** @returns {Promise<{ use: Function, set: Object }>} `set` has one function for each kind of value */
export async function makeProgram(gl, fragment) {
    const program = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]].map(([type, source]) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        return shader;
    });
    gl.linkProgram(program);
    // Asking for the result too early would stop the page until it is there.
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await pause(25);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(shaders.map((shader) => gl.getShaderInfoLog(shader)).join(' ').trim() || gl.getProgramInfoLog(program) || 'The graphics stopped');
    }
    const places = {};
    const at = (name) => (places[name] ??= gl.getUniformLocation(program, name));
    return {
        use: () => gl.useProgram(program),
        set: {
            whole: (name, value) => gl.uniform1i(at(name), value),
            one: (name, value) => gl.uniform1f(at(name), value),
            ones: (name, list) => gl.uniform1fv(at(name), list),
            two: (name, x, y) => gl.uniform2f(at(name), x, y),
            three: (name, list) => gl.uniform3fv(at(name), list),
            four: (name, list) => gl.uniform4fv(at(name), list),
            turns: (name, list) => gl.uniformMatrix3fv(at(name), false, list),
        },
    };
}

/** A picture in graphics memory that a program can draw into. */
export function makeSheet(gl, width, height, { format = gl.RGBA8, smooth = true } = {}) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
    for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, smooth ? gl.LINEAR : gl.NEAREST);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { texture, target, width, height, free: () => { gl.deleteTexture(texture); gl.deleteFramebuffer(target); } };
}
