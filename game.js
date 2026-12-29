const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const noteLog = document.getElementById('noteLog');
const victoryOverlay = document.getElementById('victoryOverlay');
const nextLevelBtn = document.getElementById('nextLevelBtn');
const mainMenuBtn = document.getElementById('mainMenuBtn');
const endingStats = document.getElementById('endingStats');

let levelComplete = false;
let currentLevel = 1;
let worldWidth = 1024;
let cameraX = 0;
let totalPlayTime = 0;

nextLevelBtn.addEventListener('click', () => {
  if (currentLevel === 3) {
    totalPlayTime = 0;
    loadLevel(1);
  } else {
    loadLevel(currentLevel + 1);
  }
});

mainMenuBtn.addEventListener('click', () => {
  totalPlayTime = 0;
  loadLevel(1);
});

// --- Assets ---
const bgImg = new Image();
bgImg.src = 'foundry_environment.jpg';

const spriteImg = new Image();
spriteImg.src = 'player_character_spritesheet.jpg';

// --- Web Audio API Bell Synthesizer ---
let audioCtx = null;

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

/**
 * Synthesizes a resonant bronze bell tone using inharmonic partials.
 * @param {number} baseFreq - Fundamental frequency in Hz
 */
function playBellSound(baseFreq) {
  ensureAudio();
  const now = audioCtx.currentTime;

  // Classic bronze bell partial ratios & relative gains
  const partials = [
    { ratio: 0.5, gain: 0.35, decay: 2.8 },  // Hum note
    { ratio: 1.0, gain: 0.65, decay: 2.4 },  // Prime
    { ratio: 1.2, gain: 0.45, decay: 2.0 },  // Tierce (minor 3rd)
    { ratio: 1.5, gain: 0.30, decay: 1.6 },  // Quint
    { ratio: 2.0, gain: 0.40, decay: 1.4 },  // Nominal
    { ratio: 2.756, gain: 0.18, decay: 0.9 } // Metallic shimmer
  ];

  const master = audioCtx.createGain();
  master.gain.setValueAtTime(0.45, now);
  master.connect(audioCtx.destination);

  partials.forEach((p) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * p.ratio, now);

    // Sharp metallic strike attack, exponential decay
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(p.gain, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + p.decay);

    osc.connect(gain);
    gain.connect(master);

    osc.start(now);
    osc.stop(now + p.decay + 0.05);
  });
}

// --- Input ---
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyJ' || e.code === 'KeyF') {
    triggerHammerSwing();
  } else if (e.code === 'KeyT') {
    tutorial.active = !tutorial.active;
    if (tutorial.active) resetTutorial();
  } else if (e.code === 'KeyR') {
    resetTutorial();
  } else if (e.code === 'KeyC') {
    startChordChallenge();
  } else if (e.code === 'KeyH') {
    startAdvancedRhythm();
  } else if (e.code === 'KeyP') {
    startPrecisionChallenge();
  }
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});
canvas.addEventListener('mousedown', () => {
  ensureAudio();
  triggerHammerSwing();
});

// --- World & Platforms ---
const GRAVITY = 1500;
const GROUND_Y = 500;

const platforms = [
  { x: 0, y: GROUND_Y, w: 1024, h: 76 },       // Main foundry floor
  { x: 110, y: 380, w: 190, h: 18 },           // Left mechanical platform
  { x: 415, y: 330, w: 194, h: 18 },           // Center high platform
  { x: 724, y: 380, w: 190, h: 18 }            // Right mechanical platform
];

// --- Cooling Slag Patches ---
const levers = [];

const risingWater = {
  active: false,
  levelY: 576,
  targetY: 576,
  timer: 0,
  interval: 10,
  stepAmount: 28,
  minY: 290
};

