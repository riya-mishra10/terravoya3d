import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { GeoDestination } from "../lib/travelApi";

interface Props {
  origin: GeoDestination;
  destination: GeoDestination;
  featured: GeoDestination[];
  onSelectDestination: (dest: GeoDestination) => void;
}

const GLOBE_RADIUS = 2.15;

export function latLonToVector3(lat: number, lon: number, radius = GLOBE_RADIUS): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

// Simplified equirectangular continent polygons (lon, lat) for crisp stylized cartography
const CONTINENTS: Array<Array<[number, number]>> = [
  // North America
  [[-168, 65], [-140, 70], [-95, 72], [-75, 62], [-55, 50], [-70, 42], [-80, 26], [-95, 18], [-84, 10], [-92, 14], [-108, 22], [-124, 42], [-135, 58]],
  // South America
  [[-80, 10], [-62, 11], [-35, -6], [-40, -22], [-55, -36], [-68, -54], [-75, -45], [-72, -18], [-81, -5]],
  // Europe
  [[-10, 36], [5, 38], [18, 40], [28, 42], [40, 50], [38, 66], [20, 70], [5, 62], [-8, 52]],
  // Africa
  [[-17, 15], [-6, 36], [10, 37], [32, 31], [43, 12], [51, 11], [40, -10], [34, -26], [20, -35], [13, -20], [9, 4], [-8, 5]],
  // Asia + India
  [[30, 42], [42, 42], [58, 25], [68, 24], [77, 8], [86, 21], [98, 16], [104, 2], [110, 20], [122, 32], [132, 42], [142, 54], [170, 66], [135, 72], [80, 73], [52, 68], [45, 52]],
  // Japan
  [[130, 31], [136, 34], [141, 38], [145, 44], [140, 41], [132, 35]],
  // Indonesia / SE Islands
  [[96, 5], [106, -6], [118, -8], [120, -2], [112, 1], [102, 1]],
  // Australia
  [[114, -22], [130, -12], [142, -11], [153, -27], [148, -38], [136, -35], [116, -34]],
  // Greenland
  [[-52, 60], [-42, 82], [-20, 81], [-26, 68], [-44, 60]],
];

