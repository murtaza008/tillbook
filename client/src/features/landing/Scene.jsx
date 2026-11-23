import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CatmullRomCurve3, Color, MathUtils, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PRODUCTS, STAGES } from './scene-data';
import { labelTexture, receiptTexture, screenTexture } from './textures';

/**
 * The landing page's 3D story, driven by scroll (progress 0..1 across five stages):
 *   0 products float around the till   1 one is scanned   2 the receipt prints
 *   3 the boxes line up on the shelf (one runs low)   4 they rise into a sales chart
 * The same eight boxes move through every stage, so it reads as one continuous object.
 *
 * Kept light on purpose: shared geometries, one shadow pass, no per-frame React renders
 * (everything animates in useFrame by mutating objects).
 */

const LOW = 5; // the power bank: it turns amber on the shelf
const SCANNED = 0;
const BAR_HEIGHTS = [0.7, 1.05, 0.85, 1.45, 1.2, 1.9, 1.55, 2.25];
const SIZE = 0.56;

const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const clamp01 = (t) => Math.min(1, Math.max(0, t));

/** Where the scroll is: the stage we're leaving, and how far into the next one (eased). */
function stageAt(progress, reduced) {
  const p = clamp01(progress) * (STAGES - 1);
  const index = Math.min(STAGES - 2, Math.floor(p));
  // Hold each stage for a while; move in the middle of the scroll between two stages.
  const raw = clamp01((p - index - 0.25) / 0.5);
  return { index, t: reduced ? Math.round(raw) : smooth(raw), p };
}

/** Each box's position, rotation and scale in every stage. */
function layoutsFor(i) {
  const angle = (i / PRODUCTS.length) * Math.PI * 2 + 0.4;
  const float = {
    pos: [
      0.3 + Math.cos(angle) * 1.8,
      1.15 + Math.sin(i * 1.7) * 0.55,
      Math.sin(angle) * 1.6 - 0.2,
    ],
    rot: [0.3 * Math.sin(i), angle * 0.6, 0.2 * Math.cos(i * 2)],
    scale: [1, 1, 1],
  };
  const back = {
    pos: [
      0.35 + Math.cos(angle) * 2.5,
      1.7 + Math.sin(i * 1.7) * 0.45,
      Math.sin(angle) * 1.2 - 1.6,
    ],
    rot: float.rot,
    scale: [0.85, 0.85, 0.85],
  };
  const scan =
    i === SCANNED
      ? { pos: [0.15, 1.35, 1.35], rot: [0.05, -0.15, 0], scale: [1.15, 1.15, 1.15] }
      : back;
  const bagged =
    i === SCANNED ? { pos: [1.75, SIZE / 2, 0.75], rot: [0, -0.5, 0], scale: [1, 1, 1] } : back;
  const shelf = {
    pos: [-0.62 + (i % 4) * 0.68, SIZE / 2 + 0.06 + Math.floor(i / 4) * 0.62, -0.35],
    rot: [0, -0.18, 0],
    scale: i === SCANNED ? [0.001, 0.001, 0.001] : [1, 1, 1], // sold: gone from the shelf
  };
  const h = BAR_HEIGHTS[i];
  const bar = {
    pos: [-1.75 + i * 0.5, h / 2, 0.2],
    rot: [0, 0, 0],
    scale: [0.72, h / SIZE, 0.72],
  };
  return [float, scan, bagged, shelf, bar];
}

const CAMERA = [
  { pos: [0, 2.4, 6.9], look: [0.1, 1.0, 0] },
  { pos: [0.7, 1.85, 4.3], look: [0.1, 1.25, 0.6] },
  { pos: [-0.5, 2.3, 4.9], look: [0, 1.15, 0.3] },
  { pos: [0.7, 1.9, 5.0], look: [0.4, 0.75, -0.3] },
  { pos: [0, 2.0, 6.2], look: [0, 1.05, 0] },
];

const tmpA = new Vector3();
const tmpB = new Vector3();
const tmpC = new Vector3();
const lerp3 = (out, a, b, t) => out.set(...a).lerp(tmpB.set(...b), t);

/** Geometries shared by every mesh that uses them (one GPU buffer each). */
function useGeometries() {
  const geometries = useMemo(
    () => ({
      box: new RoundedBoxGeometry(SIZE, SIZE, SIZE, 3, 0.06),
      key: new RoundedBoxGeometry(0.2, 0.05, 0.16, 2, 0.02),
      till: new RoundedBoxGeometry(2.3, 0.86, 1.6, 3, 0.12),
      display: new RoundedBoxGeometry(1.2, 0.68, 0.08, 2, 0.04),
      shelf: new RoundedBoxGeometry(2.9, 0.06, 0.75, 1, 0.02),
    }),
    [],
  );
  useEffect(() => () => Object.values(geometries).forEach((g) => g.dispose()), [geometries]);
  return geometries;
}

