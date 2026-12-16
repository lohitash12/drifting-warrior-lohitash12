import type { CSSProperties } from 'react';
import { GameCanvasShell } from './ui';

const appRootStyle: CSSProperties = {
  width: '100vw',
  height: '100vh',
  margin: 0,
  padding: 0,
  overflow: 'hidden',
  backgroundColor: '#14182B',
  color: '#E8E2D4',
};

export function App() {
  return (
    <main id="dw-app-shell" style={appRootStyle}>
      <GameCanvasShell />
    </main>
  );
}

export default App;
