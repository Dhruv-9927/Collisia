"""
ORBITGUARD — FastAPI Main Application
REST API + WebSocket endpoints for the space debris collision avoidance system.
"""

import asyncio
import logging
import json
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Dict
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.models import (
    SpaceObject, Conjunction, DashboardState, RiskTier,
    KesslerEvent, FuelBudgetEntry, PositionVelocity
)
from app.tle_fetcher import fetch_all_objects, get_last_update_time, DEFAULT_GROUPS
from app.propagator import (
    propagate_batch, generate_timesteps, teme_to_3d_scene,
    get_position_at_time
)
from app.conjunction import screen_conjunctions
from app.maneuver import compute_maneuvers_for_conjunctions
from app.kessler import simulate_kessler_cascade
from app.websocket_manager import ConnectionManager

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(name)s] %(levelname)s: %(message)s"
)
logger = logging.getLogger("orbitguard.main")

# Global state
objects_cache: List[SpaceObject] = []
trajectories_cache: Dict[int, List[PositionVelocity]] = {}
conjunctions_cache: List[Conjunction] = []
dashboard_state: Optional[DashboardState] = None
last_computation_time: Optional[datetime] = None
kessler_event_cache: Optional[KesslerEvent] = None
timesteps_epoch_cache: List[float] = []
is_computing = False

# WebSocket manager
ws_manager = ConnectionManager()

# Background task handle
bg_task = None


async def initial_data_load():
    """Load initial TLE data and run first computation cycle"""
    global objects_cache, trajectories_cache, conjunctions_cache, dashboard_state, last_computation_time, is_computing

    if is_computing:
        return
    is_computing = True

    try:
        logger.info("Starting initial data load...")

        # Step 1: Fetch TLE data from CelesTrak
        objects_cache = await fetch_all_objects()
        logger.info(f"Loaded {len(objects_cache)} space objects")

        if not objects_cache:
            logger.warning("No objects loaded. Using fallback data.")
            is_computing = False
            return

        # Step 2: Generate timesteps
        now = datetime.now(timezone.utc)
        timesteps = generate_timesteps(now, hours=72, fine_step_s=120, coarse_step_s=600, fine_hours=24)
        timesteps_epoch_cache = [dt.timestamp() for dt in timesteps]
        logger.info(f"Generated {len(timesteps)} timesteps")

        # Step 3: Propagate all objects
        trajectories_cache = propagate_batch(objects_cache, timesteps)
        logger.info(f"Propagated {len(trajectories_cache)} objects")

        # Step 4: Screen for conjunctions
        conjunctions_cache = await screen_conjunctions(objects_cache, trajectories_cache, now)
        logger.info(f"Found {len(conjunctions_cache)} conjunctions")

        # Step 5: Compute maneuvers for high-risk conjunctions
        conjunctions_cache = compute_maneuvers_for_conjunctions(conjunctions_cache)

        # Step 6: Build dashboard state
        dashboard_state = _build_dashboard_state()
        last_computation_time = now

        logger.info("Initial data load complete!")

        # Broadcast to any connected clients
        if dashboard_state:
            await ws_manager.broadcast_json({
                "type": "dashboard_update",
                "data": dashboard_state.model_dump()
            })

    except Exception as e:
        logger.error(f"Error during data load: {e}", exc_info=True)
    finally:
        is_computing = False


async def periodic_update():
    """Periodically refresh computations"""
    while True:
        await asyncio.sleep(60)  # Every 60 seconds
        try:
            await recompute_conjunctions()
        except Exception as e:
            logger.error(f"Periodic update error: {e}")


