import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';

const ROAD_WIDTH = 16;
const SAMPLE_COUNT = 480;
const MAX_SPEED = 58;
const NITRO_MAX_SPEED = 72;
const BASE_FOV = 65;
const CHECKPOINTS = [0.25, 0.5, 0.75, 0];

const app = document.querySelector('#app');
const overlay = document.querySelector('#overlay');
const hud = document.querySelector('#hud');
const speedElement = document.querySelector('#speed');
const lapElement = document.querySelector('#lap');
const timeElement = document.querySelector('#time');
const bestElement = document.querySelector('#best');
const rankElement = document.querySelector('#rank');
const nitroFill = document.querySelector('#nitro-fill');
const countdownElement = document.querySelector('#countdown');
const minimap = document.querySelector('#minimap');
const minimapContext = minimap.getContext('2d');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fc7e8);
scene.fog = new THREE.Fog(0x8fc7e8, 100, 280);

const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.1, 600);
const cameraRig = new THREE.Group();
cameraRig.add(camera);
scene.add(cameraRig);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.xr.enabled = true;
app.appendChild(renderer.domElement);
document.querySelector('#vr-button').appendChild(VRButton.createButton(renderer));

const hemisphere = new THREE.HemisphereLight(0xd9efff, 0x34422f, 2.1);
scene.add(hemisphere);

const sun = new THREE.DirectionalLight(0xfff1d6, 3.1);
sun.position.set(-70, 100, 50);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -140;
sun.shadow.camera.right = 140;
sun.shadow.camera.top = 140;
sun.shadow.camera.bottom = -140;
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 300;
sun.shadow.bias = -0.0004;
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun);

const trackCurve = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(60, 0, 0),
    new THREE.Vector3(105, 0, 35),
    new THREE.Vector3(100, 0, 85),
    new THREE.Vector3(55, 0, 115),
    new THREE.Vector3(0, 0, 105),
    new THREE.Vector3(-45, 0, 65),
    new THREE.Vector3(-35, 0, 20),
  ],
  true,
  'catmullrom',
  0.5,
);

const trackSamples = [];
const trackTangents = [];
for (let index = 0; index < SAMPLE_COUNT; index += 1) {
  const t = index / SAMPLE_COUNT;
  trackSamples.push(trackCurve.getPointAt(t));
  trackTangents.push(trackCurve.getTangentAt(t).normalize());
}
const trackLength = trackCurve.getLength();

function getNearestTrack(position) {
  let bestIndex = 0;
  let bestDistance = Infinity;

  for (let index = 0; index < trackSamples.length; index += 1) {
    const dx = position.x - trackSamples[index].x;
    const dz = position.z - trackSamples[index].z;
    const distance = dx * dx + dz * dz;
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  }

  return { index: bestIndex, distance: Math.sqrt(bestDistance) };
}

function createRoad() {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let index = 0; index <= SAMPLE_COUNT; index += 1) {
    const sampleIndex = index % SAMPLE_COUNT;
    const point = trackSamples[sampleIndex];
    const tangent = trackTangents[sampleIndex];
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const left = point.clone().addScaledVector(side, ROAD_WIDTH / 2);
    const right = point.clone().addScaledVector(side, -ROAD_WIDTH / 2);
    positions.push(left.x, 0.02, left.z, right.x, 0.02, right.z);
    uvs.push(0, index / 8, 1, index / 8);

    if (index < SAMPLE_COUNT) {
      const a = index * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const road = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: 0x25292f, roughness: 0.88, metalness: 0.04 }),
  );
  road.receiveShadow = true;
  scene.add(road);
}