function Box({ index, product, palette, progress, reduced, hovered, geometry, register }) {
  const ref = useRef(null);
  const labelRef = useRef(null);
  const materialRef = useRef(null);
  const layouts = useMemo(() => layoutsFor(index), [index]);
  const label = useMemo(() => labelTexture(product), [product]);
  const base = useMemo(() => new Color(palette.boxes[product.tone]), [palette, product.tone]);
  const alert = useMemo(() => new Color(palette.alert), [palette]);
  const lift = useRef(0);

  useEffect(() => () => label.dispose(), [label]);
  useEffect(() => register(index, ref.current), [index, register]);

  useFrame((state, delta) => {
    const { index: s, t } = stageAt(progress.current, reduced);
    const a = layouts[s];
    const b = layouts[s + 1];
    const g = ref.current;
    lerp3(g.position, a.pos, b.pos, t);
    g.rotation.set(
      MathUtils.lerp(a.rot[0], b.rot[0], t),
      MathUtils.lerp(a.rot[1], b.rot[1], t),
      MathUtils.lerp(a.rot[2], b.rot[2], t),
    );
    lerp3(tmpA, a.scale, b.scale, t);
    g.scale.copy(tmpA);

    // Floating boxes bob gently; a hovered box lifts.
    const time = state.clock.elapsedTime;
    const floating = s === 0 ? 1 - t : 0;
    if (!reduced) {
      g.position.y += Math.sin(time * 0.9 + index * 1.3) * 0.08 * floating;
      g.rotation.y += Math.sin(time * 0.4 + index) * 0.15 * floating;
    }
    lift.current = MathUtils.damp(lift.current, hovered.current === index ? 0.18 : 0, 8, delta);
    g.position.y += lift.current;

    // On the shelf the low box turns amber and pulses; labels fold away as bars grow.
    const shelfWeight = s === 2 ? t : s === 3 ? 1 - t : 0;
    const low = index === LOW ? shelfWeight : 0;
    materialRef.current.color.copy(base).lerp(alert, low);
    materialRef.current.emissive.copy(alert);
    materialRef.current.emissiveIntensity = low * (0.22 + 0.18 * Math.sin(time * 4));
    const barWeight = s === 3 ? t : 0;
    labelRef.current.material.opacity = 1 - barWeight;
    labelRef.current.visible = barWeight < 0.98;
  });

  return (
    <group ref={ref}>
      <mesh geometry={geometry} castShadow userData={{ box: index }}>
        <meshStandardMaterial ref={materialRef} roughness={0.5} metalness={0.05} />
      </mesh>
      <mesh ref={labelRef} position={[0, 0, SIZE / 2 + 0.002]}>
        <planeGeometry args={[SIZE * 0.82, SIZE * 0.58]} />
        <meshStandardMaterial map={label} transparent roughness={0.8} />
      </mesh>
    </group>
  );
}