function createEarthTexture(): THREE.CanvasTexture {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  // Deep ocean gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0, "#071326");
  oceanGrad.addColorStop(0.5, "#051021");
  oceanGrad.addColorStop(1, "#060e1d");
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle graticule lines
  ctx.strokeStyle = "rgba(45, 212, 191, 0.08)";
  ctx.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 15) {
    const x = ((lon + 180) / 360) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = ((90 - lat) / 180) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Continents with illuminated emerald-teal land & rim
  for (const poly of CONTINENTS) {
    ctx.beginPath();
    poly.forEach(([lon, lat], i) => {
      const x = ((lon + 180) / 360) * w;
      const y = ((90 - lat) / 180) * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();

    const landGrad = ctx.createLinearGradient(0, 0, w, h);
    landGrad.addColorStop(0, "#0f2e3d");
    landGrad.addColorStop(0.5, "#133b4a");
    landGrad.addColorStop(1, "#163547");
    ctx.fillStyle = landGrad;
    ctx.fill();

    ctx.strokeStyle = "rgba(45, 212, 191, 0.55)";
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Warm coastal city lights clusters
  const hubs: Array<[number, number]> = [
    [139.6, 35.6], [2.35, 48.8], [77.2, 28.6], [-74.0, 40.7], [103.8, 1.35],
    [55.27, 25.2], [-0.12, 51.5], [115.2, -8.5], [151.2, -33.8], [-46.6, -23.5],
    [121.4, 31.2], [126.9, 37.5], [72.8, 19.0], [13.4, 52.5], [25.4, 36.3],
  ];
  for (const [lon, lat] of hubs) {
    const cx = ((lon + 180) / 360) * w;
    const cy = ((90 - lat) / 180) * h;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 22);
    glow.addColorStop(0, "rgba(251, 191, 36, 0.9)");
    glow.addColorStop(0.4, "rgba(245, 158, 11, 0.35)");
    glow.addColorStop(1, "rgba(245, 158, 11, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function Globe3D({ origin, destination, featured, onSelectDestination }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [hoveredCity, setHoveredCity] = useState<string | null>(null);

  const sceneRefs = useRef<{
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    targetCamPos?: THREE.Vector3;
    arcGroup?: THREE.Group;
    pulseMarker?: THREE.Mesh;
    curve?: THREE.CatmullRomCurve3;
    beacons: Array<{ mesh: THREE.Mesh; dest: GeoDestination }>;
  }>({ beacons: [] });

  const onSelectRef = useRef(onSelectDestination);
  onSelectRef.current = onSelectDestination;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 460;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 1.5, 5.7);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.4;
    controls.maxDistance = 8.5;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.35;

    // Lighting
    scene.add(new THREE.AmbientLight(0x88ccff, 0.85));
    const dirLight = new THREE.DirectionalLight(0xfff1d6, 1.4);
    dirLight.position.set(6, 4, 5);
    scene.add(dirLight);
    const rimLight = new THREE.DirectionalLight(0x2dd4bf, 0.9);
    rimLight.position.set(-5, -2, -4);
    scene.add(rimLight);

    // Starfield
    const starPositions = new Float32Array(1200 * 3);
    for (let i = 0; i < 1200; i++) {
      const r = 18 + Math.random() * 25;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = r * Math.cos(phi);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xcbd5e1, size: 0.065, transparent: true, opacity: 0.7 });
    scene.add(new THREE.Points(starGeo, starMat));

    // Earth Sphere
    const earthTex = createEarthTexture();
    const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 64);
    const earthMat = new THREE.MeshPhongMaterial({
      map: earthTex,
      specular: new THREE.Color(0x1e4e5f),
      shininess: 18,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    scene.add(earthMesh);

    // Atmospheric Fresnel Halo
    const atmoGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.075, 64, 64);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        void main() {
          float intensity = pow(0.68 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.2);
          gl_FragColor = vec4(0.18, 0.83, 0.75, 1.0) * intensity * 0.85;
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
    });
    scene.add(new THREE.Mesh(atmoGeo, atmoMat));

    // Orbital equatorial ring
    const ringGeo = new THREE.RingGeometry(GLOBE_RADIUS * 1.18, GLOBE_RADIUS * 1.19, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.16,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI * 0.44;
    ring.rotation.y = 0.2;
    scene.add(ring);

    // Featured City Beacons
    const beacons: Array<{ mesh: THREE.Mesh; dest: GeoDestination }> = [];
    const pinGeo = new THREE.SphereGeometry(0.048, 16, 16);
    for (const dest of featured) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      const pin = new THREE.Mesh(pinGeo, mat);
      pin.position.copy(latLonToVector3(dest.lat, dest.lon, GLOBE_RADIUS + 0.03));
      scene.add(pin);
      beacons.push({ mesh: pin, dest });
    }

    const arcGroup = new THREE.Group();
    scene.add(arcGroup);

    sceneRefs.current = { camera, controls, arcGroup, beacons };

    // Raycaster for hover/click on 3D pins
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(beacons.map((b) => b.mesh));
      if (hits.length > 0) {
        const match = beacons.find((b) => b.mesh === hits[0].object);
        setHoveredCity(match ? `${match.dest.name}, ${match.dest.country}` : null);
        renderer.domElement.style.cursor = "pointer";
      } else {
        setHoveredCity(null);
        renderer.domElement.style.cursor = "grab";
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
      controls.autoRotate = false;
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (moved > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(beacons.map((b) => b.mesh));
      if (hits.length > 0) {
        const match = beacons.find((b) => b.mesh === hits[0].object);
        if (match) onSelectRef.current(match.dest);
      }
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 720;
      const nh = container.clientHeight || 460;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener("resize", onResize);

    let raf = 0;
    let flightT = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      flightT = (flightT + 0.0055) % 1;

      if (sceneRefs.current.targetCamPos) {
        camera.position.lerp(sceneRefs.current.targetCamPos, 0.06);
        if (camera.position.distanceTo(sceneRefs.current.targetCamPos) < 0.04) {
          sceneRefs.current.targetCamPos = undefined;
        }
      }

      if (sceneRefs.current.curve && sceneRefs.current.pulseMarker) {
        const pt = sceneRefs.current.curve.getPointAt(flightT);
        sceneRefs.current.pulseMarker.position.copy(pt);
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      earthTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update flight arc & fly camera smoothly whenever origin or destination changes
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.arcGroup || !refs.camera) return;

    while (refs.arcGroup.children.length > 0) {
      const child = refs.arcGroup.children[0];
      refs.arcGroup.remove(child);
    }

    const startVec = latLonToVector3(origin.lat, origin.lon, GLOBE_RADIUS + 0.03);
    const endVec = latLonToVector3(destination.lat, destination.lon, GLOBE_RADIUS + 0.03);

    // Highlight active destination beacon
    const destBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0x2dd4bf }),
    );
    destBeacon.position.copy(endVec);
    refs.arcGroup.add(destBeacon);

    const originBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfb7185 }),
    );
    originBeacon.position.copy(startVec);
    refs.arcGroup.add(originBeacon);

    // Great-circle elevated arc
    const dist = startVec.distanceTo(endVec);
    if (dist > 0.08) {
      const points: THREE.Vector3[] = [];
      const segments = 48;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const p = new THREE.Vector3().lerpVectors(startVec, endVec, t).normalize();
        const lift = Math.sin(t * Math.PI) * Math.min(0.95, dist * 0.28);
        p.multiplyScalar(GLOBE_RADIUS + 0.03 + lift);
        points.push(p);
      }
      const curve = new THREE.CatmullRomCurve3(points);
      const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.014, 8, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.85,
      });
      refs.arcGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

      const pulseMarker = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      );
      refs.arcGroup.add(pulseMarker);
      refs.curve = curve;
      refs.pulseMarker = pulseMarker;
    }

    // Smoothly fly camera to face destination
    const camDir = endVec.clone().normalize().multiplyScalar(5.35);
    camDir.y += 0.45;
    refs.targetCamPos = camDir;
  }, [origin, destination]);

  if (webglError) {
    return (
      <div className="flex h-[430px] items-center justify-center rounded-3xl border border-slate-800 bg-[#070C1E] p-6 text-sm text-slate-400">
        3D Globe requires WebGL support. Weather, Currency &amp; Route Planner remain active below.
      </div>
    );
  }

  return (
    <div className="relative h-[430px] w-full overflow-hidden rounded-3xl border border-teal-500/20 bg-gradient-to-b from-[#070E24] to-[#040712] shadow-[0_25px_70px_rgba(0,0,0,0.65)]">
      <div ref={mountRef} className="h-full w-full" />

      {/* Top HUD Overlay */}
      <div className="pointer-events-none absolute inset-x-4 top-4 flex items-start justify-between gap-3">
        <div className="rounded-2xl border border-white/10 bg-slate-950/70 px-3.5 py-2 backdrop-blur-md">
          <div className="font-mono text-[10px] uppercase tracking-widest text-teal-300">
            Interactive 3D Flight &amp; Route Globe
          </div>
          <div className="mt-0.5 text-xs text-slate-300">
            Drag to orbit · Scroll to zoom · Click any amber beacon
          </div>
        </div>

        {hoveredCity && (
          <div className="rounded-xl border border-amber-400/40 bg-slate-950/85 px-3 py-1.5 font-mono text-xs font-semibold text-amber-200 backdrop-blur">
            {hoveredCity}
          </div>
        )}
      </div>

      {/* Bottom Flight Vector HUD */}
      <div className="pointer-events-none absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-2">
        <div className="rounded-2xl border border-white/10 bg-slate-950/75 px-4 py-2 backdrop-blur-md">
          <span className="font-mono text-[10px] uppercase tracking-wider text-rose-300">
            Origin: {origin.name}
          </span>
          <span className="mx-2 text-slate-500">→</span>
          <span className="font-mono text-[10px] uppercase tracking-wider text-teal-300">
            Target: {destination.name}, {destination.country}
          </span>
        </div>
        <div className="rounded-xl border border-white/10 bg-slate-950/75 px-3 py-1.5 font-mono text-[11px] text-slate-300 backdrop-blur-md">
          {destination.lat.toFixed(2)}° N, {destination.lon.toFixed(2)}° E
        </div>
      </div>
    </div>
  );
}