function loadLevel(lvl) {
  currentLevel = lvl;
  levelComplete = false;
  victoryOverlay.classList.remove('visible');
  endingStats.style.display = 'none';
  mainMenuBtn.style.display = 'none';
  player.x = 100;
  player.y = GROUND_Y - player.h;
  player.vx = 0;
  player.vy = 0;
  player.slowTimer = 0;
  cameraX = 0;

  acousticGate.opening = false;
  acousticGate.openProgress = 0;
  acousticGate.glowIntensity = 0;
  dualGates.gateA = false;
  dualGates.gateB = false;
  resetBellSystems();

  risingWater.active = lvl === 2 || lvl === 3;
  risingWater.levelY = 576;
  risingWater.targetY = 576;
  risingWater.timer = 0;

  platforms.length = 0;
  movingPlatforms.length = 0;
  slagPatches.length = 0;
  bells.length = 0;
  levers.length = 0;

  if (lvl === 1) {
    worldWidth = 1024;
    acousticGate.x = 928;
    platforms.push(
      { x: 0, y: GROUND_Y, w: 1024, h: 76 },
      { x: 110, y: 380, w: 190, h: 18 },
      { x: 415, y: 330, w: 194, h: 18 },
      { x: 724, y: 380, w: 190, h: 18 }
    );
    movingPlatforms.push(
      { baseX: 315, baseY: 390, x: 315, y: 390, prevX: 315, w: 90, h: 16, axis: 'y', range: 65, speed: 1.5, phase: 0 }
    );
    slagPatches.push(
      { x: 310, y: GROUND_Y - 6, w: 110, h: 10, interval: 4.5, activeDuration: 2.6, phase: 0.0, visible: true },
      { x: 605, y: GROUND_Y - 6, w: 110, h: 10, interval: 5.5, activeDuration: 3.0, phase: 2.1, visible: true }
    );
    bells.push(
      { id: 1, name: 'Foundry Bass Bell', noteName: 'C4 (261.6 Hz)', freq: 261.63, x: 205, y: 250, radius: 36, color: '#cd7f32', glowColor: '#ff7b00', angle: 0, angVel: 0, hitCooldown: 0, ringPulse: 0 },
      { id: 2, name: 'Carillon Heart Bell', noteName: 'E4 (329.6 Hz)', freq: 329.63, x: 512, y: 200, radius: 32, color: '#d99043', glowColor: '#ffaa2b', angle: 0, angVel: 0, hitCooldown: 0, ringPulse: 0 },
      { id: 3, name: 'Crucible Chime Bell', noteName: 'G4 (392.0 Hz)', freq: 392.00, x: 819, y: 250, radius: 28, color: '#e6a555', glowColor: '#ffd257', angle: 0, angVel: 0, hitCooldown: 0, ringPulse: 0 }
    );
    resetTutorial();
  } else {
    // Level 2: Larger Twin-Lane Foundry with Moving Platforms & 4 Bells
    worldWidth = 1600;
    acousticGate.x = 1500;
    platforms.push(
      { x: 0, y: GROUND_Y, w: 1600, h: 76 },      // Lower Molten Lane
      { x: 240, y: 270, w: 280, h: 18 },           // Upper Catwalk Left
      { x: 660, y: 250, w: 300, h: 18 },           // Upper Catwalk Center
      { x: 1100, y: 270, w: 280, h: 18 }           // Upper Catwalk Right
    );
    movingPlatforms.push(
      { baseX: 110, baseY: 380, x: 110, y: 380, prevX: 110, w: 110, h: 16, axis: 'y', range: 95, speed: 1.6, phase: 0 },
      { baseX: 540, baseY: 330, x: 540, y: 330, prevX: 540, w: 110, h: 16, axis: 'x', range: 85, speed: 1.4, phase: 1.2 },
      { baseX: 980, baseY: 360, x: 980, y: 360, prevX: 980, w: 110, h: 16, axis: 'y', range: 90, speed: 1.8, phase: 2.4 }
    );
    slagPatches.push(
      { x: 350, y: GROUND_Y - 6, w: 130, h: 10, interval: 4.2, activeDuration: 2.5, phase: 0.0, visible: true },
      { x: 780, y: GROUND_Y - 6, w: 140, h: 10, interval: 5.8, activeDuration: 3.2, phase: 1.7, visible: true },
      { x: 1200, y: GROUND_Y - 6, w: 120, h: 10, interval: 5.0, activeDuration: 2.8, phase: 3.1, visible: true }
    );
    levers.push(
      { x: 200, y: GROUND_Y, w: 24, h: 36, activated: false, submerged: false },
      { x: 930, y: GROUND_Y, w: 24, h: 36, activated: false, submerged: false }
    );
    bells.push(
      { id: 1, group: 'A', name: 'Lower Forge Bell', noteName: 'C4 (261.6 Hz)', freq: 261.63, x: 380, y: 170, radius: 34, color: '#cd7f32', glowColor: '#ff7b00', angle: 0, angVel: 0, hitCooldown: 0, ringPulse: 0 },
      { id: 2, group: 'A', name: 'Upper Catwalk Bell', noteName: 'E4 (329.6 Hz)', freq: 329.63, x: 810, y: 150, radius: 32, color: '#d99043', glowColor: '#ffaa2b', angle: 0, angVel: 0, hitCooldown: 0, ringPulse: 0 },
      { id: 3, group: 'B', name: 'Molten Pit Bell', noteName: 'G4 (392.0 Hz)', freq: 392.00, x: 1180, y: 170, radius: 30, color: '#e6a555', glowColor: '#ffd257', angle: 0, angVel: 0, hitCooldown: 0, ringPulse: 0 },
      { id: 4, group: 'B', name: 'Carillon Spire Bell', noteName: 'A4 (440.0 Hz)', freq: 440.00, x: 1340, y: 170, radius: 28, color: '#f0b869', glowColor: '#ffe07d', angle: 0, angVel: 0, hitCooldown: 0, ringPulse: 0 }
    );
    chordChallenge.targetSequence = [1, 2, 3, 4];
    startChordChallenge();
    noteLog.textContent = 'Level 2: Dual Bell Targets — Activate Group A (1→2) then Group B (3→4) in rhythm!';
  } else {
    // Level 3: Final Foundry — Largest environment, 3 interconnected platforms, enormous bells, molten channels
    worldWidth = 2200;
    acousticGate.x = 2090;
    platforms.push(
      { x: 0, y: GROUND_Y, w: 2200, h: 76 },       // Molten Channel Floor
      { x: 180, y: 390, w: 460, h: 18 },            // Tier 1: Lower Platform
      { x: 740, y: 280, w: 540, h: 18 },            // Tier 2: Middle Platform
      { x: 1380, y: 175, w: 560, h: 18 }            // Tier 3: Upper Platform
    );
    movingPlatforms.push(
      { baseX: 600, baseY: 335, x: 600, y: 335, prevX: 600, w: 110, h: 16, axis: 'y', range: 60, speed: 1.6, phase: 0 },
      { baseX: 1260, baseY: 225, x: 1260, y: 225, prevX: 1260, w: 110, h: 16, axis: 'y', range: 55, speed: 1.7, phase: 1.4 }
    );
    slagPatches.push(
      { x: 320, y: GROUND_Y - 6, w: 160, h: 10, interval: 4.5, activeDuration: 2.7, phase: 0.0, visible: true },
      { x: 960, y: GROUND_Y - 6, w: 180, h: 10, interval: 5.2, activeDuration: 3.0, phase: 1.5, visible: true },
      { x: 1620, y: GROUND_Y - 6, w: 170, h: 10, interval: 4.8, activeDuration: 2.8, phase: 2.8, visible: true }
    );
    bells.push(
      { id: 1, group: 'A', name: 'Colossus Bass Bell', noteName: 'C4 (261.6 Hz)', freq: 261.63, x: 410, y: 260, radius: 46, color: '#cd7f32', glowColor: '#ff7b00', angle: 0, angVel: 0, hitCooldown: 0, ringPulse: 0 },
      { id: 2, group: 'A', name: 'Crucible Heart Bell', noteName: 'E4 (329.6 Hz)', freq: 329.63, x: 1010, y: 155, radius: 44, color: '#d99043', glowColor: '#ffaa2b', angle: 0, angVel: 0, hitCooldown: 0, ringPulse: 0 },
      { id: 3, group: 'B', name: 'Apex Chime Bell', noteName: 'G4 (392.0 Hz)', freq: 392.00, x: 1560, y: 75, radius: 42, color: '#e6a555', glowColor: '#ffd257', angle: 0, angVel: 0, hitCooldown: 0, ringPulse: 0 },
      { id: 4, group: 'B', name: 'Grand Carillon Bell', noteName: 'C5 (523.3 Hz)', freq: 523.25, x: 1800, y: 75, radius: 40, color: '#f0b869', glowColor: '#ffe07d', angle: 0, angVel: 0, hitCooldown: 0, ringPulse: 0 }
    );
    chordChallenge.targetSequence = [1, 2, 3, 4];
    startChordChallenge();
    noteLog.textContent = 'Level 3: The Final Foundry — Ascend the 3 interconnected platforms and ring the enormous bells!';
  }
}
const slagPatches = [
  { x: 310, y: GROUND_Y - 6, w: 110, h: 10 },
  { x: 605, y: GROUND_Y - 6, w: 110, h: 10 }
];

