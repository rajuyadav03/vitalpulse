// Puts pictures of many sizes into one Windows icon file.
// They are stored as plain points, which every Windows program can read. Only the biggest one is a PNG.

/** @param {Buffer} points - red, green, blue, alpha of every point, from the top */
function plain(size, points) {
    const head = Buffer.alloc(40);
    head.writeUInt32LE(40, 0);
    head.writeInt32LE(size, 4);
    head.writeInt32LE(size * 2, 8); // the picture and its mask
    head.writeUInt16LE(1, 12);
    head.writeUInt16LE(32, 14);
    const colours = Buffer.alloc(size * size * 4);
    const line = Math.ceil(size / 32) * 4;
    const mask = Buffer.alloc(line * size);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const from = ((size - 1 - y) * size + x) * 4; // the file starts with the lowest line
            const to = (y * size + x) * 4;
            [colours[to], colours[to + 1], colours[to + 2], colours[to + 3]] = [points[from + 2], points[from + 1], points[from], points[from + 3]];
            if (points[from + 3] === 0) mask[y * line + (x >> 3)] |= 0x80 >> (x & 7);
        }
    }
    head.writeUInt32LE(colours.length + mask.length, 20);
    return Buffer.concat([head, colours, mask]);
}

/** @param {Array<{ size: number, png?: Buffer, points?: Buffer }>} pictures */
function ico(pictures) {
    const parts = pictures.map(({ size, png, points }) => png || plain(size, points));
    const head = Buffer.alloc(6 + 16 * pictures.length);
    head.writeUInt16LE(1, 2);
    head.writeUInt16LE(pictures.length, 4);
    let start = head.length;
    pictures.forEach(({ size }, i) => {
        const at = 6 + 16 * i;
        head[at] = head[at + 1] = size % 256; // 0 means 256
        head.writeUInt16LE(1, at + 4);
        head.writeUInt16LE(32, at + 6);
        head.writeUInt32LE(parts[i].length, at + 8);
        head.writeUInt32LE(start, at + 12);
        start += parts[i].length;
    });
    return Buffer.concat([head, ...parts]);
}

module.exports = { ico };
