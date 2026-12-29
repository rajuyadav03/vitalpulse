// Runs in a page: draws the app icon and the icons near the clock.
// Big sizes show the night scenery of the app. Small sizes are simpler, so they stay sharp.

const PULSE = new Path2D('M-1 12.5h7.5l2.2-6 4 12 2.6-8 1.4 2h8.3');
const MINT = '#6fe9c6';

const canvas = (size) => Object.assign(document.createElement('canvas'), { width: size, height: size });

/** The pulse in a box of 24 by 24 units. */
function pulse(pen, size, width, colour) {
    pen.save();
    pen.scale(size / 24, size / 24);
    Object.assign(pen, { lineWidth: width, lineCap: 'round', lineJoin: 'round', strokeStyle: colour });
    pen.stroke(PULSE);
    pen.restore();
}

function corners(pen, size) {
    pen.beginPath();
    pen.roundRect(0, 0, size, size, size * 0.235);
    pen.clip();
}

function bigIcon(size, night) {
    const image = canvas(size);
    const pen = image.getContext('2d');
    const u = (n) => (n / 1024) * size;
    corners(pen, size);
    const sky = pen.createLinearGradient(0, 0, 0, u(760));
    [[0, '#030b14'], [0.45, '#08303a'], [0.8, '#12806a'], [1, '#2cc79a']].forEach(([at, colour]) => sky.addColorStop(at, colour));
    pen.fillStyle = sky;
    pen.fillRect(0, 0, size, size);

    // Northern lights: soft curtains, brighter at the lower edge
    const lights = canvas(size);
    const soft = lights.getContext('2d');
    for (let x = 0; x < 1024; x += 6) {
        const low = 420 + 70 * Math.sin(x / 150 + 0.6) + 34 * Math.sin(x / 61);
        const tall = 250 + 110 * Math.sin(x / 47) * Math.sin(x / 133 + 1);
        const ray = soft.createLinearGradient(0, u(low - tall), 0, u(low));
        ray.addColorStop(0, 'rgb(80 130 255 / 0)');
        ray.addColorStop(0.55, 'rgb(64 226 190 / 30%)');
        ray.addColorStop(1, 'rgb(120 255 205 / 80%)');
        soft.fillStyle = ray;
        soft.fillRect(u(x), u(low - tall), u(7), u(tall));
    }
    pen.filter = `blur(${u(13)}px)`;
    pen.drawImage(lights, 0, 0);
    pen.filter = 'none';

    let seed = 5;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 46; i++) {
        pen.fillStyle = `rgb(255 255 255 / ${20 + random() * 60}%)`;
        pen.beginPath();
        pen.arc(u(random() * 1024), u(random() * 330), u(1.2 + random() * 2.6), 0, 7);
        pen.fill();
    }

    // The mountain from the app, a little brighter, with its lake
    const wide = 1960;
    pen.filter = 'brightness(1.16) contrast(1.08) saturate(1.15)';
    pen.drawImage(night, u(512 - wide * 0.553), u(640 - wide * 0.5625 * 0.53), u(wide), u(wide * 0.5625));
    pen.filter = 'none';
    const shade = pen.createLinearGradient(0, u(560), 0, size);
    [[0, 'rgb(2 16 20 / 0)'], [0.4, 'rgb(2 16 20 / 40%)'], [1, 'rgb(2 14 18 / 86%)']].forEach(([at, colour]) => shade.addColorStop(at, colour));
    pen.fillStyle = shade;
    pen.fillRect(0, 0, size, size);

    // The heartbeat, glowing
    pen.save();
    pen.translate(0, u(122));
    pen.globalCompositeOperation = 'lighter';
    for (const [blur, width, colour] of [[64, 2.6, 'rgb(40 230 170 / 50%)'], [22, 1.7, 'rgb(80 240 190 / 60%)']]) {
        pen.filter = `blur(${u(blur)}px)`;
        pulse(pen, size, width, colour);
    }
    pen.globalCompositeOperation = 'source-over';
    pen.filter = 'none';
    pulse(pen, size, 1.35, MINT);
    pen.filter = `blur(${u(5)}px)`;
    pulse(pen, size, 0.55, '#f4fffb');
    pen.restore();
    return image;
}

/** For 16 to 48 pixels: only the pulse on a dark, green shining ground. */
function smallIcon(size) {
    const image = canvas(size);
    const pen = image.getContext('2d');
    corners(pen, size);
    const ground = pen.createLinearGradient(0, 0, 0, size);
    [[0, '#06181f'], [0.6, '#0a3a3c'], [1, '#12705c']].forEach(([at, colour]) => ground.addColorStop(at, colour));
    pen.fillStyle = ground;
    pen.fillRect(0, 0, size, size);
    pulse(pen, size, size <= 20 ? 2.9 : size <= 32 ? 2.5 : 2.2, '#7df2d0');
    return image;
}

window.icon = (size, night) => (size > 48 ? bigIcon(size, night) : smallIcon(size));

/** Mac icons have some empty space around them. */
window.macIcon = (size, night) => {
    const image = canvas(size);
    const edge = Math.round(size * 0.098);
    image.getContext('2d').drawImage(bigIcon(size - 2 * edge, night), edge, edge);
    return image;
};

/** For the bar at the top of a Mac: black, the system gives it the right colour. */
window.macTray = (size) => {
    const image = canvas(size);
    pulse(image.getContext('2d'), size, 2.4, '#000');
    return image;
};