function Till({ palette, progress, reduced, geometries }) {
  const ref = useRef(null);
  const paperRef = useRef(null);
  const screenRef = useRef(null);
  const receipt = useMemo(
    () =>
      receiptTexture(
        [
          ['20W USB-C charger', 1, '18.99'],
          ['Braided cable 2m', 1, '17.99'],
          ['Clear case Pixel 9', 1, '17.99'],
        ],
        '$54.97',
      ),
    [],
  );
  const screens = useMemo(
    () => ['$0.00', '$18.99', '$54.97'].map((t) => screenTexture(t, { fg: palette.screen })),
    [palette.screen],
  );
  const paperHeight = 1.25 * receipt.aspect * 0.55;

  useEffect(
    () => () => {
      receipt.texture.dispose();
      screens.forEach((s) => s.dispose());
    },
    [receipt, screens],
  );

  useFrame(() => {
    const { index: s, t, p } = stageAt(progress.current, reduced);
    // The receipt prints between stages 1 and 2 and stays out after that.
    const printed = s === 1 ? t : s >= 2 ? 1 : 0;
    const paper = paperRef.current;
    paper.visible = printed > 0.01;
    paper.scale.y = Math.max(0.001, printed);
    paper.position.y = 0.93 + (paperHeight * printed) / 2;
    receipt.texture.repeat.set(1, Math.max(0.001, printed));
    receipt.texture.offset.set(0, 1 - printed);

    // $0.00 before the scan, the scanned item, then the total once the receipt prints.
    screenRef.current.material.map = screens[p < 0.5 ? 0 : p < 1.5 ? 1 : 2];

    // The till steps aside for the shelf and the chart.
    const away = s === 2 ? t : s >= 3 ? 1 : 0;
    const out = s === 3 ? t : 0;
    ref.current.position.set(
      MathUtils.lerp(0, -1.3, away),
      MathUtils.lerp(0, -0.9, out),
      MathUtils.lerp(0, -1.9, away) + MathUtils.lerp(0, -1.2, out),
    );
    ref.current.scale.setScalar(Math.max(0.001, MathUtils.lerp(1, 0.78, away) * (1 - out)));
    ref.current.visible = out < 0.99;
  });

  return (
    <group ref={ref}>
      <mesh geometry={geometries.till} position={[0, 0.43, 0]} castShadow>
        <meshStandardMaterial color={palette.till} roughness={0.45} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.865, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.0, 0.9]} />
        <meshStandardMaterial color={palette.tillTop} roughness={0.7} />
      </mesh>
      {Array.from({ length: 12 }, (_, k) => (
        <mesh
          key={k}
          geometry={geometries.key}
          position={[-0.75 + (k % 4) * 0.26, 0.9, Math.floor(k / 4) * 0.22]}
        >
          <meshStandardMaterial color={k === 11 ? palette.accent : palette.key} roughness={0.6} />
        </mesh>
      ))}
      {/* Receipt slot and paper */}
      <mesh position={[0.45, 0.9, 0.62]}>
        <boxGeometry args={[0.9, 0.04, 0.1]} />
        <meshStandardMaterial color="#0d1110" />
      </mesh>
      <mesh ref={paperRef} position={[0.45, 0.93, 0.64]} rotation={[-0.12, 0, 0]}>
        <planeGeometry args={[0.72, paperHeight]} />
        <meshStandardMaterial map={receipt.texture} transparent roughness={0.9} side={2} />
      </mesh>
      {/* Customer display on a post behind it */}
      <group position={[-0.55, 1.4, -0.55]} rotation={[-0.22, 0.12, 0]}>
        <mesh position={[0, -0.52, -0.08]}>
          <cylinderGeometry args={[0.05, 0.07, 0.5, 16]} />
          <meshStandardMaterial color={palette.till} roughness={0.5} />
        </mesh>
        <mesh geometry={geometries.display} castShadow>
          <meshStandardMaterial color={palette.tillDark} roughness={0.35} />
        </mesh>
        <mesh ref={screenRef} position={[0, 0, 0.042]}>
          <planeGeometry args={[1.08, 0.56]} />
          <meshBasicMaterial map={screens[0]} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/** A laser line sweeping the scanned box's barcode. */
function ScanBeam({ palette, progress, reduced }) {
  const ref = useRef(null);
  useFrame((state) => {
    const { p } = stageAt(progress.current, reduced);
    const weight = clamp01(1 - Math.abs(p - 1) * 1.8);
    ref.current.visible = weight > 0.02;
    ref.current.material.opacity = weight * 0.9;
    ref.current.position.y = 1.32 + Math.sin(state.clock.elapsedTime * 5) * 0.12;
  });
  return (
    <mesh ref={ref} position={[0.15, 1.3, 1.72]}>
      <planeGeometry args={[0.72, 0.012]} />
      <meshBasicMaterial color={palette.laser} transparent toneMapped={false} />
    </mesh>
  );
}

/** Profit line over the bars, drawn on as the chart appears. */
function ProfitLine({ palette, progress, reduced }) {
  const ref = useRef(null);
  const geometryArgs = useMemo(() => {
    const points = BAR_HEIGHTS.map(
      (h, i) => new Vector3(-1.75 + i * 0.5, h * 0.55 + 0.35 + (i % 2) * 0.12, 0.6),
    );
    return [new CatmullRomCurve3(points), 120, 0.025, 6, false];
  }, []);
  useFrame(() => {
    const { index: s, t } = stageAt(progress.current, reduced);
    const drawn = s === 3 ? t : 0;
    const geometry = ref.current.geometry;
    geometry.setDrawRange(0, Math.floor(geometry.index.count * drawn));
    ref.current.visible = drawn > 0.01;
  });
  return (
    <mesh ref={ref}>
      <tubeGeometry args={geometryArgs} />
      <meshBasicMaterial color={palette.line} toneMapped={false} />
    </mesh>
  );
}

