import { Float, OrbitControls, Stars, useTexture } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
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

// --- 3D Components ---

const RealisticEarthDecor = () => {
  const earthRef = useRef();
  const earthTexture = useTexture(
    'https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/earth_atmos_2048.jpg'
  );
  useFrame(() => {
    if (earthRef.current) earthRef.current.rotation.y += 0.0008;
  });
  return (
    <Float speed={1.5} rotationIntensity={0.2} floatIntensity={0.5}>
      <group position={[40, -15, -50]} rotation={[0.2, 0, 0]}>
        <mesh ref={earthRef}>
          <sphereGeometry args={[14, 64, 64]} />
          <meshStandardMaterial map={earthTexture} color="#a3a3a3" roughness={1} metalness={0.1} />
        </mesh>
        <mesh scale={[1.02, 1.02, 1.02]}>
          <sphereGeometry args={[14, 32, 32]} />
          <meshBasicMaterial color="#4facfe" transparent opacity={0.15} side={THREE.BackSide} />
        </mesh>
      </group>
    </Float>
  );
};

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
          title: 'Lunar Phase Data',
          subtitle: formatCompact(date),
          body: `Phase: ${moonData.phaseName}\nIllumination: ${moonData.fraction}%`,
        });
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = 'auto')}
    >
      <ambientLight intensity={0.02} />
      <directionalLight position={lightPos} intensity={4.5} color="#fff4e0" />
      <directionalLight position={[0, 0, -10]} intensity={0.1} color="#64748b" />
      <mesh ref={ref} rotation={[0.2, Math.PI, 0]}>
        <sphereGeometry args={[2.5, 64, 64]} />
        <meshStandardMaterial map={texture} color="#a3a3a3" roughness={1} metalness={0.1} />
      </mesh>
    </group>
  );
};