// --- Three Musical Bells ---
const acousticGate = {
  x: 928,
  y: GROUND_Y - 240,
  w: 60,
  h: 240,
  openProgress: 0, // 0 = sealed, 1 = fully open
  opening: false,
  glowIntensity: 0
};

// --- Dual Sub-Gates (Level 2: both must be activated before Main Exit opens) ---
const dualGates = {
  gateA: false,
  gateB: false
};

// --- Three Independent Bell Systems (Level 3) ---
const bellSystems = {
  s1: { pattern: [1, 2], progress: 0, done: false },
  s2: { pattern: [2, 3, 2], progress: 0, done: false },
  s3: { pattern: [3, 4, 3], progress: 0, done: false }
};

function resetBellSystems() {
  bellSystems.s1.progress = 0; bellSystems.s1.done = false;
  bellSystems.s2.progress = 0; bellSystems.s2.done = false;
  bellSystems.s3.progress = 0; bellSystems.s3.done = false;
}

function evaluateBellSystems(bell) {
  if (currentLevel !== 3) return;
  for (const key of ['s1', 's2', 's3']) {
    const sys = bellSystems[key];
    if (sys.done) continue;
    if (bell.id === sys.pattern[sys.progress]) {
      sys.progress++;
      if (sys.progress >= sys.pattern.length) {
        sys.done = true;
        noteLog.textContent = `Bell System ${key.toUpperCase()} Activated!`;
      }
    } else if (bell.id === sys.pattern[0]) {
      sys.progress = 1;
    }
  }
  if (bellSystems.s1.done && bellSystems.s2.done && bellSystems.s3.done && !acousticGate.opening) {
    chordChallenge.unlocked = true;
    chordChallenge.bannerTimer = 3.5;
    playHarmonicChord();
    openAcousticGate();
    noteLog.textContent = 'ALL THREE BELL SYSTEMS HARMONIZED! Final Exit is open!';
  }
}

function openAcousticGate() {
  acousticGate.opening = true;
  acousticGate.glowIntensity = 1.0;
  for (let i = 0; i < 28; i++) {
    particles.push({
      x: acousticGate.x + acousticGate.w / 2 + (Math.random() - 0.5) * 30,
      y: acousticGate.y + Math.random() * acousticGate.h,
      vx: (Math.random() - 0.5) * 180,
      vy: -60 - Math.random() * 140,
      life: 0.8 + Math.random() * 0.5,
      maxLife: 1.3,
      color: i % 2 === 0 ? '#ffd257' : '#ff7b00',
      size: 3 + Math.random() * 3
    });
  }
}
const bells = [
  {
    id: 1,
    name: 'Foundry Bass Bell',
    noteName: 'C4 (261.6 Hz)',
    freq: 261.63,
    x: 205,
    y: 250,
    radius: 36,
    color: '#cd7f32',
    glowColor: '#ff7b00',
    angle: 0,
    angVel: 0,
    hitCooldown: 0,
    ringPulse: 0
  },
  {
    id: 2,
    name: 'Carillon Heart Bell',
    noteName: 'E4 (329.6 Hz)',
    freq: 329.63,
    x: 512,
    y: 200,
    radius: 32,
    color: '#d99043',
    glowColor: '#ffaa2b',
    angle: 0,
    angVel: 0,
    hitCooldown: 0,
    ringPulse: 0
  },
  {
    id: 3,
    name: 'Crucible Chime Bell',
    noteName: 'G4 (392.0 Hz)',
    freq: 392.00,
    x: 819,
    y: 250,
    radius: 28,
    color: '#e6a555',
    glowColor: '#ffd257',
    angle: 0,
    angVel: 0,
    hitCooldown: 0,
    ringPulse: 0
  }
];

// --- Player ---
const player = {
  x: 100,
  y: GROUND_Y - 56,
  w: 38,
  h: 56,
  vx: 0,
  vy: 0,
  speed: 290,
  jumpForce: -620,
  facing: 1,
  onGround: false,
  swingTimer: 0,
  swingDuration: 0.26,
  hasHitThisSwing: false,
  slowTimer: 0
};

// --- Particles & Floating Notes ---
const particles = [];
const floatingNotes = [];

// --- Rhythm Tutorial ---
const tutorial = {
  active: true,
  advanced: false,
  sequence: [1, 2, 3, 2, 1], // Bell IDs to strike in order
  stepIndex: 0,
  beatDuration: 2.2,         // Seconds per beat window
  strikeWindow: 0.25,        // Timing window for PERFECT
  timer: 2.2,                // Counts down to 0 (ideal strike at 0.35s)
  score: 0,
  completed: false
};

function startAdvancedRhythm() {
  chordChallenge.active = false;
  tutorial.active = true;
  tutorial.advanced = true;
  tutorial.sequence = currentLevel === 2 ? [1, 3, 2, 4, 3, 2, 1] : [1, 3, 2, 1, 3, 2];
  tutorial.stepIndex = 0;
  tutorial.beatDuration = 1.25;
  tutorial.strikeWindow = 0.14;
  tutorial.timer = tutorial.beatDuration;
  tutorial.score = 0;
  tutorial.completed = false;
  noteLog.textContent = 'ADVANCED RHYTHM: Faster patterns & shorter timing windows! Press H to restart.';
}

function startPrecisionChallenge() {
  chordChallenge.active = false;
  tutorial.active = true;
  tutorial.advanced = true;
  tutorial.precision = true;
  tutorial.sequence = currentLevel >= 2 ? [1, 3, 2, 4, 2, 3, 1, 4] : [1, 3, 2, 3, 1, 2, 3, 1];
  tutorial.stepIndex = 0;
  tutorial.beatDuration = 1.05;
  tutorial.strikeWindow = 0.10;
  tutorial.timer = tutorial.beatDuration;
  tutorial.score = 0;
  tutorial.completed = false;
  noteLog.textContent = 'PRECISION CHALLENGE: 8-note sequence with tight 0.10s PERFECT window! Press P to restart.';
}

