#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const SCRIPT_DIR = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2);
const flag = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : fallback;
};
const KIT = flag('kit', path.join(SCRIPT_DIR, '..', '..', 'Austin_Mosque_Detail_Review', '1_125_OPEN_BOX_ROOF_MODULES_FINAL'));
const PLANS = flag('plans', path.join(SCRIPT_DIR, 'masjid-plans.json'));
const OUT = flag('out', path.join(SCRIPT_DIR, '..', 'public', 'masjid-bricks.bin'));
const FT_PER_BRICK = parseFloat(flag('ft', '0.58'));
const FT_PER_MM = 125 / 304.8;
const VOXEL = FT_PER_BRICK / FT_PER_MM;

const BASE = 0, WALL = 1, TRIM = 2, ROOF = 3, WINDOW = 4, MINARET = 5, DOME = 6, COPPER = 7;
const INTERIOR = 8, FLOOR = 9, PILLAR = 10, GALLERY = 11;

function readStl(file) {
    const buf = fs.readFileSync(file);
    const n = buf.readUInt32LE(80);
    if (buf.length !== 84 + n * 50) throw new Error(`${file} is not a binary STL`);
    const tris = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) tris[i * 9 + k] = buf.readFloatLE(84 + i * 50 + 12 + k * 4);
    return tris;
}

function bounds(tris) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < tris.length; v += 3) for (let a = 0; a < 3; a++) {
        if (tris[v + a] < min[a]) min[a] = tris[v + a];
        if (tris[v + a] > max[a]) max[a] = tris[v + a];
    }
    return { min, max };
}

const manifest = JSON.parse(fs.readFileSync(path.join(KIT, 'MANIFEST.json'), 'utf8'));
const findPart = (name) => {
    const repaired = name.replace('_OPEN_BOX.stl', '_OPEN_BOX_REPAIRED_4_FULL_WALLS.stl');
    for (const candidate of [path.join(KIT, 'Complete', repaired), path.join(KIT, 'Complete', name), path.join(KIT, name)]) {
        if (fs.existsSync(candidate)) return candidate;
    }
    throw new Error(`Missing kit part ${name}`);
};
const parts = manifest.parts.map((p) => ({
    code: p.file.match(/_(P\d[A-Z])_/)[1],
    isRoof: /_ROOF\.stl$/.test(p.file),
    description: p.description,
    tris: readStl(findPart(p.file)),
}));
console.log(`Loaded ${parts.length} kit parts, ${parts.reduce((s, p) => s + p.tris.length / 9, 0)} triangles`);

const preview = readStl(path.join(KIT, 'Austin_Masjid_1_125_ASSEMBLED_ALL_PIECES_PREVIEW_ONLY.stl'));
const env = bounds(preview);
const occupancy = (cell) => {
    const dims = env.max.map((m, a) => Math.ceil((m - env.min[a]) / cell) + 3);
    const grid = new Uint8Array(dims[0] * dims[1] * dims[2]);
    const mark = (x, y, z) => {
        const gx = Math.floor((x - env.min[0]) / cell) + 1, gy = Math.floor((y - env.min[1]) / cell) + 1, gz = Math.floor((z - env.min[2]) / cell) + 1;
        grid[(gx * dims[1] + gy) * dims[2] + gz] = 1;
    };
    for (let t = 0; t < preview.length; t += 9) {
        for (let k = 0; k < 3; k++) mark(preview[t + k * 3], preview[t + k * 3 + 1], preview[t + k * 3 + 2]);
        mark((preview[t] + preview[t + 3] + preview[t + 6]) / 3, (preview[t + 1] + preview[t + 4] + preview[t + 7]) / 3, (preview[t + 2] + preview[t + 5] + preview[t + 8]) / 3);
    }
    const dilated = new Uint8Array(grid.length);
    for (let x = 1; x < dims[0] - 1; x++) for (let y = 1; y < dims[1] - 1; y++) for (let z = 1; z < dims[2] - 1; z++) {
        if (!grid[(x * dims[1] + y) * dims[2] + z]) continue;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) dilated[((x + dx) * dims[1] + y + dy) * dims[2] + z + dz] = 1;
    }
    return { cell, dims, grid: dilated };
};
const coarse = occupancy(3);
const fine = occupancy(0.8);

