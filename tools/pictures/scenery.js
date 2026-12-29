// Runs in a page: paints the mountain lake for every time of day, and the dark pines that frame it.
// The mountains are not photos. The graphics card follows a ray of light for every point (see scenery.glsl).

/** Direction and colour of the light. The sky stays empty: the app draws a living sky behind the picture. */
const TIMES = {
    dawn: { uSun: [0.78, 0.24, -0.10], uSunCol: [3.3, 1.75, 1.05], uSky: [0.34, 0.42, 0.66], uFog: [0.50, 0.46, 0.56], uFogSun: [1.0, 0.66, 0.50], uWater: [0.030, 0.050, 0.070], uUp: [0, 0, 0], uSnow: 1.25, uFogK: 1.0 },
    day: { uSun: [-0.60, 0.55, -0.42], uSunCol: [1.95, 1.80, 1.55], uSky: [0.30, 0.48, 0.66], uFog: [0.46, 0.66, 0.74], uFogSun: [0.60, 0.76, 0.80], uWater: [0.010, 0.062, 0.074], uUp: [0, 0, 0], uSnow: 1.35, uFogK: 0.75 },
    dusk: { uSun: [-0.80, 0.20, -0.06], uSunCol: [3.2, 1.30, 0.74], uSky: [0.32, 0.28, 0.56], uFog: [0.36, 0.26, 0.42], uFogSun: [0.98, 0.50, 0.38], uWater: [0.026, 0.024, 0.056], uUp: [0, 0, 0], uSnow: 1.25, uFogK: 1.0 },
    night: { uSun: [0.55, 0.50, -0.42], uSunCol: [0.24, 0.35, 0.46], uSky: [0.030, 0.062, 0.088], uFog: [0.012, 0.046, 0.056], uFogSun: [0.016, 0.056, 0.066], uWater: [0.003, 0.012, 0.016], uUp: [0.010, 0.120, 0.088], uSnow: 1.15, uFogK: 0.8 },
};
const LANDSCAPE = 1.3; // another number gives other mountains
const TILE = 160;      // small pieces, so the graphics card is never busy for long

function program(gl, source) {
    const shader = (type, text) => {
        const made = gl.createShader(type);
        gl.shaderSource(made, text);
        gl.compileShader(made);
        if (!gl.getShaderParameter(made, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(made));
        return made;
    };
    const made = gl.createProgram();
    gl.attachShader(made, shader(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0,1);}'));
    gl.attachShader(made, shader(gl.FRAGMENT_SHADER, source));
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made));
    return made;
}

/** @param {number} fine - rays for each pixel, in both directions */
window.paintLake = (source, time, width, height, fine) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: true, alpha: true, antialias: false });
    const lake = program(gl, source);
    gl.useProgram(lake);
    const place = (name) => gl.getUniformLocation(lake, name);
    gl.uniform2f(place('uRes'), width, height);
    gl.uniform1f(place('uAA'), fine);
    gl.uniform1f(place('uSeed'), LANDSCAPE);
    for (const [name, value] of Object.entries(TIMES[time])) {
        if (!Array.isArray(value)) gl.uniform1f(place(name), value);
        else gl.uniform3f(place(name), ...(name === 'uSun' ? value.map((n) => n / Math.hypot(...value)) : value));
    }
    gl.viewport(0, 0, width, height);
    gl.enable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    const point = new Uint8Array(4);
    for (let y = 0; y < height; y += TILE) {
        for (let x = 0; x < width; x += TILE) {
            gl.scissor(x, y, TILE, TILE);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, point); // waits until this piece is ready
        }
    }
    return canvas;
};

