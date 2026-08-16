import React, { useState, useEffect, useRef } from 'react';
import { ChevronUp, ArrowUp, Zap, Radio, Globe, Shield, ChevronsUp } from 'lucide-react';
import { useAppState } from '../App';

export default function ShutterLandingPage({ isOpen, onClose, onLaunchWithCollision }) {
  const { dashboardData, conjunctions, isConnected } = useAppState();
  const [isLifting, setIsLifting] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const startYRef = useRef(0);
  const currentDragRef = useRef(0);

  const data = dashboardData || {};

  const triggerSlideUp = (actionType = 'normal') => {
    if (isLifting) return;
    setIsLifting(true);
    setTimeout(() => {
      if (actionType === 'collision') {
        onLaunchWithCollision();
      } else {
        onClose();
      }
      setIsLifting(false);
      setDragOffset(0);
    }, 600);
  };

  // ─── Mouse Drag Listeners ─────────────────────────────────
  const handleMouseDown = (e) => {
    // Avoid interfering if clicked directly on actionable buttons
    if (e.target.closest('button')) return;
    setIsDragging(true);
    startYRef.current = e.clientY;
    currentDragRef.current = 0;
  };

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!isDragging) return;
      const delta = startYRef.current - e.clientY;
      if (delta > 0) {
        currentDragRef.current = delta;
        setDragOffset(delta);
      }
    };

    const handleMouseUp = () => {
      if (!isDragging) return;
      setIsDragging(false);
      if (currentDragRef.current > 50) {
        triggerSlideUp('normal');
      } else {
        setDragOffset(0);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  // ─── Touch Drag Listeners ─────────────────────────────────
  const handleTouchStart = (e) => {
    setIsDragging(true);
    startYRef.current = e.touches[0].clientY;
    currentDragRef.current = 0;
  };

  const handleTouchMove = (e) => {
    if (!isDragging) return;
    const delta = startYRef.current - e.touches[0].clientY;
    if (delta > 0) {
      currentDragRef.current = delta;
      setDragOffset(delta);
    }
  };

  const handleTouchEnd = () => {
    if (!isDragging) return;
    setIsDragging(false);
    if (currentDragRef.current > 40) {
      triggerSlideUp('normal');
    } else {
      setDragOffset(0);
    }
  };

  // ─── Wheel Scroll Listener ────────────────────────────────
  const handleWheel = (e) => {
    if (Math.abs(e.deltaY) > 8) {
      triggerSlideUp('normal');
    }
  };

  // ─── Keyboard Shortcut ────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isOpen) return;
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp') {
        triggerSlideUp('normal');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen && !isLifting) return null;

  // Dynamic transform style during real-time dragging or animated lift
  const transformStyle = isLifting
    ? { transform: 'translateY(-100%)', transition: 'transform 0.6s cubic-bezier(0.16, 1, 0.3, 1)' }
    : dragOffset > 0
    ? { transform: `translateY(${-dragOffset}px)`, transition: isDragging ? 'none' : 'transform 0.3s ease' }
    : { transform: 'translateY(0)', transition: 'transform 0.3s ease' };

  return (
    <div
      className={`shutter-landing-overlay minimal ${isLifting ? 'shutter-sliding-up' : ''}`}
      style={transformStyle}
      onMouseDown={handleMouseDown}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onWheel={handleWheel}
    >
      {/* ─── 4K Cinematic Earth & Satellite Background ───── */}
      <div 
        className="shutter-4k-bg"
        style={{ backgroundImage: `url('/collisia_hero_earth.jpg')` }}
      />
      <div className="shutter-4k-vignette" />

      {/* ─── Top Angular Tactical Telemetry Strip ─────────── */}
      <div className="shutter-tech-top">
        <div className="tech-badge-box">
          <span className="pulse-dot green" />
          <span className="mono">DEFENSE LEVEL 4</span>
          <span className="tech-sep">|</span>
          <span className="mono">{isConnected ? 'SGP4 ACTIVE' : 'INITIALIZING'}</span>
          <span className="tech-sep">|</span>
          <span className="mono text-blue">806 ORBITAL OBJECTS</span>
        </div>
      </div>

      {/* ─── Center Minimalist Aerospace Branding ──────────── */}
      <div className="shutter-tech-center">
        {/* Subtitle tag */}
        <div className="tech-subtitle-tag">
          <span>// AUTONOMOUS ORBITAL DEFENSE MATRIX</span>
        </div>

        {/* Chiseled Bold Logo */}
        <h1 className="shutter-tech-title">
          COLLISIA
        </h1>

        <p className="shutter-tech-tagline">
          REAL-TIME SATELLITE TRACKING & HYPERVELOCITY COLLISION AVOIDANCE
        </p>

        {/* Angular Chiseled Telemetry Box */}
        <div className="tech-telemetry-panel">
          <div className="telemetry-cell">
            <span className="telemetry-num">{data.total_objects || '806'}</span>
            <span className="telemetry-tag">TRACKED OBJECTS</span>
          </div>
          <div className="telemetry-cell-divider" />
          <div className="telemetry-cell">
            <span className="telemetry-num text-green">{data.satellites_tracked || '101'}</span>
            <span className="telemetry-tag">ACTIVE SATELLITES</span>
          </div>
          <div className="telemetry-cell-divider" />
          <div className="telemetry-cell">
            <span className="telemetry-num text-red">{data.debris_tracked || '705'}</span>
            <span className="telemetry-tag">LETHAL DEBRIS</span>
          </div>
          <div className="telemetry-cell-divider" />
          <div className="telemetry-cell">
            <span className="telemetry-num text-amber">{conjunctions?.length || '15'}</span>
            <span className="telemetry-tag">CONJUNCTIONS</span>
          </div>
        </div>

        {/* Angular Action Buttons */}
        <div className="shutter-tech-actions">
          <button
            type="button"
            className="tech-launch-btn primary"
            onClick={(e) => {
              e.stopPropagation();
              triggerSlideUp('normal');
            }}
          >
            <ArrowUp size={16} />
            <span>LAUNCH MISSION CONSOLE</span>
          </button>

          <button
            type="button"
            className="tech-launch-btn danger"
            onClick={(e) => {
              e.stopPropagation();
              triggerSlideUp('collision');
            }}
            title="Simulate 3D Kessler Collision"
          >
            <Zap size={15} />
            <span>SIMULATE IMPACT</span>
          </button>
        </div>
      </div>

      {/* ─── Bottom Slide-Up Physical Drag Handle ─────────── */}
      <div 
        className="shutter-tech-bottom drag-handle"
        onClick={(e) => {
          e.stopPropagation();
          triggerSlideUp('normal');
        }}
      >
        <div className="drag-handle-bar" />
        <ChevronsUp size={24} className="bounce-arrow text-blue" />
        <span className="mono drag-prompt">DRAG OR CLICK UP TO OPEN SHUTTER</span>
      </div>
    </div>
  );
}