function samplePoints(tris, count) {
    const n = tris.length / 9;
    const step = Math.max(1, Math.floor(n / count));
    const pts = [];
    for (let i = 0; i < n; i += step) {
        const t = i * 9;
        pts.push((tris[t] + tris[t + 3] + tris[t + 6]) / 3, (tris[t + 1] + tris[t + 4] + tris[t + 7]) / 3, (tris[t + 2] + tris[t + 5] + tris[t + 8]) / 3);
    }
    return pts;
}

function score(occ, pts, tx, ty, tz) {
    const { cell, dims, grid } = occ;
    let hit = 0;
    for (let i = 0; i < pts.length; i += 3) {
        const gx = Math.floor((pts[i] + tx - env.min[0]) / cell) + 1;
        const gy = Math.floor((pts[i + 1] + ty - env.min[1]) / cell) + 1;
        const gz = Math.floor((pts[i + 2] + tz - env.min[2]) / cell) + 1;
        if (gx < 0 || gy < 0 || gz < 0 || gx >= dims[0] || gy >= dims[1] || gz >= dims[2]) continue;
        hit += grid[(gx * dims[1] + gy) * dims[2] + gz];
    }
    return hit / (pts.length / 3);
}

function register(part, body) {
    const b = bounds(part.tris);
    const size = b.max.map((m, a) => m - b.min[a]);
    const pts = samplePoints(part.tris, 700);
    for (let i = 0; i < pts.length; i++) pts[i] -= b.min[i % 3];
    let best = { s: -1 };
    const range = body
        ? { x: [body.placed[0] - 9, body.placed[0] + body.size[0] - size[0] + 9], y: [body.placed[1] - 9, body.placed[1] + body.size[1] - size[1] + 9], z: [body.placed[2] + body.size[2] - 12, body.placed[2] + body.size[2] + 6] }
        : { x: [-3, env.max[0] - size[0] + 3], y: [-3, env.max[1] - size[1] + 3], z: [0, 1.5] };
    const step = body ? 1.5 : 3;
    for (let tx = range.x[0]; tx <= range.x[1]; tx += step) {
        for (let ty = range.y[0]; ty <= range.y[1]; ty += step) {
            for (let tz = range.z[0]; tz <= range.z[1]; tz += body ? 1.5 : 0.75) {
                const s = score(coarse, pts, tx, ty, tz);
                if (s > best.s) best = { s, tx, ty, tz };
            }
        }
    }
    const finePts = samplePoints(part.tris, 4000);
    for (let i = 0; i < finePts.length; i++) finePts[i] -= b.min[i % 3];
    best.s = score(fine, finePts, best.tx, best.ty, best.tz);
    for (const [range, step] of [[4, 1], [1, 0.25]]) {
        const c = { ...best };
        for (let dx = -range; dx <= range; dx += step) for (let dy = -range; dy <= range; dy += step) for (let dz = -range; dz <= range; dz += step) {
            if (c.tz + dz < -0.5 || (!body && c.tz + dz > 1.5)) continue;
            const s = score(fine, finePts, c.tx + dx, c.ty + dy, c.tz + dz);
            if (s > best.s) best = { s, tx: c.tx + dx, ty: c.ty + dy, tz: c.tz + dz };
        }
    }
    for (let v = 0; v < part.tris.length; v += 3) {
        part.tris[v] += best.tx - b.min[0];
        part.tris[v + 1] += best.ty - b.min[1];
        part.tris[v + 2] += best.tz - b.min[2];
    }
    part.placed = [best.tx, best.ty, best.tz];
    part.size = size;
    console.log(`  ${part.code} ${part.isRoof ? 'roof' : 'body'} placed at (${best.tx.toFixed(1)}, ${best.ty.toFixed(1)}, ${best.tz.toFixed(1)}) mm, ${(best.s * 100).toFixed(0)}% on the assembled preview`);
}
console.log('Registering kit parts against the assembled preview');
parts.filter((p) => !p.isRoof).forEach((p) => register(p));
parts.filter((p) => p.isRoof).forEach((p) => register(p, parts.find((q) => !q.isRoof && q.code === p.code)));