// --- 🌷 3D Blooming Tulip (Mesh + Stardust) ---
const SingleTulip = ({ position, rotation, scale = 1, petalColor = '#fb7185', emissiveColor = '#be185d' }) => {
  const petalGeometry = useMemo(() => {
    // Sculpt a cupped 3D tulip petal profile with LatheGeometry
    const points = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.45, 0.25),
      new THREE.Vector2(0.75, 0.9),
      new THREE.Vector2(0.72, 1.65),
      new THREE.Vector2(0.4, 2.25),
      new THREE.Vector2(0.05, 2.45),
    ];
    return new THREE.LatheGeometry(points, 16, 0, Math.PI * 0.72);
  }, []);

  const leafGeometry = useMemo(() => {
    const points = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.25, 0.7),
      new THREE.Vector2(0.32, 1.6),
      new THREE.Vector2(0.18, 2.5),
      new THREE.Vector2(0.0, 3.1),
    ];
    return new THREE.LatheGeometry(points, 12, 0, Math.PI * 0.45);
  }, []);

  useEffect(() => {
    return () => {
      petalGeometry.dispose();
      leafGeometry.dispose();
    };
  }, [petalGeometry, leafGeometry]);

  const outerAngles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
  const innerAngles = [Math.PI / 3, Math.PI, (Math.PI * 5) / 3];

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Stem */}
      <mesh position={[0, -1.9, 0]}>
        <cylinderGeometry args={[0.075, 0.1, 4.0, 12]} />
        <meshStandardMaterial color="#15803d" emissive="#064e3b" emissiveIntensity={0.4} roughness={0.6} />
      </mesh>

      {/* Two curved 3D leaves */}
      <mesh geometry={leafGeometry} position={[0.08, -3.4, 0]} rotation={[0.25, 0.4, -0.35]}>
        <meshStandardMaterial color="#16a34a" emissive="#065f46" emissiveIntensity={0.35} side={THREE.DoubleSide} roughness={0.5} />
      </mesh>
      <mesh geometry={leafGeometry} position={[-0.08, -3.1, 0]} rotation={[-0.2, Math.PI + 0.3, -0.3]}>
        <meshStandardMaterial color="#22c55e" emissive="#065f46" emissiveIntensity={0.35} side={THREE.DoubleSide} roughness={0.5} />
      </mesh>

      {/* Outer cupped petals */}
      {outerAngles.map((angle, idx) => (
        <mesh
          key={`outer-${idx}`}
          geometry={petalGeometry}
          position={[0, 0, 0]}
          rotation={[0.14, angle, 0]}
        >
          <meshStandardMaterial
            color={petalColor}
            emissive={emissiveColor}
            emissiveIntensity={0.65}
            transparent
            opacity={0.88}
            roughness={0.25}
            metalness={0.15}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* Inner overlapping petals */}
      {innerAngles.map((angle, idx) => (
        <mesh
          key={`inner-${idx}`}
          geometry={petalGeometry}
          position={[0, 0.08, 0]}
          rotation={[0.06, angle, 0]}
          scale={[0.88, 0.96, 0.88]}
        >
          <meshStandardMaterial
            color="#fda4af"
            emissive="#f43f5e"
            emissiveIntensity={0.75}
            transparent
            opacity={0.92}
            roughness={0.2}
            metalness={0.15}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* Warm glowing stamen core */}
      <mesh position={[0, 0.85, 0]}>
        <sphereGeometry args={[0.22, 16, 16]} />
        <meshBasicMaterial color="#fde047" />
      </mesh>
      <pointLight position={[0, 1.2, 0.5]} intensity={3} distance={10} color="#fda4af" />
    </group>
  );
};

const CelestialTulipBouquet = ({ visible, date, onTulipClick }) => {
  const groupRef = useRef();
  const scaleRef = useRef(0.001);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const target = visible ? 1 : 0.001;
    scaleRef.current = THREE.MathUtils.lerp(scaleRef.current, target, Math.min(1, delta * 3));
    groupRef.current.scale.setScalar(scaleRef.current);
    groupRef.current.visible = scaleRef.current > 0.02;
    if (visible) {
      groupRef.current.rotation.y += delta * 0.35;
    }
  });

  return (
    <group
      ref={groupRef}
      position={[0, -0.5, 6]}
      onClick={(e) => {
        if (!visible) return;
        e.stopPropagation();
        onTulipClick({
          title: 'Tulips in the Stars',
          subtitle: formatCompact(date),
          body: 'The universe bloomed with 3D tulips the day you were born.',
        });
      }}
      onPointerOver={() => visible && (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = 'auto')}
    >
      <SingleTulip position={[0, 1.0, 0]} rotation={[0.05, 0, 0]} scale={1.15} petalColor="#fb7185" emissiveColor="#e11d48" />
      <SingleTulip position={[-2.1, 0.1, 0.8]} rotation={[0.15, 0.6, 0.25]} scale={0.9} petalColor="#f472b6" emissiveColor="#db2777" />
      <SingleTulip position={[2.1, 0.2, -0.6]} rotation={[-0.1, -0.5, -0.25]} scale={0.92} petalColor="#fda4af" emissiveColor="#be123c" />
    </group>
  );
};