async def recompute_conjunctions():
    """Recompute conjunctions without re-fetching TLEs"""
    global conjunctions_cache, dashboard_state, last_computation_time, is_computing

    if is_computing or not objects_cache:
        return

    is_computing = True
    try:
        now = datetime.now(timezone.utc)
        timesteps = generate_timesteps(now, hours=72, fine_step_s=120, coarse_step_s=600, fine_hours=24)
        timesteps_epoch_cache = [dt.timestamp() for dt in timesteps]
        trajectories_cache.update(propagate_batch(objects_cache, timesteps))
        conjunctions_cache = await screen_conjunctions(objects_cache, trajectories_cache, now)
        conjunctions_cache = compute_maneuvers_for_conjunctions(conjunctions_cache)
        dashboard_state = _build_dashboard_state()
        last_computation_time = now

        if dashboard_state:
            await ws_manager.broadcast_json({
                "type": "dashboard_update",
                "data": dashboard_state.model_dump()
            })
    except Exception as e:
        logger.error(f"Recomputation error: {e}")
    finally:
        is_computing = False


def _build_dashboard_state() -> DashboardState:
    """Build current dashboard state from caches"""
    satellites = [o for o in objects_cache if o.object_type.value == "satellite"]
    debris = [o for o in objects_cache if o.object_type.value in ("debris", "rocket_body")]

    red = [c for c in conjunctions_cache if c.risk_tier == RiskTier.RED]
    amber = [c for c in conjunctions_cache if c.risk_tier == RiskTier.AMBER]
    green = [c for c in conjunctions_cache if c.risk_tier == RiskTier.GREEN]
    pending = [c for c in conjunctions_cache if c.maneuver is not None]

    highest_prob = max((c.collision_probability for c in conjunctions_cache), default=0.0)
    highest_tier = RiskTier.GREEN
    if red:
        highest_tier = RiskTier.RED
    elif amber:
        highest_tier = RiskTier.AMBER

    return DashboardState(
        total_objects=len(objects_cache),
        satellites_tracked=len(satellites),
        debris_tracked=len(debris),
        active_conjunctions=len(conjunctions_cache),
        red_alerts=len(red),
        amber_alerts=len(amber),
        green_alerts=len(green),
        highest_risk_probability=highest_prob,
        highest_risk_tier=highest_tier,
        pending_maneuvers=len(pending),
        last_tle_update=get_last_update_time() or datetime.now(timezone.utc).isoformat(),
        conjunctions=conjunctions_cache[:20],  # Top 20 by risk
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan handler"""
    global bg_task
    logger.info("🛰️  COLLISIA starting up...")

    # Start initial data load in background
    asyncio.create_task(initial_data_load())

    # Start periodic update task
    bg_task = asyncio.create_task(periodic_update())

    yield

    # Cleanup
    if bg_task:
        bg_task.cancel()
    logger.info("COLLISIA shutting down.")


# Create FastAPI app
app = FastAPI(
    title="COLLISIA",
    description="Orbital Debris Collision Avoidance System",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── REST API Endpoints ─────────────────────────────────────────────

@app.get("/api/status")
async def get_status():
    """Health check and system status"""
    return {
        "status": "operational",
        "objects_loaded": len(objects_cache),
        "conjunctions_active": len(conjunctions_cache),
        "last_computation": last_computation_time.isoformat() if last_computation_time else None,
        "is_computing": is_computing,
        "websocket_clients": ws_manager.connection_count,
    }


@app.get("/api/dashboard")
async def get_dashboard():
    """Get current dashboard state"""
    if dashboard_state is None:
        return {"status": "loading", "message": "Initial computation in progress..."}
    return dashboard_state.model_dump()


@app.get("/api/objects")
async def get_objects(
    object_type: Optional[str] = None,
    regime: Optional[str] = None,
    limit: int = Query(default=500, le=2000),
):
    """Get all tracked space objects"""
    filtered = objects_cache

    if object_type:
        filtered = [o for o in filtered if o.object_type.value == object_type]
    if regime:
        filtered = [o for o in filtered if o.orbit_regime and o.orbit_regime.value == regime]

    return {
        "total": len(filtered),
        "objects": [o.model_dump() for o in filtered[:limit]]
    }


@app.get("/api/objects/{norad_id}")
async def get_object(norad_id: int):
    """Get details for a specific space object"""
    obj = next((o for o in objects_cache if o.norad_id == norad_id), None)
    if obj is None:
        raise HTTPException(status_code=404, detail=f"Object {norad_id} not found")

    # Get trajectory data
    trajectory = trajectories_cache.get(norad_id, [])

    # Get conjunctions involving this object
    obj_conjunctions = [
        c for c in conjunctions_cache
        if c.object1_id == norad_id or c.object2_id == norad_id
    ]

    return {
        "object": obj.model_dump(),
        "trajectory": [pv.model_dump() for pv in trajectory[:200]],  # Limit for performance
        "conjunctions": [c.model_dump() for c in obj_conjunctions],
    }


@app.get("/api/objects/{norad_id}/trajectory")
async def get_trajectory(norad_id: int):
    """Get trajectory data for 3D visualization"""
    trajectory = trajectories_cache.get(norad_id, [])
    if not trajectory:
        raise HTTPException(status_code=404, detail=f"No trajectory for object {norad_id}")

    # Convert to scene coordinates for Three.js
    scene_positions = []
    for pv in trajectory:
        sx, sy, sz = teme_to_3d_scene(pv.x_km, pv.y_km, pv.z_km)
        scene_positions.append({
            "timestamp": pv.timestamp,
            "scene": [sx, sy, sz],
            "geo": [pv.lat, pv.lon, pv.alt_km],
            "teme": [pv.x_km, pv.y_km, pv.z_km],
        })

    return {"norad_id": norad_id, "positions": scene_positions}


@app.get("/api/conjunctions")
async def get_conjunctions(
    risk_tier: Optional[str] = None,
    limit: int = Query(default=50, le=200),
):
    """Get active conjunctions sorted by risk"""
    filtered = conjunctions_cache

    if risk_tier:
        filtered = [c for c in filtered if c.risk_tier.value == risk_tier]

    return {
        "total": len(filtered),
        "conjunctions": [c.model_dump() for c in filtered[:limit]]
    }


@app.get("/api/scene-data")
async def get_scene_data():
    """
    Get all data needed for the 3D scene in a single request.
    Optimized payload: current positions + risk states for all objects.
    """
    now = datetime.now(timezone.utc)
    scene_objects = []

    for obj in objects_cache:
        traj = trajectories_cache.get(obj.norad_id, [])
        if not traj:
            continue

        # Find position closest to now
        current_pos = traj[0]  # First position is closest to "now"

        # Convert to scene coords
        sx, sy, sz = teme_to_3d_scene(current_pos.x_km, current_pos.y_km, current_pos.z_km)

        # Check if in active conjunction
        in_conjunction = any(
            c.object1_id == obj.norad_id or c.object2_id == obj.norad_id
            for c in conjunctions_cache
            if c.risk_tier in (RiskTier.RED, RiskTier.AMBER)
        )

        # Convert velocity to scene space
        svx, svy, svz = teme_to_3d_scene(current_pos.vx_km_s, current_pos.vy_km_s, current_pos.vz_km_s)
        speed = (current_pos.vx_km_s**2 + current_pos.vy_km_s**2 + current_pos.vz_km_s**2)**0.5

        scene_objects.append({
            "id": obj.norad_id,
            "name": obj.name,
            "type": obj.object_type.value,
            "position": [sx, sy, sz],
            "velocity": [svx, svy, svz],
            "speed_km_s": round(speed, 2),
            "geo": [current_pos.lat, current_pos.lon, current_pos.alt_km],
            "altitude_km": current_pos.alt_km,
            "in_conjunction": in_conjunction,
            "regime": obj.orbit_regime.value if obj.orbit_regime else "LEO",
        })

    # Build orbit paths (sampled for performance)
    orbit_paths = {}
    for obj in objects_cache[:100]:  # Limit orbit paths
        traj = trajectories_cache.get(obj.norad_id, [])
        if len(traj) > 10:
            # Sample every Nth point for orbit visualization
            step = max(1, len(traj) // 60)
            path = []
            for pv in traj[::step]:
                sx, sy, sz = teme_to_3d_scene(pv.x_km, pv.y_km, pv.z_km)
                path.append([sx, sy, sz])
            orbit_paths[obj.norad_id] = path

    return {
        "objects": scene_objects,
        "orbit_paths": orbit_paths,
        "conjunctions": [c.model_dump() for c in conjunctions_cache[:20]],
        "timestamp": now.isoformat(),
    }


@app.get("/api/scene-time/{timestamp}")
async def get_scene_at_time(timestamp: str):
    """
    Get scene data at a specific time (for time scrubber).
    Returns interpolated positions for all objects.
    """
    import bisect
    try:
        target_time = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid timestamp format")

    target_iso = target_time.isoformat()
    target_ts = target_time.timestamp()
    scene_objects = []

    best_idx = 0
    if timesteps_epoch_cache:
        pos = bisect.bisect_left(timesteps_epoch_cache, target_ts)
        if pos == 0:
            best_idx = 0
        elif pos >= len(timesteps_epoch_cache):
            best_idx = len(timesteps_epoch_cache) - 1
        else:
            best_idx = pos if abs(timesteps_epoch_cache[pos] - target_ts) < abs(timesteps_epoch_cache[pos - 1] - target_ts) else pos - 1

    for obj in objects_cache:
        traj = trajectories_cache.get(obj.norad_id, [])
        if not traj:
            continue

        closest = traj[min(best_idx, len(traj) - 1)]
        sx, sy, sz = teme_to_3d_scene(closest.x_km, closest.y_km, closest.z_km)

        svx, svy, svz = teme_to_3d_scene(closest.vx_km_s, closest.vy_km_s, closest.vz_km_s)
        speed = (closest.vx_km_s**2 + closest.vy_km_s**2 + closest.vz_km_s**2)**0.5

        scene_objects.append({
            "id": obj.norad_id,
            "name": obj.name,
            "type": obj.object_type.value,
            "position": [sx, sy, sz],
            "velocity": [svx, svy, svz],
            "speed_km_s": round(speed, 2),
            "geo": [closest.lat, closest.lon, closest.alt_km],
        })

    return {"objects": scene_objects, "timestamp": target_iso}


@app.post("/api/refresh-tle")
async def refresh_tle():
    """Force re-fetch of TLE data from CelesTrak"""
    global objects_cache
    if is_computing:
        return {"status": "busy", "message": "Computation already in progress"}

    logger.info("Manual TLE refresh triggered")
    objects_cache = await fetch_all_objects(force_refresh=True)
    asyncio.create_task(recompute_conjunctions())

    return {
        "status": "refreshing",
        "objects_loaded": len(objects_cache),
        "message": "TLE data refreshed. Recomputing conjunctions..."
    }


@app.post("/api/simulate-collision")
async def simulate_collision(
    object1_id: Optional[int] = None,
    object2_id: Optional[int] = None,
):
    """
    Trigger a Kessler cascade simulation.
    If no objects specified, uses the highest-risk conjunction pair.
    """
    global kessler_event_cache

    if not objects_cache or not trajectories_cache:
        raise HTTPException(status_code=503, detail="Data not yet loaded")

    # Select collision pair
    obj1 = None
    obj2 = None

    if object1_id and object2_id:
        obj1 = next((o for o in objects_cache if o.norad_id == object1_id), None)
        obj2 = next((o for o in objects_cache if o.norad_id == object2_id), None)
    elif conjunctions_cache:
        # Use highest-risk conjunction
        top = conjunctions_cache[0]
        obj1 = next((o for o in objects_cache if o.norad_id == top.object1_id), None)
        obj2 = next((o for o in objects_cache if o.norad_id == top.object2_id), None)
    else:
        # Pick first satellite and first debris
        sats = [o for o in objects_cache if o.object_type.value == "satellite"]
        debris = [o for o in objects_cache if o.object_type.value == "debris"]
        if sats and debris:
            obj1 = sats[0]
            obj2 = debris[0]

    if not obj1 or not obj2:
        raise HTTPException(status_code=400, detail="Could not find objects for simulation")

    # Get collision position at exact TCA (Time of Closest Approach)
    traj1 = trajectories_cache.get(obj1.norad_id, [])
    if not traj1:
        raise HTTPException(status_code=400, detail="No trajectory data for collision")

    collision_pos = None
    if 'top' in locals() and top and top.tca:
        for pv in traj1:
            if pv.timestamp == top.tca:
                collision_pos = pv
                break

    if not collision_pos:
        collision_pos = traj1[0]

    # Run simulation
    event = simulate_kessler_cascade(
        obj1, obj2, collision_pos,
        objects_cache, trajectories_cache,
        cascade_hours=48,
        num_fragments=100,
    )
    # Compute 3D scene coordinates for visual explosion
    sx, sy, sz = teme_to_3d_scene(collision_pos.x_km, collision_pos.y_km, collision_pos.z_km)
    event_dict = event.model_dump()
    event_dict["collision_position_3d"] = [sx, sy, sz]
    event_dict["parent_object1_id"] = obj1.norad_id
    event_dict["parent_object2_id"] = obj2.norad_id

    # Broadcast alert
    await ws_manager.broadcast_json({
        "type": "kessler_event",
        "data": event_dict,
    })

    return event_dict


@app.get("/api/kessler-event")
async def get_kessler_event():
    """Get the last simulated Kessler cascade event"""
    if kessler_event_cache is None:
        return {"status": "none", "message": "No Kessler event simulated yet"}
    return kessler_event_cache.model_dump()


@app.get("/api/fuel-leaderboard")
async def get_fuel_leaderboard():
    """Get fuel budget leaderboard for constellation satellites"""
    leaderboard = []
    maneuver_costs = {}

    for conj in conjunctions_cache:
        if conj.maneuver:
            sat_id = conj.object1_id
            if sat_id not in maneuver_costs:
                maneuver_costs[sat_id] = {"delta_v": 0, "count": 0, "fuel_kg": 0, "life_days": 0}
            maneuver_costs[sat_id]["delta_v"] += conj.maneuver.delta_v_ms
            maneuver_costs[sat_id]["count"] += 1
            maneuver_costs[sat_id]["fuel_kg"] += conj.maneuver.fuel_cost_kg
            maneuver_costs[sat_id]["life_days"] += conj.maneuver.satellite_life_days_consumed

    for norad_id, costs in maneuver_costs.items():
        obj = next((o for o in objects_cache if o.norad_id == norad_id), None)
        if obj:
            leaderboard.append(FuelBudgetEntry(
                norad_id=norad_id,
                name=obj.name,
                total_delta_v_spent_ms=round(costs["delta_v"], 4),
                maneuvers_performed=costs["count"],
                fuel_remaining_percent=max(0, 100 * (1 - costs["delta_v"] / 150)),
                estimated_life_days_remaining=max(0, 5 * 365.25 - costs["life_days"]),
            ))

    leaderboard.sort(key=lambda x: x.total_delta_v_spent_ms, reverse=True)
    return {"leaderboard": [e.model_dump() for e in leaderboard[:50]]}


# ─── WebSocket Endpoint ─────────────────────────────────────────────

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """WebSocket endpoint for real-time data streaming"""
    await ws_manager.connect(websocket)

    # Send current state immediately on connect
    if dashboard_state:
        await ws_manager.send_personal(websocket, {
            "type": "dashboard_update",
            "data": dashboard_state.model_dump()
        })

    try:
        while True:
            # Listen for client messages (subscriptions, requests)
            data = await websocket.receive_text()
            try:
                message = json.loads(data)
                msg_type = message.get("type", "")

                if msg_type == "subscribe_object":
                    norad_id = message.get("norad_id")
                    if norad_id and norad_id in trajectories_cache:
                        obj = next((o for o in objects_cache if o.norad_id == norad_id), None)
                        if obj:
                            await ws_manager.send_personal(websocket, {
                                "type": "object_detail",
                                "data": {
                                    "object": obj.model_dump(),
                                    "conjunctions": [
                                        c.model_dump() for c in conjunctions_cache
                                        if c.object1_id == norad_id or c.object2_id == norad_id
                                    ]
                                }
                            })

                elif msg_type == "ping":
                    await ws_manager.send_personal(websocket, {"type": "pong"})

            except json.JSONDecodeError:
                pass

    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        ws_manager.disconnect(websocket)