const PAD = 3;
const DX = Math.ceil((env.max[0] - env.min[0]) / VOXEL) + PAD * 2;
const DZ = Math.ceil((env.max[1] - env.min[1]) / VOXEL) + PAD * 2;
const DY = Math.ceil((env.max[2] - env.min[2]) / VOXEL) + PAD + 14;
const N = DX * DY * DZ;
const idx = (x, y, z) => (x * DY + y) * DZ + z;
const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < DX && y < DY && z < DZ;
const layersForFt = (ft) => Math.max(1, Math.round(ft / FT_PER_BRICK));
console.log(`Grid ${DX} x ${DY} x ${DZ}, ${FT_PER_BRICK} ft per brick`);

const solid = new Uint8Array(N);
const partOf = new Uint8Array(N);
parts.forEach((part, p) => {
    const t = part.tris;
    const columns = new Map();
    for (let o = 0; o < t.length; o += 9) {
        const ax = t[o], ay = t[o + 1], az = t[o + 2];
        const bx = t[o + 3], by = t[o + 4], bz = t[o + 5];
        const cx = t[o + 6], cy = t[o + 7], cz = t[o + 8];
        const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
        if (Math.abs(det) < 1e-14) continue;
        const gx = (x) => (x - env.min[0]) / VOXEL + PAD - 0.5;
        const gz = (y) => (env.max[1] - y) / VOXEL + PAD - 0.5;
        const x0 = Math.max(0, Math.ceil(gx(Math.min(ax, bx, cx)))), x1 = Math.min(DX - 1, Math.floor(gx(Math.max(ax, bx, cx))));
        const z0 = Math.max(0, Math.ceil(gz(Math.max(ay, by, cy)))), z1 = Math.min(DZ - 1, Math.floor(gz(Math.min(ay, by, cy))));
        for (let ix = x0; ix <= x1; ix++) {
            const px = env.min[0] + (ix - PAD + 0.5) * VOXEL;
            for (let iz = z0; iz <= z1; iz++) {
                const py = env.max[1] - (iz - PAD + 0.5) * VOXEL;
                const l1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / det;
                const l2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / det;
                const l3 = 1 - l1 - l2;
                if (l1 < 0 || l2 < 0 || l3 < 0) continue;
                const key = ix * DZ + iz;
                if (!columns.has(key)) columns.set(key, []);
                columns.get(key).push(l1 * az + l2 * bz + l3 * cz);
            }
        }
    }
    for (let o = 0; o < t.length; o += 9) {
        const e = Math.max(
            Math.hypot(t[o] - t[o + 3], t[o + 1] - t[o + 4], t[o + 2] - t[o + 5]),
            Math.hypot(t[o] - t[o + 6], t[o + 1] - t[o + 7], t[o + 2] - t[o + 8]),
            Math.hypot(t[o + 3] - t[o + 6], t[o + 4] - t[o + 7], t[o + 5] - t[o + 8])
        );
        const n = Math.max(1, Math.ceil(e / (VOXEL * 0.45)));
        for (let a = 0; a <= n; a++) for (let c = 0; c <= n - a; c++) {
            const u = a / n, v = c / n, w = 1 - u - v;
            const px = t[o] * w + t[o + 3] * u + t[o + 6] * v;
            const py = t[o + 1] * w + t[o + 4] * u + t[o + 7] * v;
            const pz = t[o + 2] * w + t[o + 5] * u + t[o + 8] * v;
            const ix = Math.floor((px - env.min[0]) / VOXEL) + PAD;
            const iz = Math.floor((env.max[1] - py) / VOXEL) + PAD;
            const iy = Math.floor((pz - env.min[2]) / VOXEL);
            if (!inside(ix, iy, iz)) continue;
            const i = idx(ix, iy, iz);
            solid[i] = 1;
            partOf[i] = p + 1;
        }
    }
    for (const [key, hits] of columns) {
        if (hits.length % 2 === 1) continue;
        hits.sort((a, b) => a - b);
        const ix = Math.floor(key / DZ), iz = key % DZ;
        for (let h = 0; h + 1 < hits.length; h += 2) {
            const y0 = Math.max(0, Math.round((hits[h] - env.min[2]) / VOXEL));
            const y1 = Math.min(DY, Math.max(y0 + 1, Math.round((hits[h + 1] - env.min[2]) / VOXEL)));
            for (let iy = y0; iy < y1; iy++) {
                const i = idx(ix, iy, iz);
                solid[i] = 1;
                partOf[i] = p + 1;
            }
        }
    }
});
const isSolid = (x, y, z) => inside(x, y, z) && solid[idx(x, y, z)] === 1;
const partAt = (i) => parts[partOf[i] - 1];

