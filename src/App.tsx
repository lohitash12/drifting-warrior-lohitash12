import type { CSSProperties } from 'react';

const shellStyle: CSSProperties = {
  minHeight: '100vh',
  width: '100%',
  margin: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: '#14182B',
  color: '#E8E2D4',
  fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  textAlign: 'center',
  padding: '16px',
  boxSizing: 'border-box',
};

const titleStyle: CSSProperties = {
  margin: '0 0 8px 0',
  fontSize: '1.5rem',
  fontWeight: 700,
  color: '#F2CC8F',
  letterSpacing: '0.03em',
};

const subtitleStyle: CSSProperties = {
  margin: 0,
  fontSize: '0.95rem',
  color: '#9AD1C8',
};

export function App() {
  return (
    <main id="dw-app-shell" style={shellStyle}>
      <h1 style={titleStyle}>Drifting Warrior: Race Against Time and Greed</h1>
      <p style={subtitleStyle}>Engine Ready</p>
    </main>
  );
}

export default App;
