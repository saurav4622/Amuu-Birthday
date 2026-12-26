import { OrbitControls, Sparkles, Stars, useTexture } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { doc, onSnapshot } from 'firebase/firestore';
import { AnimatePresence, motion } from 'framer-motion';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SunCalc from 'suncalc';
import * as THREE from 'three';
import { useGlobalAudio } from '../context/AudioContext';
import { db } from '../firebase';

// --- Helpers ---
const parseLocalDate = (value) => {
  if (value instanceof Date) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? null
    : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
};

const getDaysBetween = (d1, d2) => {
  const date1 = parseLocalDate(d1);
  const date2 = parseLocalDate(d2);
  if (!date1 || !date2) return 0;
  return Math.round((date2.getTime() - date1.getTime()) / (1000 * 60 * 60 * 24));
};

const formatCompact = (d) =>
  d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

const getConstellation = (date) => {
  const d = date.getDate();
  const m = date.getMonth() + 1;
  const zodiacs = [
    { name: 'Capricorn', start: [12, 22], end: [1, 19] },
    { name: 'Aquarius', start: [1, 20], end: [2, 18] },
    { name: 'Pisces', start: [2, 19], end: [3, 20] },
    { name: 'Aries', start: [3, 21], end: [4, 19] },
    { name: 'Taurus', start: [4, 20], end: [5, 20] },
    { name: 'Gemini', start: [5, 21], end: [6, 20] },
    { name: 'Cancer', start: [6, 21], end: [7, 22] },
    { name: 'Leo', start: [7, 23], end: [8, 22] },
    { name: 'Virgo', start: [8, 23], end: [9, 22] },
    { name: 'Libra', start: [9, 23], end: [10, 22] },
    { name: 'Scorpio', start: [10, 23], end: [11, 21] },
    { name: 'Sagittarius', start: [11, 22], end: [12, 21] },
  ];
  const sign = zodiacs.find(
    (z) => (m === z.start[0] && d >= z.start[1]) || (m === z.end[0] && d <= z.end[1])
  );
  return sign ? `${sign.name}` : 'Star-Sign';
};

const getMoonDetails = (date) => {
  const { phase, fraction } = SunCalc.getMoonIllumination(date);
  const phases = [
    'New Moon',
    'Waxing Crescent',
    'First Quarter',
    'Waxing Gibbous',
    'Full Moon',
    'Waning Gibbous',
    'Last Quarter',
    'Waning Crescent',
  ];
  const phaseName = phases[Math.floor(phase * 8) % 8];
  return { phaseValue: phase, phaseName, fraction: Math.round(fraction * 100) };
};

const createGlowTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'white');
  gradient.addColorStop(0.2, 'rgba(255, 255, 255, 0.6)');
  gradient.addColorStop(1, 'transparent');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
};

// --- 🎨 Procedural Planet & Sun Textures ---
const createCelestialTexture = (type) => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (type === 'sun') {
    const grad = ctx.createLinearGradient(0, 0, 256, 128);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.5, '#f59e0b');
    grad.addColorStop(1, '#ea580c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(194,65,12,0.25)';
      ctx.beginPath();
      ctx.arc((i * 47) % 256, (i * 29) % 128, 3 + (i % 7), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'mercury') {
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(75,85,99,0.5)' : 'rgba(209,213,219,0.35)';
      ctx.beginPath();
      ctx.arc((i * 53) % 256, (i * 37) % 128, 2 + (i % 6), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'venus') {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#fef3c7');
    grad.addColorStop(0.35, '#f59e0b');
    grad.addColorStop(0.7, '#fcd34d');
    grad.addColorStop(1, '#d97706');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
    for (let y = 8; y < 128; y += 14) {
      ctx.fillStyle = 'rgba(255,251,235,0.22)';
      ctx.fillRect(0, y, 256, 5);
    }
  } else if (type === 'mars') {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#e2e8f0'); // Polar cap
    grad.addColorStop(0.1, '#c2410c');
    grad.addColorStop(0.5, '#ea580c');
    grad.addColorStop(0.9, '#9a3412');
    grad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = 'rgba(67,20,7,0.32)';
      ctx.beginPath();
      ctx.arc((i * 61) % 256, 16 + ((i * 23) % 96), 4 + (i % 8), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'jupiter') {
    const bands = ['#fde68a', '#d97706', '#fef3c7', '#b45309', '#fed7aa', '#92400e', '#fde68a', '#c2410c'];
    bands.forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.fillRect(0, idx * 16, 256, 16);
    });
    // Great Red Spot
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.ellipse(150, 78, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'saturn') {
    const bands = ['#fef9c3', '#eab308', '#fde68a', '#ca8a04', '#fef08a', '#a16207', '#fde047', '#fef3c7'];
    bands.forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.fillRect(0, idx * 16, 256, 16);
    });
  } else if (type === 'uranus') {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#cffafe');
    grad.addColorStop(0.5, '#22d3ee');
    grad.addColorStop(1, '#0891b2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
  } else if (type === 'neptune') {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#60a5fa');
    grad.addColorStop(0.5, '#2563eb');
    grad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = 'rgba(191,219,254,0.3)';
    ctx.fillRect(0, 44, 256, 7);
    ctx.fillRect(0, 82, 256, 5);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
};

// --- 3D Components ---

// --- 🌙 Main Attraction: Realistic Moon ---
const RealisticMoonMain = ({ date, onMoonClick }) => {
  const ref = useRef();
  const texture = useTexture(
    'https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/moon_1024.jpg'
  );
  const moonData = useMemo(() => getMoonDetails(date), [date]);
  const lightPos = useMemo(() => {
    const r = 25;
    return [
      Math.sin(moonData.phaseValue * Math.PI * 2) * r,
      0,
      -Math.cos(moonData.phaseValue * Math.PI * 2) * r,
    ];
  }, [moonData]);
  useFrame(() => {
    if (ref.current) ref.current.rotation.y += 0.0005;
  });
  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onMoonClick({
          title: '🌙 Lunar Phase Data',
          subtitle: formatCompact(date),
          body: `Phase: ${moonData.phaseName}\nIllumination: ${moonData.fraction}%`,
        });
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = 'auto')}
    >
      <ambientLight intensity={0.04} />
      <directionalLight position={lightPos} intensity={4.5} color="#fff4e0" />
      <directionalLight position={[0, 0, -10]} intensity={0.12} color="#64748b" />
      <mesh ref={ref} rotation={[0.2, Math.PI, 0]}>
        <sphereGeometry args={[1.8, 64, 64]} />
        <meshStandardMaterial map={texture} color="#b8b8b8" roughness={1} metalness={0.08} />
      </mesh>
    </group>
  );
};