const outside = new Uint8Array(N);
const queue = new Int32Array(N);
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
{
    const blocked = new Uint8Array(N);
    for (let x = 0; x < DX; x++) for (let y = 0; y < DY; y++) for (let z = 0; z < DZ; z++) {
        if (!solid[idx(x, y, z)]) continue;
        blocked[idx(x, y, z)] = 1;
        for (const [dx, dy, dz] of DIRS) if (inside(x + dx, y + dy, z + dz)) blocked[idx(x + dx, y + dy, z + dz)] = 1;
    }
    let head = 0, tail = 0;
    const seed = (x, y, z) => {
        const i = idx(x, y, z);
        if (!blocked[i] && !outside[i]) { outside[i] = 1; queue[tail++] = i; }
    };
    for (let x = 0; x < DX; x++) for (let z = 0; z < DZ; z++) seed(x, DY - 1, z);
    for (let x = 0; x < DX; x++) for (let y = 0; y < DY; y++) { seed(x, y, 0); seed(x, y, DZ - 1); }
    for (let z = 0; z < DZ; z++) for (let y = 0; y < DY; y++) { seed(0, y, z); seed(DX - 1, y, z); }
    while (head < tail) {
        const i = queue[head++];
        const z = i % DZ, y = Math.floor(i / DZ) % DY, x = Math.floor(i / (DZ * DY));
        for (const [dx, dy, dz] of DIRS) if (inside(x + dx, y + dy, z + dz)) seed(x + dx, y + dy, z + dz);
    }
    const band = [];
    for (let i = 0; i < N; i++) {
        if (!blocked[i] || solid[i]) continue;
        const z = i % DZ, y = Math.floor(i / DZ) % DY, x = Math.floor(i / (DZ * DY));
        if (y === 0 || DIRS.some(([dx, dy, dz]) => inside(x + dx, y + dy, z + dz) && outside[idx(x + dx, y + dy, z + dz)])) band.push(i);
    }
    band.forEach((i) => { outside[i] = 1; });
}
const DEBUG_SLICE = flag('debug-slice', null);
if (DEBUG_SLICE) {
    const y = Math.round(parseFloat(DEBUG_SLICE) / FT_PER_BRICK);
    const img = Buffer.alloc(DX * DZ * 3, 255);
    for (let x = 0; x < DX; x++) for (let z = 0; z < DZ; z++) {
        const i = idx(x, y, z), k = (z * DX + x) * 3;
        const c = solid[i] ? [40, 40, 40] : outside[i] ? [255, 255, 255] : [120, 200, 255];
        img[k] = c[0]; img[k + 1] = c[1]; img[k + 2] = c[2];
    }
    fs.writeFileSync(`${OUT}.slice.ppm`, Buffer.concat([Buffer.from(`P6\n${DX} ${DZ}\n255\n`), img]));
}
const isAir = (x, y, z) => !inside(x, y, z) || outside[idx(x, y, z)] === 1;
let enclosedCount = 0;
for (let i = 0; i < N; i++) if (!solid[i] && !outside[i]) enclosedCount++;
console.log(`Enclosed interior volume: ${enclosedCount} cells`);

