import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import Dashboard from './components/Dashboard';
import Globe3D from './components/Globe3D';
import SidePanel from './components/SidePanel';
import TimeScrubber from './components/TimeScrubber';
import RadarView from './components/RadarView';
import MobileAlertView from './components/MobileAlertView';
import KesslerOverlay from './components/KesslerOverlay';
import CommandDeckLayout from './components/CommandDeckLayout';
import ShutterLandingPage from './components/ShutterLandingPage';

// ─── Global State Context ──────────────────────────────────
const AppContext = createContext(null);
export const useAppState = () => useContext(AppContext);

const API_BASE = 'http://localhost:8000';
const WS_URL = 'ws://localhost:8000/ws';

function App() {
  // Core state
  const [dashboardData, setDashboardData] = useState(null);
  const [sceneData, setSceneData] = useState(null);
  const [selectedObject, setSelectedObject] = useState(null);
  const [selectedObjectDetail, setSelectedObjectDetail] = useState(null);
  const [conjunctions, setConjunctions] = useState([]);
  const [focusedConjunction, setFocusedConjunction] = useState(null);
  const [kesslerEvent, setKesslerEvent] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);

  // UI state
  const [isShutterOpen, setIsShutterOpen] = useState(true);
  const [activeView, setActiveView] = useState('3d'); // '3d' | 'radar'
  const [scrubTime, setScrubTime] = useState(0); // hours from now (0-72)
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [sidePanelTab, setSidePanelTab] = useState('conjunctions');
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  const [layoutMode, setLayoutModeState] = useState(() => localStorage.getItem('collisia_layout') || 'command-deck');

  const setLayoutMode = (mode) => {
    setLayoutModeState(mode);
    localStorage.setItem('collisia_layout', mode);
  };

  const wsRef = useRef(null);
  const playIntervalRef = useRef(null);
  const audioCtxRef = useRef(null);

  // ─── Responsive Detection ──────────────────────────────
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // ─── Sound Alert ───────────────────────────────────────
  const playAlertSound = useCallback((tier) => {
    if (!soundEnabled) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);

      if (tier === 'red') {
        oscillator.frequency.setValueAtTime(880, ctx.currentTime);
        oscillator.frequency.setValueAtTime(660, ctx.currentTime + 0.15);
        oscillator.frequency.setValueAtTime(880, ctx.currentTime + 0.3);
        gainNode.gain.setValueAtTime(0.15, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 0.5);
      } else {
        oscillator.frequency.setValueAtTime(440, ctx.currentTime);
        gainNode.gain.setValueAtTime(0.08, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 0.3);
      }
    } catch (e) {
      // Audio not available
    }
  }, [soundEnabled]);

  // ─── WebSocket Connection ──────────────────────────────
  useEffect(() => {
    let reconnectTimeout;
    let ws;

    const connect = () => {
      try {
        ws = new WebSocket(WS_URL);
        wsRef.current = ws;

        ws.onopen = () => {
          setIsConnected(true);
          setError(null);
          console.log('🛰️ WebSocket connected');
        };

        ws.onmessage = (event) => {
          try {
            const message = JSON.parse(event.data);
            
            if (message.type === 'dashboard_update') {
              setDashboardData(message.data);
              setConjunctions(message.data.conjunctions || []);
              setIsLoading(false);

              // Check for new red alerts
              const redAlerts = (message.data.conjunctions || []).filter(c => c.risk_tier === 'red');
              if (redAlerts.length > 0) {
                playAlertSound('red');
              }
            } else if (message.type === 'kessler_event') {
              setKesslerEvent(message.data);
              playAlertSound('red');
            } else if (message.type === 'object_detail') {
              setSelectedObjectDetail(message.data);
            }
          } catch (e) {
            console.error('WebSocket message parse error:', e);
          }
        };

        ws.onclose = () => {
          setIsConnected(false);
          console.log('WebSocket disconnected. Reconnecting...');
          reconnectTimeout = setTimeout(connect, 3000);
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch (e) {
        console.error('WebSocket connection error:', e);
        reconnectTimeout = setTimeout(connect, 3000);
      }
    };

    connect();

    return () => {
      clearTimeout(reconnectTimeout);
      if (ws) ws.close();
    };
  }, [playAlertSound]);

  // ─── Initial Data Fetch ────────────────────────────────
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        // Fetch scene data
        const sceneRes = await fetch(`${API_BASE}/api/scene-data`);
        if (sceneRes.ok) {
          const data = await sceneRes.json();
          setSceneData(data);
          setIsLoading(false);
        }

        // Fetch dashboard
        const dashRes = await fetch(`${API_BASE}/api/dashboard`);
        if (dashRes.ok) {
          const data = await dashRes.json();
          if (data.total_objects) {
            setDashboardData(data);
            setConjunctions(data.conjunctions || []);
          }
        }
      } catch (e) {
        console.log('Initial fetch pending - backend may still be loading');
      }
    };

    fetchInitialData();
    const interval = setInterval(fetchInitialData, 15000);
    return () => clearInterval(interval);
  }, []);

  // ─── Time Scrubber Playback ────────────────────────────
  useEffect(() => {
    if (isPlaying) {
      playIntervalRef.current = setInterval(() => {
        setScrubTime(prev => {
          const next = prev + (playSpeed * 0.05);
          if (next >= 72) {
            setIsPlaying(false);
            return 72;
          }
          return next;
        });
      }, 50);
    } else {
      clearInterval(playIntervalRef.current);
    }
    return () => clearInterval(playIntervalRef.current);
  }, [isPlaying, playSpeed]);

  // ─── API Actions ───────────────────────────────────────
  const refreshTLE = async () => {
    try {
      await fetch(`${API_BASE}/api/refresh-tle`, { method: 'POST' });
    } catch (e) {
      console.error('TLE refresh error:', e);
    }
  };

  const simulateCollision = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/simulate-collision`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setKesslerEvent(data);
      }
    } catch (e) {
      console.error('Simulation error:', e);
    }
  };

  const selectObject = async (noradId) => {
    setSelectedObject(noradId);
    setSidePanelTab('object');
    try {
      const res = await fetch(`${API_BASE}/api/objects/${noradId}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedObjectDetail(data);
      }
    } catch (e) {
      console.error('Object fetch error:', e);
    }
  };

  const focusConjunction = (conj) => {
    setFocusedConjunction(conj);
    setActiveView('3d');
    if (conj) {
      setSelectedObject(conj.object1_id);
    }
  };

  const clearFocusedConjunction = () => {
    setFocusedConjunction(null);
  };

  const focusHighestRisk = () => {
    if (conjunctions && conjunctions.length > 0) {
      // Find highest risk conjunction
      const highest = [...conjunctions].sort((a, b) => (b.collision_probability || 0) - (a.collision_probability || 0))[0];
      if (highest) {
        focusConjunction(highest);
      }
    }
  };

  // ─── Context Value ────────────────────────────────────
  const contextValue = {
    dashboardData,
    sceneData,
    selectedObject,
    selectedObjectDetail,
    conjunctions,
    focusedConjunction,
    kesslerEvent,
    isLoading,
    isConnected,
    error,
    activeView,
    scrubTime,
    isPlaying,
    playSpeed,
    soundEnabled,
    sidePanelTab,
    isMobile,
    layoutMode,
    isShutterOpen,
    // Actions
    setIsShutterOpen,
    setLayoutMode,
    setActiveView,
    setScrubTime,
    setIsPlaying,
    setPlaySpeed,
    setSoundEnabled,
    setSidePanelTab,
    selectObject,
    focusConjunction,
    clearFocusedConjunction,
    focusHighestRisk,
    refreshTLE,
    simulateCollision,
    setKesslerEvent,
    playAlertSound,
  };

  // ─── Render ────────────────────────────────────────────
  if (isMobile) {
    return (
      <AppContext.Provider value={contextValue}>
        <ShutterLandingPage
          isOpen={isShutterOpen}
          onClose={() => setIsShutterOpen(false)}
          onLaunchWithCollision={() => {
            setIsShutterOpen(false);
            simulateCollision();
          }}
        />
        <MobileAlertView />
      </AppContext.Provider>
    );
  }

  return (
    <AppContext.Provider value={contextValue}>
      <ShutterLandingPage
        isOpen={isShutterOpen}
        onClose={() => setIsShutterOpen(false)}
        onLaunchWithCollision={() => {
          setIsShutterOpen(false);
          simulateCollision();
        }}
      />
      {layoutMode === 'command-deck' ? (
        <CommandDeckLayout />
      ) : (
        <div className="app-container">
          <Dashboard />
          <div className="main-content">
            <div className="scene-viewport">
              {activeView === '3d' ? <Globe3D /> : <RadarView />}
              {kesslerEvent && <KesslerOverlay />}
            </div>
            <SidePanel />
          </div>
          <TimeScrubber />
        </div>
      )}
    </AppContext.Provider>
  );
}

export default App;
