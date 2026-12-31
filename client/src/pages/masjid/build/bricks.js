export const PALETTE = [
    '#c9c1b4',
    '#f6d2b2',
    '#f7f0e4',
    '#ddd8cf',
    '#6d8296',
    '#faf6ef',
    '#fdfaf4',
    '#b87333',
    '#ebe5e8',
    '#c5cfdd',
    '#f4efe8',
    '#c5cfdd',
    '#d2a43c',
];

export const SHADE_RANGE = [0.16, 0.05, 0.03, 0.04, 0.06, 0.02, 0.02, 0.1, 0.03, 0.05, 0.02, 0.05, 0.12];

export const INTERIOR_COLORS = new Set([8, 9, 10, 11]);
export const FLOOR_COLORS = new Set([9, 11]);

export const colorOf = (packed) => packed & 15;
export const sizeOf = (packed) => (packed >> 4) + 1;

const STONE = 0;
const WALL = 1;
const BAND = 2;
const DOME = 6;
const FINIAL = 7;

export function bricksFromSolid(solid, dims) {
    const [DX, DY, DZ] = dims;
    const idx = (x, y, z) => (x * DY + y) * DZ + z;
    const at = (x, y, z) =>
        x >= 0 && y >= 0 && z >= 0 && x < DX && y < DY && z < DZ && solid[idx(x, y, z)] === 1;

    const area = new Array(DY).fill(0);
    for (let x = 0; x < DX; x++)
        for (let y = 0; y < DY; y++)
            for (let z = 0; z < DZ; z++) if (at(x, y, z)) area[y]++;
    const maxArea = Math.max(...area);
    let roof = DY - 1;
    while (roof > 0 && area[roof] < maxArea * 0.35) roof--;
    const plinth = Math.max(1, Math.round(DY * 0.05));
    const finialFrom = DY - Math.max(2, Math.round(DY * 0.04));

    const out = [];
    for (let x = 0; x < DX; x++) {
        for (let y = 0; y < DY; y++) {
            for (let z = 0; z < DZ; z++) {
                if (!at(x, y, z)) continue;
                if (
                    at(x + 1, y, z) && at(x - 1, y, z) &&
                    at(x, y + 1, z) && at(x, y - 1, z) &&
                    at(x, y, z + 1) && at(x, y, z - 1)
                ) continue;
                const sideOpen = !at(x + 1, y, z) || !at(x - 1, y, z) || !at(x, y, z + 1) || !at(x, y, z - 1);
                const isSpire = !at(x + 1, y, z) && !at(x - 1, y, z) && !at(x, y, z + 1) && !at(x, y, z - 1);
                let color = WALL;
                if (y < plinth) color = STONE;
                else if (y >= roof - 1 && y <= roof) color = sideOpen ? BAND : WALL;
                else if (y > roof) color = isSpire || y >= finialFrom ? FINIAL : DOME;
                out.push(x, y, z, color, Math.floor(Math.random() * 256));
            }
        }
    }
    return { dims, count: out.length / 5, data: Uint16Array.from(out) };
}

export function edgeCells(bricks) {
    const [DX, DY, DZ] = bricks.dims;
    const occupied = new Uint8Array(DX * DY * DZ);
    const at = (x, y, z) =>
        x >= 0 && y >= 0 && z >= 0 && x < DX && y < DY && z < DZ && occupied[(x * DY + y) * DZ + z] === 1;
    const cells = [];
    for (let i = 0; i < bricks.count; i++) {
        const [x, y, z, packed] = bricks.data.subarray(i * 5, i * 5 + 4);
        if (INTERIOR_COLORS.has(colorOf(packed))) continue;
        const size = sizeOf(packed);
        for (let dx = 0; dx < size; dx++)
            for (let dy = 0; dy < size; dy++)
                for (let dz = 0; dz < size; dz++) {
                    if (x + dx >= DX || y + dy >= DY || z + dz >= DZ) continue;
                    occupied[((x + dx) * DY + y + dy) * DZ + z + dz] = 1;
                    cells.push(x + dx, y + dy, z + dz);
                }
    }
    const edges = [];
    for (let i = 0; i < cells.length; i += 3) {
        const [x, y, z] = [cells[i], cells[i + 1], cells[i + 2]];
        const openAxes =
            (!at(x - 1, y, z) || !at(x + 1, y, z)) +
            (!at(x, y - 1, z) || !at(x, y + 1, z)) +
            (!at(x, y, z - 1) || !at(x, y, z + 1));
        if (openAxes >= 2) edges.push(x, y, z);
    }
    return edges;
}