const top = new Int16Array(DX * DZ).fill(-1);
for (let x = 0; x < DX; x++) for (let z = 0; z < DZ; z++) {
    for (let y = DY - 1; y >= 0; y--) if (solid[idx(x, y, z)]) { top[x * DZ + z] = y; break; }
}
const heights = Array.from(top).filter((h) => h >= 0).sort((a, b) => a - b);
const mainTop = heights[Math.floor(heights.length * 0.97)];
const tower = new Uint8Array(DX * DZ);
let towerTop = 0;
for (let i = 0; i < DX * DZ; i++) if (top[i] >= mainTop + layersForFt(4)) { tower[i] = 1; towerTop = Math.max(towerTop, top[i]); }
const towerMask = new Uint8Array(DX * DZ);
for (let x = 0; x < DX; x++) for (let z = 0; z < DZ; z++) {
    if (!tower[x * DZ + z]) continue;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (x + dx >= 0 && z + dz >= 0 && x + dx < DX && z + dz < DZ) towerMask[(x + dx) * DZ + z + dz] = 1;
    }
}
const domeFrom = towerTop - Math.round((towerTop - mainTop) * 0.34);
let spireX = 0, spireZ = 0, spireN = 0;
for (let x = 0; x < DX; x++) for (let z = 0; z < DZ; z++) {
    if (towerMask[x * DZ + z] && solid[idx(x, towerTop, z)]) { spireX += x; spireZ += z; spireN++; }
}
const spireTop = Math.min(DY - 1, Math.max(Math.round((env.max[2] - env.min[2]) / VOXEL) - 1, towerTop + layersForFt(7)));
if (spireN > 0) {
    spireX = Math.round(spireX / spireN);
    spireZ = Math.round(spireZ / spireN);
    for (let y = towerTop + 1; y <= spireTop; y++) {
        solid[idx(spireX, y, spireZ)] = 1;
        outside[idx(spireX, y, spireZ)] = 0;
    }
    top[spireX * DZ + spireZ] = spireTop;
}
console.log(`Main parapet ${(mainTop * FT_PER_BRICK).toFixed(1)} ft, minaret ${(towerTop * FT_PER_BRICK).toFixed(1)} ft, spire tip ${(spireTop * FT_PER_BRICK).toFixed(1)} ft`);

const baseLayers = layersForFt(3);
const secondLayer = layersForFt(20);
const interior = new Uint8Array(N);
const opening = new Uint8Array(N);
const enclosed = (x, y, z) => inside(x, y, z) && !solid[idx(x, y, z)] && !outside[idx(x, y, z)];

