// 3D background: a starfield and slowly spinning wireframe shapes rendered
// with Three.js behind the page. The camera follows the mouse and travels
// down through the scene as the page scrolls; scrolling also spins the
// shapes faster. If WebGL or the CDN is unavailable the page simply keeps
// its flat background.
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.min.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSmallScreen = window.matchMedia('(max-width: 880px)').matches;

// World units the camera moves per scrolled pixel.
const SCROLL_TO_WORLD = 0.012;
const PALETTE = [0x2fe6c4, 0x7c5cff, 0x3aa0ff, 0xec4899];

function webglAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function makeDotTexture(THREE) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function createStars(THREE) {
  const count = isSmallScreen ? 700 : 1600;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 90;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 90;
    positions[i * 3 + 2] = -Math.random() * 60 + 8;

    if (Math.random() < 0.35) color.setHex(PALETTE[Math.floor(Math.random() * PALETTE.length)]);
    else color.setRGB(0.75, 0.8, 0.95);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 0.28,
    map: makeDotTexture(THREE),
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geometry, material);
}

function createShape(THREE, geometry, color, { wireframe = false } = {}) {
  const group = new THREE.Group();
  if (wireframe) {
    group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color, wireframe: true, transparent: true, opacity: 0.22,
    })));
  } else {
    group.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.75 }),
    ));
    group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.07, depthWrite: false,
    })));
  }
  return group;
}

async function start() {
  if (!webglAvailable()) return;

  let THREE;
  try {
    THREE = await import(THREE_URL);
  } catch (error) {
    console.warn('3D background unavailable:', error);
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.id = 'scene-3d';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: !isSmallScreen,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmallScreen ? 1.25 : 1.75));

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0b0e17, 0.028);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  camera.position.z = 18;

  const stars = createStars(THREE);
  scene.add(stars);

  const shapeSpecs = [
    [new THREE.IcosahedronGeometry(2.4, 0), PALETTE[0]],
    [new THREE.TorusKnotGeometry(1.5, 0.42, 110, 12), PALETTE[1], { wireframe: true }],
    [new THREE.OctahedronGeometry(2, 0), PALETTE[2]],
    [new THREE.TorusGeometry(1.9, 0.55, 12, 48), PALETTE[3], { wireframe: true }],
    [new THREE.DodecahedronGeometry(2.1, 0), PALETTE[0]],
    [new THREE.IcosahedronGeometry(2.3, 1), PALETTE[1]],
    [new THREE.TetrahedronGeometry(2.3, 0), PALETTE[2]],
    [new THREE.TorusKnotGeometry(1.4, 0.35, 90, 10, 2, 5), PALETTE[3], { wireframe: true }],
    [new THREE.OctahedronGeometry(2.2, 0), PALETTE[0]],
  ];
  const shapeCount = isSmallScreen ? 6 : shapeSpecs.length;
  const shapes = shapeSpecs.slice(0, shapeCount).map(([geometry, color, options], i) => {
    const mesh = createShape(THREE, geometry, color, options);
    mesh.userData = {
      side: i % 2 === 0 ? 1 : -1,
      spin: new THREE.Vector3(0.12 + Math.random() * 0.2, 0.15 + Math.random() * 0.25, 0.05),
      phase: Math.random() * Math.PI * 2,
      depth: -4 - Math.random() * 5,
    };
    scene.add(mesh);
    return mesh;
  });

  // Spread the shapes down the page and fit each one into the empty margin
  // beside the content column, so they sit next to the text, not behind it.
  const CONTENT_WIDTH = 1120;
  const SHAPE_RADIUS = 2.4; // rough radius of the geometries above
  function layout() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    const gutterPx = Math.max(0, (width - CONTENT_WIDTH) / 2);
    // Small margins: tuck the shape half off-screen at the edge instead.
    const radiusPx = Math.max(gutterPx * 0.34, 50);
    const centerFromEdgePx = gutterPx > 2 * radiusPx ? gutterPx / 2 : radiusPx * 0.35;

    const pageDepth = Math.max(0, document.documentElement.scrollHeight - height) * SCROLL_TO_WORLD;
    const step = shapes.length > 1 ? (pageDepth + 6) / (shapes.length - 1) : 0;
    shapes.forEach((mesh, i) => {
      const distance = camera.position.z - mesh.userData.depth;
      const halfWidth = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * distance * camera.aspect;
      const worldPerPx = (halfWidth * 2) / width;
      mesh.scale.setScalar(Math.min(1.3, (radiusPx * worldPerPx) / SHAPE_RADIUS));
      mesh.userData.baseY = 3 - i * step;
      mesh.position.set(
        mesh.userData.side * (halfWidth - centerFromEdgePx * worldPerPx),
        mesh.userData.baseY,
        mesh.userData.depth,
      );
    });
  }

  const pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0 };
  window.addEventListener('pointermove', (event) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  let cameraY = -window.scrollY * SCROLL_TO_WORLD;
  let lastTime = performance.now();
  let elapsed = 0;
  let spinBoost = 0;
  let running = false;

  function render(now) {
    const delta = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += delta;

    const targetY = -window.scrollY * SCROLL_TO_WORLD;
    const velocity = targetY - cameraY;
    cameraY += velocity * 0.08;
    spinBoost = spinBoost * 0.92 + Math.min(Math.abs(velocity), 4) * 0.08;

    pointer.smoothX += (pointer.x - pointer.smoothX) * 0.05;
    pointer.smoothY += (pointer.y - pointer.smoothY) * 0.05;

    camera.position.x = pointer.smoothX * 1.6;
    camera.position.y = cameraY - pointer.smoothY * 1.1;
    camera.lookAt(0, cameraY, 0);

    // Stars drift slower than the camera, which gives depth when scrolling.
    stars.position.y = cameraY * 0.85;
    stars.rotation.z = elapsed * 0.01;
    stars.rotation.y = pointer.smoothX * 0.05;

    shapes.forEach((mesh) => {
      const { spin, phase, baseY } = mesh.userData;
      const speed = 1 + spinBoost * 3;
      mesh.rotation.x += spin.x * delta * speed;
      mesh.rotation.y += spin.y * delta * speed;
      mesh.rotation.z += spin.z * delta;
      mesh.position.y = baseY + Math.sin(elapsed * 0.6 + phase) * 0.5;
    });

    renderer.render(scene, camera);
  }

  function loop(now) {
    if (!running) return;
    render(now);
    requestAnimationFrame(loop);
  }

  function play() {
    if (running || reduceMotion) return;
    running = true;
    lastTime = performance.now();
    requestAnimationFrame(loop);
  }

  layout();
  render(performance.now());
  canvas.classList.add('ready');

  window.addEventListener('resize', () => {
    layout();
    if (!running) render(performance.now());
  });
  // The page grows once fonts/images load; re-spread the shapes.
  window.addEventListener('load', layout);
  document.addEventListener('site:loaded', layout);

  // Reduced motion: keep the single static frame rendered above.
  if (reduceMotion) return;

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) running = false;
    else play();
  });
  play();
}

start();