// --- First Harmonic Chord ---
const chordChallenge = {
  active: false,
  targetSequence: [1, 2, 3], // C4 -> E4 -> G4 (C Major Triad)
  progress: 0,
  unlocked: false,
  bannerTimer: 0
};

function startChordChallenge() {
  tutorial.active = false;
  chordChallenge.active = true;
  chordChallenge.progress = 0;
  chordChallenge.unlocked = false;
  chordChallenge.bannerTimer = 0;
  noteLog.textContent = 'First Harmonic Chord: Strike Bell 1 (C4) → Bell 2 (E4) → Bell 3 (G4) in order!';
}

function playHarmonicChord() {
  // Play all three bells together as a resonant C Major triad
  bells.forEach((b) => {
    playBellSound(b.freq);
    spawnBellFeedback(b);
  });
}

function evaluateChordHit(bell) {
  if (!chordChallenge.active || chordChallenge.unlocked) return;

  const expectedId = chordChallenge.targetSequence[chordChallenge.progress];
  if (bell.id === expectedId) {
    chordChallenge.progress++;
    if (currentLevel === 2) {
      if (chordChallenge.progress === 2) {
        dualGates.gateA = true;
        noteLog.textContent = 'Gate A Activated! Now strike Group B (3 → 4) to unlock Gate B!';
      }
      if (chordChallenge.progress >= chordChallenge.targetSequence.length) {
        dualGates.gateB = true;
      }
    }
    if (chordChallenge.progress >= chordChallenge.targetSequence.length) {
      chordChallenge.unlocked = true;
      chordChallenge.bannerTimer = 3.5;
      playHarmonicChord();
      if (currentLevel !== 2 || (dualGates.gateA && dualGates.gateB)) {
        openAcousticGate();
        noteLog.textContent = currentLevel === 2
          ? 'BOTH ACOUSTIC GATES ACTIVATED! Main Exit is now open!'
          : 'FIRST HARMONIC CHORD CREATED! The Acoustic Gate opens!';
      }
    } else if (currentLevel !== 2 || chordChallenge.progress !== 2) {
      const nextId = chordChallenge.targetSequence[chordChallenge.progress];
      noteLog.textContent = `Harmonic Chord (${chordChallenge.progress}/${chordChallenge.targetSequence.length}) — Next: Bell ${nextId}`;
    }
  } else {
    chordChallenge.progress = bell.id === chordChallenge.targetSequence[0] ? 1 : 0;
    floatingNotes.push({
      x: bell.x,
      y: bell.y - bell.radius - 32,
      vy: -36,
      life: 1.0,
      maxLife: 1.0,
      text: 'SEQUENCE RESET',
      color: '#ff5252'
    });
    noteLog.textContent = 'Out of order! Strike Bell 1 (C4) → Bell 2 (E4) → Bell 3 (G4).';
  }
}

function resetTutorial() {
  chordChallenge.active = false;
  tutorial.stepIndex = 0;
  tutorial.timer = tutorial.beatDuration;
  tutorial.score = 0;
  tutorial.completed = false;
  noteLog.textContent = 'Rhythm Tutorial: Follow the shrinking ring and strike when it turns bright gold!';
}

function evaluateTutorialHit(bell) {
  if (!tutorial.active || tutorial.completed) return;

  const expectedId = tutorial.sequence[tutorial.stepIndex];
  if (bell.id !== expectedId) {
    floatingNotes.push({
      x: bell.x,
      y: bell.y - bell.radius - 32,
      vy: -36,
      life: 1.0,
      maxLife: 1.0,
      text: 'WRONG BELL',
      color: '#ff5252'
    });
    return;
  }

  // Ideal strike window is when timer is near 0.35s (ring aligns with bell)
  const diff = Math.abs(tutorial.timer - 0.35);
  let label = 'GOOD!';
  let color = '#ffd257';
  if (diff < tutorial.strikeWindow) {
    label = 'PERFECT!';
    color = '#6eff7a';
    tutorial.score += tutorial.advanced ? 150 : 100;
  } else {
    tutorial.score += 50;
  }

  floatingNotes.push({
    x: bell.x,
    y: bell.y - bell.radius - 34,
    vy: -42,
    life: 1.1,
    maxLife: 1.1,
    text: label,
    color
  });

  tutorial.stepIndex++;
  if (tutorial.stepIndex >= tutorial.sequence.length) {
    tutorial.completed = true;
    startChordChallenge();
  } else {
    tutorial.timer = tutorial.beatDuration;
  }
}

function spawnBellFeedback(bell) {
  bell.ringPulse = 1.0;
  bell.angVel = (player.x < bell.x ? 1 : -1) * 4.5;

  for (let i = 0; i < 16; i++) {
    const a = (Math.PI * 2 * i) / 16 + Math.random() * 0.3;
    const spd = 70 + Math.random() * 140;
    particles.push({
      x: bell.x,
      y: bell.y + 10,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 30,
      life: 0.6 + Math.random() * 0.35,
      maxLife: 0.95,
      color: bell.glowColor,
      size: 2.5 + Math.random() * 2.5
    });
  }

  floatingNotes.push({
    x: bell.x,
    y: bell.y - bell.radius - 10,
    vy: -48,
    life: 1.4,
    maxLife: 1.4,
    text: `♪ ${bell.noteName}`,
    color: bell.glowColor
  });

  noteLog.textContent = `Struck ${bell.name} — Note: ${bell.noteName}`;
}

function triggerHammerSwing() {
  if (player.swingTimer <= 0) {
    player.swingTimer = player.swingDuration;
    player.hasHitThisSwing = false;
  }
}

// --- Update Loop ---
let lastTime = performance.now();

