# 🛰️ COLLISIA
### Autonomous Orbital Debris Screening & Collision Avoidance Matrix

<div align="center">

[![FastAPI](https://img.shields.io/badge/FastAPI-0.110.0-009688.svg?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Python](https://img.shields.io/badge/Python-3.10+-3776AB.svg?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![React](https://img.shields.io/badge/React-19.0-61DAFB.svg?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-R3F-049EF4.svg?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-6.0-646CFF.svg?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![SGP4](https://img.shields.io/badge/Orbital_Mechanics-SGP4-FF6B6B.svg?style=for-the-badge)](https://pypi.org/project/sgp4/)
[![License](https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge)](LICENSE)

<p align="center">
  <strong>An enterprise-grade, real-time aerospace command console for space situational awareness (SSA), hypervelocity collision risk prediction, autonomous Delta-v maneuver planning, and Kessler syndrome cascade modeling.</strong>
</p>

[Explore Capabilities](#-core-capabilities) • [System Architecture](#-system-architecture) • [Mathematical Formulations](#-orbital-mechanics--mathematical-formulations) • [Getting Started](#-getting-started) • [API Reference](#-api--websocket-reference)

</div>

---

## 🌌 Executive Overview

With over **36,500 tracked space debris fragments** larger than 10 cm and tens of thousands of active satellites in Low Earth Orbit (LEO), orbital congestion poses a critical threat to global telecommunications, navigation, and space exploration.

**COLLISIA** is a full-stack, real-time Space Situational Awareness (SSA) and Collision Avoidance (COLA) platform. It continuously ingests Two-Line Element (TLE) ephemerides directly from **CelesTrak**, propagates high-fidelity 72-hour trajectories using the **SGP4 perturbation model**, executes automated pairwise conjunction screening adhering to **NASA CARA standards**, and computes fuel-optimal autonomous collision avoidance maneuvers ($\Delta v$).

---

## ⚡ Core Capabilities

### 1. 🛰️ Real-Time SGP4 Trajectory Propagation
- Ingests 800+ live spacecraft and lethal debris ephemerides across multiple orbital regimes (Starlink mega-constellations, Cosmos-2251 breakup fragments, Iridium-33 debris, Space Stations).
- Propagates future state vectors $(\vec{r}, \vec{v})$ over a 72-hour operational window using `sgp4` numerical perturbation theory (accounting for Earth oblateness $J_2-J_4$, atmospheric drag $B^*$, and solar/lunar gravitational perturbations).

### 2. 🛡️ NASA CARA-Compliant Conjunction Screening
- **Dual-Stage Screening Pipeline**:
  1. *Apogee/Perigee Orbital Altitude Pre-Filter*: Prunes $300,000+$ object pairs down to candidate pairs within intersecting altitude shells ($\Delta h \le 50\text{ km}$).
  2. *Fine Temporal Euclidean Screening*: Evaluates true 3D Euclidean distances at 120-second timesteps to compute the exact **Time of Closest Approach (TCA)** and minimum miss distance ($d_{\text{min}}$).
- **Foster (1992) Collision Probability**: Evaluates combined hard-body radius covariance integrals to classify encounters into rigorous risk tiers:
  - <span style="color:#ff3366;">🔴 **RED ALERT (Critical)**</span>: $P_c \ge 10^{-4}$ or $d_{\text{min}} \le 1.0\text{ km}$ $\rightarrow$ Mandatory Avoidance Maneuver.
  - <span style="color:#ffaa00;">🟡 **AMBER ALERT (Warning)**</span>: $10^{-5} \le P_c < 10^{-4}$ or $d_{\text{min}} \le 5.0\text{ km}$ $\rightarrow$ Elevated Monitoring.
  - <span style="color:#00ff88;">🟢 **GREEN (Nominal)**</span>: $P_c < 10^{-5}$ $\rightarrow$ Safe orbital passage.

### 3. 💥 Kessler Syndrome AI Cascade Simulator
- Recreates hypervelocity kinetic impacts (e.g. 11.7 km/s catastrophic collisions).
- Simulates NASA Standard Breakup Model fragment generation, spawning 120+ relativistic debris shards with stochastic velocity perturbations ($\Delta \vec{v}$).
- Computes orbital dispersion clouds and outputs a **24-Hour Cascade Risk Timeline** projecting secondary collision probability density across LEO altitudes.

### 4. 🚀 Autonomous Delta-v Collision Avoidance Maneuver Engine
- Automatically synthesizes impulsive **Prograde / Retrograde Delta-v ($\Delta \vec{v}$)** burn solutions.
- Enforces strict satellite propulsion constraints:
  - Fuel budget tracking ($\text{kg}$ propellant consumed via Tsiolkovsky rocket equation).
  - Minimum miss distance threshold enforcement ($d_{\text{post}} > 25\text{ km}$).
  - Optimization of burn epoch ($T_{\text{burn}} = \text{TCA} - 3.0\text{ hr}$).

### 5. 🎮 Aerospace Command Console HUD (100% Full-Bleed Spatial Canvas)
- **Zero-Overlap Aerospace UI**: Floating frosted-glass tactical decks with mission counters, collapsible telemetry sidebars, and 72-hour chronos time-scrubber.
- **Dynamic 60 FPS Laser Intercept Tracking**: Live vertex updating in WebGL — threat lines stick firmly to satellites without spatial drift.
- **1-Click Reversible View Switcher**: Instant zero-state-loss toggling between **Command Deck HUD** and **Classic 3-Panel** layout.

### 6. 🚪 4K Earth Shutter Airlock Landing Page
- Photorealistic 4K Earth & satellite backdrop with deep space vignette.
- **Real-Time Physical Drag-to-Slide Physics**: Click and drag upward with mouse or touch to physically lift the pneumatic blast shutter into the console.

### 7. 👁️ "God's Eye" Tactical Intercept Camera
- Cinematic Hollywood-grade close-up camera focusing directly on the conjunction encounter plane.
- Real-time display of relative velocity vectors ($\vec{v}_1, \vec{v}_2$), orbital inclination planes, and live Euclidean distance readouts.

### 8. 📡 2D Polar Orbital Radar & Mobile Defense Alerts
- Interactive 2D SVG Polar Radar with orbital regime range rings (LEO / MEO / GEO) and hover telemetry tooltips.
- Fully responsive mobile alert view for continuous mission control synchronization.

---

## 🏗️ System Architecture

```
                                  ┌────────────────────────┐
                                  │   CelesTrak TLE Feed   │
                                  └───────────┬────────────┘
                                              │ HTTP GET
                                              ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                               FASTAPI BACKEND ENGINE                                   │
│                                                                                        │
│  ┌───────────────────────┐      ┌────────────────────────┐      ┌────────────────────┐ │
│  │   TLE Ingestion &     │ ───► │  SGP4 Orbit Propagator │ ───► │   Dual-Stage CARA  │ │
│  │   Ephemeris Cache     │      │   (72h State Vectors)  │      │  Conjunction Filter│ │
│  └───────────────────────┘      └────────────────────────┘      └─────────┬──────────┘ │
│                                                                           │            │
│  ┌───────────────────────┐      ┌────────────────────────┐                ▼            │
│  │ Kessler Breakup Model │      │ Autonomous $\Delta v$  │ ◄────── Calculated Threat   │
│  │  Cascade Simulator    │      │ Maneuver Engine        │         Parameters (TCA, Pc)│
│  └──────────┬────────────┘      └───────────┬────────────┘                             │
│             │                               │                                          │
│             ▼                               ▼                                          │
│  ┌───────────────────────────────────────────────────────┐                             │
│  │          WebSocket Broadcast & REST Endpoints         │                             │
│  └──────────────────────────┬────────────────────────────┘                             │
└─────────────────────────────┼──────────────────────────────────────────────────────────┘
                              │ JSON over WS / HTTP
                              ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              REACT + THREE.JS FRONTEND                                 │
│                                                                                        │
│  ┌─────────────────────────┐  ┌─────────────────────────┐  ┌─────────────────────────┐ │
│  │ 4K Shutter Drag Airlock │  │  R3F 3D Earth Viewport  │  │  Aerospace Command Deck │ │
│  │ Physical Slider Portal  │  │  Instanced Mesh Engine  │  │  HUD Floating Flight    │ │
│  └─────────────────────────┘  └─────────────────────────┘  └─────────────────────────┘ │
│  ┌─────────────────────────┐  ┌─────────────────────────┐  ┌─────────────────────────┐ │
│  │ God's Eye Camera Lock   │  │ Dynamic Laser Tracking  │  │ 2D Polar Orbital Radar  │ │
│  │ Close-up Intercept Ret. │  │ Live 60 FPS Vertex Sync │  │ Interactive SVG Scope   │ │
│  └─────────────────────────┘  └─────────────────────────┘  └─────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 📐 Orbital Mechanics & Mathematical Formulations

### 1. SGP4 State Propagation
Orbital state vectors are propagated from mean Keplerian elements using standard SGP4/SDP4 models:
$$\vec{r}(t), \vec{v}(t) = \text{SGP4}\left(\text{TLE}, t - t_0\right)$$

Where position $\vec{r}$ and velocity $\vec{v}$ are computed in the True Equator, Mean Equinox (TEME) frame and converted to Earth-Centered Inertial (ECI) coordinates.

### 2. Foster (1992) 2D Collision Probability ($P_c$)
Projecting 3D spherical position error covariances onto the 2D conjunction encounter plane perpendicular to relative velocity $\vec{v}_{\text{rel}} = \vec{v}_1 - \vec{v}_2$:

$$P_c = \frac{1}{2\pi \sigma_x \sigma_y \sqrt{1 - \rho_{xy}^2}} \iint_{x^2 + y^2 \le R^2} \exp\left( -\frac{1}{2(1 - \rho_{xy}^2)} \left[ \frac{x^2}{\sigma_x^2} - \frac{2\rho_{xy} x y}{\sigma_x \sigma_y} + \frac{y^2}{\sigma_y^2} \right] \right) dx\, dy$$

Where $R = r_1 + r_2$ is the combined hard-body collision cross-section radius, and $\sigma_x, \sigma_y$ are combined positional uncertainties.

### 3. Tsiolkovsky Impulsive Avoidance Maneuver ($\Delta v$)
The propellant mass $\Delta m$ required to execute an evasive orbital displacement $\Delta \vec{r}$ is governed by the rocket equation:

$$\Delta v = I_{\text{sp}} g_0 \ln\left(\frac{m_0}{m_0 - \Delta m}\right) \implies \Delta m = m_0 \left(1 - e^{-\frac{\Delta v}{I_{\text{sp}} g_0}}\right)$$

Where $I_{\text{sp}} = 300\text{ s}$ (hydrazine/monopropellant thrusters), $g_0 = 9.80665\text{ m/s}^2$, and $m_0$ is the initial satellite wet mass.

---

## 🚀 Getting Started

### Prerequisites
- **Python**: `3.10` or higher
- **Node.js**: `18.0.0` or higher
- **npm**: `9.0.0` or higher

---

### 1. Clone the Repository
```bash
git clone https://github.com/Dhruv-9927/Collisia.git
cd Collisia
```

---

### 2. Backend Setup & Launch
```bash
# Navigate to backend directory
cd backend

# Create a virtual environment (recommended)
python -m venv venv

# Activate virtual environment
# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# macOS / Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Start the FastAPI server
python run.py
```
*Backend server will start at:* **`http://localhost:8000`**  
*Interactive Swagger API docs:* **`http://localhost:8000/docs`**

---

### 3. Frontend Setup & Launch
```bash
# Open a new terminal and navigate to frontend directory
cd frontend

# Install Node dependencies
npm install

# Start Vite dev server
npm run dev
```
*Frontend application will launch at:* **`http://localhost:5173`**

---

## 📡 API & WebSocket Reference

### REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/dashboard` | Current system metrics, satellite counts, active conjunction summary |
| `GET` | `/api/scene` | Real-time 3D coordinates $(\vec{r})$ and metadata for all tracked space objects |
| `GET` | `/api/scene-time/{iso_time}` | Propagated 3D coordinates for all objects at a specific future scrub epoch |
| `GET` | `/api/conjunctions` | Screened high-risk conjunction events sorted by collision probability $P_c$ |
| `GET` | `/api/objects/{norad_id}` | Detailed Keplerian orbital elements and B* drag parameters for an object |
| `POST`| `/api/simulate-collision` | Triggers a 3D Kessler cascade simulation at the exact TCA impact point |
| `POST`| `/api/refresh-tle` | Forces an immediate live ephemeris update from CelesTrak |
| `GET` | `/api/fuel-budget` | Propellant mass consumption and maneuver execution logs |

### WebSocket Stream
- **URL**: `ws://localhost:8000/ws`
- **Events**:
  - `dashboard_update`: Live stat broadcast every computation cycle.
  - `conjunction_alert`: Real-time notification of newly detected RED/AMBER conjunctions.
  - `kessler_event`: Broadcast of active breakup simulation and debris dispersion cloud.

---

## 📂 Repository Structure

```
Collisia/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py               # FastAPI application & lifecycle handlers
│   │   ├── models.py             # Pydantic data schemas & risk tier enums
│   │   ├── tle_fetcher.py        # CelesTrak HTTP client & caching engine
│   │   ├── propagator.py         # SGP4 numerical trajectory propagator
│   │   ├── conjunction.py        # CARA conjunction screening & Foster Pc
│   │   ├── maneuver.py           # Delta-v burn solver & fuel budget planner
│   │   ├── kessler.py            # NASA breakup cascade simulation model
│   │   └── websocket_manager.py  # WebSocket connection manager
│   ├── cache/                    # Fallback ephemeris data (Starlink, Cosmos, Iridium)
│   ├── requirements.txt          # Python dependencies
│   └── run.py                    # Backend server entry point
├── frontend/
│   ├── public/
│   │   └── collisia_hero_earth.jpg # 4K Earth & Satellite Airlock Wallpaper
│   ├── src/
│   │   ├── components/
│   │   │   ├── CommandDeckLayout.jsx # Full-bleed Aerospace Command Deck HUD
│   │   │   ├── ShutterLandingPage.jsx # Physical drag-to-slide 4K Shutter Airlock
│   │   │   ├── Globe3D.jsx           # R3F WebGL 3D Globe, Starfield & Explosions
│   │   │   ├── Dashboard.jsx         # Classic top telemetry strip & switcher
│   │   │   ├── SidePanel.jsx         # Conjunction threat inspector & fuel logs
│   │   │   ├── RadarView.jsx         # 2D SVG Polar Orbital Radar with tooltips
│   │   │   ├── TimeScrubber.jsx      # 72h Chronos simulation scrubber
│   │   │   ├── KesslerOverlay.jsx    # Disaster HUD & 24h risk timeline card
│   │   │   └── MobileAlertView.jsx   # Mobile responsive tactical alert stream
│   │   ├── App.jsx                   # Root application state & context provider
│   │   ├── main.jsx                  # React DOM root mounting
│   │   └── index.css                 # Aerospace glassmorphism design system
│   ├── index.html                    # HTML5 shell & Collisia branding
│   ├── package.json                  # Node dependencies & Vite scripts
│   └── vite.config.js                # Vite build configuration
├── .gitignore                        # Git exclusion rules
└── README.md                         # Project documentation
```

---

## 🛰️ Tech Stack

<div align="center">

| Layer | Technologies |
| :--- | :--- |
| **Backend & Compute** | Python 3.10+, FastAPI, SGP4, NumPy, Pydantic, Uvicorn, HTTPX |
| **Frontend & 3D WebGL**| React 19, Three.js, React Three Fiber (`@react-three/fiber`), Drei (`@react-three/drei`) |
| **Styling & HUD Design**| Vanilla CSS3, Glassmorphism, CSS Grid/Flexbox, Lucide Icons |
| **Orbital Mechanics** | SGP4/SDP4 Perturbation Theory, Foster (1992) Collision Probability, Tsiolkovsky Rocket Equation |
| **Data Sources** | CelesTrak Space Track Ephemerides (NORAD Two-Line Element sets) |

</div>

---

## 📄 License

Distributed under the **MIT License**. See `LICENSE` for details.

---

## 🌐 Acknowledgments & Data Sources

- **[CelesTrak](https://celestrak.org/)** — Dr. T.S. Kelso for public satellite ephemeris data.
- **[NASA CARA](https://www.nasa.gov/)** — Conjunction Assessment Risk Analysis guidelines and Foster (1992) formulations.
- **[Space-Track](https://www.space-track.org/)** — 18th Space Defense Squadron orbital catalog data.

<div align="center">
  <sub>Engineered with precision for autonomous orbital defense.</sub>
</div>
