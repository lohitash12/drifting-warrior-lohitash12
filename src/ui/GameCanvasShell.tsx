import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  ENGINE_CONSTANTS,
  PixelCanvasEngine,
  attachQaBridge,
  computeCanvasDisplayMetrics,
  type CanvasDisplayMetrics,
} from '../engine';

export interface GameCanvasShellProps {
  title?: string;
  regionLabel?: string;
}

const viewportStyle: CSSProperties = {
  position: 'relative',
  width: '100vw',
  height: '100vh',
  margin: 0,
  padding: 0,
  overflow: 'hidden',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: '#14182B',
};

const hudBadgeStyle: CSSProperties = {
  position: 'absolute',
  top: '10px',
  left: '12px',
  pointerEvents: 'none',
  padding: '4px 10px',
  borderRadius: '4px',
  backgroundColor: 'rgba(20, 24, 43, 0.78)',
  border: '1px solid #4F5D75',
  color: '#E8E2D4',
  fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  fontSize: '12px',
  lineHeight: 1.35,
  letterSpacing: '0.02em',
};

function measureViewport(): CanvasDisplayMetrics {
  if (typeof window === 'undefined') {
    return computeCanvasDisplayMetrics(
      ENGINE_CONSTANTS.VIRTUAL_WIDTH,
      ENGINE_CONSTANTS.VIRTUAL_HEIGHT
    );
  }
  return computeCanvasDisplayMetrics(window.innerWidth, window.innerHeight);
}

export function GameCanvasShell({
  title = 'Drifting Warrior: Race Against Time and Greed',
  regionLabel = 'The Low Crown · 0A',
}: GameCanvasShellProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [metrics, setMetrics] = useState<CanvasDisplayMetrics>(() =>
    measureViewport()
  );

  useEffect(() => {
    const updateMetrics = () => {
      setMetrics(measureViewport());
    };
    updateMetrics();
    window.addEventListener('resize', updateMetrics);
    return () => {
      window.removeEventListener('resize', updateMetrics);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const engine = new PixelCanvasEngine(canvas);
    const detachQa = attachQaBridge(() => engine.getQaSnapshot());
    engine.start();

    return () => {
      detachQa();
      engine.destroy();
    };
  }, []);

  const canvasStyle: CSSProperties = {
    display: 'block',
    width: `${metrics.width}px`,
    height: `${metrics.height}px`,
    imageRendering: 'pixelated',
    backgroundColor: '#2B3359',
    touchAction: 'none',
  };

  return (
    <div id="dw-canvas-viewport" style={viewportStyle}>
      <canvas
        id="dw-game-canvas"
        data-testid="game-canvas"
        ref={canvasRef}
        width={ENGINE_CONSTANTS.VIRTUAL_WIDTH}
        height={ENGINE_CONSTANTS.VIRTUAL_HEIGHT}
        aria-label={title}
        style={canvasStyle}
        onContextMenu={(event) => event.preventDefault()}
      />
      <div id="dw-shell-hud" style={hudBadgeStyle}>
        <strong style={{ color: '#F2CC8F' }}>{title}</strong>
        <span style={{ marginLeft: '8px', color: '#9AD1C8' }}>{regionLabel}</span>
      </div>
    </div>
  );
}
