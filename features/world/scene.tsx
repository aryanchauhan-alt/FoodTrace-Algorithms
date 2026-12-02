"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Billboard, OrbitControls, Text } from "@react-three/drei";
import * as THREE from "three";
import { layoutNodes, PALETTE, rng, STAGE_X, type Placed } from "@/features/world/layout";
import type { Network, NetFlow, NodeKind } from "@/features/world/types";

export type SceneProps = {
  network: Network;
  interactive?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  infected?: Set<string>;            // node ids currently reached by contamination
  infectedFlows?: Set<string>;       // "from>to" keys
  journey?: { path: string[]; progress: number } | null;
  focus?: { x: number; z: number; zoom: "near" | "overview" } | null;
  autoRotate?: boolean;
  reducedMotion?: boolean;
  initialCamera?: [number, number, number];
};

type OrbitControlsImpl = React.ComponentRef<typeof OrbitControls>;
const key = (f: { from: string; to: string }) => `${f.from}>${f.to}`;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* ------------------------------------------------------------------ buildings */
function Barn({ hot }: { hot: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.55, 0]} castShadow><boxGeometry args={[1.5, 1.1, 1.1]} /><meshStandardMaterial color={hot ? PALETTE.danger : PALETTE.barn} /></mesh>
      <mesh position={[0, 1.3, 0]} rotation={[0, 0, Math.PI / 4]} castShadow><boxGeometry args={[0.85, 0.85, 1.14]} /><meshStandardMaterial color={PALETTE.roof} /></mesh>
      <mesh position={[1.05, 0.8, -0.1]} castShadow><cylinderGeometry args={[0.32, 0.32, 1.6, 16]} /><meshStandardMaterial color={PALETTE.silo} /></mesh>
      <mesh position={[1.05, 1.7, -0.1]}><sphereGeometry args={[0.32, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color={PALETTE.chimney} /></mesh>
    </group>
  );
}
function Depot({ hot }: { hot: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.5, 0]} castShadow><boxGeometry args={[1.8, 1, 1.3]} /><meshStandardMaterial color={hot ? PALETTE.danger : PALETTE.wall} /></mesh>
      <mesh position={[0, 1.08, 0]} castShadow><boxGeometry args={[2, 0.16, 1.5]} /><meshStandardMaterial color={PALETTE.awningA} /></mesh>
      {[-0.6, 0, 0.6].map((x) => <mesh key={x} position={[x, 0.18, 0.95]} castShadow><boxGeometry args={[0.36, 0.36, 0.36]} /><meshStandardMaterial color={PALETTE.soil} /></mesh>)}
    </group>
  );
}
function Factory({ hot, reduced }: { hot: boolean; reduced: boolean }) {
  const smoke = useRef<THREE.Group>(null);
  useFrame((_s, dt) => {
    if (reduced || !smoke.current) return;
    smoke.current.children.forEach((c, i) => {
      c.position.y += dt * (0.5 + i * 0.05);
      const s = 0.25 + (c.position.y - 2.6) * 0.18;
      c.scale.setScalar(Math.max(0.1, s));
      ((c as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = Math.max(0, 0.55 - (c.position.y - 2.6) * 0.22);
      if (c.position.y > 5) c.position.y = 2.6;
    });
  });
  return (
    <group>
      <mesh position={[0, 0.8, 0]} castShadow><boxGeometry args={[2.6, 1.6, 1.8]} /><meshStandardMaterial color={hot ? PALETTE.danger : PALETTE.factory} /></mesh>
      {[-0.9, -0.3, 0.3, 0.9].map((x) => <mesh key={x} position={[x, 1.75, 0]} rotation={[0, 0, 0.5]} castShadow><boxGeometry args={[0.5, 0.35, 1.8]} /><meshStandardMaterial color={PALETTE.shedRoof} /></mesh>)}
      {[-0.7, 0.6].map((x) => <mesh key={x} position={[x, 1.9, -0.55]} castShadow><cylinderGeometry args={[0.13, 0.17, 1.6, 12]} /><meshStandardMaterial color={PALETTE.chimney} /></mesh>)}
      <group ref={smoke} position={[0.6, 0, -0.55]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[0, 2.6 + i * 0.6, 0]}><sphereGeometry args={[0.35, 10, 10]} />
            <meshStandardMaterial color="#e9ece7" transparent opacity={0.45} depthWrite={false} /></mesh>
        ))}
      </group>
    </group>
  );
}
function Warehouse({ hot, cold }: { hot: boolean; cold: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.6, 0]} castShadow><boxGeometry args={[2.8, 1.2, 1.6]} /><meshStandardMaterial color={hot ? PALETTE.danger : PALETTE.shed} /></mesh>
      <mesh position={[0, 1.2, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.8, 0.8, 2.8, 20, 1, false, 0, Math.PI]} /><meshStandardMaterial color={cold ? "#3b73b9" : PALETTE.shedRoof} side={THREE.DoubleSide} />
      </mesh>
      {[-0.8, 0, 0.8].map((x) => <mesh key={x} position={[x, 0.4, 0.81]}><boxGeometry args={[0.5, 0.7, 0.04]} /><meshStandardMaterial color="#8f978f" /></mesh>)}
    </group>
  );
}
function Shop({ hot }: { hot: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.55, 0]} castShadow><boxGeometry args={[1.5, 1.1, 1.1]} /><meshStandardMaterial color={hot ? PALETTE.danger : PALETTE.shop} /></mesh>
      {[-0.6, -0.36, -0.12, 0.12, 0.36, 0.6].map((x, i) => (
        <mesh key={x} position={[x, 0.95, 0.68]} rotation={[0.45, 0, 0]}><boxGeometry args={[0.24, 0.05, 0.5]} />
          <meshStandardMaterial color={i % 2 ? PALETTE.awningB : PALETTE.awningA} /></mesh>
      ))}
      <mesh position={[0, 1.25, 0]}><boxGeometry args={[1.6, 0.16, 1.2]} /><meshStandardMaterial color={PALETTE.cab} /></mesh>
    </group>
  );
}

