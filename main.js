import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';

const ROAD_WIDTH = 16;
const SAMPLE_COUNT = 480;
const MAX_SPEED = 58;
const CHECKPOINTS = [0.25, 0.5, 0.75, 0];

const app = document.querySelector('#app');
const overlay = document.querySelector('#overlay');
const hud = document.querySelector('#hud');
const speedElement = document.querySelector('#speed');
const lapElement = document.querySelector('#lap');
const timeElement = document.querySelector('#time');
const bestElement = document.querySelector('#best');
const rankElement = document.querySelector('#rank');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fc7e8);
scene.fog = new THREE.Fog(0x8fc7e8, 100, 280);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 600);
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

function createCar(color) {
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

const player = {
  mesh: createCar(0xff4d4d),
  speed: 0,
  yaw: 0,
  nearestIndex: 0,
  nextCheckpoint: 0,
  lap: 1,
  lapStart: 0,
  bestLap: null,
};
const ai = {
  mesh: createCar(0x4d8dff),
  distance: 0,
  speed: 28,
};
scene.add(player.mesh, ai.mesh);

let raceStarted = false;
let raceTime = 0;
let racePosition = 1;
let lastTime = performance.now();
const keys = new Set();
const controllers = [];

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

function updateHUD() {
  speedElement.textContent = Math.round(Math.abs(player.speed) * 3.6);
  lapElement.textContent = player.lap;
  timeElement.textContent = formatTime(raceTime);
  bestElement.textContent = player.bestLap === null ? '--' : formatTime(player.bestLap);
  rankElement.textContent = `${racePosition}/2`;
}

function resetRace() {
  player.speed = 0;
  player.nearestIndex = 0;
  player.nextCheckpoint = 0;
  player.lap = 1;
  player.lapStart = 0;
  player.bestLap = null;
  placeOnTrack(player.mesh, 0, -2.5);
  player.yaw = player.mesh.rotation.y;

  ai.distance = 0;
  ai.speed = 28;
  placeOnTrack(ai.mesh, 0, 2.5);

  raceStarted = false;
  raceTime = 0;
  racePosition = 1;
  overlay.classList.remove('hidden');
  hud.classList.add('hidden');
  updateHUD();
}

function startRace() {
  if (raceStarted) return;
  raceStarted = true;
  overlay.classList.add('hidden');
  hud.classList.remove('hidden');
}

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

function readInput() {
  let throttle = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
  let brake = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
  let steer = (keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : 0) +
    (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);

  if (renderer.xr.isPresenting) {
    for (const controller of controllers) {
      const gamepad = controller.userData.gamepad;
      if (!gamepad) continue;
      const axes = gamepad.axes;
      const x = axes[2] ?? axes[0] ?? 0;
      const y = axes[3] ?? axes[1] ?? 0;
      const rightTrigger = gamepad.buttons[7]?.value ?? 0;
      const leftTrigger = gamepad.buttons[6]?.value ?? 0;

      if (Math.abs(x) > 0.15) steer = x;
      if (y < -0.15) throttle = Math.max(throttle, -y);
      if (y > 0.15) brake = Math.max(brake, y);
      throttle = Math.max(throttle, rightTrigger);
      brake = Math.max(brake, leftTrigger);
    }
  }

  return { throttle, brake, steer: THREE.MathUtils.clamp(steer, -1, 1) };
}

function updatePlayer(dt, input) {
  if (!raceStarted) return;
  raceTime += dt;

  const before = getNearestTrack(player.mesh.position);
  const offTrack = before.distance > ROAD_WIDTH / 2;
  const speedRatio = THREE.MathUtils.clamp(Math.abs(player.speed) / MAX_SPEED, 0, 1);
  const maxSpeed = offTrack ? 18 : MAX_SPEED;

  if (input.throttle > 0) player.speed += 20 * input.throttle * dt;
  if (input.brake > 0) {
    if (player.speed > 0.5) player.speed -= 34 * input.brake * dt;
    else player.speed -= 12 * input.brake * dt;
  }
  if (input.throttle === 0 && input.brake === 0) player.speed *= Math.max(0, 1 - 0.8 * dt);
  player.speed -= player.speed * 0.1 * dt;
  if (offTrack) player.speed *= Math.max(0, 1 - 2 * dt);
  player.speed = THREE.MathUtils.clamp(player.speed, -12, maxSpeed);

  const steerAngle = input.steer * 0.32 * (1 - 0.7 * speedRatio);
  if (Math.abs(player.speed) > 0.1) {
    player.yaw += (player.speed / 3.2) * Math.tan(steerAngle) * dt * 0.65;
  }
  player.mesh.rotation.y = player.yaw;

  const forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  player.mesh.position.addScaledVector(forward, player.speed * dt);
  player.mesh.position.y = 0.02;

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
    }
  }

  const playerProgress = (player.lap - 1) + player.nearestIndex / SAMPLE_COUNT;
  const aiProgress = ai.distance / trackLength;
  racePosition = playerProgress >= aiProgress ? 1 : 2;
}

function updateAI(dt) {
  if (!raceStarted) return;
  ai.distance += ai.speed * dt;
  placeOnTrack(ai.mesh, (ai.distance / trackLength) % 1, 2.5);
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
  const forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  const desired = player.mesh.position.clone().addScaledVector(forward, -8);
  desired.y = 4;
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
  if (!raceStarted && (input.throttle > 0 || input.brake > 0)) startRace();
  updatePlayer(dt, input);
  updateAI(dt);
  updateCamera(dt);
  updateHUD();
  renderer.render(scene, camera);
});
