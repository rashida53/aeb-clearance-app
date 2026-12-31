import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildScenery } from './scenery';
import { loadBricks, edgeCells, PALETTE, SHADE_RANGE, INTERIOR_COLORS, FLOOR_COLORS, colorOf, sizeOf } from './bricks';

const BRICKS_URL = `${process.env.PUBLIC_URL || ''}/masjid-bricks.bin`;
const FALL_SECONDS = 0.6;
const COLOR_SECONDS = 0.45;
const PHASE_GAP_SECONDS = 0.7;
const WHITE = new THREE.Color('#ffffff');
const GLASS_TINT = new THREE.Color('#e2edf8');

let webGlSupport = null;

const hasWebGl = () => {
    if (webGlSupport !== null) return webGlSupport;
    try {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        webGlSupport = !!gl;
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch (e) {
        webGlSupport = false;
    }
    return webGlSupport;
};

const clamp01 = (n) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));

const seeded = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
};

function buildOrder(bricks) {
    const rand = seeded(7);
    const order = Array.from({ length: bricks.count }, (_, i) => i);
    const key = new Float32Array(bricks.count);
    for (let i = 0; i < bricks.count; i++) key[i] = bricks.data[i * 5 + 1] + rand() * 0.95;
    order.sort((a, b) => key[a] - key[b]);
    return order;
}

function brickColor(bricks, i, target) {
    const colorIndex = colorOf(bricks.data[i * 5 + 3]);
    const base = PALETTE[colorIndex] || PALETTE[1];
    const shade = bricks.data[i * 5 + 4] / 255;
    const range = SHADE_RANGE[colorIndex] ?? 0.05;
    const rowTint = bricks.data[i * 5 + 1] % 2 === 0 ? 0.012 : -0.012;
    target.set(base).offsetHSL(0, 0, (shade - 0.5) * range + rowTint);
    return target;
}

const easeOut = (p) => 1 - Math.pow(1 - p, 1 / 1.4);