// --- 🪐 3D Solar System (True Relative Planet Sizes, Textured, Revolving, & Interactive) ---
// Planet radii are strictly proportional to real-world diameters relative to Earth (0.30):
// Mercury 0.383x, Venus 0.949x, Earth 1.000x, Mars 0.532x, Jupiter 11.209x, Saturn 9.449x, Uranus 4.007x, Neptune 3.883x
const EARTH_BASE = 0.3;
const PLANETS = [
  { key: 'mercury', name: 'Mercury', radius: 6.5, size: EARTH_BASE * 0.383, speed: 2.4, wish: 'Swift as Mercury, may joy always find you first.' },
  { key: 'venus', name: 'Venus', radius: 8.2, size: EARTH_BASE * 0.949, speed: 1.5, wish: 'Bright as Venus, you outshine every star in my sky.' },
  { key: 'earth', name: 'Earth', radius: 10.0, size: EARTH_BASE * 1.0, speed: 1.0, wish: 'My favorite world in the entire universe is wherever you are.' },
  { key: 'mars', name: 'Mars', radius: 11.8, size: EARTH_BASE * 0.532, speed: 0.72, wish: 'Warm as Mars, my love for you burns endlessly.' },
  { key: 'jupiter', name: 'Jupiter', radius: 16.8, size: EARTH_BASE * 11.209, speed: 0.42, wish: 'Vast as Jupiter, wishing you a year of boundless happiness.' },
  { key: 'saturn', name: 'Saturn', radius: 27.2, size: EARTH_BASE * 9.449, speed: 0.28, hasRing: true, wish: 'Like Saturn’s rings, my heart is forever circled around you.' },
  { key: 'uranus', name: 'Uranus', radius: 36.0, size: EARTH_BASE * 4.007, speed: 0.18, wish: 'Unique as Uranus, there is no one else like you.' },
  { key: 'neptune', name: 'Neptune', radius: 40.5, size: EARTH_BASE * 3.883, speed: 0.12, wish: 'Deep as Neptune, wishing you peace, wonder, and love.' },
];

