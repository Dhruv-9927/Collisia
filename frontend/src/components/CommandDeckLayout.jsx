import React, { useState } from 'react';
import { useAppState } from '../App';
import Globe3D from './Globe3D';
import RadarView from './RadarView';
import KesslerOverlay from './KesslerOverlay';
import { 
  AlertTriangle, Crosshair, Fuel, Info, ChevronLeft, ChevronRight, 
  Globe, Radio, Volume2, VolumeX, RefreshCw, Zap, Play, Pause, RotateCcw, 
  Layers, Layout, Search, X
} from 'lucide-react';

// ─── Animated Count-Up Stat ──────────────────────────────
function AnimatedNumber({ value, duration = 800 }) {
  const [display, setDisplay] = useState(0);
  const prevRef = React.useRef(0);
  
  React.useEffect(() => {
    const start = prevRef.current;
    const end = typeof value === 'number' ? value : parseInt(value) || 0;
    if (isNaN(end)) { setDisplay(value); return; }
    
    const startTime = performance.now();
    const animate = (now) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(start + (end - start) * eased));
      if (progress < 1) requestAnimationFrame(animate);
      else prevRef.current = end;
    };
    requestAnimationFrame(animate);
  }, [value, duration]);
  
  return <span>{display}</span>;
}

export default function CommandDeckLayout() {
  const {
    dashboardData,
    sceneData,
    activeView,
    setActiveView,
    conjunctions,
    focusedConjunction,
    focusConjunction,
    focusHighestRisk,
    selectedObject,
    selectedObjectDetail,
    selectObject,
    kesslerEvent,
    simulateCollision,
    refreshTLE,
    soundEnabled,
    setSoundEnabled,
    scrubTime,
    setScrubTime,
    isPlaying,
    setIsPlaying,
    playSpeed,
    setPlaySpeed,
    layoutMode,
    setLayoutMode,
    isConnected,
    setIsShutterOpen,
  } = useAppState();

  // Floating panel states (collapsible)
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('threats'); // 'threats' | 'fuel'
  const [searchQuery, setSearchQuery] = useState('');

  const data = dashboardData || {};
  const objects = sceneData?.objects || [];

  // Filter objects for search
  const filteredObjects = React.useMemo(() => {
    if (!searchQuery) return objects.slice(0, 25);
    const q = searchQuery.toLowerCase();
    return objects.filter(o => 
      (o.name || '').toLowerCase().includes(q) || String(o.id).includes(q)
    ).slice(0, 40);
  }, [objects, searchQuery]);

  const quickPresets = ['ISS', 'STARLINK', 'COSMOS', 'IRIDIUM', 'TIANGONG'];

  return (
    <div className="command-deck-container">
      {/* ─── 100% Full-Bleed Spatial Canvas ───────────────── */}
      <div className="command-deck-canvas">
        {activeView === '3d' ? <Globe3D /> : <RadarView />}
        {kesslerEvent && <KesslerOverlay />}
      </div>

      {/* ─── Top Floating Command Capsule (Hidden during Kessler) ─── */}
      {!kesslerEvent && (
        <div className="command-deck-top-island">
          {/* Brand */}
          <div className="deck-brand">
            <span style={{ fontSize: '1.2rem' }}>🛰️</span>
            <span>COLLISIA</span>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '9px',
              padding: '2px 7px',
              borderRadius: '9999px',
              background: isConnected ? 'rgba(0, 255, 136, 0.12)' : 'rgba(255, 51, 102, 0.12)',
              color: isConnected ? 'var(--green)' : 'var(--red)',
              border: `1px solid ${isConnected ? 'rgba(0, 255, 136, 0.3)' : 'rgba(255, 51, 102, 0.3)'}`,
              fontWeight: 800,
            }}>
              <span className={`risk-dot ${isConnected ? 'green' : 'red'}`} style={{ width: 5, height: 5 }} />
              {isConnected ? 'LIVE' : 'OFFLINE'}
            </span>
          </div>

          <div className="stat-divider" style={{ height: '16px', margin: '0 4px' }} />

          {/* Live Mission Counters */}
          <div className="deck-stat-group">
            <div className="deck-stat-pill">
              <span>TRACKED:</span>
              <strong>{data.total_objects ? <AnimatedNumber value={data.total_objects} /> : '806'}</strong>
            </div>
            <div className="deck-stat-pill">
              <span style={{ color: 'var(--green)' }}>SATS:</span>
              <strong style={{ color: 'var(--green)' }}>{data.satellites_tracked ? <AnimatedNumber value={data.satellites_tracked} /> : '101'}</strong>
            </div>
            <div className="deck-stat-pill">
              <span style={{ color: 'var(--red)' }}>DEBRIS:</span>
              <strong style={{ color: 'var(--red)' }}>{data.debris_tracked ? <AnimatedNumber value={data.debris_tracked} /> : '705'}</strong>
            </div>
            <div className="deck-stat-pill">
              <span style={{ color: 'var(--amber)' }}>CONJUNCTIONS:</span>
              <strong style={{ color: 'var(--amber)' }}>{data.active_conjunctions !== undefined ? <AnimatedNumber value={data.active_conjunctions} /> : '0'}</strong>
            </div>
            <div className="deck-stat-pill">
              <span style={{ color: 'var(--red)' }}>RED ALERTS:</span>
              <strong style={{ color: 'var(--red)' }}>{data.red_alerts !== undefined ? <AnimatedNumber value={data.red_alerts} /> : '0'}</strong>
            </div>
          </div>

          <div className="stat-divider" style={{ height: '16px', margin: '0 4px' }} />

          {/* Layout Reversible Switcher */}
          <button
            className="layout-switcher-btn"
            onClick={() => setLayoutMode('classic')}
            title="Switch back to Classic 3-Panel Layout"
          >
            <Layout size={12} />
            <span>CLASSIC VIEW</span>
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
      )}

      {/* ─── Left Tactical Threat Deck ────────────────────── */}
      <div className={`floating-hud-deck left ${leftOpen ? '' : 'collapsed'}`}>
        <div className="floating-glass-card">
          <div className="floating-card-header">
            <div className="floating-card-title">
              <AlertTriangle size={13} style={{ color: 'var(--amber)' }} />
              <span>TACTICAL THREAT STREAM ({conjunctions?.length || 0})</span>
            </div>
            <div style={{ display: 'flex', gap: '4px' }}>
              <button
                className="btn btn-sm"
                style={{
                  fontSize: '9px',
                  padding: '2px 6px',
                  background: activeTab === 'threats' ? 'rgba(0, 187, 255, 0.2)' : 'transparent',
                  borderColor: activeTab === 'threats' ? 'var(--blue)' : 'transparent',
                  color: activeTab === 'threats' ? 'var(--blue)' : 'var(--text-dim)',
                }}
                onClick={() => setActiveTab('threats')}
              >
                Threats
              </button>
              <button
                className="btn btn-sm"
                style={{
                  fontSize: '9px',
                  padding: '2px 6px',
                  background: activeTab === 'fuel' ? 'rgba(0, 187, 255, 0.2)' : 'transparent',
                  borderColor: activeTab === 'fuel' ? 'var(--blue)' : 'transparent',
                  color: activeTab === 'fuel' ? 'var(--blue)' : 'var(--text-dim)',
                }}
                onClick={() => setActiveTab('fuel')}
              >
                Fuel
              </button>
            </div>
          </div>

          <div className="floating-card-body">
            {activeTab === 'threats' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {(!conjunctions || conjunctions.length === 0) ? (
                  <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-dim)', fontSize: '11px' }}>
                    🛰️ No immediate collisions within critical threshold
                  </div>
                ) : (
                  conjunctions.map((conj) => (
                    <div
                      key={conj.id}
                      className={`conjunction-card ${conj.risk_tier}`}
                      style={{
                        padding: '10px',
                        background: 'rgba(10, 14, 30, 0.75)',
                        borderRadius: '8px',
                        border: `1px solid ${conj.risk_tier === 'red' ? 'rgba(255, 51, 102, 0.4)' : 'rgba(255, 170, 0, 0.4)'}`,
                      }}
                    >
                      <div className="conjunction-header" style={{ marginBottom: '6px' }}>
                        <div style={{ fontSize: '11px', fontWeight: 800, color: '#fff' }}>
                          {conj.object1_name} × {conj.object2_name}
                        </div>
                        <span className={`risk-badge ${conj.risk_tier}`}>
                          {conj.risk_tier.toUpperCase()}
                        </span>
                      </div>

                      <div className="conjunction-meta" style={{ fontSize: '10px' }}>
                        <div className="conjunction-meta-item">
                          <span className="conjunction-meta-label">Miss Dist:</span>
                          <span className="conjunction-meta-value" style={{ color: '#fff', fontWeight: 700 }}>
                            {conj.miss_distance_km < 1 ? `${Math.round(conj.miss_distance_km * 1000)} m` : `${conj.miss_distance_km.toFixed(2)} km`}
                          </span>
                        </div>
                        <div className="conjunction-meta-item">
                          <span className="conjunction-meta-label">TCA:</span>
                          <span className="conjunction-meta-value text-amber">
                            T-{conj.hours_from_now?.toFixed(1)}h
                          </span>
                        </div>
                        <div className="conjunction-meta-item">
                          <span className="conjunction-meta-label">Prob:</span>
                          <span className="conjunction-meta-value">
                            {conj.collision_probability ? conj.collision_probability.toExponential(1) : '<1e-6'}
                          </span>
                        </div>
                      </div>

                      <div style={{ marginTop: '8px', display: 'flex', gap: '6px' }}>
                        <button
                          className="btn btn-sm"
                          style={{
                            flex: 1,
                            fontSize: '10px',
                            padding: '4px',
                            background: 'rgba(255, 51, 102, 0.15)',
                            borderColor: 'rgba(255, 51, 102, 0.4)',
                            color: 'var(--red)',
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '4px',
                          }}
                          onClick={() => focusConjunction(conj)}
                        >
                          <Crosshair size={12} />
                          God's Eye Zoom
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                {/* Fuel Leaderboard Mini */}
                <div style={{ padding: '8px 4px' }}>
                  <div style={{ fontWeight: 700, marginBottom: '8px', color: '#fff' }}>⚡ Fleet Fuel Optimization</div>
                  {objects.filter(o => o.type === 'satellite').slice(0, 8).map((sat, i) => (
                    <div key={sat.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <span>{sat.name}</span>
                      <span className="mono text-green">98.4% Fuel</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Left Toggle Chevron */}
      <button
        className={`deck-toggle-tab left ${leftOpen ? 'open' : ''}`}
        onClick={() => setLeftOpen(!leftOpen)}
        title={leftOpen ? 'Hide Threat Deck' : 'Show Threat Deck'}
      >
        {leftOpen ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
      </button>

      {/* ─── Right Precision Orbital Inspector Deck (Hidden during Kessler) ─ */}
      {!kesslerEvent && (
        <>
          <div className={`floating-hud-deck right ${rightOpen ? '' : 'collapsed'}`}>
            <div className="floating-glass-card">
              <div className="floating-card-header">
                <div className="floating-card-title">
                  <Info size={13} style={{ color: 'var(--blue)' }} />
                  <span>ORBITAL TELEMETRY & INSPECTION</span>
                </div>
                {selectedObject && (
                  <button
                    className="btn btn-sm"
                    style={{ fontSize: '9px', padding: '2px 5px' }}
                    onClick={() => selectObject(null)}
                  >
                    <X size={10} />
                  </button>
                )}
              </div>

              <div className="floating-card-body">
                {/* Search Object Bar */}
                <div style={{ marginBottom: '10px' }}>
                  <input
                    type="text"
                    className="input"
                    placeholder="Search satellite or debris..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '5px 8px',
                      fontSize: '11px',
                      background: 'rgba(255, 255, 255, 0.04)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      color: '#fff',
                      outline: 'none',
                    }}
                  />

                  {/* Quick Presets */}
                  <div style={{ display: 'flex', gap: '3px', marginTop: '5px', flexWrap: 'wrap' }}>
                    {quickPresets.map((preset) => (
                      <button
                        key={preset}
                        className="btn btn-sm"
                        style={{
                          fontSize: '8.5px',
                          padding: '1px 5px',
                          background: searchQuery === preset ? 'rgba(0, 187, 255, 0.25)' : 'rgba(255, 255, 255, 0.03)',
                          borderColor: searchQuery === preset ? 'var(--blue)' : 'var(--border-subtle)',
                          color: searchQuery === preset ? 'var(--blue)' : 'var(--text-dim)',
                        }}
                        onClick={() => setSearchQuery(searchQuery === preset ? '' : preset)}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Selected Object Detail Card */}
                {selectedObjectDetail && selectedObjectDetail.object ? (
                  <div className="object-detail fade-in">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                      <span style={{
                        width: '7px', height: '7px', borderRadius: '50%',
                        background: selectedObjectDetail.object.object_type === 'satellite' ? 'var(--green)' : 'var(--red)',
                      }} />
                      <span className="object-name" style={{ fontSize: '13px', fontWeight: 800 }}>{selectedObjectDetail.object.name}</span>
                    </div>
                    <div className="object-norad" style={{ fontSize: '10px' }}>
                      NORAD {selectedObjectDetail.object.norad_id} • {selectedObjectDetail.object.object_type?.toUpperCase()} • {selectedObjectDetail.object.orbit_regime}
                    </div>

                    <div className="object-props" style={{ marginTop: '8px' }}>
                      <div className="object-prop">
                        <span className="object-prop-label">Altitude</span>
                        <span className="object-prop-value">{selectedObjectDetail.object.altitude_km?.toFixed(1)} km</span>
                      </div>
                      <div className="object-prop">
                        <span className="object-prop-label">Inclination</span>
                        <span className="object-prop-value">{selectedObjectDetail.object.inclination?.toFixed(2)}°</span>
                      </div>
                      <div className="object-prop">
                        <span className="object-prop-label">Eccentricity</span>
                        <span className="object-prop-value">{selectedObjectDetail.object.eccentricity?.toFixed(5)}</span>
                      </div>
                      <div className="object-prop">
                        <span className="object-prop-label">Period</span>
                        <span className="object-prop-value">{selectedObjectDetail.object.period_minutes?.toFixed(1)} min</span>
                      </div>
                      <div className="object-prop">
                        <span className="object-prop-label">Mean Motion</span>
                        <span className="object-prop-value">{selectedObjectDetail.object.mean_motion?.toFixed(3)} rev/d</span>
                      </div>
                      <div className="object-prop">
                        <span className="object-prop-label">B* Drag</span>
                        <span className="object-prop-value">{selectedObjectDetail.object.bstar?.toExponential(2)}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Browsable Object List */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ fontSize: '9.5px', color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '2px' }}>
                      {searchQuery ? `Search Results (${filteredObjects.length})` : 'Quick Object Selection'}
                    </div>
                    {filteredObjects.map((o) => (
                      <div
                        key={o.id}
                        onClick={() => selectObject(o.id)}
                        style={{
                          padding: '5px 8px',
                          background: 'rgba(255, 255, 255, 0.02)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: '5px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'all 0.15s ease',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'rgba(0, 187, 255, 0.08)';
                          e.currentTarget.style.borderColor = 'rgba(0, 187, 255, 0.3)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'rgba(255, 255, 255, 0.02)';
                          e.currentTarget.style.borderColor = 'var(--border-subtle)';
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <span style={{
                            width: '5px', height: '5px', borderRadius: '50%',
                            background: o.type === 'satellite' ? 'var(--green)' : 'var(--red)',
                          }} />
                          <span style={{ fontSize: '10.5px', fontWeight: 600, color: '#fff' }}>{o.name}</span>
                        </div>
                        <span className="mono" style={{ fontSize: '9px', color: 'var(--text-dim)' }}>
                          {Math.round(o.altitude_km || 400)} km
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Toggle Chevron */}
          <button
            className={`deck-toggle-tab right ${rightOpen ? 'open' : ''}`}
            onClick={() => setRightOpen(!rightOpen)}
            title={rightOpen ? 'Hide Telemetry Deck' : 'Show Telemetry Deck'}
          >
            {rightOpen ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>
        </>
      )}

      {/* ─── Floating Quick Action Dock ───────────────────── */}
      <div className="floating-action-dock">
        {/* 3D / Radar Switcher */}
        <div className="view-toggle" style={{ padding: '2px' }}>
          <button
            className={`view-toggle-btn ${activeView === '3d' ? 'active' : ''}`}
            onClick={() => setActiveView('3d')}
            style={{ padding: '3px 8px', fontSize: '10px' }}
          >
            <Globe size={11} style={{ marginRight: '3px' }} />
            3D
          </button>
          <button
            className={`view-toggle-btn ${activeView === 'radar' ? 'active' : ''}`}
            onClick={() => setActiveView('radar')}
            style={{ padding: '3px 8px', fontSize: '10px' }}
          >
            <Radio size={11} style={{ marginRight: '3px' }} />
            Radar
          </button>
        </div>

        {/* God's Eye View Button */}
        <button
          className="btn btn-sm"
          style={{
            background: 'rgba(255, 51, 102, 0.15)',
            borderColor: 'rgba(255, 51, 102, 0.4)',
            color: 'var(--red)',
            fontWeight: 700,
            fontSize: '10px',
            padding: '3px 9px',
            boxShadow: '0 0 12px rgba(255, 51, 102, 0.25)',
          }}
          onClick={focusHighestRisk}
        >
          <Crosshair size={12} />
          God's Eye
        </button>

        {/* Simulate Collision */}
        <button
          className="btn btn-sm btn-danger"
          style={{ fontSize: '10px', padding: '3px 9px' }}
          onClick={simulateCollision}
        >
          <Zap size={12} />
          Simulate Collision
        </button>

        {/* Refresh TLE */}
        <button
          className="btn btn-sm btn-primary"
          style={{ fontSize: '10px', padding: '3px 8px' }}
          onClick={refreshTLE}
        >
          <RefreshCw size={11} />
        </button>

        {/* Sound toggle */}
        <button
          className="btn btn-sm"
          style={{ fontSize: '10px', padding: '3px 8px' }}
          onClick={() => setSoundEnabled(!soundEnabled)}
        >
          {soundEnabled ? <Volume2 size={12} /> : <VolumeX size={12} />}
        </button>
      </div>

      {/* ─── Floating Bottom Chronos Deck ─────────────────── */}
      <div className="floating-chronos-bar">
        {/* Playback Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            className="btn btn-sm"
            style={{ width: '28px', height: '28px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onClick={() => setScrubTime(0)}
            title="Reset to Now"
          >
            <RotateCcw size={12} />
          </button>
          <button
            className={`btn btn-sm ${isPlaying ? 'btn-primary' : ''}`}
            style={{ width: '28px', height: '28px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onClick={() => setIsPlaying(!isPlaying)}
            title={isPlaying ? 'Pause' : 'Play 72h Orbit Simulation'}
          >
            {isPlaying ? <Pause size={12} /> : <Play size={12} />}
          </button>
          <div style={{ display: 'flex', gap: '2px' }}>
            {[1, 5, 10].map(speed => (
              <button
                key={speed}
                className="btn btn-sm"
                style={{
                  padding: '2px 5px',
                  fontSize: '9px',
                  background: playSpeed === speed ? 'rgba(0, 187, 255, 0.25)' : 'transparent',
                  borderColor: playSpeed === speed ? 'var(--blue)' : 'rgba(255,255,255,0.1)',
                  color: playSpeed === speed ? 'var(--blue)' : 'var(--text-dim)',
                }}
                onClick={() => setPlaySpeed(speed)}
              >
                {speed}x
              </button>
            ))}
          </div>
        </div>

        {/* Time Slider */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '10px', position: 'relative' }}>
          <div className="mono" style={{ fontSize: '10px', color: 'var(--blue)', minWidth: '50px', fontWeight: 700 }}>
            {scrubTime === 0 ? 'T+00:00' : `T+${String(Math.floor(scrubTime)).padStart(2, '0')}:${String(Math.floor((scrubTime % 1) * 60)).padStart(2, '0')}`}
          </div>
          <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input
              type="range"
              min="0"
              max="72"
              step="0.1"
              value={scrubTime}
              onChange={(e) => {
                setScrubTime(parseFloat(e.target.value));
                setIsPlaying(false);
              }}
              className="time-slider"
              style={{ width: '100%', height: '5px' }}
            />

            {/* TCA Markers on timeline */}
            {(conjunctions || []).slice(0, 15).map((c) => {
              const pct = Math.min(100, Math.max(0, ((c.hours_from_now || 0) / 72) * 100));
              return (
                <div
                  key={`marker-${c.id}`}
                  style={{
                    position: 'absolute',
                    left: `${pct}%`,
                    top: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    background: c.risk_tier === 'red' ? 'var(--red)' : 'var(--amber)',
                    boxShadow: `0 0 6px ${c.risk_tier === 'red' ? 'var(--red)' : 'var(--amber)'}`,
                    pointerEvents: 'none',
                  }}
                />
              );
            })}
          </div>
          <span className="mono" style={{ fontSize: '10px', color: 'var(--text-dim)' }}>
            +72h
          </span>
        </div>
      </div>
    </div>
  );
}