if (fs.existsSync(PLANS)) {
    const plans = JSON.parse(fs.readFileSync(PLANS, 'utf8'));
    const toCells = (pt) => pt / plans.ptPerFt / FT_PER_BRICK;
    const ground = plans.floors[0].walls;
    const all = plans.floors.flatMap((f) => f.walls);
    const pMinX = Math.min(...all.flatMap((w) => [w[0], w[2]]));
    const pMinY = Math.min(...all.flatMap((w) => [w[1], w[3]]));

    const sliceY = layersForFt(6);
    const shell = new Uint8Array(DX * DZ);
    let mMinX = DX, mMinZ = DZ;
    for (let x = 0; x < DX; x++) for (let z = 0; z < DZ; z++) {
        if (!isSolid(x, sliceY, z)) continue;
        mMinX = Math.min(mMinX, x); mMinZ = Math.min(mMinZ, z);
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
            if (x + dx >= 0 && z + dz >= 0 && x + dx < DX && z + dz < DZ) shell[(x + dx) * DZ + z + dz] = 1;
        }
    }
    const segPoints = (segs, mapper, each) => {
        for (const [x0, y0, x1, y1] of segs) {
            const steps = Math.ceil(Math.max(Math.abs(toCells(x1 - x0)), Math.abs(toCells(y1 - y0))) * 2) + 1;
            for (let k = 0; k <= steps; k++) {
                const [cx, cz] = mapper(x0 + ((x1 - x0) * k) / steps, y0 + ((y1 - y0) * k) / steps);
                const gx = Math.round(cx), gz = Math.round(cz);
                if (gx >= 0 && gz >= 0 && gx < DX && gz < DZ) each(gx, gz);
            }
        }
    };
    let best = { score: -1 };
    for (const scale of [0.97, 0.98, 0.99, 1, 1.01, 1.02, 1.03]) {
        for (let ox = -16; ox <= 16; ox++) for (let oz = -16; oz <= 16; oz++) {
            const mapper = (px, py) => [mMinX + ox + toCells(px - pMinX) * scale, mMinZ + oz + toCells(py - pMinY) * scale];
            let s = 0;
            segPoints(ground, mapper, (gx, gz) => { s += shell[gx * DZ + gz]; });
            if (s > best.score) best = { score: s, scale, ox, oz, mapper };
        }
    }
    console.log(`Plans aligned to the kit (scale ${best.scale}, offset ${best.ox}, ${best.oz})`);

    const wallMask = (segs) => {
        const mask = new Uint8Array(DX * DZ);
        segPoints(segs, best.mapper, (gx, gz) => { mask[gx * DZ + gz] = 1; });
        return (x, z, r) => {
            for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
                const nx = x + dx, nz = z + dz;
                if (nx >= 0 && nz >= 0 && nx < DX && nz < DZ && mask[nx * DZ + nz]) return true;
            }
            return false;
        };
    };
    const nearGroundWall = wallMask(ground);
    const nearUpperWall = wallMask(plans.floors[1].walls);

    let windowCells = 0;
    const markOpening = (x, z, y0, y1) => {
        for (let y = y0; y <= y1; y++) {
            for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
                const nx = x + dx, nz = z + dz;
                if (!isSolid(nx, y, nz)) continue;
                const i = idx(nx, y, nz);
                if (partAt(i)?.isRoof || opening[i]) continue;
                opening[i] = 1;
                windowCells++;
            }
        }
    };
    const ringAt = (y, each) => {
        for (let x = 0; x < DX; x++) for (let z = 0; z < DZ; z++) {
            if (!isSolid(x, y, z)) continue;
            if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => isAir(x + dx, y, z + dz))) continue;
            each(x, z);
        }
    };
    ringAt(sliceY, (x, z) => {
        if (nearGroundWall(x, z, 2)) return;
        const isTall = top[x * DZ + z] > layersForFt(30);
        markOpening(x, z, layersForFt(2), layersForFt(isTall ? 12 : 10));
    });
    ringAt(layersForFt(25), (x, z) => {
        if (top[x * DZ + z] < layersForFt(30) || nearUpperWall(x, z, 2)) return;
        markOpening(x, z, layersForFt(23), layersForFt(29));
    });
    console.log(`Cut ${windowCells} window cells from the plan openings and window schedule`);

    const roofUnder = new Int16Array(DX * DZ).fill(-1);
    for (let x = 0; x < DX; x++) for (let z = 0; z < DZ; z++) {
        for (let y = baseLayers + 1; y < DY; y++) {
            if (solid[idx(x, y, z)]) roofUnder[x * DZ + z] = y - 1;
            else if (outside[idx(x, y, z)]) break;
        }
    }
    let placed = 0;
    const place = (x, y, z, kind) => {
        const i = idx(x, y, z);
        if (interior[i] || !enclosed(x, y, z)) return;
        interior[i] = kind;
        placed++;
    };
    plans.floors.forEach((floor, f) => {
        const y0 = f === 0 ? baseLayers + 1 : secondLayer + 1;
        const yCap = f === 0 ? secondLayer - 1 : DY - 1;
        const raise = (kind) => (gx, gz) => {
            const ceiling = Math.min(yCap, roofUnder[gx * DZ + gz]);
            for (let y = y0; y <= ceiling; y++) place(gx, y, gz, kind);
        };
        segPoints(floor.walls, best.mapper, raise(INTERIOR));
        segPoints(floor.columns, best.mapper, raise(PILLAR));
    });
    for (let x = 0; x < DX; x++) for (let z = 0; z < DZ; z++) {
        for (let y = 0; y <= baseLayers + 2; y++) {
            if (enclosed(x, y, z)) { place(x, y, z, FLOOR); break; }
        }
    }
    const reach = layersForFt(12);
    for (let x = 0; x < DX; x++) for (let z = 0; z < DZ; z++) {
        if (roofUnder[x * DZ + z] <= secondLayer + layersForFt(6)) continue;
        if (nearUpperWall(x, z, reach)) place(x, secondLayer, z, GALLERY);
    }
    console.log(`Added ${placed} interior cells from the floor plans`);
}

const isRecessed = (x, y, z, dx, dz) => {
    const ox = x + dx, oz = z + dz, px = dz, pz = dx;
    let lateral = 0, vertical = 0;
    for (const s of [1, -1]) {
        for (let k = 1; k <= 3; k++) if (isSolid(ox + px * s * k, y, oz + pz * s * k) || isSolid(ox + dx + px * s * k, y, oz + dz + pz * s * k)) { lateral++; break; }
        for (let k = 1; k <= 3; k++) if (isSolid(ox, y + s * k, oz) || isSolid(ox + dx, y + s * k, oz + dz)) { vertical++; break; }
    }
    return lateral === 2 && vertical >= 1;
};

