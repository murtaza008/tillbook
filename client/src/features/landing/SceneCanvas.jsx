import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/theme';
import { Scene } from './Scene';
import { PRODUCTS } from './scene-data';

const cssVar = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888888';

/** Scene colours per theme: soft, matte boxes; the app's accent for the till's key. */
function readPalette(theme) {
  const dark = theme === 'dark';
  return {
    accent: cssVar('--c-accent'),
    line: cssVar('--c-chart-line'),
    boxes: dark
      ? {
          accent: '#2a8f6d',
          info: '#4d6db3',
          rose: '#a9577a',
          amber: '#c08a35',
          neutral: '#4f5b57',
        }
      : {
          accent: '#5db596',
          info: '#8ea6dd',
          rose: '#dc9ab1',
          amber: '#e3b45e',
          neutral: '#c9d0cc',
        },
    alert: dark ? '#f0a33c' : '#e08a12',
    laser: dark ? '#ff5b63' : '#e0313b',
    till: dark ? '#2b3633' : '#e4e9e6',
    tillTop: dark ? '#222b28' : '#d4dbd7',
    tillDark: dark ? '#070a09' : '#1a211f',
    key: dark ? '#3a4743' : '#f7f8f7',
    shelf: dark ? '#34403c' : '#cdd5d1',
    screen: dark ? '#5fe0b0' : '#6ff0bf',
    sky: dark ? '#b9d4c9' : '#ffffff',
    ground: dark ? '#0c100f' : '#c9d4ce',
    rim: dark ? '#4fd6a8' : '#cfeee0',
    shadow: dark ? 0.5 : 0.14,
  };
}

/**
 * The WebGL canvas, in its own chunk (three.js is large): the landing page shows its text
 * first and loads this afterwards. `active` stops rendering while it's off screen.
 */
export default function SceneCanvas({ progress, reduced, active, eventSource }) {
  const { theme } = useTheme();
  const palette = useMemo(() => readPalette(theme), [theme]);
  const hovered = useRef(null);
  const tooltip = useRef(null);
  const [shown, setShown] = useState(null);
  const product = shown === null ? null : PRODUCTS[shown];

  // Called every frame while a box is hovered: moves the tooltip without re-rendering.
  const placeTooltip = (x, y) => {
    if (tooltip.current) {
      tooltip.current.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  };

  const onHover = (index) => {
    if (hovered.current === index) return;
    hovered.current = index;
    setShown(index);
    document.body.style.cursor = index === null ? '' : 'pointer';
  };

  // Scrolling moves the boxes away from the pointer: drop the tooltip.
  useEffect(() => {
    const hide = () => onHover(null);
    window.addEventListener('scroll', hide, { passive: true });
    return () => window.removeEventListener('scroll', hide);
  });

  return (
    <>
      <Canvas
        shadows
        // Retina at 2x costs four times the pixels for little visible gain.
        dpr={[1, 1.5]}
        frameloop={active ? 'always' : 'never'}
        camera={{ position: [0, 2.3, 6.4], fov: 36, near: 0.1, far: 50 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        eventSource={eventSource}
        eventPrefix="client"
        style={{ pointerEvents: 'none' }}
        aria-hidden="true"
      >
        <Scene
          palette={palette}
          progress={progress}
          reduced={reduced}
          hovered={hovered}
          onHover={onHover}
          placeTooltip={placeTooltip}
        />
      </Canvas>
      <div
        ref={tooltip}
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-0 left-0 z-10 transition-opacity duration-150',
          product ? 'opacity-100' : 'opacity-0',
        )}
      >
        {product && (
          <div className="mb-2 w-max animate-pop-in rounded-lg border border-border bg-raised px-3 py-2 text-sm shadow-popover">
            <div className="font-medium text-fg">{product.name}</div>
            <div className="mt-0.5 flex gap-3 text-fg-muted tabular-nums">
              <span>{product.price}</span>
              <span className={product.stock <= 2 ? 'text-warning' : undefined}>
                {product.stock <= 2 ? `${product.stock} left` : `${product.stock} in stock`}
              </span>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
