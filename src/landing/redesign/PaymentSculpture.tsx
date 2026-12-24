import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import "./PaymentSculpture.css";

/** A rounded ribbon with one complete twist: all lighting is generated locally. */
function makeRibbon() {
  const segments = 180;
  const sides = 32;
  const positions: number[] = [];
  const indices: number[] = [];
  const uvs: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const twist = angle + 0.3;
    for (let j = 0; j <= sides; j++) {
      const profile = (j / sides) * Math.PI * 2;
      const c = Math.cos(profile);
      const s = Math.sin(profile);
      // A softened rectangular section gives the resin broad reflective faces.
      const x = Math.sign(c) * Math.pow(Math.abs(c), 0.64) * 0.33;
      const z = Math.sign(s) * Math.pow(Math.abs(s), 0.64) * 0.23;
      const radial = x * Math.cos(twist) - z * Math.sin(twist);
      const depth = x * Math.sin(twist) + z * Math.cos(twist);
      const radius = 1.15 + radial;
      positions.push(Math.cos(angle) * radius, Math.sin(angle) * radius, depth);
      uvs.push(i / segments, j / sides);
      if (i < segments && j < sides) {
        const a = i * (sides + 1) + j;
        const b = a + sides + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeStudio(renderer: THREE.WebGLRenderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color("#383b36");
  const panels: THREE.Mesh[] = [];
  const addPanel = (
    position: [number, number, number],
    width: number,
    height: number,
    color: string,
    strength: number,
  ) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(strength),
        side: THREE.DoubleSide,
      }),
    );
    panel.position.set(...position);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
    panels.push(panel);
  };
  addPanel([-3, 4, 4], 3, 5, "#fff5df", 7);
  addPanel([4, 1, 2], 1.3, 6, "#ffffff", 9);
  addPanel([0, -3, 3], 4, 1, "#ff672b", 3);
  addPanel([-2, 1, -4], 2, 5, "#ffa95b", 6);
  addPanel([0, 5, -1], 4, 3, "#ffffff", 5);
  const generator = new THREE.PMREMGenerator(renderer);
  const environment = generator.fromScene(studio, 0.035, 0.1, 30);
  generator.dispose();
  panels.forEach((panel) => {
    panel.geometry.dispose();
    (panel.material as THREE.Material).dispose();
  });
  return environment;
}