const SolarSystem = ({ date, isAligned, sunRef, planetRefs, onSelectBody }) => {
  const moonRef = useRef();
  const beamRef = useRef();
  const anglesRef = useRef(PLANETS.map((_, i) => i * 0.95));
  const orbitClockRef = useRef(0);

  const [earthTexture, moonTexture] = useTexture([
    'https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/earth_atmos_2048.jpg',
    'https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/moon_1024.jpg',
  ]);
  const moonData = useMemo(() => getMoonDetails(date), [date]);

  const textures = useMemo(() => {
    return {
      sun: createCelestialTexture('sun'),
      mercury: createCelestialTexture('mercury'),
      venus: createCelestialTexture('venus'),
      earth: earthTexture,
      mars: createCelestialTexture('mars'),
      jupiter: createCelestialTexture('jupiter'),
      saturn: createCelestialTexture('saturn'),
      uranus: createCelestialTexture('uranus'),
      neptune: createCelestialTexture('neptune'),
    };
  }, [earthTexture]);

  useEffect(() => {
    return () => {
      Object.entries(textures).forEach(([key, tex]) => {
        if (key !== 'earth') tex.dispose();
      });
    };
  }, [textures]);

  const orbitGeometries = useMemo(() => {
    return PLANETS.map((p) => {
      const pts = [];
      const segs = 84;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * p.radius, 0, Math.sin(a) * p.radius));
      }
      return new THREE.BufferGeometry().setFromPoints(pts);
    });
  }, []);

  const beamGeometry = useMemo(() => {
    return new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(42.5, 0, 0),
    ]);
  }, []);

  useEffect(() => {
    return () => {
      orbitGeometries.forEach((g) => g.dispose());
      beamGeometry.dispose();
    };
  }, [orbitGeometries, beamGeometry]);

  const daysSinceJ2000 = useMemo(() => {
    const j2000 = new Date(2000, 0, 1).getTime();
    return (date.getTime() - j2000) / (1000 * 60 * 60 * 24);
  }, [date]);

  const ALIGN_ANGLE = -0.18;

  useFrame((_, delta) => {
    if (!isAligned) {
      orbitClockRef.current += delta * 0.22;
    }

    PLANETS.forEach((planet, idx) => {
      const mesh = planetRefs.current[idx];
      if (!mesh) return;

      const targetAngle = isAligned
        ? ALIGN_ANGLE
        : (daysSinceJ2000 * 0.004 * planet.speed + orbitClockRef.current * planet.speed + idx * 1.05) %
          (Math.PI * 2);

      let diff = targetAngle - anglesRef.current[idx];
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      anglesRef.current[idx] += diff * Math.min(1, delta * (isAligned ? 2.2 : 4.0));
      const a = anglesRef.current[idx];
      mesh.position.set(Math.cos(a) * planet.radius, 0, Math.sin(a) * planet.radius);
      mesh.rotation.y += delta * 0.45;
    });

    if (moonRef.current) {
      const moonAngle = isAligned
        ? 0.4
        : moonData.phaseValue * Math.PI * 2 + orbitClockRef.current * 4.5;
      moonRef.current.position.set(Math.cos(moonAngle) * 0.72, 0.08, Math.sin(moonAngle) * 0.72);
      moonRef.current.rotation.y += delta * 0.6;
    }

    if (beamRef.current) {
      beamRef.current.visible = isAligned;
      if (isAligned) {
        beamRef.current.rotation.y = ALIGN_ANGLE;
      }
    }
  });

  return (
    <group position={[-4, 1.5, -48]} rotation={[0.42, 0, -0.12]}>
      {/* Textured Glowing Sun */}
      <mesh
        ref={sunRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelectBody(
            { type: 'sun', offset: 12 },
            {
              title: isAligned ? '☀️ Grand Birthday Alignment' : '☀️ The Sun',
              subtitle: formatCompact(date),
              body: isAligned
                ? 'Happy Birthday, Amuu! All 8 planets have aligned in your honor today.'
                : 'The golden heart of our solar system.',
            }
          );
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = 'auto')}
      >
        <sphereGeometry args={[4.6, 32, 32]} />
        <meshBasicMaterial map={textures.sun} />
      </mesh>
      <mesh scale={[1.25, 1.25, 1.25]}>
        <sphereGeometry args={[4.6, 32, 32]} />
        <meshBasicMaterial color="#f97316" transparent opacity={0.18} />
      </mesh>
      <pointLight intensity={isAligned ? 6 : 4} distance={95} color="#fde68a" />

      {/* Alignment Ray */}
      <line ref={beamRef} geometry={beamGeometry} visible={false}>
        <lineBasicMaterial color="#fda4af" transparent opacity={0.5} />
      </line>

      {/* Orbital Rings & Textured Planets */}
      {PLANETS.map((planet, idx) => (
        <group key={planet.name}>
          <line geometry={orbitGeometries[idx]}>
            <lineBasicMaterial
              color={isAligned ? '#f472b6' : '#94a3b8'}
              transparent
              opacity={isAligned ? 0.24 : 0.14}
            />
          </line>
          <group
            ref={(el) => {
              planetRefs.current[idx] = el;
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectBody(
                { type: 'planet', index: idx, offset: Math.max(2.6, planet.size * 3.6) },
                {
                  title: `🪐 ${planet.name}`,
                  subtitle: formatCompact(date),
                  body: planet.wish,
                }
              );
            }}
            onPointerOver={() => (document.body.style.cursor = 'pointer')}
            onPointerOut={() => (document.body.style.cursor = 'auto')}
          >
            <mesh>
              <sphereGeometry args={[planet.size, 32, 32]} />
              <meshStandardMaterial
                map={textures[planet.key]}
                emissiveMap={textures[planet.key]}
                emissive="#ffffff"
                emissiveIntensity={isAligned ? 0.35 : 0.22}
                roughness={0.75}
                metalness={0.05}
              />
            </mesh>
            {planet.key === 'earth' && (
              <>
                <mesh scale={[1.08, 1.08, 1.08]}>
                  <sphereGeometry args={[planet.size, 24, 24]} />
                  <meshBasicMaterial color="#4facfe" transparent opacity={0.18} side={THREE.BackSide} />
                </mesh>
                {/* Moon orbiting Earth inside the Solar System */}
                <mesh
                  ref={moonRef}
                  position={[0.72, 0.08, 0]}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectBody(
                      { type: 'planet', index: idx, offset: 2.6 },
                      {
                        title: '🌙 Earth & Moon',
                        subtitle: formatCompact(date),
                        body: `Phase: ${moonData.phaseName} (${moonData.fraction}%)`,
                      }
                    );
                  }}
                  onPointerOver={(e) => {
                    e.stopPropagation();
                    document.body.style.cursor = 'pointer';
                  }}
                  onPointerOut={() => (document.body.style.cursor = 'auto')}
                >
                  <sphereGeometry args={[planet.size * 0.32, 24, 24]} />
                  <meshStandardMaterial
                    map={moonTexture}
                    emissiveMap={moonTexture}
                    emissive="#ffffff"
                    emissiveIntensity={0.25}
                    roughness={0.9}
                  />
                </mesh>
              </>
            )}
            {planet.hasRing && (
              <mesh rotation={[Math.PI / 2.3, 0.2, 0]}>
                <ringGeometry args={[planet.size * 1.3, planet.size * 2.25, 64]} />
                <meshBasicMaterial color="#fde68a" transparent opacity={0.65} side={THREE.DoubleSide} />
              </mesh>
            )}
          </group>
        </group>
      ))}
    </group>
  );
};

