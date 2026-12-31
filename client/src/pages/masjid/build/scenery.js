import * as THREE from 'three';

const ZENITH = new THREE.Color('#2c67ae');
const HORIZON = new THREE.Color('#96bddf');

const seeded = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
};

function grassTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#86ad5e';
    ctx.fillRect(0, 0, size, size);
    const rand = seeded(11);
    const greens = ['#78a052', '#93b86a', '#7f9c55', '#9cbe72', '#71964b', '#8aac61'];
    for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = greens[Math.floor(rand() * greens.length)];
        ctx.globalAlpha = 0.35 + rand() * 0.5;
        ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2.5, 1 + rand() * 4);
    }
    ctx.globalAlpha = 1;
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

function cloudTexture(rand) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    for (let i = 0; i < 9; i++) {
        const x = 50 + rand() * 156;
        const y = 58 + (rand() - 0.5) * 30;
        const r = 22 + rand() * 30;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.6, 'rgba(255,255,255,0.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

const SHORE_GAP_FT = 9;
const RIVER_WIDTH_FT = 34;
const BANK_DEPTH_FT = 4;
const WATER_DROP_FT = 1.4;
const COAST_STEPS = 180;
const COAST_POWER = 3;

function coastRadius(angle, a, b) {
    const base = Math.pow(
        Math.pow(Math.abs(Math.cos(angle)) / a, COAST_POWER) + Math.pow(Math.abs(Math.sin(angle)) / b, COAST_POWER),
        -1 / COAST_POWER
    );
    const wobble = 0.07 * Math.sin(3 * angle + 1) + 0.05 * Math.sin(5 * angle + 4) + 0.025 * Math.sin(11 * angle + 2);
    return base * (1.08 + wobble);
}

function outline(a, b, offset) {
    return Array.from({ length: COAST_STEPS }, (_, i) => {
        const angle = (i / COAST_STEPS) * Math.PI * 2;
        const r = coastRadius(angle, a, b) + offset;
        return [Math.cos(angle) * r, Math.sin(angle) * r];
    });
}

function ribbon(rings) {
    const positions = [];
    const colors = [];
    const indices = [];
    const count = rings[0].points.length;
    rings.forEach(({ points, y, color, alpha }) => {
        const c = new THREE.Color(color);
        points.forEach(([x, z]) => {
            positions.push(x, y, z);
            colors.push(c.r, c.g, c.b, alpha);
        });
    });
    for (let ring = 0; ring < rings.length - 1; ring++) {
        for (let i = 0; i < count; i++) {
            const a = ring * count + i;
            const b = ring * count + ((i + 1) % count);
            indices.push(a, b, a + count, b, b + count, a + count);
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
}

function buildTrees(spots, foot, rand) {
    const trunkGeometry = new THREE.CylinderGeometry(0.35, 0.55, 1, 8);
    const leafGeometry = new THREE.IcosahedronGeometry(1, 1);
    const trunkMaterial = new THREE.MeshLambertMaterial({ color: '#7a5a3c' });
    const leafMaterials = ['#4f7f3a', '#5e9142', '#44703a'].map(
        (color) => new THREE.MeshLambertMaterial({ color, flatShading: true })
    );
    const group = new THREE.Group();
    const add = (geometry, material, position, scale) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...position);
        mesh.scale.set(...scale);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
    };
    spots.forEach(([x, z], i) => {
        const height = (18 + rand() * 7) * foot;
        const spread = (4.2 + rand() * 0.8) * foot;
        const material = leafMaterials[i % leafMaterials.length];
        add(trunkGeometry, trunkMaterial, [x, height * 0.22, z], [foot * 1.3, height * 0.44, foot * 1.3]);
        add(leafGeometry, material, [x, height * 0.6, z], [spread, height * 0.26, spread]);
        add(leafGeometry, material, [x + spread * 0.3, height * 0.5, z - spread * 0.2], [spread * 0.7, height * 0.17, spread * 0.7]);
        add(leafGeometry, material, [x - spread * 0.2, height * 0.79, z + spread * 0.15], [spread * 0.7, height * 0.21, spread * 0.7]);
    });
    return { group, disposables: [trunkGeometry, leafGeometry, trunkMaterial, ...leafMaterials] };
}

export function buildScenery({ radius, halfX, halfZ, ftPerBrick = 1 }) {
    const group = new THREE.Group();
    const disposables = [];
    const skyRadius = radius * 14;

    const skyGeometry = new THREE.SphereGeometry(skyRadius, 32, 16);
    const skyMaterial = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { zenith: { value: ZENITH }, horizon: { value: HORIZON } },
        vertexShader:
            'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
            'uniform vec3 zenith; uniform vec3 horizon; varying vec3 vDir; void main() { float h = clamp(vDir.y, 0.0, 1.0); gl_FragColor = vec4(mix(horizon, zenith, pow(h, 0.55)), 1.0); }',
    });
    const sky = new THREE.Mesh(skyGeometry, skyMaterial);
    sky.renderOrder = -1;
    group.add(sky);
    disposables.push(skyGeometry, skyMaterial);

    const foot = 1 / ftPerBrick;
    const cornerScale = Math.pow(2, 1 / COAST_POWER);
    const coastA = (halfX + SHORE_GAP_FT * foot) * cornerScale;
    const coastB = (halfZ + SHORE_GAP_FT * foot) * cornerScale;
    const riverWidth = RIVER_WIDTH_FT * foot;
    const bankDepth = BANK_DEPTH_FT * foot;
    const waterLevel = -WATER_DROP_FT * foot;
    const ring = (offset) => outline(coastA, coastB, offset);
    const shore = ring(0);

    const grass = grassTexture();
    grass.repeat.set(1 / 18, 1 / 18);
    const groundGeometry = new THREE.ShapeGeometry(new THREE.Shape(shore.map(([x, z]) => new THREE.Vector2(x, -z))));
    const groundMaterial = new THREE.MeshLambertMaterial({ map: grass, color: '#dfe6d2' });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;

    const bankGeometry = ribbon([
        { points: shore, y: 0, color: '#8a7350', alpha: 1 },
        { points: ring(foot), y: -bankDepth, color: '#6e5c40', alpha: 1 },
    ]);
    const bedGeometry = ribbon([
        { points: ring(foot), y: -bankDepth, color: '#6e6a4c', alpha: 1 },
        { points: ring(riverWidth * 0.65), y: -bankDepth, color: '#4f6d68', alpha: 1 },
        { points: ring(riverWidth), y: -bankDepth, color: '#4f6d68', alpha: 0 },
    ]);
    const landMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide });
    const bank = new THREE.Mesh(bankGeometry, landMaterial);
    const bed = new THREE.Mesh(bedGeometry, landMaterial);

    const waterGeometry = ribbon([
        { points: shore, y: waterLevel, color: '#bfe6ee', alpha: 0.75 },
        { points: ring(3 * foot), y: waterLevel, color: '#4fa3c7', alpha: 0.55 },
        { points: ring(riverWidth * 0.65), y: waterLevel, color: '#3f8fc0', alpha: 0.55 },
        { points: ring(riverWidth), y: waterLevel, color: '#8cc4e4', alpha: 0 },
    ]);
    const waterMaterial = new THREE.MeshStandardMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        roughness: 0.2,
        metalness: 0.05,
        side: THREE.DoubleSide,
    });
    const water = new THREE.Mesh(waterGeometry, waterMaterial);

    const spots = [0.6, 1.95, 2.85, 4.35, 6.0].map((angle) => {
        const wall = Math.min(halfX / Math.abs(Math.cos(angle)), halfZ / Math.abs(Math.sin(angle)));
        const r = (wall + coastRadius(angle, coastA, coastB)) / 2;
        return [Math.cos(angle) * r, Math.sin(angle) * r];
    });
    const trees = buildTrees(spots, foot, seeded(41));

    group.add(ground, bank, bed, water, trees.group);
    disposables.push(grass, groundGeometry, groundMaterial, bankGeometry, bedGeometry, landMaterial);
    disposables.push(waterGeometry, waterMaterial, ...trees.disposables);

    const rand = seeded(23);
    for (let i = 0; i < 9; i++) {
        const texture = cloudTexture(rand);
        const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false, opacity: 0.6 + rand() * 0.15 });
        const cloud = new THREE.Sprite(material);
        const azimuth = (i / 9) * Math.PI * 2 + rand() * 0.5;
        const elevation = 0.035 + rand() * 0.11;
        const distance = skyRadius * 0.8;
        cloud.position.set(
            Math.cos(azimuth) * Math.cos(elevation) * distance,
            Math.sin(elevation) * distance,
            Math.sin(azimuth) * Math.cos(elevation) * distance
        );
        const width = radius * (3.5 + rand() * 3.5);
        cloud.scale.set(width, width * 0.45, 1);
        cloud.renderOrder = 0;
        group.add(cloud);
        disposables.push(texture, material);
    }

    const fog = new THREE.Fog(HORIZON.clone(), radius * 4, radius * 11);

    return {
        group,
        fog,
        dispose: () => disposables.forEach((d) => d.dispose()),
    };
}
