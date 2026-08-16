import React, { useState, useEffect } from 'react';
import { useAppState } from '../App';
import { AlertTriangle, X, Zap } from 'lucide-react';

export default function KesslerOverlay() {
  const { kesslerEvent, setKesslerEvent } = useAppState();
  const [showFlash, setShowFlash] = useState(false);
  const [barsAnimated, setBarsAnimated] = useState(false);

  // Trigger screen flash on mount
  useEffect(() => {
    if (kesslerEvent) {
      setShowFlash(true);
      setBarsAnimated(false);
      const flashTimer = setTimeout(() => setShowFlash(false), 600);
      const barsTimer = setTimeout(() => setBarsAnimated(true), 300);
      return () => {
        clearTimeout(flashTimer);
        clearTimeout(barsTimer);
      };
    }
  }, [kesslerEvent]);

  if (!kesslerEvent) return null;

  return (
    <>
      {/* Screen flash effect */}
      {showFlash && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9999,
          background: 'radial-gradient(circle, rgba(255,51,102,0.4) 0%, rgba(255,51,102,0) 70%)',
          animation: 'kesslerFlash 0.6s ease-out forwards',
          pointerEvents: 'none',
        }} />
      )}

      {/* Red vignette */}
      <div style={{
        position: 'fixed',
        inset: 0,
        zIndex: 998,
        background: 'radial-gradient(ellipse at center, transparent 50%, rgba(255,51,102,0.08) 100%)',
        pointerEvents: 'none',
        animation: 'pulse-red 2s ease-in-out infinite',
      }} />

      {/* Top Floating Disaster Capsule */}
      <div style={{
        position: 'absolute',
        top: '14px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 60,
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '6px 18px',
        background: 'rgba(25, 5, 12, 0.92)',
        backdropFilter: 'blur(20px)',
        border: '1px solid rgba(255, 51, 102, 0.6)',
        borderRadius: '9999px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.8), 0 0 25px rgba(255, 51, 102, 0.4)',
        animation: 'slideDownFade 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--red)', fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: '11px', letterSpacing: '1px' }}>
          <Zap size={14} style={{ filter: 'drop-shadow(0 0 6px var(--red))' }} />
          <span>💥 KESSLER CASCADE SIMULATION</span>
        </div>

        <div style={{ width: '1px', height: '14px', background: 'rgba(255,255,255,0.15)' }} />

        <span style={{ color: '#fff', fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
          {kesslerEvent.parent_object1} × {kesslerEvent.parent_object2}
        </span>

        <button
          className="btn btn-sm"
          style={{
            padding: '2px 8px',
            fontSize: '10px',
            background: 'rgba(255, 51, 102, 0.25)',
            borderColor: 'var(--red)',
            color: '#fff',
            borderRadius: '9999px',
            marginLeft: '4px',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            cursor: 'pointer',
          }}
          onClick={() => setKesslerEvent(null)}
          title="Exit Kessler Simulation"
        >
          <X size={12} />
          <span>EXIT</span>
        </button>
      </div>

      {/* Docked Right Cascade Analytics Card */}
      <div style={{
        position: 'absolute',
        top: '68px',
        right: '16px',
        width: '340px',
        zIndex: 60,
        pointerEvents: 'auto',
        animation: 'slideInRight 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
      }}>
        <div className="floating-glass-card" style={{
          border: '1px solid rgba(255, 51, 102, 0.35)',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.8), 0 0 30px rgba(255, 51, 102, 0.2)',
          padding: '14px',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontWeight: 800, color: 'var(--red)', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '6px', fontFamily: 'var(--font-mono)' }}>
              <AlertTriangle size={14} style={{ filter: 'drop-shadow(0 0 6px var(--red))' }} />
              COLLISION IMPACT TELEMETRY
            </span>
            <span className="risk-badge red" style={{ animation: 'blink 1s ease-in-out infinite', fontSize: '9px', padding: '2px 6px' }}>
              CASCADE
            </span>
          </div>

          <div style={{
            fontSize: '11px',
            color: '#fff',
            marginBottom: '12px',
            padding: '8px 10px',
            background: 'rgba(255, 51, 102, 0.08)',
            borderRadius: '6px',
            borderLeft: '3px solid var(--red)',
            fontFamily: 'var(--font-mono)',
          }}>
            <div>{kesslerEvent.parent_object1}</div>
            <div style={{ color: 'var(--text-dim)', fontSize: '9px', margin: '2px 0' }}>IMPACT WITH</div>
            <div>{kesslerEvent.parent_object2}</div>
          </div>

          <div className="conjunction-meta" style={{ marginBottom: '12px' }}>
            <div className="conjunction-meta-item">
              <span className="conjunction-meta-label">Fragments Created</span>
              <span className="conjunction-meta-value text-red" style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                {kesslerEvent.fragment_count}
              </span>
            </div>
            <div className="conjunction-meta-item">
              <span className="conjunction-meta-label">Secondary Conjunctions</span>
              <span className="conjunction-meta-value text-amber" style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                {kesslerEvent.cascade_conjunctions?.length || 0}
              </span>
            </div>
          </div>

          {/* Cascade Timeline */}
          {kesslerEvent.cascade_risk_timeline && kesslerEvent.cascade_risk_timeline.length > 0 && (
            <div>
              <div style={{ fontSize: '10px', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '8px', textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>
                24h Cascade Risk Timeline
              </div>
              <div style={{
                display: 'flex', alignItems: 'flex-end', gap: '2px',
                height: '60px',
                padding: '4px',
                background: 'rgba(0,0,0,0.3)',
                borderRadius: '6px',
                border: '1px solid rgba(255,255,255,0.05)',
              }}>
                {kesslerEvent.cascade_risk_timeline.slice(0, 24).map((bucket, i) => {
                  const maxConj = Math.max(...kesslerEvent.cascade_risk_timeline.map(b => b.new_conjunctions || 1));
                  const heightPct = Math.max(8, (bucket.new_conjunctions / maxConj) * 100);
                  const color = bucket.max_probability >= 1e-4 ? 'var(--red)' :
                    bucket.max_probability >= 1e-6 ? 'var(--amber)' : 'var(--green)';

                  return (
                    <div
                      key={i}
                      style={{
                        flex: 1,
                        height: barsAnimated ? `${heightPct}%` : '0%',
                        background: `linear-gradient(180deg, ${color}, ${color}88)`,
                        borderRadius: '2px 2px 0 0',
                        minWidth: '3px',
                        transition: `height 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) ${i * 20}ms`,
                        boxShadow: bucket.max_probability >= 1e-4 ? `0 0 6px ${color}` : 'none',
                        position: 'relative',
                      }}
                      title={`T+${bucket.hours_after_collision}h: ${bucket.new_conjunctions} secondary conjunctions`}
                    />
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                <span className="text-dim" style={{ fontSize: '9px', fontFamily: 'var(--font-mono)' }}>T+0h</span>
                <span className="text-dim" style={{ fontSize: '9px', fontFamily: 'var(--font-mono)' }}>
                  T+{kesslerEvent.cascade_risk_timeline[kesslerEvent.cascade_risk_timeline.length - 1]?.hours_after_collision}h
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Inject keyframes */}
      <style>{`
        @keyframes kesslerFlash {
          0% { opacity: 1; }
          100% { opacity: 0; }
        }
        @keyframes kesslerShake {
          0%, 100% { transform: translateX(0); }
          10% { transform: translateX(-4px); }
          20% { transform: translateX(4px); }
          30% { transform: translateX(-3px); }
          40% { transform: translateX(3px); }
          50% { transform: translateX(-2px); }
          60% { transform: translateX(2px); }
          70% { transform: translateX(-1px); }
          80% { transform: translateX(1px); }
        }
      `}</style>
    </>
  );
}