// --- 🌠 Shooting Stars (Background) ---
const ShootingStars = () => {
  const starsRef = useRef([]);
  const configs = useMemo(
    () => [
      { start: [-35, 22, -40], dir: [1.2, -0.55, 0], speed: 28, delay: 1.5, cycle: 7 },
      { start: [30, 25, -48], dir: [-1.1, -0.6, 0], speed: 32, delay: 4.2, cycle: 9 },
      { start: [-15, 28, -55], dir: [0.9, -0.7, 0], speed: 26, delay: 6.8, cycle: 11 },
    ],
    []
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    configs.forEach((cfg, idx) => {
      const line = starsRef.current[idx];
      if (!line) return;
      const localT = (t + cfg.delay) % cfg.cycle;
      const active = localT < 1.3;
      line.visible = active;
      if (active) {
        const dist = localT * cfg.speed;
        const headX = cfg.start[0] + cfg.dir[0] * dist;
        const headY = cfg.start[1] + cfg.dir[1] * dist;
        const headZ = cfg.start[2];
        const tailLen = 5.5;
        const pos = line.geometry.attributes.position.array;
        pos[0] = headX;
        pos[1] = headY;
        pos[2] = headZ;
        pos[3] = headX - cfg.dir[0] * tailLen;
        pos[4] = headY - cfg.dir[1] * tailLen;
        pos[5] = headZ;
        line.geometry.attributes.position.needsUpdate = true;
      }
    });
  });

  return (
    <group>
      {configs.map((_, idx) => (
        <line
          key={idx}
          ref={(el) => {
            starsRef.current[idx] = el;
          }}
        >
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={2}
              array={new Float32Array(6)}
              itemSize={3}
            />
          </bufferGeometry>
          <lineBasicMaterial color="#fde68a" transparent opacity={0.75} />
        </line>
      ))}
    </group>
  );
};

// --- 🌌 Deep-Space Nebula Starband (Behind Moon) ---
const NebulaDust = () => {
  const ref = useRef();
  const starTexture = useMemo(() => createGlowTexture(), []);
  useEffect(() => () => starTexture.dispose(), [starTexture]);

  const { positions, colors } = useMemo(() => {
    const num = 280;
    const pos = new Float32Array(num * 3);
    const col = new Float32Array(num * 3);
    const palette = [
      new THREE.Color('#f472b6'),
      new THREE.Color('#a78bfa'),
      new THREE.Color('#38bdf8'),
      new THREE.Color('#fde68a'),
    ];
    let seed = 42;
    const rand = () => {
      const x = Math.sin(seed++) * 10000;
      return x - Math.floor(x);
    };

    for (let i = 0; i < num; i++) {
      const band = (rand() - 0.5) * 95;
      const spread = (rand() - 0.5) * 22;
      pos[i * 3] = band;
      pos[i * 3 + 1] = band * 0.35 + spread;
      pos[i * 3 + 2] = -28 - rand() * 35; // Always well behind the Moon (z=0)

      const c = palette[Math.floor(rand() * palette.length)];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    return { positions: pos, colors: col };
  }, []);

  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.z += delta * 0.006;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={280} array={positions} itemSize={3} />
        <bufferAttribute attach="attributes-color" count={280} array={colors} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial
        size={0.95}
        map={starTexture}
        vertexColors
        transparent
        opacity={0.65}
        depthWrite={false}
      />
    </points>
  );
};

