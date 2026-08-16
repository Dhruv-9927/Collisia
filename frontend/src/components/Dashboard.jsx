import React, { useState, useEffect, useRef } from 'react';
import { useAppState } from '../App';
import { 
  Satellite, AlertTriangle, Shield, RefreshCw, Zap, 
  Volume2, VolumeX, Radio, Globe, Crosshair, Layout, Layers 
} from 'lucide-react';

function AnimatedNumber({ value, duration = 800 }) {
  const [display, setDisplay] = useState(0);
  const prevRef = useRef(0);
  
  useEffect(() => {
    const start = prevRef.current;
    const end = typeof value === 'number' ? value : parseInt(value) || 0;
    if (isNaN(end)) { setDisplay(value); return; }
    
    const startTime = performance.now();
    const animate = (now) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // easeOutCubic
      setDisplay(Math.round(start + (end - start) * eased));
      if (progress < 1) requestAnimationFrame(animate);
      else prevRef.current = end;
    };
    requestAnimationFrame(animate);
  }, [value, duration]);
  
  return <span>{display}</span>;
}

export default function Dashboard() {
  const {
    dashboardData, isConnected, activeView, setActiveView,
    soundEnabled, setSoundEnabled, refreshTLE, simulateCollision,
    focusHighestRisk, setLayoutMode, setIsShutterOpen
  } = useAppState();

  const data = dashboardData || {};
  const riskColor = data.highest_risk_tier === 'red' ? 'risk-red'
    : data.highest_risk_tier === 'amber' ? 'risk-amber' : 'risk-green';

  const formatProb = (p) => {
    if (!p || p === 0) return '0';
    if (p < 1e-10) return '<1e-10';
    return p.toExponential(1);
  };

  return (
    <div className="dashboard-strip">
      {/* Logo */}
      <div className="logo">
        <div className="logo-icon">🛰️</div>
        <span>COLLISIA</span>
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          marginLeft: '8px',
          fontSize: '0.6rem',
          padding: '2px 8px',
          borderRadius: '9999px',
          background: isConnected ? 'rgba(0,255,136,0.1)' : 'rgba(255,51,102,0.1)',
          color: isConnected ? 'var(--green)' : 'var(--red)',
          border: `1px solid ${isConnected ? 'rgba(0,255,136,0.2)' : 'rgba(255,51,102,0.2)'}`,
        }}>
          <span className={`risk-dot ${isConnected ? 'green' : 'red'}`} />
          {isConnected ? 'LIVE' : 'OFFLINE'}
        </span>
      </div>

      {/* Stats Strip */}
      <div className="stats-strip">
        <div className="stat-item">
          <span className="stat-label">Tracked</span>
          <span className="stat-value">{data.total_objects ? <AnimatedNumber value={data.total_objects} /> : '—'}</span>
        </div>
        <div className="stat-divider" />
        <div className="stat-item">
          <span className="stat-label">Satellites</span>
          <span className="stat-value text-green">{data.satellites_tracked ? <AnimatedNumber value={data.satellites_tracked} /> : '—'}</span>
        </div>
        <div className="stat-divider" />
        <div className="stat-item">
          <span className="stat-label">Debris</span>
          <span className="stat-value text-red">{data.debris_tracked ? <AnimatedNumber value={data.debris_tracked} /> : '—'}</span>
        </div>
        <div className="stat-divider" />
        <div className="stat-item">
          <span className="stat-label">Conjunctions</span>
          <span className="stat-value text-amber">{data.active_conjunctions !== undefined ? <AnimatedNumber value={data.active_conjunctions} /> : '0'}</span>
        </div>
        <div className="stat-divider" />
        <div className="stat-item">
          <span className="stat-label">Red Alerts</span>
          <span className={`stat-value ${riskColor}`}>{data.red_alerts !== undefined ? <AnimatedNumber value={data.red_alerts} /> : '0'}</span>
        </div>
        <div className="stat-divider" />
        <div className="stat-item">
          <span className="stat-label">Max Risk</span>
          <span className={`stat-value ${riskColor}`}>
            {formatProb(data.highest_risk_probability)}
          </span>
        </div>
        <div className="stat-divider" />
        <div className="stat-item">
          <span className="stat-label">Maneuvers</span>
          <span className="stat-value text-blue">{data.pending_maneuvers !== undefined ? <AnimatedNumber value={data.pending_maneuvers} /> : '0'}</span>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {/* View Toggle */}
        <div className="view-toggle">
          <button
            className={`view-toggle-btn ${activeView === '3d' ? 'active' : ''}`}
            onClick={() => setActiveView('3d')}
            title="3D Globe View"
          >
            <Globe size={12} style={{ marginRight: '4px' }} />
            3D
          </button>
          <button
            className={`view-toggle-btn ${activeView === 'radar' ? 'active' : ''}`}
            onClick={() => setActiveView('radar')}
            title="2D Radar View"
          >
            <Radio size={12} style={{ marginRight: '4px' }} />
            Radar
          </button>
        </div>

        {/* Sound toggle */}
        <button
          className="btn btn-sm"
          onClick={() => setSoundEnabled(!soundEnabled)}
          title={soundEnabled ? 'Mute alerts' : 'Enable alerts'}
        >
          {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
        </button>

        {/* God's Eye Focus on Max Risk */}
        <button
          className="btn btn-sm"
          style={{
            background: 'rgba(255, 51, 102, 0.15)',
            borderColor: 'rgba(255, 51, 102, 0.4)',
            color: 'var(--red)',
            fontWeight: 700,
            boxShadow: '0 0 12px rgba(255, 51, 102, 0.25)',
          }}
          onClick={focusHighestRisk}
          title="God's Eye Zoom on Highest-Risk Collision Course"
        >
          <Crosshair size={14} />
          God's Eye View
        </button>

        {/* Refresh TLE */}
        <button className="btn btn-sm btn-primary" onClick={refreshTLE} title="Refresh live TLE data">
          <RefreshCw size={14} />
          Refresh TLE
        </button>

        {/* Simulate Collision */}
        <button className="btn btn-sm btn-danger" onClick={simulateCollision} title="Simulate Kessler cascade">
          <Zap size={14} />
          Simulate Collision
        </button>

        {/* Layout Switcher */}
        <button
          className="layout-switcher-btn"
          onClick={() => setLayoutMode('command-deck')}
          title="Switch to Full-Bleed Command Deck Layout"
        >
          <Layout size={12} />
          <span>COMMAND DECK</span>
        </button>

        {/* Shutter Re-Open */}
        <button
          className="layout-switcher-btn"
          style={{ borderColor: 'rgba(0, 255, 136, 0.35)', color: 'var(--green)', background: 'rgba(0, 255, 136, 0.1)' }}
          onClick={() => setIsShutterOpen(true)}
          title="Open Mission Intel Shutter"
        >
          <Layers size={12} />
          <span>SHUTTER</span>
        </button>
      </div>
    </div>
  );
}