// --- ✨ Interactive Constellations ---
const InteractiveStarField = ({ date, isFirstDate, isAmuuDate, isSettled, onStarClick }) => {
  const pointsRef = useRef();
  const lineRef = useRef();
  const groupRef = useRef();
  const count = 40;
  const starTexture = useMemo(() => createGlowTexture(), []);

  useEffect(() => () => starTexture.dispose(), [starTexture]);

  const heartPos = useMemo(() => {
    const hp = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const scale = 0.6;
      hp[i * 3] = 16 * Math.pow(Math.sin(t), 3) * scale;
      hp[i * 3 + 1] =
        (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * scale;
      hp[i * 3 + 2] = 5;
    }
    return hp;
  }, []);

  // 🌷 3D STARRY TULIP HALO + CONSTELLATION
  const tulipPos = useMemo(() => {
    const tp = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      if (i < 24) {
        // 3D cupped tulip crown spiral around the bouquet
        const t = (i / 24) * Math.PI * 2;
        const ring = 4.2 + Math.sin(t * 3) * 1.4;
        const y = 1.2 + Math.cos(t * 3) * 2.2 + Math.sin(i * 0.7) * 1.1;
        tp[i * 3] = Math.cos(t) * ring;
        tp[i * 3 + 1] = y;
        tp[i * 3 + 2] = 6 + Math.sin(t) * ring;
      } else if (i < 32) {
        // 3D stem & leaf arc
        const k = (i - 24) / 7;
        tp[i * 3] = Math.sin(k * Math.PI) * 1.4;
        tp[i * 3 + 1] = -0.5 - k * 4.5;
        tp[i * 3 + 2] = 6 + Math.cos(k * Math.PI) * 1.2;
      } else {
        // Outer floating 3D stardust halo
        const t = ((i - 32) / 8) * Math.PI * 2;
        tp[i * 3] = Math.cos(t) * 7.5;
        tp[i * 3 + 1] = Math.sin(t * 2) * 3.5;
        tp[i * 3 + 2] = 6 + Math.sin(t) * 7.5;
      }
    }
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
      points.push({ x: (random() - 0.5) * 50, y: (random() - 0.5) * 30, z: -10 - random() * 20 });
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
    const pos = pointsRef.current.geometry.attributes.position.array;
    for (let i = 0; i < count; i++) {
      let target;
      if (isFirstDate) target = [heartPos[i * 3], heartPos[i * 3 + 1], heartPos[i * 3 + 2]];
      else if (isAmuuDate) target = [tulipPos[i * 3], tulipPos[i * 3 + 1], tulipPos[i * 3 + 2]];
      else target = [randPos[i * 3], randPos[i * 3 + 1], randPos[i * 3 + 2]];

      pos[i * 3] = THREE.MathUtils.lerp(pos[i * 3], target[0], 2 * delta);
      pos[i * 3 + 1] = THREE.MathUtils.lerp(pos[i * 3 + 1], target[1], 2 * delta);
      pos[i * 3 + 2] = THREE.MathUtils.lerp(pos[i * 3 + 2], target[2], 2 * delta);
    }
    pointsRef.current.geometry.attributes.position.needsUpdate = true;
    if (lineRef.current) {
      lineRef.current.geometry.attributes.position.array.set(pos);
      lineRef.current.geometry.attributes.position.needsUpdate = true;
    }
    if (isSettled && drawCount.current < count) {
      drawCount.current += 20 * delta;
      lineRef.current.geometry.setDrawRange(0, Math.floor(drawCount.current));
    } else if (!isSettled) {
      drawCount.current = 0;
      lineRef.current.geometry.setDrawRange(0, 0);
    }
  });

  return (
    <group ref={groupRef}>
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
            className="absolute top-[12%] md:top-[10%] left-1/2 -translate-x-1/2 z-10 text-center w-full px-4 pointer-events-none"
          >
            <h1 className="text-3xl sm:text-5xl md:text-7xl font-serif text-transparent bg-clip-text bg-gradient-to-b from-rose-200 to-rose-500 drop-shadow-2xl">
              Tulips in the Stars
            </h1>
          </motion.div>
        )}
        {activeCustomCP && (
          <motion.div
            key={`custom-banner-${activeCustomCP.id}`}
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute top-[12%] md:top-[10%] left-1/2 -translate-x-1/2 z-10 text-center w-full px-4 pointer-events-none"
          >
            <h1 className="text-3xl sm:text-5xl md:text-7xl font-serif text-transparent bg-clip-text bg-gradient-to-b from-white to-fuchsia-300 drop-shadow-2xl">
              {activeCustomCP.label}
            </h1>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="absolute top-6 right-6 md:top-8 md:right-10 text-right z-10 pointer-events-none">
        <p className="text-[10px] uppercase tracking-[0.3em] text-indigo-400 mb-1">Celestial Sign</p>
        <h2 className="text-xl md:text-3xl font-serif italic text-white/90 drop-shadow-xl">
          {getConstellation(date)}
        </h2>
      </div>

      <Canvas camera={{ position: [0, 0, 40], fov: 45 }}>
        <Suspense fallback={null}>
          <OrbitControls enableZoom={true} enablePan={false} maxDistance={70} minDistance={15} />
          <Stars radius={150} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
          <directionalLight position={[50, 20, 30]} intensity={2.5} color="#ffffff" />
          <ambientLight intensity={1.5} color="#ffffff" />
          <RealisticEarthDecor />
          <RealisticMoonMain date={date} onMoonClick={setActiveTooltip} />
          <CelestialTulipBouquet visible={isAmuuDate} date={date} onTulipClick={setActiveTooltip} />
          <InteractiveStarField
            date={date}
            isFirstDate={isFirstDate}
            isAmuuDate={isAmuuDate}
            isSettled={isSettled}
            onStarClick={setActiveTooltip}
          />
        </Suspense>
      </Canvas>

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