function update(dt) {
  if (!levelComplete) totalPlayTime += dt;
  // Horizontal movement (slowed if touching cooling slag or submerged in rising water)
  if (player.slowTimer > 0) player.slowTimer = Math.max(0, player.slowTimer - dt);
  const inWater = risingWater.active && player.y + player.h > risingWater.levelY + 12;
  const effectiveSpeed = (player.slowTimer > 0 || inWater) ? player.speed * 0.45 : player.speed;

  let move = 0;
  if (keys['KeyA'] || keys['ArrowLeft']) move -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) move += 1;

  player.vx = move * effectiveSpeed;
  if (move !== 0) player.facing = move;

  // Jump (restricted when submerged or slowed by slag)
  if ((keys['KeyW'] || keys['Space'] || keys['ArrowUp']) && player.onGround) {
    player.vy = (player.slowTimer > 0 || inWater) ? player.jumpForce * 0.75 : player.jumpForce;
    player.onGround = false;
  }

  // Gravity
  player.vy += GRAVITY * dt;

  // Integrate X
  player.x += player.vx * dt;
  const maxRight = acousticGate.openProgress < 0.7
    ? acousticGate.x - player.w
    : worldWidth - player.w - 12;
  player.x = Math.max(12, Math.min(maxRight, player.x));

  // Update Moving Platforms
  const tSec = performance.now() / 1000;
  for (const mp of movingPlatforms) {
    mp.prevX = mp.x;
    if (mp.axis === 'x') {
      mp.x = mp.baseX + Math.sin(tSec * mp.speed + mp.phase) * mp.range;
    } else {
      mp.y = mp.baseY + Math.sin(tSec * mp.speed + mp.phase) * mp.range;
    }
  }

  // Integrate Y & Platform Collisions
  const prevBottom = player.y + player.h;
  player.y += player.vy * dt;
  player.onGround = false;

  for (const p of [...platforms, ...movingPlatforms]) {
    const withinX = player.x + player.w > p.x && player.x < p.x + p.w;
    if (withinX && player.vy >= 0 && prevBottom <= p.y + 8 && player.y + player.h >= p.y) {
      player.y = p.y - player.h;
      player.vy = 0;
      player.onGround = true;
      if (p.prevX !== undefined) {
        player.x += p.x - p.prevX;
      }
    }
  }

  // Smooth Camera Follow
  const targetCamX = Math.max(0, Math.min(worldWidth - canvas.width, player.x - canvas.width * 0.4));
  cameraX += (targetCamX - cameraX) * Math.min(1, dt * 8);

  // Update Slag Hazards (appear & disappear at different intervals)
  for (const slag of slagPatches) {
    const cyclePos = (tSec + slag.phase) % slag.interval;
    slag.visible = cyclePos < slag.activeDuration;
  }

  // Cooling Slag collision
  if (player.onGround) {
    for (const slag of slagPatches) {
      if (!slag.visible) continue;
      const overlapsX = player.x + player.w > slag.x && player.x < slag.x + slag.w;
      const onFloor = player.y + player.h >= slag.y - 2;
      if (overlapsX && onFloor) {
        player.slowTimer = 1.8;
      }
    }
  }

  // Hammer Swing & Bell Hit Detection
  if (player.swingTimer > 0) {
    player.swingTimer -= dt;

    if (!player.hasHitThisSwing) {
      const hammerX = player.x + player.w / 2 + player.facing * 42;
      const hammerY = player.y + player.h * 0.45;
      const hammerReach = 44;

      for (const bell of bells) {
        if (bell.hitCooldown <= 0) {
          const dx = hammerX - bell.x;
          const dy = hammerY - bell.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= bell.radius + hammerReach) {
            playBellSound(bell.freq);
            spawnBellFeedback(bell);
            evaluateTutorialHit(bell);
            evaluateChordHit(bell);
            evaluateBellSystems(bell);
            bell.hitCooldown = 0.25;
            player.hasHitThisSwing = true;
          }
        }
      }

      // Check Lower Control Levers
      for (const lever of levers) {
        const dist = Math.hypot(hammerX - (lever.x + lever.w / 2), hammerY - (lever.y - lever.h / 2));
        if (dist <= 48) {
          if (lever.submerged) {
            floatingNotes.push({
              x: lever.x + lever.w / 2,
              y: lever.y - lever.h - 14,
              vy: -32,
              life: 1.0,
              maxLife: 1.0,
              text: 'SUBMERGED!',
              color: '#ff5252'
            });
          } else if (!lever.activated) {
            lever.activated = true;
            noteLog.textContent = 'Control Lever activated!';
          }
          player.hasHitThisSwing = true;
        }
      }
    }
  }

  // Update Bells (pendulum physics)
  for (const bell of bells) {
    if (bell.hitCooldown > 0) bell.hitCooldown -= dt;
    if (bell.ringPulse > 0) bell.ringPulse = Math.max(0, bell.ringPulse - dt * 1.4);

    // Simple damped pendulum
    const stiffness = 18;
    const damping = 2.6;
    const angAcc = -stiffness * bell.angle - damping * bell.angVel;
    bell.angVel += angAcc * dt;
    bell.angle += bell.angVel * dt;
  }

  // Update Rhythm Tutorial Timer
  if (tutorial.active && !tutorial.completed) {
    tutorial.timer -= dt;
    if (tutorial.timer <= -0.35) {
      // Missed beat: reset timer for the same step so player can try again
      tutorial.timer = tutorial.beatDuration;
    }
  }

  if (chordChallenge.bannerTimer > 0) {
    chordChallenge.bannerTimer = Math.max(0, chordChallenge.bannerTimer - dt);
  }

  // Update Acoustic Gate
  if (acousticGate.opening && acousticGate.openProgress < 1) {
    acousticGate.openProgress = Math.min(1, acousticGate.openProgress + dt * 0.55);
  }
  if (acousticGate.glowIntensity > 0) {
    acousticGate.glowIntensity = Math.max(0, acousticGate.glowIntensity - dt * 0.35);
  }

  // Update Rising Water (rises every 10 seconds)
  if (risingWater.active && !levelComplete) {
    risingWater.timer += dt;
    if (risingWater.timer >= risingWater.interval) {
      risingWater.timer = 0;
      risingWater.targetY = Math.max(risingWater.minY, risingWater.targetY - risingWater.stepAmount);
    }
    risingWater.levelY += (risingWater.targetY - risingWater.levelY) * Math.min(1, dt * 2.5);
    for (const lever of levers) {
      lever.submerged = risingWater.levelY <= lever.y - 12;
    }
  }

  // Trigger Level Complete when passing through the opened Acoustic Gate
  if (!levelComplete && acousticGate.openProgress >= 0.7 && player.x + player.w >= acousticGate.x + 18) {
    levelComplete = true;
    const titleEl = victoryOverlay.querySelector('h1');
    const descEl = victoryOverlay.querySelector('p');
    if (currentLevel === 2) {
      titleEl.textContent = 'LEVEL 2 COMPLETE';
      descEl.textContent = 'You mastered the Twin-Lane Foundry above the rising tide!';
      nextLevelBtn.textContent = 'Next Level (Final Foundry) →';
      bells.forEach((b) => { b.ringPulse = 1.0; });
      playHarmonicChord();
    } else if (currentLevel === 3) {
      titleEl.textContent = 'CRUCIBLE CARILLON';
      descEl.textContent = 'ALL THREE LEVELS COMPLETED';
      const mins = Math.floor(totalPlayTime / 60);
      const secs = Math.floor(totalPlayTime % 60).toString().padStart(2, '0');
      endingStats.innerHTML = `Final Score: ${tutorial.score}<br>Total Time: ${mins}:${secs}`;
      endingStats.style.display = 'block';
      nextLevelBtn.textContent = 'Restart Game';
      mainMenuBtn.style.display = 'inline-block';
      bells.forEach((b, idx) => {
        b.ringPulse = 1.0;
        b.angVel = (idx % 2 === 0 ? 1 : -1) * 5.0;
      });
      playHarmonicChord();
    } else {
      titleEl.textContent = 'LEVEL 1 COMPLETE';
      descEl.textContent = 'The First Harmonic Chord echoes through the Crucible.';
      nextLevelBtn.textContent = 'Next Level →';
    }
    victoryOverlay.classList.add('visible');
    noteLog.textContent = `Level ${currentLevel} Complete!`;
    for (let i = 0; i < 48; i++) {
      particles.push({
        x: canvas.width * 0.5 + (Math.random() - 0.5) * 420,
        y: canvas.height * 0.5 + (Math.random() - 0.5) * 160,
        vx: (Math.random() - 0.5) * 220,
        vy: -90 - Math.random() * 170,
        life: 1.4 + Math.random() * 0.9,
        maxLife: 2.3,
        color: i % 2 === 0 ? '#ffd257' : '#ff8c1a',
        size: 3 + Math.random() * 3.5
      });
    }
  }

  // Update Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 260 * dt;
    pt.life -= dt;
    if (pt.life <= 0) particles.splice(i, 1);
  }

  // Update Floating Notes
  for (let i = floatingNotes.length - 1; i >= 0; i--) {
    const fn = floatingNotes[i];
    fn.y += fn.vy * dt;
    fn.life -= dt;
    if (fn.life <= 0) floatingNotes.splice(i, 1);
  }
}