function createTrackDetails() {
  const dummy = new THREE.Object3D();
  const dashCount = Math.floor(SAMPLE_COUNT / 12);
  const dashes = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.35, 0.03, 2.4),
    new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.6 }),
    dashCount,
  );

  for (let index = 0; index < dashCount; index += 1) {
    const sampleIndex = index * 12;
    const point = trackSamples[sampleIndex];
    const tangent = trackTangents[sampleIndex];
    dummy.position.set(point.x, 0.07, point.z);
    dummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
    dummy.updateMatrix();
    dashes.setMatrixAt(index, dummy.matrix);
  }
  dashes.instanceMatrix.needsUpdate = true;
  dashes.receiveShadow = true;
  scene.add(dashes);

  const barrierStep = 8;
  const barrierCount = Math.floor(SAMPLE_COUNT / barrierStep) * 2;
  const barriers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.35, 0.9, 3.2),
    new THREE.MeshStandardMaterial({ color: 0xd9dee5, roughness: 0.72 }),
    barrierCount,
  );
  let barrierIndex = 0;

  for (let index = 0; index < SAMPLE_COUNT; index += barrierStep) {
    const point = trackSamples[index];
    const tangent = trackTangents[index];
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

    for (const sign of [-1, 1]) {
      dummy.position.copy(point).addScaledVector(side, sign * (ROAD_WIDTH / 2 + 0.6));
      dummy.position.y = 0.45;
      dummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
      dummy.updateMatrix();
      barriers.setMatrixAt(barrierIndex, dummy.matrix);
      barrierIndex += 1;
    }
  }
  barriers.instanceMatrix.needsUpdate = true;
  barriers.castShadow = true;
  barriers.receiveShadow = true;
  scene.add(barriers);

  const startPoint = trackSamples[0];
  const startTangent = trackTangents[0];
  const startLine = new THREE.Mesh(
    new THREE.BoxGeometry(ROAD_WIDTH, 0.04, 1.2),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
  );
  startLine.position.set(startPoint.x, 0.08, startPoint.z);
  startLine.rotation.y = Math.atan2(startTangent.x, startTangent.z);
  scene.add(startLine);
}

function createScenery() {
  let seed = 42;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const dummy = new THREE.Object3D();
  const treeCount = 80;
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.35, 0.5, 2.4, 7),
    new THREE.MeshStandardMaterial({ color: 0x5b3a29, roughness: 1 }),
    treeCount,
  );
  const foliage = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1.8, 4.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.95 }),
    treeCount,
  );
  let placed = 0;

  for (let attempt = 0; attempt < treeCount * 30 && placed < treeCount; attempt += 1) {
    const x = -170 + random() * 360;
    const z = -90 + random() * 330;
    const nearest = getNearestTrack(new THREE.Vector3(x, 0, z));
    if (nearest.distance < ROAD_WIDTH / 2 + 7) continue;

    const scale = 0.7 + random() * 0.9;
    dummy.position.set(x, 1.2 * scale, z);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, 3.7 * scale, z);
    dummy.updateMatrix();
    foliage.setMatrixAt(placed, dummy.matrix);
    placed += 1;
  }

  trunks.count = placed;
  foliage.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  foliage.instanceMatrix.needsUpdate = true;
  trunks.castShadow = true;
  foliage.castShadow = true;
  foliage.receiveShadow = true;
  scene.add(trunks, foliage);

  const mountainCount = 12;
  const mountains = new THREE.InstancedMesh(
    new THREE.ConeGeometry(25, 35, 5),
    new THREE.MeshStandardMaterial({ color: 0x60706a, roughness: 1 }),
    mountainCount,
  );

  for (let index = 0; index < mountainCount; index += 1) {
    const angle = (index / mountainCount) * Math.PI * 2;
    const radius = 210 + random() * 50;
    const scale = 0.8 + random() * 0.8;
    dummy.position.set(Math.cos(angle) * radius + 30, 12 * scale, Math.sin(angle) * radius + 60);
    dummy.rotation.set(0, random() * Math.PI, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    mountains.setMatrixAt(index, dummy.matrix);
  }

  mountains.instanceMatrix.needsUpdate = true;
  scene.add(mountains);
}