// --- ✨ Interactive Constellations ---
const InteractiveStarField = ({ date, isFirstDate, isAmuuDate, isSettled, onStarClick }) => {
  const pointsRef = useRef();
  const lineRef = useRef();
  const tulipAngleRef = useRef(0);
  const count = 126;
  const starTexture = useMemo(() => createGlowTexture(), []);

  useEffect(() => () => starTexture.dispose(), [starTexture]);

  const heartPos = useMemo(() => {
    const hp = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const scale = 0.85;
      hp[i * 3] = 16 * Math.pow(Math.sin(t), 3) * scale;
      hp[i * 3 + 1] =
        (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * scale;
      hp[i * 3 + 2] = -12; // Behind the Moon
    }
    return hp;
  }, []);

  // 🌷 3D TULIP BOUQUET CONSTELLATION (3 tulips purely from stars & lines, behind the Moon)
  const tulipPos = useMemo(() => {
    const tp = new Float32Array(count * 3);
    const centerZ = -13; // Behind the Moon (Moon is at z = 0)

    const tulips = [
      { ox: 0, oy: 0.5, scale: 1.15, tilt: 0 },
      { ox: -8.8, oy: -1.4, scale: 0.9, tilt: 0.24 },
      { ox: 8.8, oy: -1.2, scale: 0.92, tilt: -0.22 },
    ];

    const rotateZ2D = (x, y, angle) => {
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      return [x * c - y * s, x * s + y * c];
    };

    tulips.forEach((tulip, tIdx) => {
      const baseIdx = tIdx * 42;
      let cursor = baseIdx;

      // Stem (6 points from bouquet tie up to flower base)
      for (let j = 0; j < 6; j++) {
        const u = j / 5;
        const lx = Math.sin(u * Math.PI) * 0.35;
        const ly = -8.5 + u * 9.0;
        const [rx, ry] = rotateZ2D(lx * tulip.scale, ly * tulip.scale, tulip.tilt);
        tp[cursor * 3] = tulip.ox * (0.35 + 0.65 * u) + rx;
        tp[cursor * 3 + 1] = tulip.oy + ry;
        tp[cursor * 3 + 2] = centerZ + Math.cos(u * Math.PI) * 0.4;
        cursor++;
      }

      // 3 cupped 3D petals (10 points each = 30 points)
      for (let p = 0; p < 3; p++) {
        const baseAngle = (p / 3) * Math.PI * 2;
        for (let j = 0; j < 10; j++) {
          const u = j / 9;
          const h = Math.sin(u * Math.PI);
          const angle = baseAngle + (u - 0.5) * 1.15;
          const radius = (0.7 + Math.sin(h * Math.PI * 0.85) * 3.1) * tulip.scale;
          const ly = (0.5 + h * 6.8) * tulip.scale;
          const lx = Math.cos(angle) * radius;
          const [rx, ry] = rotateZ2D(lx, ly, tulip.tilt);

          tp[cursor * 3] = tulip.ox + rx;
          tp[cursor * 3 + 1] = tulip.oy + ry;
          tp[cursor * 3 + 2] = centerZ + Math.sin(angle) * radius;
          cursor++;
        }
      }

      // 2 curved 3D leaves (3 points each = 6 points)
      for (let l = 0; l < 2; l++) {
        const dir = l === 0 ? -1 : 1;
        const zTilt = l === 0 ? 1.8 : -1.8;
        for (let j = 0; j < 3; j++) {
          const u = (j + 1) / 3;
          const arc = Math.sin(u * Math.PI);
          const lx = dir * u * 3.8 * tulip.scale;
          const ly = (-7.0 + arc * 4.5 + u * 1.0) * tulip.scale;
          const [rx, ry] = rotateZ2D(lx, ly, tulip.tilt);

          tp[cursor * 3] = tulip.ox + rx;
          tp[cursor * 3 + 1] = tulip.oy + ry;
          tp[cursor * 3 + 2] = centerZ + arc * zTilt;
          cursor++;
        }
      }
    });

    return tp;
  }, []);

  const currentZodiac = getConstellation(date);
  const randPos = useMemo(() => {
    const rp = new Float32Array(count * 3);
    let seed = 0;
    for (let i = 0; i < currentZodiac.length; i++) seed += currentZodiac.charCodeAt(i);
    const random = () => {
      const x = Math.sin(seed++) * 10000;
      return x - Math.floor(x);
    };
    const points = [];
    for (let i = 0; i < count; i++) {
      points.push({ x: (random() - 0.5) * 65, y: (random() - 0.5) * 36, z: -15 - random() * 25 });
    }
    points.sort((a, b) => a.x - b.x);
    for (let i = 0; i < count; i++) {
      rp[i * 3] = points[i].x;
      rp[i * 3 + 1] = points[i].y;
      rp[i * 3 + 2] = points[i].z;
    }
    return rp;
  }, [currentZodiac]);

  const names = useMemo(
    () => ['Sirius', 'Vega', 'Altair', 'Polaris', 'Antares', 'Rigel', 'Deneb', 'Betelgeuse', 'Spica', 'Pollux'],
    []
  );
  const [initialPos] = useState(() => randPos.slice());

  const drawCount = useRef(0);
  useFrame((_, delta) => {
    if (isAmuuDate) {
      tulipAngleRef.current += delta * 0.25;
    } else {
      tulipAngleRef.current = 0;
    }

    const cosA = Math.cos(tulipAngleRef.current);
    const sinA = Math.sin(tulipAngleRef.current);
    const centerZ = -13;

    const pos = pointsRef.current.geometry.attributes.position.array;
    for (let i = 0; i < count; i++) {
      let tx, ty, tz;
      if (isFirstDate) {
        tx = heartPos[i * 3];
        ty = heartPos[i * 3 + 1];
        tz = heartPos[i * 3 + 2];
      } else if (isAmuuDate) {
        const lx = tulipPos[i * 3];
        const lz = tulipPos[i * 3 + 2] - centerZ;
        tx = lx * cosA - lz * sinA;
        ty = tulipPos[i * 3 + 1];
        tz = centerZ + lx * sinA + lz * cosA;
      } else {
        tx = randPos[i * 3];
        ty = randPos[i * 3 + 1];
        tz = randPos[i * 3 + 2];
      }

      pos[i * 3] = THREE.MathUtils.lerp(pos[i * 3], tx, 2.2 * delta);
      pos[i * 3 + 1] = THREE.MathUtils.lerp(pos[i * 3 + 1], ty, 2.2 * delta);
      pos[i * 3 + 2] = THREE.MathUtils.lerp(pos[i * 3 + 2], tz, 2.2 * delta);
    }
    pointsRef.current.geometry.attributes.position.needsUpdate = true;
    if (lineRef.current) {
      lineRef.current.geometry.attributes.position.array.set(pos);
      lineRef.current.geometry.attributes.position.needsUpdate = true;
    }
    if (isSettled && drawCount.current < count) {
      drawCount.current += 65 * delta;
      lineRef.current.geometry.setDrawRange(0, Math.floor(drawCount.current));
    } else if (!isSettled) {
      drawCount.current = 0;
      lineRef.current.geometry.setDrawRange(0, 0);
    }
  });

  return (
    <group>
      <line ref={lineRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={count} array={initialPos.slice()} itemSize={3} />
        </bufferGeometry>
        <lineBasicMaterial
          color={isAmuuDate ? '#fb7185' : '#fbbf24'}
          transparent
          opacity={isFirstDate || isAmuuDate ? 0.7 : 0.15}
          linewidth={2}
        />
      </line>
      <points
        ref={pointsRef}
        onClick={(e) =>
          onStarClick({
            title: `Star: ${names[e.index % names.length]}`,
            subtitle: formatCompact(date),
            body: isFirstDate
              ? 'A magical moment frozen in time.'
              : isAmuuDate
              ? 'The universe bloomed with tulips the day you were born.'
              : 'A distant star.',
          })
        }
      >
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={count} array={initialPos.slice()} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial
          size={1.2}
          color={isAmuuDate ? '#fda4af' : '#fbbf24'}
          map={starTexture}
          transparent
          alphaTest={0.1}
        />
      </points>
    </group>
  );
};

// --- 🎥 Interactive Camera & Orbit Target Controller ---
const CameraRig = ({ focusTarget, sunRef, planetRefs, controlsRef }) => {
  const { camera } = useThree();
  const desiredTarget = useMemo(() => new THREE.Vector3(), []);
  const prevTarget = useRef(new THREE.Vector3(0, 0, 0));
  const isTransitioning = useRef(false);

  useEffect(() => {
    isTransitioning.current = true;
  }, [focusTarget]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (focusTarget?.type === 'sun' && sunRef.current) {
      sunRef.current.getWorldPosition(desiredTarget);
    } else if (focusTarget?.type === 'planet' && planetRefs.current[focusTarget.index]) {
      planetRefs.current[focusTarget.index].getWorldPosition(desiredTarget);
    } else {
      desiredTarget.set(0, 0, 0);
    }

    if (isTransitioning.current) {
      controls.target.lerp(desiredTarget, Math.min(1, delta * 4));
      const offsetZ = focusTarget?.offset ?? 28;
      const desiredCamPos = desiredTarget.clone().add(new THREE.Vector3(0, offsetZ * 0.2, offsetZ));
      camera.position.lerp(desiredCamPos, Math.min(1, delta * 3.5));

      if (controls.target.distanceTo(desiredTarget) < 0.15 && camera.position.distanceTo(desiredCamPos) < 0.4) {
        isTransitioning.current = false;
      }
    } else if (focusTarget) {
      // Follow moving planet smoothly without overriding user zoom/orbit
      const moveDelta = desiredTarget.clone().sub(prevTarget.current);
      controls.target.add(moveDelta);
      camera.position.add(moveDelta);
    }

    prevTarget.current.copy(desiredTarget);
    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableZoom={true}
      enablePan={true}
      minDistance={1.8}
      maxDistance={120}
      onStart={() => {
        isTransitioning.current = false;
      }}
    />
  );
};

// --- Timeline Controls ---
const TimelineControls = ({ selectedDate, onDateChange, dates, checkpoints }) => {
  const TOTAL_DAYS = Math.max(1, getDaysBetween(dates.START, dates.TODAY));
  const currentDays = Math.min(TOTAL_DAYS, Math.max(0, getDaysBetween(dates.START, selectedDate)));
  const [localVal, setLocalVal] = useState(currentDays);
  const [isVisible, setIsVisible] = useState(true);
  const hideTimeoutRef = useRef(null);

  const resetHideTimeout = () => {
    setIsVisible(true);
    if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    hideTimeoutRef.current = setTimeout(() => setIsVisible(false), 3500);
  };

  useEffect(() => {
    const handleActivity = () => resetHideTimeout();
    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('touchstart', handleActivity);
    window.addEventListener('click', handleActivity);
    resetHideTimeout();
    return () => {
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('click', handleActivity);
    };
  }, []);

  useEffect(() => setLocalVal(currentDays), [currentDays]);

  const validCheckpoints = useMemo(
    () =>
      checkpoints
        .map((cp) => ({ ...cp, parsedDate: parseLocalDate(cp.date) }))
        .filter((cp) => cp.parsedDate !== null),
    [checkpoints]
  );

  const jumpToCheckpoint = (cp) => {
    resetHideTimeout();
    const targetDays = Math.min(TOTAL_DAYS, Math.max(0, getDaysBetween(dates.START, cp.parsedDate)));
    setLocalVal(targetDays);
    onDateChange(cp.parsedDate);
  };

  const handleSliderChange = (e) => {
    resetHideTimeout();
    let val = parseInt(e.target.value, 10);
    for (const cp of validCheckpoints) {
      const cpDays = getDaysBetween(dates.START, cp.parsedDate);
      if (Math.abs(val - cpDays) < 40) {
        val = cpDays;
        onDateChange(cp.parsedDate);
        setLocalVal(val);
        return;
      }
    }
    if (Math.abs(val) < 40) val = 0;
    setLocalVal(val);
    const nextDate = new Date(dates.START.getFullYear(), dates.START.getMonth(), dates.START.getDate() + val);
    onDateChange(nextDate);
  };

  return (
    <div className="absolute bottom-0 left-0 w-full flex items-end justify-center pointer-events-none z-20 pb-4 md:pb-8">
      <AnimatePresence>
        {isVisible && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="w-[94%] max-w-4xl bg-black/50 backdrop-blur-xl border border-white/10 p-4 md:p-6 rounded-3xl pointer-events-auto"
          >
            <div className="flex justify-between items-center mb-3 md:mb-4">
              <span className="text-[10px] font-bold text-indigo-400 uppercase">History</span>
              <div className="text-center">
                <h4 className="text-lg md:text-2xl font-black text-amber-300 drop-shadow-lg">
                  {formatCompact(selectedDate)}
                </h4>
              </div>
              <span className="text-[10px] font-bold text-indigo-400 uppercase">Present</span>
            </div>

            {/* Quick-jump anchor pills (shows all permanent + custom anchors cleanly) */}
            {validCheckpoints.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 md:gap-2 mb-4">
                {validCheckpoints.map((cp, idx) => {
                  const isActive = getDaysBetween(selectedDate, cp.parsedDate) === 0;
                  return (
                    <button
                      key={cp.id || idx}
                      type="button"
                      onClick={() => jumpToCheckpoint(cp)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] uppercase tracking-wider font-bold border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-white/15 border-fuchsia-400 text-white shadow-[0_0_12px_rgba(232,121,249,0.4)]'
                          : 'bg-white/5 border-white/10 text-white/60 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${cp.color || 'bg-amber-400'}`} />
                      <span>{cp.label || 'Memory'}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="relative h-2 bg-white/10 rounded-full mt-2 mb-1">
              <div
                className="absolute h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-amber-300 rounded-full"
                style={{ width: `${(localVal / TOTAL_DAYS) * 100}%` }}
              />
              {validCheckpoints.map((cp, idx) => {
                const rawPercent = getDaysBetween(dates.START, cp.parsedDate) / TOTAL_DAYS;
                const percent = Math.min(1, Math.max(0, rawPercent));

                return (
                  <div
                    key={cp.id || idx}
                    className="absolute w-0 h-full pointer-events-none group"
                    style={{ left: `${percent * 100}%` }}
                  >
                    <div
                      onClick={() => jumpToCheckpoint(cp)}
                      className={`absolute w-3 h-3 top-1/2 -translate-y-1/2 -translate-x-1/2 ${
                        cp.color || 'bg-amber-400'
                      } rounded-full cursor-pointer pointer-events-auto hover:scale-150 transition-transform`}
                    />
                  </div>
                );
              })}
              <input
                type="range"
                min={0}
                max={TOTAL_DAYS}
                value={localVal}
                onChange={handleSliderChange}
                className="absolute w-full h-full opacity-0 cursor-pointer"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// --- 🚀 MAIN APP ---
export default function CelestialTimeline() {
  const DEFAULT_CHECKPOINTS = [
    { id: 'start', date: '2002-06-04', label: 'My Birth', color: 'bg-indigo-400', isPermanent: true },
    { id: 'amuu_birth', date: '2004-03-30', label: 'Amuu', color: 'bg-pink-400', isPermanent: true },
    { id: 'first_date', date: '2025-06-29', label: 'First Date', color: 'bg-amber-400', isPermanent: false },
  ];

  const [checkpoints, setCheckpoints] = useState(DEFAULT_CHECKPOINTS);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'birthdayContent', 'phase5'),
      (snapshot) => {
        if (snapshot.exists() && Array.isArray(snapshot.data().checkpoints) && snapshot.data().checkpoints.length > 0) {
          setCheckpoints(snapshot.data().checkpoints);
        }
      },
      (error) => {
        console.warn('Failed to load Phase 5 checkpoints from Firestore:', error.message);
      }
    );
    return () => unsub();
  }, []);

  const dates = useMemo(() => {
    const parsedStarts = checkpoints
      .map((cp) => parseLocalDate(cp.date))
      .filter(Boolean);
    const earliest =
      parsedStarts.length > 0
        ? new Date(Math.min(...parsedStarts.map((d) => d.getTime())))
        : new Date(2002, 5, 4);
    const today = parseLocalDate(new Date());
    const latestCheckpoint =
      parsedStarts.length > 0
        ? new Date(Math.max(...parsedStarts.map((d) => d.getTime()), today.getTime()))
        : today;
    return { START: earliest, TODAY: latestCheckpoint };
  }, [checkpoints]);

  const [date, setDate] = useState(() => parseLocalDate(new Date()));
  const [activeTooltip, setActiveTooltip] = useState(null);
  const [isSettled, setIsSettled] = useState(true);

  const navigate = useNavigate();
  const { stopAudio } = useGlobalAudio();
  const [focusTarget, setFocusTarget] = useState(null);
  const sunRef = useRef();
  const planetRefs = useRef([]);
  const controlsRef = useRef();

  useEffect(() => {
    stopAudio();
  }, [stopAudio]);

  useEffect(() => {
    setIsSettled(false);
    const t = setTimeout(() => setIsSettled(true), 600);
    return () => clearTimeout(t);
  }, [date]);

  const amuuDateCP = checkpoints.find(
    (c) => c.id === 'amuu_birth' || c.id === 'annu_birth' || c.date === '2004-03-30'
  );
  const isAmuuDate = amuuDateCP ? getDaysBetween(date, amuuDateCP.date) === 0 : false;

  const firstDateCP = checkpoints.find(
    (c) =>
      c.id === 'first_date' ||
      c.label?.toLowerCase().includes('first date') ||
      c.label?.toLowerCase().includes('first dtae')
  );
  const isFirstDate = !isAmuuDate && firstDateCP ? getDaysBetween(date, firstDateCP.date) === 0 : false;

  const activeCustomCP =
    !isAmuuDate && !isFirstDate
      ? checkpoints.find((c) => !c.isPermanent && parseLocalDate(c.date) && getDaysBetween(date, c.date) === 0)
      : null;

  const isBirthdayAligned =
    isAmuuDate ||
    Boolean(activeCustomCP?.label?.toLowerCase().includes('birthday'));

  return (
    <div className="relative w-full h-screen bg-[#02040a] overflow-hidden select-none font-sans">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#0f172a_0%,#02040a_100%)] pointer-events-none" />

      <AnimatePresence>
        {isFirstDate && (
          <motion.div
            key="first-date-banner"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute top-[12%] md:top-[10%] left-1/2 -translate-x-1/2 z-10 text-center w-full px-4 pointer-events-none"
          >
            <h1 className="text-3xl sm:text-5xl md:text-7xl font-serif text-transparent bg-clip-text bg-gradient-to-b from-white to-amber-200 drop-shadow-2xl">
              The Night We Met
            </h1>
          </motion.div>
        )}
        {isAmuuDate && (
          <motion.div
            key="amuu-tulips-banner"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute top-[11%] md:top-[9%] left-1/2 -translate-x-1/2 z-10 text-center w-full px-4 pointer-events-none space-y-2"
          >
            <h1 className="text-3xl sm:text-5xl md:text-7xl font-serif text-transparent bg-clip-text bg-gradient-to-b from-rose-200 to-rose-500 drop-shadow-2xl">
              Tulips in the Stars
            </h1>
            <p className="text-xs sm:text-sm md:text-base tracking-[0.2em] uppercase text-amber-200/90 font-light">
              Happy Birthday, Amuu — The entire solar system aligned for you ✨
            </p>
          </motion.div>
        )}
        {activeCustomCP && (
          <motion.div
            key={`custom-banner-${activeCustomCP.id}`}
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute top-[11%] md:top-[9%] left-1/2 -translate-x-1/2 z-10 text-center w-full px-4 pointer-events-none space-y-2"
          >
            <h1 className="text-3xl sm:text-5xl md:text-7xl font-serif text-transparent bg-clip-text bg-gradient-to-b from-white to-fuchsia-300 drop-shadow-2xl">
              {activeCustomCP.label}
            </h1>
            {isBirthdayAligned && (
              <p className="text-xs sm:text-sm md:text-base tracking-[0.2em] uppercase text-amber-200/90 font-light">
                Happy Birthday, Amuu — The entire solar system aligned to wish you ✨
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="absolute top-6 right-6 md:top-8 md:right-10 text-right z-10 pointer-events-none">
        <p className="text-[10px] uppercase tracking-[0.3em] text-indigo-400 mb-1">Celestial Sign</p>
        <h2 className="text-xl md:text-3xl font-serif italic text-white/90 drop-shadow-xl">
          {getConstellation(date)}
        </h2>
      </div>

      <Canvas camera={{ position: [0, 0, 28], fov: 45 }}>
        <Suspense fallback={null}>
          <CameraRig
            focusTarget={focusTarget}
            sunRef={sunRef}
            planetRefs={planetRefs}
            controlsRef={controlsRef}
          />
          <Stars radius={150} depth={50} count={6000} factor={4.5} saturation={0.3} fade speed={1} />
          <Sparkles position={[0, 0, -20]} count={140} scale={[55, 32, 20]} size={2.6} speed={0.35} color="#fda4af" />
          <Sparkles position={[0, 0, -25]} count={100} scale={[60, 35, 25]} size={2.2} speed={0.25} color="#fde68a" />
          <NebulaDust />
          <ShootingStars />
          <SolarSystem
            date={date}
            isAligned={isBirthdayAligned}
            sunRef={sunRef}
            planetRefs={planetRefs}
            onSelectBody={(target, tooltip) => {
              setFocusTarget(target);
              setActiveTooltip(tooltip);
            }}
          />
          <directionalLight position={[50, 20, 30]} intensity={2.5} color="#ffffff" />
          <ambientLight intensity={1.5} color="#ffffff" />
          <RealisticMoonMain
            date={date}
            onMoonClick={(tooltip) => {
              setFocusTarget(null);
              setActiveTooltip(tooltip);
            }}
          />
          <InteractiveStarField
            date={date}
            isFirstDate={isFirstDate}
            isAmuuDate={isAmuuDate}
            isSettled={isSettled}
            onStarClick={setActiveTooltip}
          />
        </Suspense>
      </Canvas>

      {focusTarget && (
        <button
          onClick={() => {
            setFocusTarget(null);
            setActiveTooltip(null);
          }}
          className="absolute top-16 left-6 md:top-20 px-4 py-2 rounded-full bg-black/60 border border-amber-400/40 text-amber-200 text-[10px] tracking-[0.2em] uppercase hover:bg-amber-400/20 transition-all z-30 cursor-pointer backdrop-blur-md"
        >
          🌙 Back to Moon
        </button>
      )}

      <AnimatePresence>
        {activeTooltip && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-black/80 backdrop-blur-xl border border-white/20 p-8 rounded-3xl z-40 text-center w-80 shadow-2xl"
          >
            <button
              onClick={() => setActiveTooltip(null)}
              className="absolute top-4 right-5 text-white/40 hover:text-white transition-colors"
            >
              ✕
            </button>
            <h3 className="text-xl font-bold text-amber-400 mb-1">{activeTooltip.title}</h3>
            <p className="text-[10px] uppercase tracking-widest text-indigo-300 mb-4">
              {activeTooltip.subtitle}
            </p>
            {activeTooltip.body && (
              <p className="text-sm text-gray-200 leading-relaxed italic">{activeTooltip.body}</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => navigate('/wishes')}
        className="absolute top-6 left-6 px-4 py-2 md:px-8 md:py-3 rounded-full border border-fuchsia-500/30 text-fuchsia-300 text-[10px] tracking-[0.25em] uppercase hover:bg-fuchsia-500/20 transition-all z-30 cursor-pointer backdrop-blur-md"
      >
        See The Wishes →
      </button>

      <TimelineControls
        selectedDate={date}
        onDateChange={(newDate) => {
          setDate(newDate);
          setActiveTooltip(null);
        }}
        dates={dates}
        checkpoints={checkpoints}
      />
    </div>
  );
}