// --- Render Loop ---
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Background
  if (bgImg.complete && bgImg.naturalWidth > 0) {
    ctx.globalAlpha = 0.55;
    ctx.drawImage(bgImg, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = '#140d09';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Dark vignette & warm foundry floor glow
  const lavaGrad = ctx.createLinearGradient(0, GROUND_Y - 30, 0, canvas.height);
  lavaGrad.addColorStop(0, 'rgba(255, 100, 0, 0)');
  lavaGrad.addColorStop(1, 'rgba(255, 90, 0, 0.32)');
  ctx.fillStyle = lavaGrad;
  ctx.fillRect(0, GROUND_Y - 30, canvas.width, canvas.height - GROUND_Y + 30);

  ctx.save();
  ctx.translate(-cameraX, 0);

  // Platforms
  for (const p of platforms) {
    ctx.fillStyle = '#2c211a';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = '#734a28';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
  }

  // Moving Platforms
  for (const mp of movingPlatforms) {
    ctx.fillStyle = '#3d2c20';
    ctx.fillRect(mp.x, mp.y, mp.w, mp.h);
    ctx.strokeStyle = '#ff9d3b';
    ctx.lineWidth = 2;
    ctx.strokeRect(mp.x, mp.y, mp.w, mp.h);
  }

  // Lower Control Levers
  for (const lever of levers) {
    ctx.save();
    ctx.fillStyle = lever.submerged ? '#3b4b54' : lever.activated ? '#6eff7a' : '#d99043';
    ctx.fillRect(lever.x, lever.y - 10, lever.w, 10);
    ctx.strokeStyle = lever.submerged ? '#5c7685' : '#ffaa2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lever.x + lever.w / 2, lever.y - 10);
    ctx.lineTo(lever.x + lever.w / 2 + (lever.activated ? 12 : -12), lever.y - lever.h);
    ctx.stroke();

    if (lever.submerged) {
      ctx.fillStyle = '#ff6b6b';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SUBMERGED', lever.x + lever.w / 2, lever.y - lever.h - 8);
    }
    ctx.restore();
  }

  // Molten Channels in Level 3 (glows brightly during Final Victory)
  if (currentLevel === 3) {
    ctx.save();
    ctx.fillStyle = levelComplete ? '#ffb84d' : '#ff5e00';
    ctx.shadowColor = '#ff7b00';
    ctx.shadowBlur = levelComplete ? 38 : 18;
    ctx.fillRect(0, GROUND_Y + 4, worldWidth, levelComplete ? 12 : 8);
    ctx.restore();
  }

  // Cooling Slag Patches (appear & disappear at intervals)
  for (const slag of slagPatches) {
    if (!slag.visible) continue;
    ctx.save();
    ctx.fillStyle = '#38251e';
    ctx.fillRect(slag.x, slag.y, slag.w, slag.h);
    ctx.strokeStyle = '#ff6a00';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = '#ff5500';
    ctx.shadowBlur = 10;
    ctx.strokeRect(slag.x, slag.y, slag.w, slag.h);
    ctx.restore();
  }

  // Acoustic Gate
  {
    const lift = acousticGate.openProgress * (acousticGate.h - 18);
    const gateY = acousticGate.y - lift;

    ctx.save();
    // Glowing aura when opening
    if (acousticGate.glowIntensity > 0 || acousticGate.opening) {
      ctx.shadowColor = '#ffd257';
      ctx.shadowBlur = 18 + acousticGate.glowIntensity * 30;
    }

    // Heavy metal gate body
    ctx.fillStyle = '#2a2421';
    ctx.fillRect(acousticGate.x, gateY, acousticGate.w, acousticGate.h);
    ctx.strokeStyle = acousticGate.opening ? '#ffd257' : '#6e5039';
    ctx.lineWidth = 3;
    ctx.strokeRect(acousticGate.x, gateY, acousticGate.w, acousticGate.h);

    // Three harmonic rune seals on the gate
    for (let i = 0; i < 3; i++) {
      const ry = gateY + 55 + i * 65;
      const lit = chordChallenge.progress > i || acousticGate.opening;
      ctx.fillStyle = lit ? '#ffaa2b' : '#4a3525';
      ctx.beginPath();
      ctx.arc(acousticGate.x + acousticGate.w / 2, ry, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Grand Carillon Centerpiece (Level 3)
  if (currentLevel === 3) {
    ctx.save();
    const carillonLit = acousticGate.opening;
    ctx.strokeStyle = carillonLit ? '#ffd257' : '#7a5230';
    ctx.lineWidth = 6;
    ctx.shadowColor = carillonLit ? '#ffd257' : 'rgba(255, 130, 30, 0.25)';
    ctx.shadowBlur = carillonLit ? 28 : 8;
    // Ornate central carillon arch
    ctx.strokeRect(860, 40, 300, 238);
    ctx.beginPath();
    ctx.moveTo(860, 90);
    ctx.lineTo(1160, 90);
    ctx.stroke();

    ctx.fillStyle = carillonLit ? '#ffd257' : '#d6a972';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GRAND CARILLON', 1010, 72);
    ctx.restore();
  }

  // Bells
  for (const bell of bells) {
    // Support chain
    ctx.strokeStyle = '#5a4a3f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bell.x, 0);
    ctx.lineTo(bell.x, bell.y - bell.radius + 6);
    ctx.stroke();

    // Shockwave ring when struck
    if (bell.ringPulse > 0) {
      ctx.save();
      ctx.strokeStyle = bell.glowColor;
      ctx.globalAlpha = bell.ringPulse * 0.8;
      ctx.lineWidth = 3;
      const r = bell.radius + (1 - bell.ringPulse) * 65;
      ctx.beginPath();
      ctx.arc(bell.x, bell.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Bell body
    ctx.save();
    ctx.translate(bell.x, bell.y - bell.radius);
    ctx.rotate(bell.angle);
    ctx.translate(0, bell.radius);

    ctx.fillStyle = bell.color;
    ctx.shadowColor = bell.ringPulse > 0 ? bell.glowColor : 'rgba(255, 130, 30, 0.25)';
    ctx.shadowBlur = bell.ringPulse > 0 ? 28 : 10;

    ctx.beginPath();
    ctx.moveTo(-bell.radius * 0.55, -bell.radius);
    ctx.quadraticCurveTo(0, -bell.radius * 1.15, bell.radius * 0.55, -bell.radius);
    ctx.lineTo(bell.radius * 0.95, bell.radius * 0.65);
    ctx.lineTo(-bell.radius * 0.95, bell.radius * 0.65);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ffcf87';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Clapper
    ctx.fillStyle = '#3b2414';
    ctx.beginPath();
    ctx.arc(0, bell.radius * 0.72, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Bell label
    ctx.fillStyle = '#e8c499';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    const groupTag = bell.group ? `[${bell.group}] ` : '';
    ctx.fillText(groupTag + bell.noteName.split(' ')[0], bell.x, bell.y + bell.radius + 26);

    // Visual Rhythm Indicator (Approach Ring + Strike Cue)
    if (tutorial.active && !tutorial.completed && tutorial.sequence[tutorial.stepIndex] === bell.id) {
      const progress = Math.max(0, Math.min(1, tutorial.timer / tutorial.beatDuration));
      const approachRadius = bell.radius + 6 + progress * 58;
      const inStrikeWindow = Math.abs(tutorial.timer - 0.35) < (tutorial.strikeWindow + 0.03);

      ctx.save();
      ctx.strokeStyle = inStrikeWindow ? '#6eff7a' : '#ffb84d';
      ctx.lineWidth = inStrikeWindow ? 4 : 2.5;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(bell.x, bell.y, approachRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Cue label above the target bell
      ctx.fillStyle = inStrikeWindow ? '#6eff7a' : '#ffd257';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(inStrikeWindow ? 'STRIKE!' : 'READY...', bell.x, bell.y - bell.radius - 16);
      ctx.restore();
    }
  }

  // Player (Blacksmith Adventurer)
  ctx.save();
  const cx = player.x + player.w / 2;
  const cy = player.y + player.h / 2;
  ctx.translate(cx, cy);
  ctx.scale(player.facing, 1);

  // Armor body
  ctx.fillStyle = '#4a3525';
  ctx.fillRect(-13, -10, 26, 30);
  // Iron chestplate
  ctx.fillStyle = '#7d736a';
  ctx.fillRect(-11, -8, 22, 16);
  // Head & goggles
  ctx.fillStyle = '#d9a77c';
  ctx.fillRect(-9, -24, 18, 15);
  ctx.fillStyle = '#ff9d3b';
  ctx.fillRect(-2, -20, 10, 5);

  // Hammer
  const swingProgress = player.swingTimer > 0
    ? 1 - player.swingTimer / player.swingDuration
    : 0;
  const hammerAngle = player.swingTimer > 0
    ? -1.2 + swingProgress * 2.5
    : -0.35;

  ctx.save();
  ctx.translate(6, 0);
  ctx.rotate(hammerAngle);
  // Handle
  ctx.fillStyle = '#5c3a21';
  ctx.fillRect(0, -3, 28, 6);
  // Glowing molten hammer head
  ctx.fillStyle = '#ff7b00';
  ctx.shadowColor = '#ff7b00';
  ctx.shadowBlur = player.swingTimer > 0 ? 22 : 10;
  ctx.fillRect(24, -11, 14, 22);
  ctx.restore();

  // Swing arc
  if (player.swingTimer > 0) {
    ctx.strokeStyle = 'rgba(255, 160, 40, 0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(8, 0, 42, -1.0, 0.9);
    ctx.stroke();
  }
  ctx.restore();

  // Particles
  for (const pt of particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating Notes
  for (const fn of floatingNotes) {
    ctx.globalAlpha = Math.max(0, fn.life / fn.maxLife);
    ctx.fillStyle = fn.color;
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fn.text, fn.x, fn.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore(); // End world camera transform

  // Rising Water Overlay
  if (risingWater.active && risingWater.levelY < canvas.height) {
    ctx.save();
    const waterGrad = ctx.createLinearGradient(0, risingWater.levelY, 0, canvas.height);
    waterGrad.addColorStop(0, 'rgba(45, 155, 210, 0.45)');
    waterGrad.addColorStop(1, 'rgba(15, 65, 100, 0.72)');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, risingWater.levelY, canvas.width, canvas.height - risingWater.levelY);

    ctx.strokeStyle = 'rgba(150, 225, 255, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, risingWater.levelY);
    ctx.lineTo(canvas.width, risingWater.levelY);
    ctx.stroke();
    ctx.restore();
  }

  if (risingWater.active) {
    const secsLeft = Math.max(0, Math.ceil(risingWater.interval - risingWater.timer));
    const warning = secsLeft <= 3;
    ctx.save();
    ctx.fillStyle = warning ? 'rgba(60, 14, 14, 0.88)' : 'rgba(12, 24, 34, 0.8)';
    ctx.fillRect(canvas.width - 220, 14, 204, 32);
    ctx.strokeStyle = warning ? '#ff5252' : '#4da6d9';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(canvas.width - 220, 14, 204, 32);
    ctx.fillStyle = warning ? '#ff8a8a' : '#9be2ff';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      warning ? `⚠ WATER RISING: ${secsLeft}s!` : `WATER SURGE IN: ${secsLeft}s`,
      canvas.width - 118,
      34
    );
    ctx.restore();
  }

  // Temporary Control Restriction Warning
  if (player.slowTimer > 0 || (risingWater.active && player.y + player.h > risingWater.levelY + 12)) {
    ctx.save();
    ctx.fillStyle = 'rgba(70, 20, 10, 0.85)';
    ctx.fillRect(canvas.width / 2 - 125, 14, 250, 28);
    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(canvas.width / 2 - 125, 14, 250, 28);
    ctx.fillStyle = '#ff9e9e';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ CONTROLS RESTRICTED (SLOWED)', canvas.width / 2, 32);
    ctx.restore();
  }

  // Rhythm Tutorial HUD Bar
  if (tutorial.active) {
    ctx.save();
    ctx.fillStyle = 'rgba(18, 12, 8, 0.78)';
    ctx.fillRect(16, 14, 310, 44);
    ctx.strokeStyle = '#6e472b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(16, 14, 310, 44);

    ctx.fillStyle = tutorial.advanced ? '#ff6b6b' : '#ffaa2b';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    const modeLabel = tutorial.precision
      ? 'PRECISION CHALLENGE'
      : tutorial.advanced
        ? 'ADVANCED RHYTHM'
        : 'RHYTHM TUTORIAL';
    ctx.fillText(
      tutorial.completed ? `${modeLabel} COMPLETE!` : `${modeLabel}  (${tutorial.stepIndex + 1}/${tutorial.sequence.length})`,
      26,
      32
    );

    // Sequence pips
    tutorial.sequence.forEach((id, idx) => {
      const px = 26 + idx * 28;
      const py = 46;
      ctx.fillStyle = idx < tutorial.stepIndex ? '#6eff7a' : idx === tutorial.stepIndex && !tutorial.completed ? '#ffaa2b' : '#4a3525';
      ctx.beginPath();
      ctx.arc(px + 6, py, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#140d09';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(id), px + 6, py + 3.5);
    });

    ctx.fillStyle = '#cbb092';
    ctx.font = '11px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`Score: ${tutorial.score}  [R] Reset [T] Toggle`, 316, 50);
    ctx.restore();
  }

  // First Harmonic Chord HUD
  if (chordChallenge.active) {
    ctx.save();
    ctx.fillStyle = 'rgba(18, 12, 8, 0.82)';
    ctx.fillRect(16, 14, 340, 44);
    ctx.strokeStyle = chordChallenge.unlocked ? '#6eff7a' : '#ffaa2b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(16, 14, 340, 44);

    ctx.fillStyle = chordChallenge.unlocked ? '#6eff7a' : '#ffaa2b';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    const challengeTitle = currentLevel === 3
      ? 'COMBINATION RHYTHM (3 PATTERNS)'
      : currentLevel === 2
        ? 'DUAL BELL TARGETS (A & B)'
        : 'FIRST HARMONIC CHORD';
    ctx.fillText(
      chordChallenge.unlocked
        ? `${challengeTitle} UNLOCKED!`
        : `${challengeTitle}  (${chordChallenge.progress}/${chordChallenge.targetSequence.length})`,
      26,
      32
    );

    chordChallenge.targetSequence.forEach((id, idx) => {
      const px = 26 + idx * 32;
      const py = 46;
      ctx.fillStyle = idx < chordChallenge.progress ? '#6eff7a' : idx === chordChallenge.progress && !chordChallenge.unlocked ? '#ffaa2b' : '#4a3525';
      ctx.beginPath();
      ctx.arc(px + 6, py, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#140d09';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(id), px + 6, py + 3.5);
    });

    ctx.fillStyle = '#cbb092';
    ctx.font = '11px monospace';
    ctx.textAlign = 'right';
    const gateStatus = currentLevel === 2
      ? `Gate A:${dualGates.gateA ? 'ON' : 'OFF'}  Gate B:${dualGates.gateB ? 'ON' : 'OFF'}`
      : currentLevel === 3
        ? `S1:${bellSystems.s1.done ? 'OK' : '..'} S2:${bellSystems.s2.done ? 'OK' : '..'} S3:${bellSystems.s3.done ? 'OK' : '..'}`
        : '[C] Replay Chord  [R] Tutorial';
    ctx.fillText(gateStatus, 346, 50);
    ctx.restore();
  }

  if (chordChallenge.bannerTimer > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, chordChallenge.bannerTimer);
    ctx.fillStyle = 'rgba(20, 12, 6, 0.85)';
    ctx.fillRect(canvas.width / 2 - 220, 82, 440, 46);
    ctx.strokeStyle = '#ffd257';
    ctx.lineWidth = 2;
    ctx.strokeRect(canvas.width / 2 - 220, 82, 440, 46);
    ctx.fillStyle = '#ffd257';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('♪ FIRST HARMONIC CHORD RESONATES! ♪', canvas.width / 2, 111);
    ctx.restore();
  }
}

function loop(now) {
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
