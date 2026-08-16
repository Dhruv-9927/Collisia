import React from 'react';
import { useAppState } from '../App';
import { Shield, AlertTriangle, Bell, BellOff, RefreshCw } from 'lucide-react';

export default function MobileAlertView() {
  const {
    dashboardData, conjunctions, isConnected,
    soundEnabled, setSoundEnabled, refreshTLE
  } = useAppState();

  const data = dashboardData || {};

  return (
    <div className="mobile-view">
      {/* Mobile Header */}
      <div className="mobile-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div className="logo-icon" style={{
              width: '24px', height: '24px', fontSize: '0.7rem',
              background: 'linear-gradient(135deg, var(--blue), var(--purple))',
              borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              🛰️
            </div>
            <span style={{ fontWeight: 800, fontSize: '1rem', letterSpacing: '1px' }}>COLLISIA</span>
            <span style={{
              fontSize: '0.55rem', padding: '1px 6px', borderRadius: '9999px',
              background: isConnected ? 'rgba(0,255,136,0.1)' : 'rgba(255,51,102,0.1)',
              color: isConnected ? 'var(--green)' : 'var(--red)',
              border: `1px solid ${isConnected ? 'rgba(0,255,136,0.2)' : 'rgba(255,51,102,0.2)'}`,
            }}>
              {isConnected ? '● LIVE' : '● OFFLINE'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="btn btn-sm" onClick={() => setSoundEnabled(!soundEnabled)}>
              {soundEnabled ? <Bell size={14} /> : <BellOff size={14} />}
            </button>
            <button className="btn btn-sm btn-primary" onClick={refreshTLE}>
              <RefreshCw size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="mobile-stats">
        <div className="mobile-stat">
          <div className="stat-label">Tracked</div>
          <div className="stat-value">{data.total_objects || '—'}</div>
        </div>
        <div className="mobile-stat">
          <div className="stat-label">Alerts</div>
          <div className={`stat-value ${data.red_alerts > 0 ? 'text-red' : 'text-amber'}`}>
            {data.active_conjunctions || '0'}
          </div>
        </div>
        <div className="mobile-stat">
          <div className="stat-label">Max Risk</div>
          <div className={`stat-value ${data.highest_risk_tier === 'red' ? 'text-red' : data.highest_risk_tier === 'amber' ? 'text-amber' : 'text-green'}`}>
            {data.highest_risk_tier?.toUpperCase() || 'GREEN'}
          </div>
        </div>
      </div>

      {/* Alert Cards */}
      <div className="mobile-alerts">
        {(!conjunctions || conjunctions.length === 0) ? (
          <div style={{ textAlign: 'center', padding: '48px 16px' }}>
            <Shield size={40} className="text-green" style={{ marginBottom: '12px' }} />
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--green)', marginBottom: '4px' }}>
              All Clear
            </div>
            <div className="text-dim" style={{ fontSize: '0.8rem' }}>
              No high-risk conjunctions detected
            </div>
          </div>
        ) : (
          conjunctions.map(conj => (
            <div key={conj.id} className={`mobile-alert-card ${conj.risk_tier === 'red' ? 'risk-red' : ''}`} style={{
              borderLeft: `3px solid var(--${conj.risk_tier === 'red' ? 'red' : conj.risk_tier === 'amber' ? 'amber' : 'green'})`,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                <div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{conj.object1_name}</div>
                  <div className="text-dim" style={{ fontSize: '0.72rem' }}>vs {conj.object2_name}</div>
                </div>
                <span className={`risk-badge ${conj.risk_tier}`}>
                  <span className={`risk-dot ${conj.risk_tier}`} />
                  {conj.risk_tier.toUpperCase()}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                <div>
                  <div className="conjunction-meta-label">Miss Dist.</div>
                  <div className="conjunction-meta-value">{conj.miss_distance_km?.toFixed(3)} km</div>
                </div>
                <div>
                  <div className="conjunction-meta-label">Probability</div>
                  <div className="conjunction-meta-value" style={{
                    color: `var(--${conj.risk_tier === 'red' ? 'red' : conj.risk_tier === 'amber' ? 'amber' : 'green'})`
                  }}>
                    {conj.collision_probability?.toExponential(1)}
                  </div>
                </div>
                <div>
                  <div className="conjunction-meta-label">TCA</div>
                  <div className="conjunction-meta-value">{conj.hours_from_now?.toFixed(1)}h</div>
                </div>
              </div>

              {conj.maneuver && (
                <div style={{
                  marginTop: '8px', padding: '8px', borderRadius: '6px',
                  background: 'rgba(0,187,255,0.05)', border: '1px solid rgba(0,187,255,0.15)',
                }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--blue)', marginBottom: '4px' }}>
                    ⚡ {conj.maneuver.burn_direction} burn: {conj.maneuver.delta_v_ms?.toFixed(3)} m/s
                  </div>
                  <div className="text-dim" style={{ fontSize: '0.65rem' }}>
                    Cost: {conj.maneuver.fuel_cost_kg?.toFixed(3)} kg • {conj.maneuver.satellite_life_days_consumed?.toFixed(1)} days life
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