const out = [];
const counts = new Array(12).fill(0);
const crenelLayers = layersForFt(2.4);
for (let x = 0; x < DX; x++) for (let y = 0; y < DY; y++) for (let z = 0; z < DZ; z++) {
    const i = idx(x, y, z);
    if (!solid[i]) continue;
    const airUp = isAir(x, y + 1, z);
    const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => isAir(x + dx, y, z + dz));
    if (!airUp && sides.length === 0) continue;
    const col = x * DZ + z;
    const part = partAt(i);
    let color = WALL;
    if (towerMask[col] && y >= baseLayers) {
        if (y > towerTop || (sides.length === 4 && y > domeFrom)) color = COPPER;
        else if (y >= domeFrom) color = DOME;
        else color = airUp || y % layersForFt(6) === 0 ? TRIM : MINARET;
    } else if (y < baseLayers) {
        color = BASE;
    } else if (opening[i] && sides.length > 0) {
        color = WINDOW;
    } else if (part?.isRoof && airUp && sides.length === 0) {
        color = ROOF;
    } else if (part?.isRoof && top[col] - y < crenelLayers * 2) {
        color = TRIM;
    } else if (sides.length > 0 && top[col] - y < crenelLayers) {
        color = TRIM;
    } else if (airUp && sides.length === 0) {
        color = ROOF;
    } else if (airUp) {
        color = TRIM;
    } else if (sides.some(([dx, dz]) => isRecessed(x, y, z, dx, dz))) {
        color = WINDOW;
    } else if (sides.some(([dx, dz]) => !isAir(x + dx, y + 1, z + dz))) {
        color = TRIM;
    }
    counts[color]++;
    out.push(x, y, z, color, Math.floor(Math.random() * 256));
}

const COARSE = 2;
const PRIORITY = { [PILLAR]: 3, [INTERIOR]: 2, [GALLERY]: 1, [FLOOR]: 1 };
for (let x = 0; x < DX; x += COARSE) for (let y = 0; y < DY; y += COARSE) for (let z = 0; z < DZ; z += COARSE) {
    let kind = 0;
    for (let dx = 0; dx < COARSE; dx++) for (let dy = 0; dy < COARSE; dy++) for (let dz = 0; dz < COARSE; dz++) {
        if (!inside(x + dx, y + dy, z + dz)) continue;
        const k = interior[idx(x + dx, y + dy, z + dz)];
        if (k && (PRIORITY[k] || 0) > (PRIORITY[kind] || 0)) kind = k;
    }
    if (!kind) continue;
    const color = kind === GALLERY ? FLOOR : kind;
    counts[color]++;
    out.push(x, y, z, color | ((COARSE - 1) << 4), Math.floor(Math.random() * 256));
}

const count = out.length / 5;
const buf = Buffer.alloc(16 + count * 8);
buf.write('MBRK', 0, 'ascii');
buf.writeUInt32LE(count, 4);
buf.writeUInt16LE(DX, 8);
buf.writeUInt16LE(DY, 10);
buf.writeUInt16LE(DZ, 12);
buf.writeUInt16LE(Math.round(FT_PER_BRICK * 1000), 14);
for (let i = 0; i < count; i++) {
    const o = 16 + i * 8;
    buf.writeUInt16LE(out[i * 5], o);
    buf.writeUInt16LE(out[i * 5 + 1], o + 2);
    buf.writeUInt16LE(out[i * 5 + 2], o + 4);
    buf.writeUInt8(out[i * 5 + 3], o + 6);
    buf.writeUInt8(out[i * 5 + 4], o + 7);
}
fs.writeFileSync(OUT, buf);
console.log(`Colors base/wall/trim/roof/window/minaret/dome/copper/interior/floor/pillar: ${counts.slice(0, 11).join(' / ')}`);
console.log(`Wrote ${count} bricks to ${OUT} (${(buf.length / 1024).toFixed(0)} KB)`);
