import React, { useRef, useMemo, useState, useCallback, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import { useAppState } from '../App';
import { Crosshair, AlertTriangle, ArrowRight, Eye, RefreshCw, X, Play, Pause, RotateCcw } from 'lucide-react';

// ─── Real 3D Earth Globe ─────────────────────────────────
function Earth() {
  const earthRef = useRef();
  const cloudsRef = useRef();
  const atmosphereRef = useRef();

  const textures = useMemo(() => {
    const loader = new THREE.TextureLoader();
    const load = (path) => {
      const tex = loader.load(path);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      return tex;
    };

    return {
      day: load('/textures/earth_day.jpg'),
      night: load('/textures/earth_night.jpg'),
      specular: load('/textures/earth_specular.jpg'),
      bump: load('/textures/earth_bump.png'),
      clouds: load('/textures/earth_clouds.png'),
    };
  }, []);

  const atmosphereMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPosition;

        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPosition = -mvPos.xyz;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vViewPosition;

        void main() {
          vec3 viewDir = normalize(vViewPosition);
          float intensity = pow(0.65 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.8);
          gl_FragColor = vec4(0.15, 0.55, 1.0, 1.0) * intensity * 0.7;
        }
      `,
    });
  }, []);

  useFrame((_, delta) => {
    if (earthRef.current) earthRef.current.rotation.y += delta * 0.012;
    if (cloudsRef.current) cloudsRef.current.rotation.y += delta * 0.016;
    if (atmosphereRef.current) atmosphereRef.current.rotation.y += delta * 0.012;
  });

  return (
    <group>
      <mesh ref={earthRef}>
        <sphereGeometry args={[1, 64, 64]} />
        <meshStandardMaterial
          map={textures.day}
          bumpMap={textures.bump}
          bumpScale={0.035}
          roughnessMap={textures.specular}
          roughness={0.65}
          metalness={0.1}
          emissiveMap={textures.night}
          emissive={new THREE.Color('#d4a853')}
          emissiveIntensity={0.85}
        />
      </mesh>

      <mesh ref={cloudsRef} scale={[1.008, 1.008, 1.008]}>
        <sphereGeometry args={[1, 64, 64]} />
        <meshStandardMaterial
          map={textures.clouds}
          transparent={true}
          opacity={0.35}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          roughness={1.0}
        />
      </mesh>

      <mesh ref={atmosphereRef} scale={[1.14, 1.14, 1.14]}>
        <sphereGeometry args={[1, 64, 64]} />
        <primitive object={atmosphereMaterial} attach="material" />
      </mesh>
    </group>
  );
}

// ─── Orbital Reference Guides ────────────────────────────
function OrbitReferenceGuides() {
  const guides = [
    { radius: 1.08, color: '#00bbff', opacity: 0.12 },
    { radius: 1.35, color: '#8855ff', opacity: 0.08 },
    { radius: 2.2, color: '#ffaa00', opacity: 0.06 },
  ];

  return (
    <group rotation={[Math.PI / 8, 0, 0]}>
      {guides.map((g, idx) => (
        <mesh key={idx} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[g.radius - 0.002, g.radius + 0.002, 128]} />
          <meshBasicMaterial
            color={g.color}
            transparent
            opacity={g.opacity}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

// ─── Starfield ───────────────────────────────────────────
function CustomStars() {
  const pointsRef = useRef();

  const { positions, sizes, phases } = useMemo(() => {
    const count = 5000;
    const pos = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    const ph = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const r = 50 + Math.random() * 80;
      const theta = 2 * Math.PI * Math.random();
      const phi = Math.acos(2 * Math.random() - 1);

      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);

      sz[i] = 0.4 + Math.random() * 1.4;
      ph[i] = Math.random() * Math.PI * 2;
    }
    return { positions: pos, sizes: sz, phases: ph };
  }, []);

  useFrame((state) => {
    if (pointsRef.current) {
      pointsRef.current.material.uniforms.time.value = state.clock.elapsedTime;
      pointsRef.current.rotation.y = state.clock.elapsedTime * 0.008;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={5000} array={positions} itemSize={3} />
        <bufferAttribute attach="attributes-size" count={5000} array={sizes} itemSize={1} />
        <bufferAttribute attach="attributes-phase" count={5000} array={phases} itemSize={1} />
      </bufferGeometry>
      <shaderMaterial
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={{ time: { value: 0 } }}
        vertexShader={`
          attribute float size;
          attribute float phase;
          varying float vAlpha;
          uniform float time;

          void main() {
            vAlpha = 0.5 + 0.5 * sin(time * 2.5 + phase);
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = size * (250.0 / -mvPos.z) * (0.8 + 0.3 * sin(time * 2.0 + phase));
            gl_Position = projectionMatrix * mvPos;
          }
        `}
        fragmentShader={`
          varying float vAlpha;

          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float a = smoothstep(0.5, 0.0, d) * vAlpha;
            gl_FragColor = vec4(0.9, 0.95, 1.0, a);
          }
        `}
      />
    </points>
  );
}

// ─── Satellite Instanced Points ──────────────────────────
function SatellitePoints({ objects, onSelect, focusedConjunction }) {
  const meshRef = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const allObjects = useMemo(() => objects || [], [objects]);

  useFrame(({ clock }) => {
    if (!meshRef.current || allObjects.length === 0) return;
    const t = clock.getElapsedTime();

    const focusedId1 = focusedConjunction ? String(focusedConjunction.object1_id) : null;
    const focusedId2 = focusedConjunction ? String(focusedConjunction.object2_id) : null;

    allObjects.forEach((obj, i) => {
      if (i >= meshRef.current.count) return;
      const [x, y, z] = obj.position;

      dummy.position.set(x, y, z);

      // Hide focused objects from instanced mesh to avoid big pink/red blob artifact
      const objIdStr = String(obj.id);
      if (focusedConjunction && (objIdStr === focusedId1 || objIdStr === focusedId2)) {
        dummy.scale.set(0, 0, 0);
      } else {
        const scale = obj.in_conjunction
          ? 0.01 + Math.sin(t * 3.0) * 0.003
          : obj.type === 'satellite'
            ? 0.006
            : 0.004;
        dummy.scale.set(scale, scale, scale);
      }

      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);

      let color;
      if (obj.in_conjunction) {
        color = new THREE.Color(1.0, 0.2, 0.4);
      } else if (obj.type === 'satellite') {
        color = new THREE.Color(0.0, 1.0, 0.55);
      } else {
        color = new THREE.Color(1.0, 0.35, 0.35);
      }
      meshRef.current.setColorAt(i, color);
    });

    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  });

  const handleClick = useCallback((event) => {
    if (event.instanceId !== undefined && event.instanceId < allObjects.length) {
      event.stopPropagation();
      const obj = allObjects[event.instanceId];
      if (obj && onSelect) onSelect(obj.id);
    }
  }, [allObjects, onSelect]);

  if (allObjects.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[null, null, allObjects.length]}
      onClick={handleClick}
    >
      <sphereGeometry args={[1, 10, 10]} />
      <meshBasicMaterial toneMapped={false} depthTest={true} />
    </instancedMesh>
  );
}

// ─── Dynamic Live-Tracking Threat Laser Line ─────────────
function DynamicLiveThreatLaser({ conj, objects, focusConjunction, isFocused }) {
  const lineRef = useRef();
  const groupRef = useRef();
  const distTextRef = useRef();

  useFrame((state) => {
    if (!objects || objects.length === 0 || !lineRef.current) return;
    const objectMap = {};
    for (let i = 0; i < objects.length; i++) {
      objectMap[String(objects[i].id)] = objects[i];
    }

    const o1 = objectMap[String(conj.object1_id)];
    const o2 = objectMap[String(conj.object2_id)];
    if (!o1 || !o2) return;

    const [x1, y1, z1] = o1.position;
    const [x2, y2, z2] = o2.position;

    // Update dynamic line buffer attributes directly without React re-render
    const posAttr = lineRef.current.geometry.attributes.position;
    if (posAttr) {
      posAttr.setXYZ(0, x1, y1, z1);
      posAttr.setXYZ(1, x2, y2, z2);
      posAttr.needsUpdate = true;
    }

    // Update pulsing opacity
    const t = state.clock.elapsedTime;
    if (lineRef.current.material) {
      lineRef.current.material.opacity = 0.7 + 0.3 * Math.sin(t * 6.0);
    }

    // Move floating badge group to live midpoint directly
    if (groupRef.current) {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      groupRef.current.position.set(mx, my, mz);
    }

    // Update text readout directly in DOM without React setState loop
    if (distTextRef.current) {
      const dx = x1 - x2;
      const dy = y1 - y2;
      const dz = z1 - z2;
      const dKm = Math.sqrt(dx * dx + dy * dy + dz * dz) * 6371.0;
      distTextRef.current.innerText = '⚡ ' + (dKm < 1.0 ? Math.round(dKm * 1000) + 'm' : dKm.toFixed(1) + 'km');
    }
  });

  const color = conj.risk_tier === 'red' ? '#ff3366' : '#ffaa00';
  const probStr = conj.collision_probability ? conj.collision_probability.toExponential(1) : '<1e-6';

  return (
    <group>
      <line ref={lineRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={2}
            array={new Float32Array([0, 0, 0, 0, 0, 0])}
            itemSize={3}
          />
        </bufferGeometry>
        <lineBasicMaterial
          color={color}
          transparent
          opacity={0.85}
          depthTest={true}
          linewidth={2}
        />
      </line>

      {/* Floating HUD Badge attached to live-moving group */}
      {!isFocused && (
        <group ref={groupRef}>
          <Html
            center
            style={{
              pointerEvents: 'auto',
              userSelect: 'none',
              transform: 'scale(0.72)',
            }}
          >
            <div
              className={`conjunction-hud-pill ${conj.risk_tier}`}
              onClick={(e) => {
                e.stopPropagation();
                focusConjunction(conj);
              }}
              title="Click to zoom in"
            >
              <span className={`risk-dot ${conj.risk_tier}`} style={{ width: 5, height: 5 }} />
              <span className="hud-pill-tag">{conj.risk_tier.toUpperCase()}</span>
              <span ref={distTextRef} className="hud-pill-dist">⚡ {conj.miss_distance_km < 1.0 ? Math.round(conj.miss_distance_km * 1000) + 'm' : conj.miss_distance_km.toFixed(1) + 'km'}</span>
              <span className="hud-pill-prob">P:{probStr}</span>
              <span className="hud-pill-btn">👁️ ZOOM</span>
            </div>
          </Html>
        </group>
      )}
    </group>
  );
}

// ─── Conjunction Threat Lines Filtered System ────────────
function ConjunctionThreatLines({ conjunctions, objects, focusConjunction, focusedConjunction, selectedObject }) {
  // Filter active lines: ONLY RED ALERTS, OR Clicked/Selected Conjunction, OR Selected Object
  const activeConjunctions = useMemo(() => {
    if (!conjunctions || conjunctions.length === 0) return [];

    return conjunctions.filter(c => {
      const isRed = c.risk_tier === 'red';
      const isFocused = focusedConjunction && String(focusedConjunction.id) === String(c.id);
      const isSelected = selectedObject && (
        String(selectedObject) === String(c.object1_id) || String(selectedObject) === String(c.object2_id)
      );

      return isRed || isFocused || isSelected;
    }).slice(0, 5); // Limit to top 5 most relevant to avoid clutter
  }, [conjunctions, focusedConjunction, selectedObject]);

  return (
    <group>
      {activeConjunctions.map((conj) => (
        <DynamicLiveThreatLaser
          key={`laser-${conj.id}`}
          conj={conj}
          objects={objects}
          focusConjunction={focusConjunction}
          isFocused={focusedConjunction && String(focusedConjunction.id) === String(conj.id)}
        />
      ))}
    </group>
  );
}

// ─── 3D Animated Velocity Vector Arrow ───────────────────
function VelocityVectorArrow({ position, direction, color = '#00ffcc', length = 0.035, label = '' }) {
  const arrowRef = useRef();

  const dir = useMemo(() => {
    const v = new THREE.Vector3(...direction);
    return v.length() > 0 ? v.normalize() : new THREE.Vector3(0, 1, 0);
  }, [direction]);

  const origin = useMemo(() => new THREE.Vector3(...position), [position]);
  const end = useMemo(() => origin.clone().add(dir.clone().multiplyScalar(length)), [origin, dir, length]);

  useFrame((state) => {
    if (arrowRef.current) {
      // Flowing laser pulse along arrow
      const pulse = (Math.sin(state.clock.elapsedTime * 8.0) * 0.3 + 0.7);
      arrowRef.current.material.opacity = pulse;
    }
  });

  return (
    <group>
      <line ref={arrowRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={2}
            array={new Float32Array([...origin.toArray(), ...end.toArray()])}
            itemSize={3}
          />
        </bufferGeometry>
        <lineBasicMaterial color={color} linewidth={3} transparent depthTest={false} />
      </line>

      {/* Arrow Cone Tip */}
      <mesh position={end} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)}>
        <coneGeometry args={[0.003, 0.008, 8]} />
        <meshBasicMaterial color={color} depthTest={false} />
      </mesh>

      {label && (
        <Html position={end.toArray()} center style={{ transform: 'scale(0.72)', pointerEvents: 'none' }}>
          <div style={{
            background: 'rgba(5, 10, 25, 0.92)',
            border: `1px solid ${color}`,
            borderRadius: '3px',
            padding: '2px 6px',
            fontSize: '9px',
            color: color,
            fontFamily: 'var(--font-mono)',
            fontWeight: 700,
            whiteSpace: 'nowrap',
            boxShadow: `0 0 10px ${color}66`,
          }}>
            {label}
          </div>
        </Html>
      )}
    </group>
  );
}

// ─── Holographic Target Reticle Bracket ──────────────────
function TargetLockBracket({ position, color = '#00ff88', radius = 0.012 }) {
  const bracketRef = useRef();

  useFrame((state) => {
    if (bracketRef.current) {
      bracketRef.current.rotation.z = state.clock.elapsedTime * 1.5;
    }
  });

  return (
    <group position={position}>
      <group ref={bracketRef}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[radius, radius + 0.0015, 4, 1, 0, Math.PI * 1.8]} />
          <meshBasicMaterial color={color} transparent opacity={0.65} side={THREE.DoubleSide} depthTest={false} />
        </mesh>
      </group>
    </group>
  );
}

// ─── Thruster Plume Particles ────────────────────────────
function ThrusterPlume({ position, direction }) {
  const plumeRef = useRef();

  const oppDir = useMemo(() => {
    return new THREE.Vector3(...direction).normalize().negate();
  }, [direction]);

  useFrame((state) => {
    if (plumeRef.current) {
      const pulse = Math.sin(state.clock.elapsedTime * 20.0) * 0.4 + 0.8;
      plumeRef.current.scale.set(pulse, pulse, pulse);
    }
  });

  return (
    <group position={position}>
      <mesh ref={plumeRef} position={oppDir.clone().multiplyScalar(0.008)}>
        <coneGeometry args={[0.002, 0.007, 8]} />
        <meshBasicMaterial color="#00ddff" transparent opacity={0.8} />
      </mesh>
    </group>
  );
}

// ─── Detailed Close-Up Encounter Models ──────────────────
function GodsEyeCloseUpModels({ encounterData, encounterSimOffset }) {
  const satRef = useRef();
  const debRef = useRef();

  useFrame((state) => {
    if (satRef.current) satRef.current.rotation.y = state.clock.elapsedTime * 0.4;
    if (debRef.current) {
      debRef.current.rotation.x = state.clock.elapsedTime * 1.2;
      debRef.current.rotation.y = state.clock.elapsedTime * 0.8;
      debRef.current.rotation.z = state.clock.elapsedTime * 1.4;
    }
  });

  if (!encounterData) return null;
  const { o1, o2, baseP1, baseP2, mid, displayDist, v1Dir, v2Dir } = encounterData;

  // Apply real-time encounter simulation offset if playing
  const p1 = [
    baseP1[0] + (v1Dir[0] || 0) * encounterSimOffset * 0.0005,
    baseP1[1] + (v1Dir[1] || 0) * encounterSimOffset * 0.0005,
    baseP1[2] + (v1Dir[2] || 0) * encounterSimOffset * 0.0005,
  ];

  const p2 = [
    baseP2[0] + (v2Dir[0] || 0) * encounterSimOffset * 0.0005,
    baseP2[1] + (v2Dir[1] || 0) * encounterSimOffset * 0.0005,
    baseP2[2] + (v2Dir[2] || 0) * encounterSimOffset * 0.0005,
  ];

  return (
    <group>
      {/* Target Reticles */}
      <TargetLockBracket position={p1} color="#00ff88" radius={0.012} />
      <TargetLockBracket position={p2} color="#ff3366" radius={0.01} />

      {/* Satellite (Object 1) */}
      <group position={p1}>
        <group ref={satRef} scale={[0.0045, 0.0045, 0.0045]}>
          {/* Main Gold Chassis */}
          <mesh>
            <boxGeometry args={[1, 1.2, 1]} />
            <meshStandardMaterial color="#e5b80b" metalness={0.9} roughness={0.2} />
          </mesh>
          {/* Solar Panel Array Wings */}
          <mesh position={[-2.4, 0, 0]}>
            <boxGeometry args={[3.2, 0.08, 1.2]} />
            <meshStandardMaterial color="#0044aa" roughness={0.1} metalness={0.8} />
          </mesh>
          <mesh position={[2.4, 0, 0]}>
            <boxGeometry args={[3.2, 0.08, 1.2]} />
            <meshStandardMaterial color="#0044aa" roughness={0.1} metalness={0.8} />
          </mesh>
          {/* Sensor Dome & Antenna */}
          <mesh position={[0, 0.8, 0]}>
            <coneGeometry args={[0.5, 0.4, 16]} />
            <meshStandardMaterial color="#ffffff" metalness={0.8} roughness={0.2} />
          </mesh>
          <mesh position={[0, 1.1, 0]}>
            <sphereGeometry args={[0.15, 8, 8]} />
            <meshBasicMaterial color="#00ff88" />
          </mesh>
        </group>

        {/* Thruster Plume */}
        <ThrusterPlume position={[0, 0, 0]} direction={v1Dir} />

        {/* Velocity Vector Arrow */}
        <VelocityVectorArrow
          position={[0, 0, 0]}
          direction={v1Dir}
          color="#00ffd5"
          length={0.038}
          label={`v1: ${o1.speed_km_s || 7.6} km/s`}
        />

        <Html position={[0, 0.012, 0]} center style={{ transform: 'scale(0.75)', pointerEvents: 'none' }}>
          <div style={{
            background: 'rgba(0, 40, 30, 0.92)',
            border: '1px solid #00ff88',
            padding: '2px 8px',
            borderRadius: '4px',
            color: '#00ff88',
            fontSize: '10px',
            fontWeight: 800,
            fontFamily: 'var(--font-mono)',
            whiteSpace: 'nowrap',
            boxShadow: '0 0 15px rgba(0, 255, 136, 0.4)',
          }}>
            🛰️ {o1.name}
          </div>
        </Html>
      </group>

      {/* Debris Fragment (Object 2) */}
      <group position={p2}>
        <group ref={debRef} scale={[0.004, 0.004, 0.004]}>
          <mesh>
            <dodecahedronGeometry args={[1, 0]} />
            <meshStandardMaterial color="#b33939" roughness={0.4} metalness={0.8} />
          </mesh>
          <mesh scale={[1.4, 1.4, 1.4]}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color="#ff3366" wireframe transparent opacity={0.45} />
          </mesh>
        </group>

        {/* Velocity Vector Arrow */}
        <VelocityVectorArrow
          position={[0, 0, 0]}
          direction={v2Dir}
          color="#ff3366"
          length={0.038}
          label={`v2: ${o2.speed_km_s || 7.8} km/s`}
        />

        <Html position={[0, 0.012, 0]} center style={{ transform: 'scale(0.75)', pointerEvents: 'none' }}>
          <div style={{
            background: 'rgba(40, 10, 20, 0.92)',
            border: '1px solid #ff3366',
            padding: '2px 8px',
            borderRadius: '4px',
            color: '#ff3366',
            fontSize: '10px',
            fontWeight: 800,
            fontFamily: 'var(--font-mono)',
            whiteSpace: 'nowrap',
            boxShadow: '0 0 15px rgba(255, 51, 102, 0.4)',
          }}>
            ☄️ {o2.name}
          </div>
        </Html>
      </group>

      {/* Live Distance Laser Connection Line */}
      <line>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={2}
            array={new Float32Array([...p1, ...p2])}
            itemSize={3}
          />
        </bufferGeometry>
        <lineBasicMaterial color="#ffaa00" linewidth={2} depthTest={false} />
      </line>

      {/* Live Ticking Distance Badge in Center */}
      <Html position={mid} center style={{ transform: 'scale(0.8)', pointerEvents: 'none' }}>
        <div style={{
          background: 'rgba(10, 14, 35, 0.95)',
          border: '1px solid #ffaa00',
          borderRadius: '4px',
          padding: '3px 8px',
          color: '#fff',
          fontFamily: 'var(--font-mono)',
          fontSize: '11px',
          fontWeight: 800,
          whiteSpace: 'nowrap',
          boxShadow: '0 0 20px rgba(255, 170, 0, 0.5)',
        }}>
          ⚡ MISS: <span style={{ color: '#ffcc00' }}>{displayDist}</span>
        </div>
      </Html>
    </group>
  );
}

// ─── 3D Kessler Collision Explosion & Fragment Cloud ─────
function Kessler3DExplosion({ kesslerEvent }) {
  const blastRef = useRef();
  const shockwaveRef1 = useRef();
  const shockwaveRef2 = useRef();
  const fragmentsRef = useRef();

  const pos = useMemo(() => {
    if (!kesslerEvent) return [0.65, 0.65, 0.45];
    return kesslerEvent.collision_position_3d || [0.65, 0.65, 0.45];
  }, [kesslerEvent]);

  // Generate 120 fragment particle velocities
  const { initialPositions, velocities } = useMemo(() => {
    const count = 120;
    const p = new Float32Array(count * 3);
    const v = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      p[i * 3] = pos[0];
      p[i * 3 + 1] = pos[1];
      p[i * 3 + 2] = pos[2];

      // Random isotropic velocity burst
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 0.015 + Math.random() * 0.04;

      v[i * 3] = speed * Math.sin(phi) * Math.cos(theta);
      v[i * 3 + 1] = speed * Math.sin(phi) * Math.sin(theta);
      v[i * 3 + 2] = speed * Math.cos(phi);
    }
    return { initialPositions: p, velocities: v };
  }, [pos]);

  const [startTime] = useState(() => performance.now());

  useFrame(() => {
    const elapsed = (performance.now() - startTime) / 1000.0;

    // Expanding plasma fireball
    if (blastRef.current) {
      const scale = Math.min(elapsed * 0.25, 0.09);
      const opacity = Math.max(0, 1 - elapsed * 0.35);
      blastRef.current.scale.set(scale, scale, scale);
      blastRef.current.material.opacity = opacity;
    }

    // Expanding shockwave rings
    if (shockwaveRef1.current) {
      const ringScale = Math.min(elapsed * 0.4, 0.28);
      const ringOpacity = Math.max(0, 0.85 - elapsed * 0.25);
      shockwaveRef1.current.scale.set(ringScale, ringScale, ringScale);
      shockwaveRef1.current.material.opacity = ringOpacity;
    }

    if (shockwaveRef2.current) {
      const ringScale2 = Math.min(elapsed * 0.6, 0.38);
      const ringOpacity2 = Math.max(0, 0.65 - elapsed * 0.2);
      shockwaveRef2.current.scale.set(ringScale2, ringScale2, ringScale2);
      shockwaveRef2.current.material.opacity = ringOpacity2;
    }

    // Expanding fragment particles
    if (fragmentsRef.current) {
      const positions = fragmentsRef.current.geometry.attributes.position.array;
      for (let i = 0; i < 120; i++) {
        positions[i * 3] = pos[0] + velocities[i * 3] * elapsed;
        positions[i * 3 + 1] = pos[1] + velocities[i * 3 + 1] * elapsed;
        positions[i * 3 + 2] = pos[2] + velocities[i * 3 + 2] * elapsed;
      }
      fragmentsRef.current.geometry.attributes.position.needsUpdate = true;
      fragmentsRef.current.material.opacity = Math.max(0.2, 1 - elapsed * 0.04);
    }
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Central Plasma Blast */}
      <mesh ref={blastRef} position={pos}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshBasicMaterial color="#ff5500" transparent opacity={0.9} depthTest={false} />
      </mesh>

      {/* Primary Shockwave Ring */}
      <mesh ref={shockwaveRef1} position={pos} rotation={[Math.PI / 3, 0, Math.PI / 4]}>
        <ringGeometry args={[0.9, 1.0, 64]} />
        <meshBasicMaterial color="#ff2244" transparent opacity={0.8} side={THREE.DoubleSide} depthTest={false} />
      </mesh>

      {/* Secondary Shockwave Ring */}
      <mesh ref={shockwaveRef2} position={pos} rotation={[Math.PI / 6, Math.PI / 4, 0]}>
        <ringGeometry args={[0.95, 1.0, 64]} />
        <meshBasicMaterial color="#ffaa00" transparent opacity={0.6} side={THREE.DoubleSide} depthTest={false} />
      </mesh>

      {/* 120 High-Speed Fragment Shards */}
      <points ref={fragmentsRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={120}
            array={initialPositions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.01}
          color="#ff3344"
          transparent
          opacity={1.0}
          depthTest={false}
        />
      </points>

      {/* 3D Impact Epicenter HUD Badge */}
      <Html position={pos} center style={{ transform: 'scale(0.8)', pointerEvents: 'none' }}>
        <div style={{
          background: 'rgba(20, 5, 10, 0.95)',
          border: '1px solid var(--red)',
          borderRadius: '4px',
          padding: '3px 8px',
          color: 'var(--red)',
          fontFamily: 'var(--font-mono)',
          fontSize: '10px',
          fontWeight: 800,
          whiteSpace: 'nowrap',
          boxShadow: '0 0 20px rgba(255, 51, 102, 0.6)',
        }}>
          💥 IMPACT: {kesslerEvent.parent_object1} × {kesslerEvent.parent_object2}
        </div>
      </Html>
    </group>
  );
}

// ─── Cinematic Camera Transition Controller ──────────────
function CinematicCameraController({ focusedConjunction, encounterData, kesslerEvent }) {
  const { camera } = useThree();
  const controls = useThree((state) => state.controls);

  const animRef = useRef({
    isAnimating: false,
    startTime: 0,
    duration: 1300,
    startCamPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    targetCamPos: new THREE.Vector3(),
    targetTarget: new THREE.Vector3(),
  });

  const lastTargetKey = useRef(null);

  // Trigger smooth flight transition when focusedConjunction, encounterData, or kesslerEvent changes
  useEffect(() => {
    if (!controls) return;

    if (kesslerEvent) {
      const pos3d = kesslerEvent.collision_position_3d || [0.65, 0.65, 0.45];
      const targetKey = `kessler-${pos3d.join(',')}`;
      if (lastTargetKey.current === targetKey) return;
      lastTargetKey.current = targetKey;

      const collVec = new THREE.Vector3(...pos3d);
      animRef.current.startTime = performance.now();
      animRef.current.isAnimating = true;
      animRef.current.startCamPos.copy(camera.position);
      animRef.current.startTarget.copy(controls.target);
      animRef.current.targetTarget.copy(collVec);

      const up = collVec.clone().normalize();
      const idealCamPos = collVec.clone().add(up.multiplyScalar(0.45)).add(new THREE.Vector3(0.2, 0.1, 0.2));
      animRef.current.targetCamPos.copy(idealCamPos);
    } else if (focusedConjunction && encounterData) {
      const targetKey = `${focusedConjunction.id}-${encounterData.mid.join(',')}`;
      if (lastTargetKey.current === targetKey) return;
      lastTargetKey.current = targetKey;

      const midVec = new THREE.Vector3(...encounterData.mid);
      animRef.current.startTime = performance.now();
      animRef.current.isAnimating = true;
      animRef.current.startCamPos.copy(camera.position);
      animRef.current.startTarget.copy(controls.target);
      animRef.current.targetTarget.copy(midVec);

      const up = midVec.clone().normalize();
      const tangent = new THREE.Vector3(-up.y, up.x, up.z * 0.5).normalize();
      const idealCamPos = midVec.clone()
        .add(up.multiplyScalar(0.05))
        .add(tangent.multiplyScalar(0.06))
        .add(new THREE.Vector3(0.02, 0.02, 0.02));

      animRef.current.targetCamPos.copy(idealCamPos);
    } else if (!focusedConjunction && !kesslerEvent && lastTargetKey.current !== 'wide') {
      lastTargetKey.current = 'wide';
      animRef.current.startTime = performance.now();
      animRef.current.isAnimating = true;
      animRef.current.startCamPos.copy(camera.position);
      animRef.current.startTarget.copy(controls.target);
      animRef.current.targetTarget.set(0, 0, 0);
      animRef.current.targetCamPos.set(0, 1.2, 3.2);
    }
  }, [focusedConjunction, encounterData, kesslerEvent, controls, camera]);

  // Smooth easeOutCubic camera flight
  useFrame(() => {
    if (!controls || !animRef.current.isAnimating) return;

    const now = performance.now();
    const elapsed = now - animRef.current.startTime;
    const progress = Math.min(elapsed / animRef.current.duration, 1.0);

    // easeOutCubic interpolation
    const ease = 1 - Math.pow(1 - progress, 3);

    camera.position.lerpVectors(animRef.current.startCamPos, animRef.current.targetCamPos, ease);
    controls.target.lerpVectors(animRef.current.startTarget, animRef.current.targetTarget, ease);
    controls.update();

    if (progress >= 1.0) {
      animRef.current.isAnimating = false;
    }
  });

  return null;
}

// ─── Scene Content ───────────────────────────────────────
function SceneContent({ encounterSimOffset }) {
  const {
    sceneData: liveSceneData,
    selectObject,
    selectedObject,
    conjunctions,
    scrubTime,
    focusedConjunction,
    focusConjunction,
    kesslerEvent,
  } = useAppState();

  const [scrubbedData, setScrubbedData] = useState(null);

  useEffect(() => {
    if (!scrubTime || Math.abs(scrubTime) <= 0.1) {
      setScrubbedData(null);
      return;
    }

    const timer = setTimeout(() => {
      const targetDate = new Date(Date.now() + scrubTime * 3600000);
      const isoTimestamp = targetDate.toISOString();

      fetch(`http://localhost:8000/api/scene-time/${isoTimestamp}`)
        .then(res => res.json())
        .then(data => setScrubbedData(data))
        .catch(err => console.error('Error fetching scrubbed data:', err));
    }, 250);

    return () => clearTimeout(timer);
  }, [scrubTime]);

  const activeSceneData = scrubbedData || liveSceneData;
  const objects = activeSceneData?.objects || [];

  // Compute encounter geometry for focused conjunction
  const encounterData = useMemo(() => {
    if (!focusedConjunction || objects.length === 0) return null;
    const objectMap = {};
    objects.forEach(o => { objectMap[String(o.id)] = o; });

    const o1 = objectMap[String(focusedConjunction.object1_id)];
    const o2 = objectMap[String(focusedConjunction.object2_id)];
    if (!o1 || !o2) return null;

    const p1 = new THREE.Vector3(...o1.position);
    const p2 = new THREE.Vector3(...o2.position);
    const mid = p1.clone().add(p2).multiplyScalar(0.5);

    const actualDistKm = p1.distanceTo(p2) * 6371.0;
    const displayDist = actualDistKm < 1.0 ? `${Math.round(actualDistKm * 1000)} m` : `${actualDistKm.toFixed(3)} km`;

    // Ensure visual separation for distinct 3D models in close-up shot
    let baseP1 = p1.clone();
    let baseP2 = p2.clone();
    const sep = p1.distanceTo(p2);
    if (sep < 0.025) {
      const normal = mid.clone().normalize();
      const tangent = new THREE.Vector3(-normal.y, normal.x, 0).normalize();
      baseP1 = mid.clone().add(tangent.clone().multiplyScalar(0.022));
      baseP2 = mid.clone().sub(tangent.clone().multiplyScalar(0.022));
    }

    return {
      o1,
      o2,
      baseP1: baseP1.toArray(),
      baseP2: baseP2.toArray(),
      mid: mid.toArray(),
      displayDist,
      v1Dir: o1.velocity || [0.01, 0.02, -0.01],
      v2Dir: o2.velocity || [-0.02, 0.01, 0.02],
    };
  }, [focusedConjunction, objects]);

  return (
    <>
      <ambientLight intensity={0.35} color="#a0b8d8" />
      <directionalLight position={[6, 3, 5]} intensity={2.2} color="#ffffff" />
      <pointLight position={[-6, -3, -6]} intensity={0.3} color="#2255aa" />

      <CustomStars />
      <Earth />
      <OrbitReferenceGuides />

      <SatellitePoints
        objects={objects}
        onSelect={selectObject}
        focusedConjunction={focusedConjunction}
      />

      <ConjunctionThreatLines
        conjunctions={conjunctions}
        objects={objects}
        focusConjunction={focusConjunction}
        focusedConjunction={focusedConjunction}
        selectedObject={selectedObject}
      />

      {focusedConjunction && !kesslerEvent && (
        <GodsEyeCloseUpModels
          encounterData={encounterData}
          encounterSimOffset={encounterSimOffset}
        />
      )}

      {kesslerEvent && (
        <Kessler3DExplosion kesslerEvent={kesslerEvent} />
      )}

      <CinematicCameraController
        focusedConjunction={focusedConjunction}
        encounterData={encounterData}
        kesslerEvent={kesslerEvent}
      />

      <OrbitControls
        enablePan={true}
        enableZoom={true}
        enableRotate={true}
        enableDamping={true}
        dampingFactor={0.08}
        minDistance={focusedConjunction ? 0.01 : 1.3}
        maxDistance={25}
        autoRotate={!focusedConjunction}
        autoRotateSpeed={0.08}
        zoomSpeed={0.8}
      />
    </>
  );
}

