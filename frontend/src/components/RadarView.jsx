import React, { useMemo, useState, useRef } from 'react';
import { useAppState } from '../App';

export default function RadarView() {
  const { sceneData, conjunctions, selectObject } = useAppState();
  const objects = sceneData?.objects || [];
  
  const [tooltip, setTooltip] = useState(null);
  const containerRef = useRef(null);

  // Radar parameters
  const cx = 400;
  const cy = 400;
  const maxRadius = 350;
  const rings = [
    { r: 70, label: '200km' },
    { r: 140, label: '500km' },
    { r: 210, label: '1000km' },
    { r: 280, label: '5000km' },
    { r: 350, label: '10000km' },
  ];

  // Map objects to radar positions (polar projection by altitude and longitude)
  const radarObjects = useMemo(() => {
    return objects.map(obj => {
      const alt = obj.altitude_km || obj.geo?.[2] || 400;
      const lon = obj.geo?.[1] || 0;
      const lat = obj.geo?.[0] || 0;

      // Map altitude to radius (log scale for better distribution)
      const altNorm = Math.min(Math.log10(Math.max(alt, 100)) / Math.log10(40000), 1);
      const r = altNorm * maxRadius;

      // Use longitude as angle
      const angle = ((lon + 180) / 360) * Math.PI * 2 - Math.PI / 2;

      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);

      return {
        ...obj,
        rx: x,
        ry: y,
        radarRadius: r,
      };
    });
  }, [objects]);

  // Conjunction lines
  const conjLines = useMemo(() => {
    const objMap = {};
    radarObjects.forEach(o => { objMap[o.id] = o; });

    return (conjunctions || [])
      .filter(c => c.risk_tier === 'red' || c.risk_tier === 'amber')
      .slice(0, 15)
      .map(c => {
        const o1 = objMap[c.object1_id];
        const o2 = objMap[c.object2_id];
        if (!o1 || !o2) return null;
        return { ...c, x1: o1.rx, y1: o1.ry, x2: o2.rx, y2: o2.ry };
      })
      .filter(Boolean);
  }, [radarObjects, conjunctions]);

  return (
    <div className="radar-container" ref={containerRef} style={{ position: 'relative' }}>
      <svg
        className="radar-svg"
        viewBox="0 0 800 800"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Radar sweep gradient */}
          <radialGradient id="radarBg" cx="50%" cy="50%">
            <stop offset="0%" stopColor="rgba(0,187,255,0.03)" />
            <stop offset="100%" stopColor="rgba(3,3,8,1)" />
          </radialGradient>

          {/* Glow filter */}
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id="strongGlow">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Background */}
        <circle cx={cx} cy={cy} r={maxRadius + 20} fill="url(#radarBg)" />

        {/* Concentric rings */}
        {rings.map(ring => (
          <g key={ring.label}>
            <circle
              cx={cx} cy={cy} r={ring.r}
              fill="none"
              stroke="rgba(0,187,255,0.08)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <text
              x={cx + ring.r + 4}
              y={cy - 4}
              fill="rgba(159,168,199,0.4)"
              fontSize="9"
              fontFamily="var(--font-mono)"
            >
              {ring.label}
            </text>
          </g>
        ))}

        {/* Cross hairs */}
        <line x1={cx - maxRadius} y1={cy} x2={cx + maxRadius} y2={cy}
          stroke="rgba(0,187,255,0.06)" strokeWidth="0.5" />
        <line x1={cx} y1={cy - maxRadius} x2={cx} y2={cy + maxRadius}
          stroke="rgba(0,187,255,0.06)" strokeWidth="0.5" />

        {/* Diagonal lines */}
        {[45, 135].map(angle => {
          const rad = (angle * Math.PI) / 180;
          return (
            <line key={angle}
              x1={cx - maxRadius * Math.cos(rad)}
              y1={cy - maxRadius * Math.sin(rad)}
              x2={cx + maxRadius * Math.cos(rad)}
              y2={cy + maxRadius * Math.sin(rad)}
              stroke="rgba(0,187,255,0.04)" strokeWidth="0.5"
            />
          );
        })}

        {/* Center point (Earth) */}
        <circle cx={cx} cy={cy} r={8} fill="rgba(0,187,255,0.15)" stroke="rgba(0,187,255,0.3)" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={3} fill="var(--blue)" filter="url(#glow)" />

        {/* Conjunction lines */}
        {conjLines.map(cl => (
          <line key={cl.id}
            x1={cl.x1} y1={cl.y1} x2={cl.x2} y2={cl.y2}
            stroke={cl.risk_tier === 'red' ? 'rgba(255,51,102,0.5)' : 'rgba(255,170,0,0.4)'}
            strokeWidth={cl.risk_tier === 'red' ? 1.5 : 1}
            strokeDasharray={cl.risk_tier === 'red' ? 'none' : '3 3'}
            filter="url(#glow)"
          />
        ))}

        {/* Object blips */}
        {radarObjects.map(obj => {
          const isConj = obj.in_conjunction;
          const isSat = obj.type === 'satellite';
          const color = isConj ? '#ff3366' : isSat ? '#00ff88' : '#ff5555';
          const size = isConj ? 4 : isSat ? 2.5 : 2;

          return (
            <g key={obj.id}
              onClick={() => selectObject(obj.id)}
              onMouseEnter={(e) => {
                if (!containerRef.current) return;
                const rect = containerRef.current.getBoundingClientRect();
                setTooltip({
                  x: e.clientX - rect.left,
                  y: e.clientY - rect.top,
                  name: obj.name,
                  id: obj.id,
                  altitude: obj.altitude_km,
                  type: obj.type,
                });
              }}
              onMouseLeave={() => setTooltip(null)}
              style={{ cursor: 'pointer' }}
            >
              <circle
                cx={obj.rx}
                cy={obj.ry}
                r={size}
                fill={color}
                filter={isConj ? 'url(#strongGlow)' : 'url(#glow)'}
                opacity={isConj ? 1 : 0.7}
              >
                {isConj && (
                  <animate
                    attributeName="r"
                    values={`${size};${size * 2};${size}`}
                    dur="1.5s"
                    repeatCount="indefinite"
                  />
                )}
              </circle>
              {/* Label on hover handled by tooltip */}
            </g>
          );
        })}

        {/* Legend */}
        <g transform="translate(30, 720)">
          <text fill="var(--text-dim)" fontSize="10" fontWeight="600" letterSpacing="1">
            RADAR VIEW
          </text>
          <g transform="translate(0, 18)">
            <circle cx={5} cy={0} r={3} fill="#00ff88" />
            <text x={14} y={3} fill="var(--text-dim)" fontSize="9">Satellite</text>
          </g>
          <g transform="translate(80, 18)">
            <circle cx={5} cy={0} r={3} fill="#ff5555" />
            <text x={14} y={3} fill="var(--text-dim)" fontSize="9">Debris</text>
          </g>
          <g transform="translate(140, 18)">
            <circle cx={5} cy={0} r={4} fill="#ff3366" />
            <text x={14} y={3} fill="var(--text-dim)" fontSize="9">Conjunction</text>
          </g>
        </g>

        {/* Sweep animation */}
        <g>
          <line
            x1={cx} y1={cy}
            x2={cx + maxRadius} y2={cy}
            stroke="rgba(0,187,255,0.15)"
            strokeWidth="1"
          >
            <animateTransform
              attributeName="transform"
              type="rotate"
              from={`0 ${cx} ${cy}`}
              to={`360 ${cx} ${cy}`}
              dur="8s"
              repeatCount="indefinite"
            />
          </line>
        </g>
      </svg>

      {tooltip && (
        <div style={{
          position: 'absolute',
          left: tooltip.x + 15,
          top: tooltip.y + 15,
          background: 'rgba(3, 3, 8, 0.85)',
          backdropFilter: 'blur(8px)',
          border: '1px solid rgba(0, 187, 255, 0.2)',
          padding: '8px',
          borderRadius: '4px',
          color: '#fff',
          fontSize: '11px',
          pointerEvents: 'none',
          zIndex: 10,
          boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
          minWidth: '120px'
        }}>
          <div style={{ fontWeight: 'bold', color: 'var(--blue)', marginBottom: '4px' }}>{tooltip.name || 'Unknown'}</div>
          <div>NORAD ID: {tooltip.id}</div>
          <div>Alt: {tooltip.altitude ? Math.round(tooltip.altitude) : 'N/A'} km</div>
          <div style={{ textTransform: 'capitalize', color: tooltip.type === 'satellite' ? '#00ff88' : '#ff5555' }}>
            Type: {tooltip.type}
          </div>
        </div>
      )}
    </div>
  );
}