/** Pines and grass at the sides. Only the shape matters, the app gives it a colour. */
window.paintPines = (width, height) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const pen = canvas.getContext('2d');
    const unit = width / 2560;
    let seed = 7; // always the same trees
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const between = (low, high) => low + (high - low) * random();
    pen.strokeStyle = pen.fillStyle = '#000';
    pen.lineCap = 'round';

    function pine(x, foot, tall, lean) {
        const top = foot - tall;
        const at = (t) => x + lean * tall * t * t;
        pen.beginPath();
        pen.moveTo(at(0) - tall * 0.012, foot);
        pen.lineTo(at(1), top - tall * 0.012);
        pen.lineTo(at(0) + tall * 0.012, foot);
        pen.fill();
        // Branches from the top to the foot, each with needles
        for (let down = 0.012; down < 1; down += between(0.55, 1.35) * (0.011 + 0.010 * down) * Math.max(1, 700 * unit / tall * 0.62)) {
            const wide = Math.pow(down, 0.74);
            const soft = Math.min(1, 0.16 + down * 2.4);
            for (const side of [-1, 1]) {
                if (random() < 0.05 + 0.12 * down) continue;
                const y = top + (down + between(-0.006, 0.006)) * tall * 0.93;
                const from = at(1 - down * 0.93);
                const long = tall * (0.006 + 0.185 * wide) * between(0.55, 1.15);
                const tilt = -0.55 + 1.05 * Math.min(1, down * 1.7);
                const [endX, endY] = [from + side * long, y + long * tilt * between(0.75, 1.2) + long * 0.10];
                const [bendX, bendY] = [from + side * long * 0.5, y + long * tilt * 0.15];
                pen.lineWidth = Math.max(1.1 * unit, tall * 0.0034 * soft);
                pen.beginPath();
                pen.moveTo(from, y);
                pen.quadraticCurveTo(bendX, bendY, endX, endY);
                pen.stroke();
                const needles = Math.round(5 + long / (2.6 * unit));
                for (let i = 0; i < needles; i++) {
                    const t = (i + random()) / needles;
                    const u = 1 - t;
                    const needleX = u * u * from + 2 * u * t * bendX + t * t * endX;
                    const needleY = u * u * y + 2 * u * t * bendY + t * t * endY;
                    const size = tall * between(0.010, 0.027) * soft * (1.1 - 0.55 * t);
                    pen.lineWidth = between(0.9, 2.2) * unit;
                    pen.beginPath();
                    pen.moveTo(needleX, needleY);
                    pen.lineTo(needleX + side * size * between(0.2, 1), needleY + size * between(0.35, 1));
                    pen.stroke();
                    if (random() < 0.55) {
                        pen.beginPath();
                        pen.moveTo(needleX, needleY);
                        pen.lineTo(needleX + side * size * between(0.5, 1), needleY - size * between(0, 0.45));
                        pen.stroke();
                    }
                }
            }
        }
    }

    const ground = (x) => height * (1.02 - 0.17 * Math.pow(Math.max(0, (Math.abs(x / width - 0.5) * 2 - 0.42) / 0.58), 1.7));
    // [place, height, lean]
    const forest = [[0.128, 0.37, 0.02], [0.185, 0.235, -0.01], [0.222, 0.125, 0.01], [0.072, 0.61, 0.015], [0.008, 0.90, 0.02], [0.812, 0.115, 0], [0.846, 0.22, 0], [0.893, 0.40, -0.01], [0.944, 0.30, 0.01], [0.988, 0.72, -0.02]];
    for (const [x, tall, lean] of forest) pine(x * width, ground(x * width) + height * 0.02, tall * height, lean);

    pen.beginPath();
    pen.moveTo(0, height);
    for (let x = 0; x <= width; x += 6) pen.lineTo(x, ground(x) + between(-3, 3) * height / 1440);
    pen.lineTo(width + 4, ground(width));
    pen.lineTo(width + 4, height + 4);
    pen.lineTo(0, height + 4);
    pen.fill();
    for (let i = 0; i < 5200; i++) { // grass
        const left = random() < 0.5;
        const inside = Math.pow(random(), 1.25) * 0.34;
        const x = (left ? inside : 1 - inside) * width;
        const y = ground(x);
        const long = height * between(0.010, 0.042) * (1 - inside * 1.4);
        pen.lineWidth = between(1, 2.6) * unit;
        const bend = between(-0.45, 0.45) * long;
        pen.beginPath();
        pen.moveTo(x, y + 6);
        pen.quadraticCurveTo(x + bend * 0.2, y - long * 0.6, x + bend, y - long);
        pen.stroke();
    }
    return canvas;
};