// ─── Loading Screen ──────────────────────────────────────
function LoadingOverlay() {
  return (
    <div className="loading-container" style={{
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 20,
      background: 'rgba(3, 3, 8, 0.92)',
      backdropFilter: 'blur(10px)',
    }}>
      <div className="loading-spinner" />
      <div className="loading-text" style={{ fontSize: '1.1rem', fontWeight: 800, letterSpacing: '3px', color: 'var(--blue)' }}>
        INITIALIZING COLLISIA
      </div>
      <div className="loading-subtext">
        Fetching live orbital data from CelesTrak...
        <br />Propagating trajectories via SGP4...
        <br />Screening for high-risk conjunctions...
      </div>
    </div>
  );
}

// ─── Main Globe3D Component with Tactical HUD Overlay ────
export default function Globe3D() {
  const { isLoading, sceneData, focusedConjunction, clearFocusedConjunction, kesslerEvent } = useAppState();
  const showLoading = isLoading && (!sceneData || !sceneData.objects || sceneData.objects.length === 0);

  // Encounter slow-motion playback simulation
  const [isSimPlaying, setIsSimPlaying] = useState(false);
  const [simOffset, setSimOffset] = useState(0);

  useEffect(() => {
    let interval;
    if (isSimPlaying) {
      interval = setInterval(() => {
        setSimOffset((prev) => {
          if (prev >= 20) return -20;
          return prev + 0.5;
        });
      }, 50);
    } else {
      setSimOffset(0);
    }
    return () => clearInterval(interval);
  }, [isSimPlaying]);

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      {showLoading && <LoadingOverlay />}

      {/* Tactical Hollywood God's Eye Top Banner (Hidden during Kessler simulation) */}
      {focusedConjunction && !kesslerEvent && (
        <div className="gods-eye-overlay">
          <div className="gods-eye-badge">
            <div className="gods-eye-title">
              <Crosshair size={14} style={{ animation: 'spin 4s linear infinite' }} />
              GOD'S EYE TACTICAL LOCK
            </div>
            <div className="gods-eye-telemetry">
              <span>{focusedConjunction.object1_name} × {focusedConjunction.object2_name}</span>
              <span className="gods-eye-ticking-dist">TCA: T-{focusedConjunction.hours_from_now?.toFixed(1)}h</span>
              <span className={`risk-badge ${focusedConjunction.risk_tier}`}>
                {focusedConjunction.risk_tier.toUpperCase()}
              </span>
            </div>

            {/* Slow-mo Encounter Playback */}
            <button
              className="btn btn-sm"
              style={{
                background: isSimPlaying ? 'rgba(0, 255, 136, 0.2)' : 'rgba(255, 255, 255, 0.08)',
                borderColor: isSimPlaying ? 'var(--green)' : 'rgba(255, 255, 255, 0.2)',
                color: isSimPlaying ? 'var(--green)' : '#fff',
                fontSize: '10px',
                padding: '3px 8px',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
              onClick={() => setIsSimPlaying(!isSimPlaying)}
              title="Play encounter fly-by animation"
            >
              {isSimPlaying ? <Pause size={11} /> : <Play size={11} />}
              {isSimPlaying ? 'PAUSE FLYBY' : 'SIMULATE FLYBY'}
            </button>

            <button className="gods-eye-exit-btn" onClick={clearFocusedConjunction}>
              <X size={13} />
              WIDE VIEW
            </button>
          </div>
        </div>
      )}

      <Canvas
        camera={{ position: [0, 1.2, 3.2], fov: 45, near: 0.001, far: 300 }}
        gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
        style={{ background: '#030308' }}
      >
        <SceneContent encounterSimOffset={simOffset} />
      </Canvas>
    </div>
  );
}