function parseBin(buffer) {
    const view = new DataView(buffer);
    const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
    if (magic !== 'MBRK') throw new Error('Not a brick file');
    const count = view.getUint32(4, true);
    const dims = [view.getUint16(8, true), view.getUint16(10, true), view.getUint16(12, true)];
    const ftPerBrick = view.getUint16(14, true) / 1000 || 1;
    const data = new Uint16Array(count * 5);
    for (let i = 0; i < count; i++) {
        const o = 16 + i * 8;
        data[i * 5] = view.getUint16(o, true);
        data[i * 5 + 1] = view.getUint16(o + 2, true);
        data[i * 5 + 2] = view.getUint16(o + 4, true);
        data[i * 5 + 3] = view.getUint8(o + 6);
        data[i * 5 + 4] = view.getUint8(o + 7);
    }
    return { dims, count, data, ftPerBrick };
}

export function proceduralMasjid() {
    const DX = 52;
    const DY = 44;
    const DZ = 40;
    const solid = new Uint8Array(DX * DY * DZ);
    const set = (x, y, z) => {
        if (x >= 0 && y >= 0 && z >= 0 && x < DX && y < DY && z < DZ) solid[(x * DY + y) * DZ + z] = 1;
    };
    const clear = (x, y, z) => {
        if (x >= 0 && y >= 0 && z >= 0 && x < DX && y < DY && z < DZ) solid[(x * DY + y) * DZ + z] = 0;
    };

    for (let x = 0; x < DX; x++) for (let z = 0; z < DZ; z++) for (let y = 0; y < 2; y++) set(x, y, z);

    const hx0 = 8, hx1 = 43, hz0 = 6, hz1 = 35, wallTop = 17;
    for (let y = 2; y < wallTop; y++) {
        for (let x = hx0; x <= hx1; x++) for (let z = hz0; z <= hz1; z++) {
            if (x === hx0 || x === hx1 || z === hz0 || z === hz1) set(x, y, z);
        }
    }
    for (let x = hx0; x <= hx1; x++) for (let z = hz0; z <= hz1; z++) {
        set(x, wallTop, z);
        set(x, wallTop + 1, z);
    }

    const arch = (cx, w, h, carve) => {
        for (let dx = -w; dx <= w; dx++) {
            const top = 4 + h - Math.round((dx * dx) / (w + 0.5));
            for (let y = 4; y <= top; y++) carve(cx + dx, y);
        }
    };
    for (let cx = hx0 + 5; cx <= hx1 - 4; cx += 6) {
        if (Math.abs(cx - 25.5) < 4) continue;
        arch(cx, 1, 6, (x, y) => { clear(x, y, hz0); clear(x, y, hz1); });
    }
    for (let cz = hz0 + 5; cz <= hz1 - 4; cz += 6) {
        arch(cz, 1, 6, (z, y) => { clear(hx0, y, z); clear(hx1, y, z); });
    }

    for (let x = 21; x <= 30; x++) for (let z = hz0 - 3; z <= hz0; z++) for (let y = 2; y <= 22; y++) {
        if (x === 21 || x === 30 || z === hz0 - 3 || y >= 20) set(x, y, z);
    }
    arch(25.5, 2, 12, (x, y) => { for (let z = hz0 - 3; z <= hz0; z++) clear(Math.round(x), y, z); });

    const dcx = 25.5, dcz = 20.5, r = 11;
    for (let x = 0; x < DX; x++) for (let z = 0; z < DZ; z++) {
        const d = Math.hypot(x - dcx, z - dcz);
        for (let y = wallTop + 2; y < wallTop + 4; y++) if (d <= r && d > r - 1.6) set(x, y, z);
        for (let y = wallTop + 4; y < DY; y++) {
            const dy = (y - (wallTop + 4)) * 1.15;
            const rr = Math.hypot(d, dy);
            if (rr <= r && rr > r - 1.6) set(x, y, z);
        }
    }
    const domeTop = wallTop + 4 + Math.floor(r / 1.15);
    for (let y = domeTop; y < Math.min(DY, domeTop + 4); y++) {
        set(Math.floor(dcx), y, Math.floor(dcz));
        set(Math.ceil(dcx), y, Math.ceil(dcz));
    }

    const minaret = (mx, mz) => {
        for (let x = mx - 4; x <= mx + 4; x++) for (let z = mz - 4; z <= mz + 4; z++) {
            const d = Math.hypot(x - mx, z - mz);
            for (let y = 2; y < 33; y++) if (d <= 2.4) set(x, y, z);
            for (let y = 24; y < 26; y++) if (d <= 3.6) set(x, y, z);
            for (let y = 33; y < 39; y++) if (d <= 2.4 * (1 - (y - 33) / 6)) set(x, y, z);
        }
        for (let y = 39; y < 42; y++) set(mx, y, mz);
    };
    minaret(4, 4);
    minaret(47, 4);

    return bricksFromSolid(solid, [DX, DY, DZ]);
}

const brickCache = new Map();

export function loadBricks(url) {
    if (!brickCache.has(url)) brickCache.set(url, fetchBricks(url));
    return brickCache.get(url);
}

async function fetchBricks(url) {
    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(String(res.status));
        const type = res.headers.get('content-type') || '';
        if (type.includes('text/html')) throw new Error('missing');
        return parseBin(await res.arrayBuffer());
    } catch (e) {
        return proceduralMasjid();
    }
}
