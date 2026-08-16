import React, { useState, useRef, useEffect } from 'react';
import { useAppState } from '../App';
import { AlertTriangle, ChevronRight, Crosshair, Fuel, Info, X } from 'lucide-react';

// ─── Animated Tab Content Wrapper ────────────────────────
function TabContent({ children, tabKey }) {
  const [isVisible, setIsVisible] = useState(false);
  const prevKey = useRef(tabKey);

  useEffect(() => {
    if (prevKey.current !== tabKey) {
      setIsVisible(false);
      const timeout = setTimeout(() => {
        setIsVisible(true);
        prevKey.current = tabKey;
      }, 50);
      return () => clearTimeout(timeout);
    } else {
      setIsVisible(true);
    }
  }, [tabKey]);

  return (
    <div style={{
      opacity: isVisible ? 1 : 0,
      transform: isVisible ? 'translateY(0)' : 'translateY(8px)',
      transition: 'opacity 0.3s ease, transform 0.3s ease',
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
    }}>
      {children}
    </div>
  );
}

// ─── Conjunction List ────────────────────────────────────
function ConjunctionList() {
  const { conjunctions, selectObject, focusConjunction } = useAppState();

  if (!conjunctions || conjunctions.length === 0) {
    return (
      <div className="panel-section" style={{ textAlign: 'center', padding: '32px 16px' }}>
        <div style={{ fontSize: '2rem', marginBottom: '8px' }}>🛰️</div>
        <div className="text-dim" style={{ fontSize: '0.8rem' }}>
          No active conjunctions detected
        </div>
        <div className="text-dim" style={{ fontSize: '0.7rem', marginTop: '4px' }}>
          Screening in progress...
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '8px', overflowY: 'auto', flex: 1 }}>
      {conjunctions.map((conj) => (
        <div
          key={conj.id}
          className={`conjunction-card ${conj.risk_tier}`}
          onClick={() => selectObject(conj.object1_id)}
          style={{
            borderLeft: `3px solid ${conj.risk_tier === 'red' ? 'var(--red)' : conj.risk_tier === 'amber' ? 'var(--amber)' : 'var(--green)'}`,
            transition: 'all 0.25s ease',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.transform = 'translateX(4px)';
            e.currentTarget.style.boxShadow = `0 0 20px ${conj.risk_tier === 'red' ? 'var(--red-glow)' : conj.risk_tier === 'amber' ? 'var(--amber-glow)' : 'var(--green-glow)'}`;
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = 'translateX(0)';
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          <div className="conjunction-header">
            <div className="conjunction-objects">
              {conj.object1_name}
              <div className="conjunction-vs">vs {conj.object2_name}</div>
            </div>
            <span className={`risk-badge ${conj.risk_tier}`}>
              <span className={`risk-dot ${conj.risk_tier}`} />
              {conj.risk_tier.toUpperCase()}
            </span>
          </div>
          <div className="conjunction-meta">
            <div className="conjunction-meta-item">
              <span className="conjunction-meta-label">Miss Distance</span>
              <span className="conjunction-meta-value">{conj.miss_distance_km?.toFixed(3)} km</span>
            </div>
            <div className="conjunction-meta-item">
              <span className="conjunction-meta-label">Probability</span>
              <span className="conjunction-meta-value" style={{
                color: conj.risk_tier === 'red' ? 'var(--red)' : conj.risk_tier === 'amber' ? 'var(--amber)' : 'var(--green)'
              }}>
                {conj.collision_probability?.toExponential(2)}
              </span>
            </div>
            <div className="conjunction-meta-item">
              <span className="conjunction-meta-label">TCA</span>
              <span className="conjunction-meta-value">
                {conj.hours_from_now?.toFixed(1)}h
              </span>
            </div>
            <div className="conjunction-meta-item">
              <span className="conjunction-meta-label">Rel. Velocity</span>
              <span className="conjunction-meta-value">{conj.relative_velocity_km_s?.toFixed(1)} km/s</span>
            </div>
          </div>

          {/* God's eye focus action button */}
          <div style={{ marginTop: '8px', display: 'flex', gap: '8px' }}>
            <button
              className="btn btn-sm"
              style={{
                flex: 1,
                fontSize: '0.72rem',
                padding: '4px 8px',
                background: conj.risk_tier === 'red' ? 'rgba(255, 51, 102, 0.18)' : 'rgba(255, 170, 0, 0.18)',
                borderColor: conj.risk_tier === 'red' ? 'var(--red)' : 'var(--amber)',
                color: conj.risk_tier === 'red' ? 'var(--red)' : 'var(--amber)',
                fontWeight: 700,
                boxShadow: conj.risk_tier === 'red' ? '0 0 10px rgba(255, 51, 102, 0.2)' : '0 0 10px rgba(255, 170, 0, 0.2)',
              }}
              onClick={(e) => {
                e.stopPropagation();
                focusConjunction(conj);
              }}
              title="Zoom into tight two-object encounter shot"
            >
              <Crosshair size={12} style={{ marginRight: '4px' }} />
              God's Eye Close-Up
            </button>
          </div>

          {/* Maneuver recommendation */}
          {conj.maneuver && (
            <ManeuverCard maneuver={conj.maneuver} />
          )}
        </div>
      ))}
    </div>
  );
}

// ─── Maneuver Card ───────────────────────────────────────
function ManeuverCard({ maneuver }) {
  const [showExplanation, setShowExplanation] = useState(false);

  return (
    <div className="maneuver-card">
      <div className="maneuver-title">
        <Crosshair size={14} />
        Recommended Maneuver
      </div>
      <div className="maneuver-stats">
        <div className="conjunction-meta-item">
          <span className="conjunction-meta-label">Direction</span>
          <span className="conjunction-meta-value" style={{ textTransform: 'capitalize' }}>
            {maneuver.burn_direction}
          </span>
        </div>
        <div className="conjunction-meta-item">
          <span className="conjunction-meta-label">Delta-V</span>
          <span className="conjunction-meta-value text-blue">
            {maneuver.delta_v_ms?.toFixed(3)} m/s
          </span>
        </div>
        <div className="conjunction-meta-item">
          <span className="conjunction-meta-label">Burn Time</span>
          <span className="conjunction-meta-value">
            T-{maneuver.burn_time_before_tca_min?.toFixed(0)} min
          </span>
        </div>
        <div className="conjunction-meta-item">
          <span className="conjunction-meta-label">New Miss Dist.</span>
          <span className="conjunction-meta-value text-green">
            {maneuver.new_miss_distance_km?.toFixed(2)} km
          </span>
        </div>
        <div className="conjunction-meta-item">
          <span className="conjunction-meta-label">Fuel Cost</span>
          <span className="conjunction-meta-value">
            {maneuver.fuel_cost_kg?.toFixed(3)} kg
          </span>
        </div>
        <div className="conjunction-meta-item">
          <span className="conjunction-meta-label">Life Cost</span>
          <span className="conjunction-meta-value text-amber">
            {maneuver.satellite_life_days_consumed?.toFixed(1)} days
          </span>
        </div>
      </div>

      <button
        className="btn btn-sm"
        style={{ width: '100%', marginTop: '8px', fontSize: '0.7rem' }}
        onClick={(e) => { e.stopPropagation(); setShowExplanation(!showExplanation); }}
      >
        <Info size={12} />
        {showExplanation ? 'Hide' : 'Explain This Recommendation'}
      </button>

      {showExplanation && (
        <div className="explanation-text fade-in">
          {maneuver.explanation}
        </div>
      )}
    </div>
  );
}

// ─── Object Detail & Searchable Catalog ──────────────────
function ObjectDetail() {
  const { selectedObjectDetail, selectedObject, selectObject, focusConjunction, sceneData } = useAppState();
  const [searchTerm, setSearchTerm] = useState('');

  const objects = sceneData?.objects || [];

  // Filtered list for search
  const filteredObjects = React.useMemo(() => {
    if (!searchTerm) return objects.slice(0, 30);
    const q = searchTerm.toLowerCase();
    return objects.filter(o =>
      (o.name || '').toLowerCase().includes(q) || String(o.id).includes(q)
    ).slice(0, 50);
  }, [objects, searchTerm]);

  // Quick preset targets
  const quickPresets = ['ISS', 'STARLINK', 'COSMOS', 'IRIDIUM', 'TIANGONG'];

  return (
    <div style={{ padding: '12px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Search & Select Bar */}
      <div>
        <div style={{ position: 'relative', marginBottom: '8px' }}>
          <input
            type="text"
            className="input"
            placeholder="Search satellites & debris..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '6px 10px',
              fontSize: '11px',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '6px',
              color: '#fff',
              outline: 'none',
            }}
          />
        </div>

        {/* Quick Presets */}
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          {quickPresets.map((preset) => (
            <button
              key={preset}
              className="btn btn-sm"
              style={{
                fontSize: '9px',
                padding: '2px 6px',
                background: searchTerm === preset ? 'rgba(0, 187, 255, 0.2)' : 'rgba(255, 255, 255, 0.04)',
                borderColor: searchTerm === preset ? 'var(--blue)' : 'var(--border-subtle)',
                color: searchTerm === preset ? 'var(--blue)' : 'var(--text-dim)',
              }}
              onClick={() => setSearchTerm(searchTerm === preset ? '' : preset)}
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {/* If object is selected, show its full telemetry card */}
      {selectedObjectDetail && selectedObjectDetail.object ? (
        <div className="object-detail fade-in">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{
                width: '8px', height: '8px', borderRadius: '50%',
                background: selectedObjectDetail.object.object_type === 'satellite' ? 'var(--green)' : 'var(--red)',
                boxShadow: `0 0 6px ${selectedObjectDetail.object.object_type === 'satellite' ? 'var(--green)' : 'var(--red)'}`,
              }} />
              <span className="object-name" style={{ fontSize: '0.95rem' }}>{selectedObjectDetail.object.name}</span>
            </div>
            <button
              className="btn btn-sm"
              style={{ fontSize: '9px', padding: '2px 6px' }}
              onClick={() => selectObject(null)}
              title="Close Inspection"
            >
              <X size={10} />
            </button>
          </div>
          <div className="object-norad">
            NORAD {selectedObjectDetail.object.norad_id} • {selectedObjectDetail.object.object_type?.toUpperCase()} • {selectedObjectDetail.object.orbit_regime}
          </div>

          <div className="object-props">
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
              <span className="object-prop-value">{selectedObjectDetail.object.eccentricity?.toFixed(6)}</span>
            </div>
            <div className="object-prop">
              <span className="object-prop-label">Period</span>
              <span className="object-prop-value">{selectedObjectDetail.object.period_minutes?.toFixed(1)} min</span>
            </div>
            <div className="object-prop">
              <span className="object-prop-label">Mean Motion</span>
              <span className="object-prop-value">{selectedObjectDetail.object.mean_motion?.toFixed(4)} rev/d</span>
            </div>
            <div className="object-prop">
              <span className="object-prop-label">B* Drag</span>
              <span className="object-prop-value">{selectedObjectDetail.object.bstar?.toExponential(3)}</span>
            </div>
          </div>

          {/* Object's conjunctions */}
          {(selectedObjectDetail.conjunctions || []).length > 0 && (
            <div style={{ marginTop: '14px' }}>
              <div className="panel-section-title">Closest Approaches ({selectedObjectDetail.conjunctions.length})</div>
              {selectedObjectDetail.conjunctions.slice(0, 5).map((conj) => (
                <div key={conj.id} className={`conjunction-card ${conj.risk_tier}`} style={{ marginTop: '8px' }}>
                  <div className="conjunction-header">
                    <div className="conjunction-objects" style={{ fontSize: '0.75rem' }}>
                      vs {conj.object1_id === selectedObject ? conj.object2_name : conj.object1_name}
                    </div>
                    <span className={`risk-badge ${conj.risk_tier}`}>
                      {conj.risk_tier.toUpperCase()}
                    </span>
                  </div>
                  <div className="conjunction-meta" style={{ marginTop: '6px' }}>
                    <div className="conjunction-meta-item">
                      <span className="conjunction-meta-label">Miss Dist.</span>
                      <span className="conjunction-meta-value">{conj.miss_distance_km?.toFixed(3)} km</span>
                    </div>
                    <div className="conjunction-meta-item">
                      <span className="conjunction-meta-label">In</span>
                      <span className="conjunction-meta-value">{conj.hours_from_now?.toFixed(1)}h</span>
                    </div>
                  </div>
                  <div style={{ marginTop: '6px', display: 'flex' }}>
                    <button
                      className="btn btn-sm"
                      style={{
                        flex: 1,
                        fontSize: '0.7rem',
                        padding: '3px 6px',
                        background: 'rgba(255, 51, 102, 0.15)',
                        borderColor: 'rgba(255, 51, 102, 0.3)',
                        color: 'var(--red)',
                        fontWeight: 700,
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        focusConjunction(conj);
                      }}
                    >
                      <Crosshair size={11} style={{ marginRight: '4px' }} />
                      God's Eye Zoom
                    </button>
                  </div>
                  {conj.maneuver && <ManeuverCard maneuver={conj.maneuver} />}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Catalog list to click and inspect directly */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', overflowY: 'auto' }}>
          <div style={{ fontSize: '10px', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            {searchTerm ? `Matching Objects (${filteredObjects.length})` : 'Tracked Objects Catalog (Click to Inspect)'}
          </div>
          {filteredObjects.map((o) => (
            <div
              key={o.id}
              onClick={() => selectObject(o.id)}
              style={{
                padding: '6px 10px',
                background: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '6px',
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{
                  width: '6px', height: '6px', borderRadius: '50%',
                  background: o.type === 'satellite' ? 'var(--green)' : 'var(--red)',
                }} />
                <span style={{ fontSize: '11px', fontWeight: 600, color: '#fff' }}>{o.name}</span>
              </div>
              <span className="mono" style={{ fontSize: '10px', color: 'var(--text-dim)' }}>
                {Math.round(o.altitude_km || 400)} km
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Fuel Leaderboard ────────────────────────────────────
function FuelLeaderboard() {
  const { dashboardData } = useAppState();
  const [leaderboard, setLeaderboard] = React.useState([]);

  React.useEffect(() => {
    fetch('http://localhost:8000/api/fuel-leaderboard')
      .then(r => r.json())
      .then(data => setLeaderboard(data.leaderboard || []))
      .catch(() => {});
  }, [dashboardData]);

  if (leaderboard.length === 0) {
    return (
      <div className="panel-section" style={{ textAlign: 'center', padding: '32px 16px' }}>
        <Fuel size={24} className="text-dim" style={{ marginBottom: '8px' }} />
        <div className="text-dim" style={{ fontSize: '0.8rem' }}>
          No maneuver data available yet
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '8px', overflowY: 'auto', flex: 1 }}>
      <table className="leaderboard-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Satellite</th>
            <th>Δv Spent</th>
            <th>Fuel %</th>
          </tr>
        </thead>
        <tbody>
          {leaderboard.map((entry, i) => (
            <tr key={entry.norad_id}>
              <td style={{ fontWeight: 600 }}>{i + 1}</td>
              <td style={{ maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {entry.name}
              </td>
              <td className="mono">{entry.total_delta_v_spent_ms?.toFixed(3)} m/s</td>
              <td style={{ width: '80px' }}>
                <div className="fuel-bar">
                  <div
                    className="fuel-bar-fill"
                    style={{
                      width: `${entry.fuel_remaining_percent}%`,
                      background: entry.fuel_remaining_percent > 50 ? 'var(--green)' :
                        entry.fuel_remaining_percent > 20 ? 'var(--amber)' : 'var(--red)',
                    }}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Side Panel ──────────────────────────────────────────
export default function SidePanel() {
  const { sidePanelTab, setSidePanelTab } = useAppState();

  return (
    <div className="side-panel">
      <div className="panel-tabs">
        <button
          className={`panel-tab ${sidePanelTab === 'conjunctions' ? 'active' : ''}`}
          onClick={() => setSidePanelTab('conjunctions')}
        >
          <AlertTriangle size={12} style={{ marginRight: '4px' }} />
          Alerts
        </button>
        <button
          className={`panel-tab ${sidePanelTab === 'object' ? 'active' : ''}`}
          onClick={() => setSidePanelTab('object')}
        >
          <Info size={12} style={{ marginRight: '4px' }} />
          Inspect
        </button>
        <button
          className={`panel-tab ${sidePanelTab === 'fuel' ? 'active' : ''}`}
          onClick={() => setSidePanelTab('fuel')}
        >
          <Fuel size={12} style={{ marginRight: '4px' }} />
          Fuel
        </button>
      </div>

      <TabContent tabKey={sidePanelTab}>
        {sidePanelTab === 'conjunctions' && <ConjunctionList />}
        {sidePanelTab === 'object' && <ObjectDetail />}
        {sidePanelTab === 'fuel' && <FuelLeaderboard />}
      </TabContent>
    </div>
  );
}