export default function PaymentSculpture() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
        failIfMajorPerformanceCaveat: true,
      });
    } catch {
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 30);
    camera.position.set(0, 0, 5.5);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.className = "lp-sculpture__canvas";
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(renderer.domElement);

    const resources: Array<THREE.BufferGeometry | THREE.Material> = [];
    const sculpture = new THREE.Group();
    scene.add(sculpture);
    let environment: THREE.WebGLRenderTarget | undefined;

    try {
      environment = makeStudio(renderer);
      scene.environment = environment.texture;
      scene.environmentIntensity = 1.05;

      const resin = new THREE.MeshPhysicalMaterial({
        color: "#fa5c10",
        metalness: 0.15,
        roughness: 0.13,
        transmission: 0.34,
        thickness: 0.65,
        ior: 1.47,
        attenuationColor: new THREE.Color("#f45008"),
        attenuationDistance: 1.6,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.2,
      });
      const ribbonGeometry = makeRibbon();
      const ribbon = new THREE.Mesh(ribbonGeometry, resin);
      ribbon.rotation.set(-0.18, 0.32, -0.45);
      sculpture.add(ribbon);
      resources.push(resin, ribbonGeometry);

      const chrome = new THREE.MeshStandardMaterial({
        color: "#e1e4db",
        metalness: 1,
        roughness: 0.12,
        envMapIntensity: 1.5,
      });
      const innerGeometry = new THREE.TorusGeometry(0.87, 0.047, 16, 140);
      const innerRing = new THREE.Mesh(innerGeometry, chrome);
      innerRing.rotation.set(0.66, -0.42, 0.18);
      innerRing.position.z = -0.02;
      sculpture.add(innerRing);
      resources.push(chrome, innerGeometry);

      const satelliteGeometry = new THREE.SphereGeometry(0.095, 24, 20);
      const satellite = new THREE.Mesh(satelliteGeometry, chrome);
      satellite.position.set(1.36, 0.81, 0.15);
      sculpture.add(satellite);
      resources.push(satelliteGeometry);

      const key = new THREE.DirectionalLight("#fff5e6", 3.5);
      key.position.set(-3, 5, 5);
      const rim = new THREE.DirectionalLight("#ff803c", 2.5);
      rim.position.set(3, -1, -3);
      const fill = new THREE.DirectionalLight("#ffffff", 1.4);
      fill.position.set(4, 0, 4);
      scene.add(key, rim, fill, new THREE.AmbientLight("#f7ebe0", 0.65));
    } catch {
      resources.forEach((resource) => resource.dispose());
      environment?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      return;
    }

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = preference.matches;
    let visible = true;
    let disposed = false;
    let lost = false;
    let frame = 0;
    let lastTime = 0;
    let elapsed = 0;
    let rendered = false;
    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
    };

    const draw = (time: number) => {
      frame = 0;
      if (disposed || lost || !visible || document.hidden) return;
      const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
      lastTime = time;
      if (!reduced) elapsed += delta;
      const easing = 1 - Math.exp(-4 * delta);
      current.x += ((reduced ? 0 : target.x) - current.x) * easing;
      current.y += ((reduced ? 0 : target.y) - current.y) * easing;
      sculpture.rotation.set(
        -0.12 + current.y * 0.14,
        -0.35 + current.x * 0.18 + (reduced ? 0 : Math.sin(elapsed * 0.25) * 0.075),
        0.08 + (reduced ? 0 : Math.sin(elapsed * 0.3) * 0.025),
      );
      sculpture.position.y = reduced ? 0 : Math.sin(elapsed * 0.7) * 0.055;
      try {
        renderer.render(scene, camera);
        if (!rendered) {
          rendered = true;
          setReady(true);
        }
      } catch {
        lost = true;
        setReady(false);
        return;
      }
      if (!reduced) frame = requestAnimationFrame(draw);
    };

    const start = () => {
      if (!disposed && !lost && !frame && visible && !document.hidden) {
        frame = requestAnimationFrame(draw);
      }
    };
    const resize = () => {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.position.z = camera.aspect < 0.95 ? 5.8 : 5.5;
      camera.updateProjectionMatrix();
      start();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (reduced || event.pointerType === "touch") return;
      const bounds = host.getBoundingClientRect();
      target.x = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
      target.y = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
    };
    const onPointerLeave = () => {
      target.x = 0;
      target.y = 0;
    };
    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };
    const onPreference = () => {
      reduced = preference.matches;
      current.x = 0;
      current.y = 0;
      stop();
      start();
    };
    const onContextLost = (event: Event) => {
      event.preventDefault();
      lost = true;
      stop();
      setReady(false);
    };
    const onContextRestored = () => {
      lost = false;
      rendered = false;
      start();
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) start();
        else stop();
      },
      { threshold: 0 },
    );
    const resizeObserver = new ResizeObserver(resize);
    observer.observe(host);
    resizeObserver.observe(host);
    host.addEventListener("pointermove", onPointerMove, { passive: true });
    host.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibility);
    preference.addEventListener("change", onPreference);
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);
    resize();

    return () => {
      disposed = true;
      stop();
      observer.disconnect();
      resizeObserver.disconnect();
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      preference.removeEventListener("change", onPreference);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
      resources.forEach((resource) => resource.dispose());
      environment?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={`lp-sculpture${ready ? " lp-sculpture--ready" : ""}`}
      aria-hidden="true"
    >
      <div className="lp-sculpture__halo" />
      <div className="lp-sculpture__shadow" />
      <div className="lp-sculpture__fallback">
        <div className="lp-sculpture__resin" />
        <div className="lp-sculpture__metal" />
        <div className="lp-sculpture__satellite" />
      </div>
    </div>
  );
}