function Shelf({ palette, progress, reduced, geometry }) {
  const ref = useRef(null);
  useFrame(() => {
    const { index: s, t } = stageAt(progress.current, reduced);
    const shown = s === 2 ? t : s === 3 ? 1 - t : 0;
    ref.current.visible = shown > 0.01;
    ref.current.scale.x = Math.max(0.001, shown);
  });
  return (
    <group ref={ref} position={[0.4, 0, -0.35]}>
      {[0.03, 0.65].map((y) => (
        <mesh key={y} geometry={geometry} position={[0, y, 0]} receiveShadow castShadow>
          <meshStandardMaterial color={palette.shelf} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Camera glides between the stages; the pointer tilts the scene a little. On wide screens
 * the picture is shifted right (the text sits on the left) and pulled back to fit.
 */
function Rig({ progress, reduced, children }) {
  const group = useRef(null);
  const look = useRef(new Vector3(0, 1, 0));
  const { camera, size } = useThree();
  const wide = size.width >= 1024;

  useEffect(() => {
    const shift = wide ? 0.23 : 0;
    camera.setViewOffset(size.width, size.height, -shift * size.width, 0, size.width, size.height);
    camera.updateProjectionMatrix();
  }, [camera, size, wide]);

  // How much further back than the stage presets the camera sits, from the visible aspect.
  const visibleAspect = (wide ? size.width * 0.58 : size.width) / size.height;
  const distance = 1.22 * Math.max(1, 1.05 / visibleAspect);

  useFrame((state, delta) => {
    const { index: s, t } = stageAt(progress.current, reduced);
    lerp3(tmpC, CAMERA[s].look, CAMERA[s + 1].look, t);
    lerp3(tmpA, CAMERA[s].pos, CAMERA[s + 1].pos, t);
    tmpA.sub(tmpC).multiplyScalar(distance).add(tmpC);
    const ease = reduced ? 1 : 1 - Math.exp(-delta * 6);
    camera.position.lerp(tmpA, ease);
    look.current.lerp(tmpC, ease);
    camera.lookAt(look.current);
    if (!reduced) {
      group.current.rotation.y = MathUtils.damp(
        group.current.rotation.y,
        state.pointer.x * 0.16,
        3,
        delta,
      );
      group.current.rotation.x = MathUtils.damp(
        group.current.rotation.x,
        -state.pointer.y * 0.04,
        3,
        delta,
      );
    }
  });
  return <group ref={group}>{children}</group>;
}

/** Keeps the HTML tooltip over the hovered box, without re-rendering React each frame. */
function TooltipTracker({ boxes, hovered, placeTooltip }) {
  const { camera, size } = useThree();
  useFrame(() => {
    const box = boxes.current[hovered.current];
    if (!box) return;
    tmpA.setFromMatrixPosition(box.matrixWorld);
    tmpA.y += SIZE * box.scale.y * 0.9;
    tmpA.project(camera);
    const x = (tmpA.x * 0.5 + 0.5) * size.width;
    const y = (-tmpA.y * 0.5 + 0.5) * size.height;
    placeTooltip(x, y);
  });
  return null;
}

export function Scene({ palette, progress, reduced, hovered, onHover, placeTooltip }) {
  const geometries = useGeometries();
  const boxes = useRef([]);
  const register = useMemo(
    () => (index, group) => {
      boxes.current[index] = group;
    },
    [],
  );

  return (
    <>
      <hemisphereLight args={[palette.sky, palette.ground, 1.15]} />
      <directionalLight
        position={[2.5, 8, 4]}
        intensity={2.3}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-radius={6}
        shadow-bias={-0.0005}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
      />
      <directionalLight position={[-5, 3, -3]} intensity={0.9} color={palette.rim} />
      <Rig progress={progress} reduced={reduced}>
        <group
          onPointerMove={(e) => {
            const hit = e.intersections.find((i) => i.object.userData.box !== undefined);
            onHover(hit ? hit.object.userData.box : null);
          }}
          onPointerOut={() => onHover(null)}
        >
          <Till palette={palette} progress={progress} reduced={reduced} geometries={geometries} />
          <Shelf
            palette={palette}
            progress={progress}
            reduced={reduced}
            geometry={geometries.shelf}
          />
          {PRODUCTS.map((product, i) => (
            <Box
              key={product.code}
              index={i}
              product={product}
              palette={palette}
              progress={progress}
              reduced={reduced}
              hovered={hovered}
              geometry={geometries.box}
              register={register}
            />
          ))}
        </group>
        <ScanBeam palette={palette} progress={progress} reduced={reduced} />
        <ProfitLine palette={palette} progress={progress} reduced={reduced} />
        {/* One plane that only shows shadows: cheaper than a contact-shadow pass. */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[16, 16]} />
          <shadowMaterial opacity={palette.shadow} />
        </mesh>
      </Rig>
      <TooltipTracker boxes={boxes} hovered={hovered} placeTooltip={placeTooltip} />
    </>
  );
}