function createCar(color, withNitro = false) {
  const car = new THREE.Group();
  const bodyMaterial = new THREE.MeshStandardMaterial({ color, metalness: 0.65, roughness: 0.28 });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: 0x11151b, metalness: 0.45, roughness: 0.38 });
  const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x090909, roughness: 0.92 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 4.2), bodyMaterial);
  body.position.y = 0.65;
  body.castShadow = true;
  car.add(body);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 1.9), darkMaterial);
  cabin.position.set(0, 1.15, -0.2);
  cabin.castShadow = true;
  car.add(cabin);

  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2, 0.12, 0.5), darkMaterial);
  spoiler.position.set(0, 1, -1.85);
  spoiler.castShadow = true;
  car.add(spoiler);

  const wheelGeometry = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 20);
  wheelGeometry.rotateZ(Math.PI / 2);
  for (const x of [-1.05, 1.05]) {
    for (const z of [-1.35, 1.35]) {
      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
      wheel.position.set(x, 0.42, z);
      wheel.castShadow = true;
      car.add(wheel);
    }
  }

  const lightMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff4c2,
    emissive: 0xffe8a3,
    emissiveIntensity: 2,
  });
  for (const x of [-0.65, 0.65]) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.08), lightMaterial);
    light.position.set(x, 0.72, 2.12);
    car.add(light);
  }

  const nitroFlames = [];
  if (withNitro) {
    const flameMaterial = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.9 });
    for (const x of [-0.55, 0.55]) {
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 8), flameMaterial);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(x, 0.55, -2.35);
      flame.visible = false;
      car.add(flame);
      nitroFlames.push(flame);
    }
  }
  car.userData.nitroFlames = nitroFlames;

  return car;
}

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(600, 600),
  new THREE.MeshStandardMaterial({ color: 0x354d34, roughness: 1 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.05;
ground.receiveShadow = true;
scene.add(ground);

createRoad();
createTrackDetails();
createScenery();

const player = {
  mesh: createCar(0xff4d4d, true),
  velocity: new THREE.Vector3(),
  speed: 0,
  yaw: 0,
  nearestIndex: 0,
  nextCheckpoint: 0,
  lap: 1,
  lapStart: 0,
  bestLap: null,
  nitro: 100,
  drifting: false,
  nitroActive: false,
};
const ai = {
  mesh: createCar(0x4d8dff),
  distance: 0,
  speed: 32,
};
scene.add(player.mesh, ai.mesh);

let raceStarted = false;
let raceTime = 0;
let racePosition = 1;
let countdown = 0;
let goTimer = 0;
let lastTime = performance.now();
const keys = new Set();
const controllers = [];

const minimapBounds = trackSamples.reduce(
  (bounds, point) => ({
    minX: Math.min(bounds.minX, point.x),
    maxX: Math.max(bounds.maxX, point.x),
    minZ: Math.min(bounds.minZ, point.z),
    maxZ: Math.max(bounds.maxZ, point.z),
  }),
  { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity },
);
const minimapWidth = minimapBounds.maxX - minimapBounds.minX || 1;
const minimapHeight = minimapBounds.maxZ - minimapBounds.minZ || 1;
const minimapScale = Math.min(156 / minimapWidth, 156 / minimapHeight);
const minimapOffsetX = (180 - minimapWidth * minimapScale) / 2 - minimapBounds.minX * minimapScale;
const minimapOffsetY = (180 - minimapHeight * minimapScale) / 2 - minimapBounds.minZ * minimapScale;

function placeOnTrack(object, t, offset) {
  const point = trackCurve.getPointAt(t);
  const tangent = trackCurve.getTangentAt(t).normalize();
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  object.position.copy(point).addScaledVector(side, offset);
  object.position.y = 0.02;
  object.rotation.y = Math.atan2(tangent.x, tangent.z);
}

function formatTime(value) {
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  const milliseconds = Math.floor((value % 1) * 1000);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}`;
}

function mapMinimapPoint(point) {
  return {
    x: point.x * minimapScale + minimapOffsetX,
    y: point.z * minimapScale + minimapOffsetY,
  };
}

function drawMinimap() {
  minimapContext.clearRect(0, 0, 180, 180);
  minimapContext.fillStyle = 'rgba(10, 16, 25, 0.82)';
  minimapContext.fillRect(0, 0, 180, 180);
  minimapContext.beginPath();

  for (let index = 0; index <= SAMPLE_COUNT; index += 8) {
    const point = mapMinimapPoint(trackSamples[index % SAMPLE_COUNT]);
    if (index === 0) minimapContext.moveTo(point.x, point.y);
    else minimapContext.lineTo(point.x, point.y);
  }

  minimapContext.closePath();
  minimapContext.lineJoin = 'round';
  minimapContext.strokeStyle = '#64748b';
  minimapContext.lineWidth = 9;
  minimapContext.stroke();
  minimapContext.strokeStyle = '#cbd5e1';
  minimapContext.lineWidth = 2;
  minimapContext.stroke();

  const drawDot = (position, color) => {
    const point = mapMinimapPoint(position);
    minimapContext.fillStyle = color;
    minimapContext.beginPath();
    minimapContext.arc(point.x, point.y, 5, 0, Math.PI * 2);
    minimapContext.fill();
  };

  drawDot(ai.mesh.position, '#60a5fa');
  drawDot(player.mesh.position, '#f87171');
}

function updateHUD() {
  speedElement.textContent = Math.round(Math.abs(player.speed) * 3.6);
  lapElement.textContent = player.lap;
  timeElement.textContent = formatTime(raceTime);
  bestElement.textContent = player.bestLap === null ? '--' : formatTime(player.bestLap);
  rankElement.textContent = `${racePosition}/2`;
  nitroFill.style.width = `${player.nitro}%`;
  nitroFill.classList.toggle('active', player.nitroActive);
  drawMinimap();
}

function resetRace() {
  player.velocity.set(0, 0, 0);
  player.speed = 0;
  player.nearestIndex = 0;
  player.nextCheckpoint = 0;
  player.lap = 1;
  player.lapStart = 0;
  player.bestLap = null;
  player.nitro = 100;
  player.drifting = false;
  player.nitroActive = false;
  placeOnTrack(player.mesh, 0, -2.5);
  player.yaw = player.mesh.rotation.y;
  for (const flame of player.mesh.userData.nitroFlames) flame.visible = false;

  ai.distance = 0;
  ai.speed = 32;
  placeOnTrack(ai.mesh, 0, 2.5);

  raceStarted = false;
  raceTime = 0;
  racePosition = 1;
  countdown = 0;
  goTimer = 0;
  countdownElement.classList.add('hidden');
  minimap.classList.add('hidden');
  overlay.classList.remove('hidden');
  hud.classList.add('hidden');
  updateHUD();
}

function startRace() {
  if (raceStarted || countdown > 0 || goTimer > 0) return;
  countdown = 3;
  countdownElement.textContent = '3';
  countdownElement.classList.remove('hidden');
  overlay.classList.add('hidden');
  hud.classList.remove('hidden');
  minimap.classList.remove('hidden');
}

function updateCountdown(dt) {
  if (countdown > 0) {
    countdown -= dt;
    if (countdown > 0) {
      countdownElement.textContent = Math.ceil(countdown);
      return;
    }
    raceStarted = true;
    countdownElement.textContent = 'GO!';
    goTimer = 0.8;
    return;
  }

  if (goTimer > 0) {
    goTimer -= dt;
    if (goTimer <= 0) countdownElement.classList.add('hidden');
  }
}

function readInput() {
  let throttle = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
  let brake = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
  let steer = (keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : 0) +
    (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
  let drift = keys.has('Space');
  let nitro = keys.has('ShiftLeft') || keys.has('ShiftRight');

  if (renderer.xr.isPresenting) {
    for (const controller of controllers) {
      const gamepad = controller.userData.gamepad;
      if (!gamepad) continue;
      const axes = gamepad.axes;
      const x = axes[2] ?? axes[0] ?? 0;
      const y = axes[3] ?? axes[1] ?? 0;
      const rightTrigger = gamepad.buttons?.[7]?.value ?? 0;
      const leftTrigger = gamepad.buttons?.[6]?.value ?? 0;

      if (Math.abs(x) > 0.15) steer = x;
      if (y < -0.15) throttle = Math.max(throttle, -y);
      if (y > 0.15) brake = Math.max(brake, y);
      throttle = Math.max(throttle, rightTrigger);
      brake = Math.max(brake, leftTrigger);
      drift = drift || (gamepad.buttons?.[4]?.pressed ?? false);
      nitro = nitro || (gamepad.buttons?.[5]?.pressed ?? false);
    }
  }

  return { throttle, brake, steer: THREE.MathUtils.clamp(steer, -1, 1), drift, nitro };
}

function updatePlayer(dt, input) {
  if (!raceStarted) return;
  raceTime += dt;

  const before = getNearestTrack(player.mesh.position);
  const offTrack = before.distance > ROAD_WIDTH / 2;
  let forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  let right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  let forwardSpeed = player.velocity.dot(forward);
  let lateralSpeed = player.velocity.dot(right);
  const speedRatio = THREE.MathUtils.clamp(Math.abs(forwardSpeed) / MAX_SPEED, 0, 1);

  player.drifting = input.drift && Math.abs(forwardSpeed) > 8 && Math.abs(input.steer) > 0.15;
  player.nitroActive = input.nitro && input.throttle > 0 && player.nitro > 0 && forwardSpeed > 5;

  if (player.nitroActive) player.nitro = Math.max(0, player.nitro - 32 * dt);
  else player.nitro = Math.min(100, player.nitro + 14 * dt);

  const maxSpeed = offTrack ? 18 : (player.nitroActive ? NITRO_MAX_SPEED : MAX_SPEED);
  if (input.throttle > 0) forwardSpeed += (player.nitroActive ? 34 : 20) * input.throttle * dt;
  if (input.brake > 0) {
    if (forwardSpeed > 0.5) forwardSpeed -= 36 * input.brake * dt;
    else forwardSpeed -= 12 * input.brake * dt;
  }
  if (input.throttle === 0 && input.brake === 0) forwardSpeed *= Math.max(0, 1 - 0.65 * dt);
  forwardSpeed -= forwardSpeed * 0.08 * dt;
  if (offTrack) {
    forwardSpeed *= Math.max(0, 1 - 1.8 * dt);
    lateralSpeed *= Math.max(0, 1 - 2.5 * dt);
  }
  forwardSpeed = THREE.MathUtils.clamp(forwardSpeed, -12, NITRO_MAX_SPEED);
  if (forwardSpeed > maxSpeed) {
    forwardSpeed = THREE.MathUtils.lerp(forwardSpeed, maxSpeed, 1 - Math.exp(-2.5 * dt));
  }

  const steerAngle = input.steer * 0.34 * (1 - 0.65 * speedRatio);
  if (Math.abs(forwardSpeed) > 0.1) {
    const driftBoost = player.drifting ? 1.65 : 1;
    player.yaw += (forwardSpeed / 3.2) * Math.tan(steerAngle) * dt * 0.65 * driftBoost;
  }

  forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const grip = player.drifting ? 1.3 : (offTrack ? 3.2 : 8.5);
  lateralSpeed *= Math.exp(-grip * dt);
  if (player.drifting) lateralSpeed -= input.steer * forwardSpeed * 0.85 * dt;

  player.velocity.copy(forward).multiplyScalar(forwardSpeed).addScaledVector(right, lateralSpeed);
  player.mesh.position.addScaledVector(player.velocity, dt);
  player.speed = forwardSpeed;
  player.mesh.rotation.y = player.yaw - (player.drifting ? input.steer * 0.22 : 0);

  for (const flame of player.mesh.userData.nitroFlames) {
    flame.visible = player.nitroActive;
    if (player.nitroActive) flame.scale.set(1, 0.8 + Math.sin(raceTime * 45) * 0.25, 1);
  }

  const after = getNearestTrack(player.mesh.position);
  player.nearestIndex = after.index;

  if (after.distance > ROAD_WIDTH * 1.8) {
    const point = trackSamples[after.index];
    const tangent = trackTangents[after.index];
    player.mesh.position.copy(point);
    player.mesh.position.y = 0.02;
    player.yaw = Math.atan2(tangent.x, tangent.z);
    player.mesh.rotation.y = player.yaw;
    player.speed *= 0.25;
    player.velocity.set(Math.sin(player.yaw), 0, Math.cos(player.yaw)).multiplyScalar(player.speed);
  }

  const checkpointIndex = Math.floor(CHECKPOINTS[player.nextCheckpoint] * SAMPLE_COUNT) % SAMPLE_COUNT;
  const checkpoint = trackSamples[checkpointIndex];
  if (player.mesh.position.distanceTo(checkpoint) < ROAD_WIDTH * 0.8) {
    player.nextCheckpoint += 1;
    if (player.nextCheckpoint >= CHECKPOINTS.length) {
      const lapTime = raceTime - player.lapStart;
      player.bestLap = player.bestLap === null ? lapTime : Math.min(player.bestLap, lapTime);
      player.lapStart = raceTime;
      player.lap += 1;
      player.nextCheckpoint = 0;
      player.nitro = Math.min(100, player.nitro + 25);
    }
  }
}

function updateAI(dt) {
  if (!raceStarted) return;

  const t = (ai.distance / trackLength) % 1;
  const tangent = trackCurve.getTangentAt(t).normalize();
  const ahead = trackCurve.getTangentAt((t + 0.025) % 1).normalize();
  const curvature = tangent.angleTo(ahead);
  const playerProgress = (player.lap - 1) + player.nearestIndex / SAMPLE_COUNT;
  const aiProgress = ai.distance / trackLength;
  const rubberBand = THREE.MathUtils.clamp((playerProgress - aiProgress) * 18, -4, 5);
  const targetSpeed = THREE.MathUtils.clamp(35 - curvature * 28 + rubberBand, 20, 44);
  ai.speed = THREE.MathUtils.lerp(ai.speed, targetSpeed, 1 - Math.exp(-2 * dt));
  ai.distance += ai.speed * dt;

  const offset = 2.5 + Math.sin(ai.distance * 0.035) * 1.2;
  placeOnTrack(ai.mesh, (ai.distance / trackLength) % 1, offset);
}

function updateRacePosition() {
  const playerProgress = (player.lap - 1) + player.nearestIndex / SAMPLE_COUNT;
  const aiProgress = ai.distance / trackLength;
  racePosition = playerProgress >= aiProgress ? 1 : 2;
}

function updateCamera(dt) {
  for (const controller of controllers) controller.visible = renderer.xr.isPresenting;

  if (renderer.xr.isPresenting) {
    cameraRig.position.copy(player.mesh.position);
    cameraRig.rotation.set(0, 0, 0);
    camera.position.set(0, 0, 0);
    return;
  }

  cameraRig.position.set(0, 0, 0);
  cameraRig.rotation.set(0, 0, 0);
  const speedRatio = THREE.MathUtils.clamp(Math.abs(player.speed) / MAX_SPEED, 0, 1);
  const targetFov = BASE_FOV + speedRatio * 8 + (player.nitroActive ? 8 : 0);
  if (Math.abs(camera.fov - targetFov) > 0.01) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-4 * dt));
    camera.updateProjectionMatrix();
  }

  const forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  const desired = player.mesh.position.clone().addScaledVector(forward, -(8 + speedRatio * 2));
  desired.y = 4 + speedRatio;
  camera.position.lerp(desired, 1 - Math.pow(0.002, dt));
  const target = player.mesh.position.clone().addScaledVector(forward, 5);
  target.y = 1;
  camera.lookAt(target);
}

window.addEventListener('keydown', (event) => {
  keys.add(event.code);
  if (event.code === 'KeyR') resetRace();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

document.querySelector('#start').addEventListener('click', startRace);
renderer.xr.addEventListener('sessionstart', startRace);

for (let index = 0; index < 2; index += 1) {
  const controller = renderer.xr.getController(index);
  controller.addEventListener('connected', (event) => {
    controller.userData.gamepad = event.data.gamepad;
  });
  controller.addEventListener('disconnected', () => {
    controller.userData.gamepad = null;
  });
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({ color: 0xffffff }),
  );
  controller.add(line);
  cameraRig.add(controller);
  controllers.push(controller);
}

resetRace();
updateCamera(1);

renderer.setAnimationLoop((time) => {
  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;
  const input = readInput();
  if (!raceStarted && countdown === 0 && goTimer === 0 && (input.throttle > 0 || input.brake > 0)) {
    startRace();
  }
  updateCountdown(dt);
  updatePlayer(dt, input);
  updateAI(dt);
  updateRacePosition();
  updateCamera(dt);
  updateHUD();
  renderer.render(scene, camera);
});
