import * as THREE from 'three';

const ZENITH = new THREE.Color('#3f86d4');
const HORIZON = new THREE.Color('#d8ebf8');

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

export function buildScenery({ radius }) {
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

    const grass = grassTexture();
    const groundRadius = radius * 12;
    grass.repeat.set(groundRadius / 18, groundRadius / 18);
    const groundGeometry = new THREE.CircleGeometry(groundRadius, 96);
    const groundMaterial = new THREE.MeshLambertMaterial({ map: grass, color: '#dfe6d2' });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);
    disposables.push(grass, groundGeometry, groundMaterial);

    const rand = seeded(23);
    for (let i = 0; i < 9; i++) {
        const texture = cloudTexture(rand);
        const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false, opacity: 0.85 + rand() * 0.15 });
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