function CropField({ seed }: { seed: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const r = useMemo(() => rng(seed), [seed]);
  const color = useMemo(() => [PALETTE.field1, PALETTE.field2, PALETTE.field3][Math.floor(r() * 3)], [r]);
  useEffect(() => {
    const m = new THREE.Matrix4();
    let i = 0;
    for (let row = 0; row < 7; row++) for (let c = 0; c < 6; c++) {
      m.makeTranslation(-2.2 + c * 0.42, 0.12, 1.2 + row * 0.32);
      ref.current?.setMatrixAt(i++, m);
    }
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <group>
      <mesh position={[-1.15, 0.01, 2.15]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[2.8, 2.4]} /><meshStandardMaterial color={PALETTE.soil} /></mesh>
      <instancedMesh ref={ref} args={[undefined, undefined, 42]} castShadow><boxGeometry args={[0.3, 0.24, 0.16]} /><meshStandardMaterial color={color} /></instancedMesh>
    </group>
  );
}

/* ------------------------------------------------------------------ scenery */
function Trees({ placed }: { placed: Placed[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const trunks = useRef<THREE.InstancedMesh>(null);
  const spots = useMemo(() => {
    const r = rng(7), out: [number, number, number][] = [];
    while (out.length < 150) {
      const x = -48 + r() * 100, z = -26 + r() * 52;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < 4.2)) continue;
      if (Math.abs(z) < 1.2 && x > -10) continue;
      out.push([x, z, 0.6 + r() * 0.7]);
    }
    return out;
  }, [placed]);
  useEffect(() => {
    const m = new THREE.Matrix4();
    spots.forEach(([x, z, s], i) => {
      m.compose(v3(x, 0.6 * s + 0.4, z), new THREE.Quaternion(), v3(s, s, s)); ref.current?.setMatrixAt(i, m);
      m.compose(v3(x, 0.25, z), new THREE.Quaternion(), v3(1, s, 1)); trunks.current?.setMatrixAt(i, m);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
    if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true;
  }, [spots]);
  return (
    <>
      <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} castShadow><coneGeometry args={[0.55, 1.4, 7]} /><meshStandardMaterial color={PALETTE.tree} flatShading /></instancedMesh>
      <instancedMesh ref={trunks} args={[undefined, undefined, spots.length]}><cylinderGeometry args={[0.08, 0.1, 0.5, 5]} /><meshStandardMaterial color={PALETTE.trunk} /></instancedMesh>
    </>
  );
}

function ConsumerTown() {
  const houses = useMemo(() => {
    const r = rng(42);
    return Array.from({ length: 14 }, (_, i) => ({ x: STAGE_X.consumer + (i % 3) * 2.2 - 1.5 + r(), z: -9 + Math.floor(i / 3) * 4 + r(), h: 0.6 + r() * 0.5, c: ["#f4ead8", "#e8efe4", "#f1e2d6"][i % 3] }));
  }, []);
  return (
    <group>
      {houses.map((h, i) => (
        <group key={i} position={[h.x, 0, h.z]}>
          <mesh position={[0, h.h / 2, 0]} castShadow><boxGeometry args={[0.9, h.h, 0.8]} /><meshStandardMaterial color={h.c} /></mesh>
          <mesh position={[0, h.h + 0.22, 0]} rotation={[0, Math.PI / 4, 0]} castShadow><coneGeometry args={[0.72, 0.45, 4]} /><meshStandardMaterial color={PALETTE.roof} /></mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ roads & trucks */
function curveFor(a: Placed, b: Placed) {
  const mid = v3((a.x + b.x) / 2, 0.06, (a.z + b.z) / 2 + (b.x - a.x) * 0.06);
  return new THREE.QuadraticBezierCurve3(v3(a.x, 0.06, a.z), mid, v3(b.x, 0.06, b.z));
}

function Road({ curve, hot, stage, dim }: { curve: THREE.Curve<THREE.Vector3>; hot: boolean; stage: NetFlow["stage"]; dim: boolean }) {
  const geo = useMemo(() => new THREE.TubeGeometry(curve, 40, hot ? 0.11 : 0.07, 6, false), [curve, hot]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color={hot ? PALETTE.danger : PALETTE.stage[stage]} emissive={hot ? PALETTE.danger : "#000"}
                            emissiveIntensity={hot ? 0.6 : 0} transparent opacity={dim ? 0.18 : hot ? 1 : 0.55} />
    </mesh>
  );
}

type TruckSpec = { curve: THREE.Curve<THREE.Vector3>; t: number; speed: number; flowKey: string; stage: NetFlow["stage"] };
function Trucks({ specs, infectedFlows, reduced }: { specs: TruckSpec[]; infectedFlows?: Set<string>; reduced: boolean }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const state = useRef(specs.map((s) => s.t));
  useEffect(() => { state.current = specs.map((s) => s.t); }, [specs]);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame((_s, dt) => {
    specs.forEach((s, i) => {
      const g = refs.current[i]; if (!g) return;
      if (!reduced) state.current[i] = (state.current[i] + dt * s.speed) % 1;
      const t = state.current[i];
      const p = s.curve.getPointAt(t);
      g.position.set(p.x, 0.22, p.z);
      s.curve.getTangentAt(t, tmp);
      g.lookAt(p.x + tmp.x, 0.22, p.z + tmp.z);
    });
  });
  return (
    <>
      {specs.map((s, i) => {
        const hot = infectedFlows?.has(s.flowKey) ?? false;
        return (
          <group key={i} ref={(el) => { refs.current[i] = el; }}>
            <mesh position={[0, 0, -0.08]} castShadow><boxGeometry args={[0.34, 0.3, 0.55]} />
              <meshStandardMaterial color={hot ? PALETTE.danger : PALETTE.truck} emissive={hot ? PALETTE.danger : "#000"} emissiveIntensity={hot ? 0.5 : 0} /></mesh>
            <mesh position={[0, -0.03, 0.28]} castShadow><boxGeometry args={[0.32, 0.24, 0.2]} /><meshStandardMaterial color={PALETTE.stage[s.stage]} /></mesh>
          </group>
        );
      })}
    </>
  );
}

/* ------------------------------------------------------------------ node + selection */
function Node({ n, hot, selected, onPick, onHover, hovered, interactive, reduced, showLabel }: {
  n: Placed; hot: boolean; selected: boolean; hovered: boolean; interactive: boolean; reduced: boolean; showLabel: boolean;
  onPick: (id: string) => void; onHover: (id: string | null) => void;
}) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const s = 1 + (reduced ? 0 : Math.sin(clock.elapsedTime * 3) * 0.08);
    ring.current.scale.setScalar(s);
  });
  const handlers = interactive ? {
    onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onPick(n.id); },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); onHover(n.id); document.body.style.cursor = "pointer"; },
    onPointerOut: () => { onHover(null); document.body.style.cursor = ""; },
  } : {};
  const kind = n.kind as NodeKind;
  return (
    <group position={[n.x, 0, n.z]} {...handlers}>
      {kind === "farm" && <><Barn hot={hot} /><CropField seed={n.name.length * 31 + Math.round(n.x * 10)} /></>}
      {kind === "supplier" && <Depot hot={hot} />}
      {kind === "factory" && <Factory hot={hot} reduced={reduced} />}
      {kind === "warehouse" && <Warehouse hot={hot} cold={n.tag === "chilled"} />}
      {kind === "retailer" && <Shop hot={hot} />}
      {(selected || hot || hovered) && (
        <mesh ref={ring} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.6, 1.85, 40]} />
          <meshBasicMaterial color={hot ? PALETTE.danger : selected ? PALETTE.glow : "#ffffff"} transparent opacity={0.9} />
        </mesh>
      )}
      {(showLabel || hovered || selected || hot) && (
        <Suspense fallback={null}>
        <Billboard position={[0, 2.9, 0]}>
          <Text font="/fonts/manrope-600.woff" fontSize={0.62} color={hot ? "#ffffff" : "#183d32"} anchorX="center" anchorY="middle"
                outlineWidth={0.12} outlineColor={hot ? PALETTE.danger : "#ffffff"} maxWidth={9}>
            {n.name}
          </Text>
        </Billboard>
        </Suspense>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ journey orb */
function JourneyOrb({ curves, progress }: { curves: THREE.Curve<THREE.Vector3>[]; progress: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current || !curves.length) return;
    const seg = Math.min(curves.length - 1, Math.floor(progress * curves.length));
    const t = Math.min(1, progress * curves.length - seg);
    const p = curves[seg].getPointAt(t);
    ref.current.position.set(p.x, 0.9 + Math.sin(clock.elapsedTime * 4) * 0.12, p.z);
  });
  return (
    <group ref={ref}>
      <mesh><icosahedronGeometry args={[0.38, 1]} /><meshStandardMaterial color={PALETTE.glow} emissive={PALETTE.glow} emissiveIntensity={1.4} /></mesh>
      <pointLight color={PALETTE.glow} intensity={6} distance={6} />
    </group>
  );
}

/* ------------------------------------------------------------------ camera rig */
function CameraRig({ focus, controls, reduced }: { focus: SceneProps["focus"]; controls: React.RefObject<OrbitControlsImpl | null>; reduced: boolean }) {
  const { camera } = useThree();
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  useEffect(() => {
    if (!focus) return;
    goal.current = focus.zoom === "overview"
      ? { pos: v3(2, 40, 50), target: v3(4, 0, 0) }
      : { pos: v3(focus.x + 7, 11, focus.z + 13), target: v3(focus.x, 0.5, focus.z) };
    if (reduced && goal.current && controls.current) {
      camera.position.copy(goal.current.pos); controls.current.target.copy(goal.current.target); goal.current = null;
    }
  }, [focus, camera, controls, reduced]);
  useFrame((_s, dt) => {
    const g = goal.current, c = controls.current;
    if (!g || !c) return;
    const k = 1 - Math.pow(0.02, dt);
    camera.position.lerp(g.pos, k);
    c.target.lerp(g.target, k);
    c.update();
    if (camera.position.distanceTo(g.pos) < 0.05) goal.current = null;
  });
  return null;
}

/* ------------------------------------------------------------------ the world */
function World(props: SceneProps & { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { network, interactive = true, selectedId, onSelect, infected, infectedFlows, journey, reducedMotion = false } = props;
  const placed = useMemo(() => layoutNodes(network.nodes), [network.nodes]);
  const byId = useMemo(() => new Map(placed.map((p) => [p.id, p])), [placed]);
  const [hovered, setHovered] = useState<string | null>(null);

  const roads = useMemo(() => network.flows.flatMap((f) => {
    const a = byId.get(f.from), b = byId.get(f.to);
    return a && b ? [{ flow: f, curve: curveFor(a, b) }] : [];
  }), [network.flows, byId]);

  const consumerRoads = useMemo(() => placed.filter((p) => p.kind === "retailer").map((r) =>
    new THREE.QuadraticBezierCurve3(v3(r.x, 0.06, r.z), v3((r.x + STAGE_X.consumer) / 2, 0.06, r.z * 0.6), v3(STAGE_X.consumer, 0.06, r.z * 0.3))), [placed]);

  const trucks = useMemo<TruckSpec[]>(() => {
    const r = rng(99), out: TruckSpec[] = [];
    for (const { flow, curve } of roads) {
      const n = Math.min(2, Math.max(1, Math.round((flow.count ?? 1) / 12)));
      for (let i = 0; i < n && out.length < 70; i++) out.push({ curve, t: r(), speed: 0.035 + r() * 0.04, flowKey: key(flow), stage: flow.stage });
    }
    return out;
  }, [roads]);

  const journeyPath = journey?.path;
  const journeyCurves = useMemo(() => {
    if (!journeyPath?.length) return [];
    const pts = journeyPath.map((id) => byId.get(id)).filter(Boolean) as Placed[];
    const cs = pts.slice(1).map((b, i) => curveFor(pts[i], b));
    const last = pts[pts.length - 1];
    if (last) cs.push(new THREE.QuadraticBezierCurve3(v3(last.x, 0.06, last.z), v3((last.x + STAGE_X.consumer) / 2, 0.06, last.z * 0.6), v3(STAGE_X.consumer, 0.06, 0)));
    return cs;
  }, [journeyPath, byId]);

  const contaminating = !!infected && infected.size > 0;
  return (
    <>
      <color attach="background" args={["#eef1e6"]} />
      <fog attach="fog" args={["#eef1e6", 95, 190]} />
      <hemisphereLight args={["#ffffff", "#cdd6c3", 1.1]} />
      <directionalLight position={[-20, 35, 18]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]}
                        shadow-camera-left={-55} shadow-camera-right={55} shadow-camera-top={35} shadow-camera-bottom={-35} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow onClick={() => interactive && onSelect?.(null)}>
        <planeGeometry args={[160, 90]} /><meshStandardMaterial color={PALETTE.ground} />
      </mesh>
      {/* stage bands */}
      {(["farm", "supplier", "factory", "warehouse", "retailer", "consumer"] as const).map((k, i) => (
        <mesh key={k} position={[STAGE_X[k], 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[k === "farm" ? 18 : 9, 44]} /><meshStandardMaterial color={i % 2 ? "#e3e8d4" : "#e9ecdc"} />
        </mesh>
      ))}
      <Trees placed={placed} />
      <ConsumerTown />
      {roads.map(({ flow, curve }, i) => (
        <Road key={i} curve={curve} stage={flow.stage} hot={infectedFlows?.has(key(flow)) ?? false}
              dim={contaminating && !(infectedFlows?.has(key(flow)))} />
      ))}
      {consumerRoads.map((c, i) => <Road key={`c${i}`} curve={c} stage="distribution" hot={false} dim={contaminating} />)}
      <Trucks specs={trucks} infectedFlows={infectedFlows} reduced={reducedMotion} />
      {placed.map((n) => (
        <Node key={n.id} n={n} hot={infected?.has(n.id) ?? false} selected={selectedId === n.id} hovered={hovered === n.id}
              interactive={interactive} reduced={reducedMotion} showLabel={n.kind === "factory" || n.kind === "warehouse"}
              onPick={(id) => onSelect?.(id)} onHover={setHovered} />
      ))}
      {journey && journeyCurves.length > 0 && <JourneyOrb curves={journeyCurves} progress={journey.progress} />}
    </>
  );
}

export default function SupplyScene(props: SceneProps) {
  const controls = useRef<OrbitControlsImpl>(null);
  return (
    <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ position: props.initialCamera ?? [2, 40, 50], fov: 42, near: 0.5, far: 300 }}
            gl={{ antialias: true, powerPreference: "high-performance" }}>
      <World {...props} controls={controls} />
      <CameraRig focus={props.focus ?? null} controls={controls} reduced={props.reducedMotion ?? false} />
      <OrbitControls ref={controls} enableDamping dampingFactor={0.08} target={[4, 0, 0]}
                     minDistance={8} maxDistance={110} maxPolarAngle={1.32}
                     autoRotate={props.autoRotate && !props.reducedMotion} autoRotateSpeed={0.35}
                     enablePan={props.interactive !== false} enableZoom={props.interactive !== false} />
    </Canvas>
  );
}