export default function MasjidBuild({ pledgedFraction, paidFraction, onProgress, replayKey }) {
    const mountRef = useRef(null);
    const [isSupported] = useState(hasWebGl);
    const onProgressRef = useRef(onProgress);
    onProgressRef.current = onProgress;
    const restartRef = useRef(null);
    const zoomRef = useRef(null);

    useEffect(() => {
        if (!isSupported || !mountRef.current) return undefined;
        const mount = mountRef.current;
        const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        let isDisposed = false;
        let frame = 0;
        let isVisible = false;
        let cleanupScene = () => {};

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.NeutralToneMapping;
        renderer.toneMappingExposure = 1.15;
        mount.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 3000);
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableZoom = true;
        controls.zoomSpeed = 0.8;
        controls.enablePan = false;
        controls.enableDamping = true;
        controls.autoRotate = true;
        controls.autoRotateSpeed = 0.5;
        controls.maxPolarAngle = Math.PI * 0.49;
        controls.minPolarAngle = Math.PI * 0.2;

        renderer.domElement.style.touchAction = 'pan-y';
        const onWheel = (event) => {
            if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
        };
        const blockGesture = (event) => event.preventDefault();
        mount.addEventListener('wheel', onWheel, { capture: true });
        ['gesturestart', 'gesturechange', 'gestureend'].forEach((type) => mount.addEventListener(type, blockGesture));
        zoomRef.current = (factor) => {
            const offset = camera.position.clone().sub(controls.target);
            const distance = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
            camera.position.copy(controls.target).add(offset.setLength(distance));
            controls.update();
        };

        scene.add(new THREE.HemisphereLight('#eef6ff', '#7f9c5c', 1.5));
        const sun = new THREE.DirectionalLight('#fff3df', 1.9);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        sun.shadow.bias = -0.0005;
        scene.add(sun);

        let fitScale = 1;
        const fitFor = (aspect) => Math.max(1, 1.55 / Math.max(0.3, aspect));
        const resize = () => {
            const { clientWidth, clientHeight } = mount;
            renderer.setSize(clientWidth, clientHeight, false);
            camera.aspect = clientWidth / Math.max(1, clientHeight);
            camera.updateProjectionMatrix();
            const nextFit = fitFor(camera.aspect);
            if (nextFit !== fitScale) {
                camera.position.sub(controls.target).multiplyScalar(nextFit / fitScale).add(controls.target);
                controls.maxDistance *= nextFit / fitScale;
                fitScale = nextFit;
            }
        };
        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(mount);
        resize();

        let start = null;
        let tick = () => {};

        const loop = (now) => {
            frame = requestAnimationFrame(loop);
            if (!isVisible) return;
            tick(now);
            controls.update();
            renderer.render(scene, camera);
        };

        const visibilityObserver = new IntersectionObserver(
            ([entry]) => {
                isVisible = entry.isIntersecting;
                if (isVisible && start === null) start = performance.now();
            },
            { threshold: 0.25 }
        );
        visibilityObserver.observe(mount);

        loadBricks(BRICKS_URL).then((bricks) => {
            if (isDisposed) return;
            const [DX, DY, DZ] = bricks.dims;
            const order = buildOrder(bricks);
            const pledgedCount = Math.round(bricks.count * clamp01(pledgedFraction));
            const paidCount = Math.min(pledgedCount, Math.round(bricks.count * clamp01(paidFraction)));

            const glassGeometry = new THREE.BoxGeometry(0.92, 0.92, 0.92);
            const solidGeometry = new THREE.BoxGeometry(0.95, 0.95, 0.95);
            const ghostGeometry = new THREE.BoxGeometry(0.84, 0.84, 0.84);
            const isInterior = (b) => INTERIOR_COLORS.has(colorOf(bricks.data[b * 5 + 3]));
            let interiorTotal = 0;
            for (let b = 0; b < bricks.count; b++) if (isInterior(b)) interiorTotal++;

            const solidMaterial = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.02 });
            const solid = new THREE.InstancedMesh(solidGeometry, solidMaterial, Math.max(1, paidCount));
            solid.castShadow = true;
            solid.receiveShadow = true;
            solid.frustumCulled = false;
            solid.count = 0;

            const glassMaterial = new THREE.MeshStandardMaterial({
                roughness: 0.15,
                metalness: 0,
                transparent: true,
                opacity: 0.46,
                emissive: '#eaf3ff',
                emissiveIntensity: 0.18,
            });
            const glass = new THREE.InstancedMesh(glassGeometry, glassMaterial, Math.max(1, pledgedCount));
            glass.frustumCulled = false;
            glass.renderOrder = 1;
            glass.count = 0;

            const ghostMaterial = new THREE.MeshLambertMaterial({
                transparent: true,
                opacity: 0.07,
                depthWrite: false,
            });
            const ghost = new THREE.InstancedMesh(ghostGeometry, ghostMaterial, Math.max(1, bricks.count - interiorTotal));
            ghost.renderOrder = 3;
            const ghostInteriorMaterial = new THREE.MeshLambertMaterial({
                transparent: true,
                opacity: 0.22,
                depthWrite: false,
            });
            const ghostInterior = new THREE.InstancedMesh(ghostGeometry, ghostInteriorMaterial, Math.max(1, interiorTotal));
            ghostInterior.renderOrder = 2;
            let shellIndex = 0;
            let interiorIndex = 0;

            const offset = new THREE.Vector3(-DX / 2, 0.5, -DZ / 2);
            const homes = new Float32Array(bricks.count * 3);
            const sizes = new Float32Array(bricks.count * 2);
            const finalColors = new Float32Array(paidCount * 3);
            const m = new THREE.Matrix4();
            const hq = new THREE.Quaternion();
            const hp = new THREE.Vector3();
            const hs = new THREE.Vector3();
            const homeMatrix = (i, target) => {
                hp.set(homes[i * 3], homes[i * 3 + 1], homes[i * 3 + 2]);
                hs.set(sizes[i * 2], sizes[i * 2 + 1], sizes[i * 2]);
                return target.compose(hp, hq, hs);
            };
            const color = new THREE.Color();
            const tint = new THREE.Color();
            for (let i = 0; i < bricks.count; i++) {
                const b = order[i];
                const packed = bricks.data[b * 5 + 3];
                const size = sizeOf(packed);
                const height = FLOOR_COLORS.has(colorOf(packed)) ? size * 0.3 : size;
                const x = bricks.data[b * 5] + offset.x + (size - 1) / 2;
                const y = bricks.data[b * 5 + 1] + offset.y + (height - 1) / 2;
                const z = bricks.data[b * 5 + 2] + offset.z + (size - 1) / 2;
                homes[i * 3] = x;
                homes[i * 3 + 1] = y;
                homes[i * 3 + 2] = z;
                sizes[i * 2] = size;
                sizes[i * 2 + 1] = height;
                brickColor(bricks, b, color);
                homeMatrix(i, m);
                if (isInterior(b)) {
                    ghostInterior.setMatrixAt(interiorIndex, m);
                    ghostInterior.setColorAt(interiorIndex++, tint.copy(color).lerp(WHITE, 0.1));
                } else {
                    ghost.setMatrixAt(shellIndex, m);
                    ghost.setColorAt(shellIndex++, tint.copy(color).lerp(WHITE, 0.3));
                }
                if (i < pledgedCount) glass.setColorAt(i, tint.copy(color).lerp(GLASS_TINT, 0.78));
                if (i < paidCount) {
                    finalColors[i * 3] = color.r;
                    finalColors[i * 3 + 1] = color.g;
                    finalColors[i * 3 + 2] = color.b;
                    solid.setMatrixAt(i, m);
                    solid.setColorAt(i, WHITE);
                }
            }

            const edges = edgeCells(bricks);
            const edgeGeometry = new THREE.BoxGeometry(0.7, 0.7, 0.7);
            const edgeMaterial = new THREE.MeshBasicMaterial({ color: '#8a6424' });
            const edgeLines = new THREE.InstancedMesh(edgeGeometry, edgeMaterial, Math.max(1, edges.length / 3));
            edgeLines.count = edges.length / 3;
            edgeLines.frustumCulled = false;
            for (let i = 0; i < edgeLines.count; i++) {
                m.makeTranslation(edges[i * 3] + offset.x, edges[i * 3 + 1] + offset.y, edges[i * 3 + 2] + offset.z);
                edgeLines.setMatrixAt(i, m);
            }

            const radius = Math.hypot(DX, DY, DZ) / 2;
            let halfX = 0;
            let halfZ = 0;
            for (let i = 0; i < bricks.count; i++) {
                const size = sizeOf(bricks.data[i * 5 + 3]);
                const x = bricks.data[i * 5] - DX / 2;
                const z = bricks.data[i * 5 + 2] - DZ / 2;
                halfX = Math.max(halfX, -x + 0.5, x + size - 0.5);
                halfZ = Math.max(halfZ, -z + 0.5, z + size - 0.5);
            }
            const scenery = buildScenery({ radius, halfX, halfZ, ftPerBrick: bricks.ftPerBrick });
            scene.fog = scenery.fog;
            scene.add(scenery.group, edgeLines, solid, glass, ghostInterior, ghost);

            camera.near = radius * 0.05;
            camera.far = radius * 40;
            camera.updateProjectionMatrix();
            camera.position.set(radius * 1.45, radius * 0.42, radius * 1.6).multiplyScalar(fitScale);
            controls.target.set(0, DY * 0.36, 0);
            controls.minDistance = radius * 0.5;
            controls.maxDistance = radius * 3.2 * fitScale;
            sun.position.set(DX * 0.8, DY * 2.2, DZ * 0.9);
            Object.assign(sun.shadow.camera, {
                left: -radius * 1.3,
                right: radius * 1.3,
                top: radius * 1.3,
                bottom: -radius * 1.3,
                far: radius * 8,
            });
            sun.shadow.camera.updateProjectionMatrix();

            const dropHeight = Math.max(8, DY * 0.14);
            const pourSeconds = Math.min(7, 3.5 + pledgedCount / 9000);
            const colorSeconds = Math.min(6, 2.5 + paidCount / 10000);
            const colorStart = pourSeconds + FALL_SECONDS + PHASE_GAP_SECONDS;
            const pourAt = (i) => pourSeconds * easeOut((i + 1) / Math.max(1, pledgedCount));
            const colorAt = (i) => colorStart + colorSeconds * easeOut((i + 1) / Math.max(1, paidCount));

            let landed = 0;
            let colored = 0;
            let lastPledged = -1;
            let lastPaid = -1;

            const report = (pledged, paid) => {
                if (Math.abs(pledged - lastPledged) < 0.004 && Math.abs(paid - lastPaid) < 0.004 && pledged < 1 && paid < 1) return;
                lastPledged = pledged;
                lastPaid = paid;
                onProgressRef.current?.({ pledged, paid });
            };

            const setHome = (mesh, i) => {
                mesh.setMatrixAt(i, homeMatrix(i, m));
            };

            const setFinalColor = (i) => {
                color.setRGB(finalColors[i * 3], finalColors[i * 3 + 1], finalColors[i * 3 + 2]);
                solid.setColorAt(i, color);
            };

            const finishInstantly = () => {
                for (let i = 0; i < pledgedCount; i++) setHome(glass, i);
                for (let i = 0; i < paidCount; i++) setFinalColor(i);
                glass.count = pledgedCount;
                solid.count = paidCount;
                landed = pledgedCount;
                colored = paidCount;
                [glass, solid].forEach((mesh) => {
                    mesh.instanceMatrix.needsUpdate = true;
                    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
                });
                onProgressRef.current?.({ pledged: 1, paid: 1 });
            };

            const q = new THREE.Quaternion();
            const s = new THREE.Vector3();
            const p = new THREE.Vector3();
            const axis = new THREE.Vector3(1, 0, 0.4).normalize();

            const pourStep = (t) => {
                let spawned = landed;
                while (spawned < pledgedCount && pourAt(spawned) <= t) spawned++;
                glass.count = spawned;
                for (let i = landed; i < spawned; i++) {
                    const u = Math.min(1, (t - pourAt(i)) / FALL_SECONDS);
                    const bounce = u > 0.85 ? Math.sin(((u - 0.85) / 0.15) * Math.PI) * 0.12 : 0;
                    p.set(homes[i * 3], homes[i * 3 + 1] + dropHeight * (1 - u * u) + bounce, homes[i * 3 + 2]);
                    q.setFromAxisAngle(axis, (1 - u) * 2);
                    s.set(sizes[i * 2], sizes[i * 2 + 1] * (1 - bounce * 0.6), sizes[i * 2]);
                    m.compose(p, q, s);
                    glass.setMatrixAt(i, m);
                }
                while (landed < spawned && t - pourAt(landed) >= FALL_SECONDS) {
                    setHome(glass, landed);
                    landed++;
                }
                glass.instanceMatrix.needsUpdate = true;
            };

            const colorStep = (t) => {
                let started = colored;
                while (started < paidCount && colorAt(started) <= t) started++;
                solid.count = started;
                for (let i = colored; i < started; i++) {
                    const u = Math.min(1, (t - colorAt(i)) / COLOR_SECONDS);
                    color.setRGB(finalColors[i * 3], finalColors[i * 3 + 1], finalColors[i * 3 + 2]);
                    solid.setColorAt(i, tint.copy(WHITE).lerp(color, u * u * (3 - 2 * u)));
                }
                while (colored < started && t - colorAt(colored) >= COLOR_SECONDS) {
                    setFinalColor(colored);
                    colored++;
                }
                if (solid.instanceColor) solid.instanceColor.needsUpdate = true;
            };

            tick = (now) => {
                if (start === null) return;
                if (landed >= pledgedCount && colored >= paidCount) return;
                const t = (now - start) / 1000;
                if (landed < pledgedCount) pourStep(t);
                if (t >= colorStart && colored < paidCount) colorStep(t);
                report(
                    pledgedCount === 0 ? 1 : landed / pledgedCount,
                    paidCount === 0 ? (landed >= pledgedCount ? 1 : 0) : colored / paidCount
                );
            };

            const restart = () => {
                if (prefersReducedMotion || pledgedCount === 0) {
                    finishInstantly();
                    return;
                }
                for (let i = 0; i < paidCount; i++) solid.setColorAt(i, WHITE);
                if (solid.instanceColor) solid.instanceColor.needsUpdate = true;
                glass.count = 0;
                solid.count = 0;
                landed = 0;
                colored = 0;
                lastPledged = -1;
                lastPaid = -1;
                start = isVisible ? performance.now() : null;
            };
            restartRef.current = restart;

            if (prefersReducedMotion || pledgedCount === 0) finishInstantly();

            cleanupScene = () => {
                [glassGeometry, solidGeometry, ghostGeometry, solidMaterial, glassMaterial, ghostMaterial, ghostInteriorMaterial, edgeGeometry, edgeMaterial].forEach((r) => r.dispose());
                scenery.dispose();
                [solid, glass, ghost, ghostInterior, edgeLines].forEach((mesh) => mesh.dispose());
            };
        });

        frame = requestAnimationFrame(loop);

        return () => {
            isDisposed = true;
            restartRef.current = null;
            zoomRef.current = null;
            mount.removeEventListener('wheel', onWheel, { capture: true });
            ['gesturestart', 'gesturechange', 'gestureend'].forEach((type) => mount.removeEventListener(type, blockGesture));
            cancelAnimationFrame(frame);
            resizeObserver.disconnect();
            visibilityObserver.disconnect();
            cleanupScene();
            controls.dispose();
            renderer.dispose();
            if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
        };
    }, [pledgedFraction, paidFraction, isSupported]);

    useEffect(() => {
        if (replayKey) restartRef.current?.();
    }, [replayKey]);

    if (!isSupported) return null;
    return (
        <>
            <div className="masjidBuildCanvas" ref={mountRef} aria-hidden="true" />
            <div className="masjidBuildZoom">
                <button type="button" aria-label="Zoom in" onClick={() => zoomRef.current?.(0.8)}>
                    +
                </button>
                <button type="button" aria-label="Zoom out" onClick={() => zoomRef.current?.(1.25)}>
                    −
                </button>
            </div>
        </>
    );
}

export { hasWebGl };
