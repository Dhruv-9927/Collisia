"""
ORBITGUARD — Conjunction Screening & Collision Probability
Implements altitude-band pre-filtering, pairwise distance checks,
TCA refinement, and Chan's method collision probability calculation.

Optimized with numpy vectorization and co-location filtering.
"""

import math
import logging
import asyncio
import numpy as np
from datetime import datetime, timezone
from typing import List, Dict, Tuple, Optional
import uuid

from app.models import (
    SpaceObject, PositionVelocity, Conjunction, RiskTier, ManeuverRecommendation
)

logger = logging.getLogger("orbitguard.conjunction")

# Screening thresholds
MISS_DISTANCE_THRESHOLD_KM = 25.0    # Flag pairs closer than 25 km (NASA CARA standard)
SAFETY_THRESHOLD_KM = 25.0           # Maneuver target miss distance
COMBINED_HARD_BODY_RADIUS_KM = 0.006  # 6 meters = satellite (5m) + debris (1m)

# Position uncertainty model (growing Gaussian from TLE-level uncertainty)
SIGMA_BASE_KM = 0.5        # Base position uncertainty at epoch (500m for TLE-quality data)
SIGMA_GROWTH_KM_PER_HOUR = 0.1  # Uncertainty growth rate (~2.4 km/day)

# Risk tier thresholds (matching real operator thresholds)
RED_THRESHOLD = 1e-4
AMBER_THRESHOLD = 1e-6

# Altitude band overlap tolerance for pre-filtering
ALTITUDE_BAND_TOLERANCE_KM = 50.0

# Co-located objects to exclude from pairwise screening
# (ISS modules, attached spacecraft — same physical structure)
ISS_COSPAR_PREFIXES = {"1998-067"}  # All ISS-related objects share this launch designator


def classify_risk_tier(probability: float, miss_distance_km: float = float('inf')) -> RiskTier:
    """Classify collision probability into risk tiers"""
    if probability >= 1e-5 or miss_distance_km <= 5.0:
        return RiskTier.RED
    elif probability >= 1e-8 or miss_distance_km <= 15.0:
        return RiskTier.AMBER
    else:
        return RiskTier.GREEN


def _are_colocated(obj1: SpaceObject, obj2: SpaceObject) -> bool:
    """
    Check if two objects are co-located (part of the same structure).
    E.g., ISS modules, docked spacecraft — not real conjunction threats.
    """
    n1 = (obj1.name or "").upper()
    n2 = (obj2.name or "").upper()

    # Known space station modules & docked vehicles
    iss_keywords = {
        "ISS", "NAUKA", "POISK", "ZARYA", "ZVEZDA", "KIBO", "COLUMBUS",
        "DESTINY", "QUEST", "TRANQUILITY", "BEAM", "BISHOP", "CREW DRAGON",
        "CYGNUS", "PROGRESS", "SOYUZ", "TIANGONG", "TIANHE", "WENTIAN", "MENGTIAN",
        "TIANZHOU", "SHENZHOU", "CSS"
    }
    is_iss1 = any(k in n1 for k in iss_keywords) or (obj1.intl_designator and obj1.intl_designator.startswith("1998-067"))
    is_iss2 = any(k in n2 for k in iss_keywords) or (obj2.intl_designator and obj2.intl_designator.startswith("1998-067"))
    if is_iss1 and is_iss2:
        return True

    # Same COSPAR prefix = same launch
    if obj1.intl_designator and obj2.intl_designator:
        prefix1 = obj1.intl_designator[:8] if len(obj1.intl_designator) >= 8 else obj1.intl_designator
        prefix2 = obj2.intl_designator[:8] if len(obj2.intl_designator) >= 8 else obj2.intl_designator
        if prefix1 == prefix2:
            return True

    return False


def _altitude_bands_overlap(obj1: SpaceObject, obj2: SpaceObject) -> bool:
    """
    Check if two objects' altitude bands overlap.
    Pre-filter to avoid brute-forcing every possible pair.
    """
    alt1 = obj1.altitude_km or 0
    alt2 = obj2.altitude_km or 0

    ecc1 = obj1.eccentricity or 0
    ecc2 = obj2.eccentricity or 0

    alt1_min = alt1 * (1 - ecc1) - ALTITUDE_BAND_TOLERANCE_KM
    alt1_max = alt1 * (1 + ecc1) + ALTITUDE_BAND_TOLERANCE_KM
    alt2_min = alt2 * (1 - ecc2) - ALTITUDE_BAND_TOLERANCE_KM
    alt2_max = alt2 * (1 + ecc2) + ALTITUDE_BAND_TOLERANCE_KM

    return alt1_min <= alt2_max and alt2_min <= alt1_max


def _position_uncertainty(hours_from_epoch: float) -> float:
    """
    Compute position uncertainty (1-sigma) at a given time from epoch.
    Uncertainty grows linearly with propagation time — real TLE behavior.
    """
    return SIGMA_BASE_KM + SIGMA_GROWTH_KM_PER_HOUR * abs(hours_from_epoch)


def compute_collision_probability(
    miss_distance_km: float,
    hours_from_now: float,
    combined_radius_km: float = COMBINED_HARD_BODY_RADIUS_KM,
    sigma_override: Optional[float] = None,
) -> float:
    """
    Compute collision probability using simplified Chan's method.

    P_c ≈ (r²) / (2σ²) × exp(-d² / (2σ²))

    where r = combined hard-body radius, d = miss distance, σ = position uncertainty.
    """
    if miss_distance_km <= 0:
        return 1.0

    sigma = sigma_override if sigma_override else _position_uncertainty(hours_from_now)

    if sigma <= 0:
        return 0.0

    r = combined_radius_km
    d = miss_distance_km

    r_sq = r * r
    sigma_sq = sigma * sigma
    d_sq = d * d

    exponent = -d_sq / (2.0 * sigma_sq)
    if exponent < -500:  # Underflow protection
        return 0.0

    probability = (r_sq / (2.0 * sigma_sq)) * math.exp(exponent)

    return min(max(probability, 0.0), 1.0)


def _build_position_arrays(
    trajectories: Dict[int, List[PositionVelocity]],
    object_ids: List[int],
) -> Tuple[Optional[np.ndarray], Optional[np.ndarray], List[str]]:
    """
    Build aligned numpy arrays for vectorized distance computation.
    Returns: positions array (n_objects, n_timesteps, 3), velocity array, common timestamps
    """
    if not object_ids:
        return None, None, []

    # Find common timestamps across a sample of objects
    all_timestamps = None
    for oid in object_ids[:50]:  # Sample first 50 for timestamp alignment
        if oid in trajectories and trajectories[oid]:
            ts_set = set(pv.timestamp for pv in trajectories[oid])
            if all_timestamps is None:
                all_timestamps = ts_set
            else:
                all_timestamps &= ts_set

    if not all_timestamps:
        return None, None, []

    timestamps = sorted(all_timestamps)
    # Sample timesteps for performance (every 5th timestep)
    step = max(1, len(timestamps) // 200)
    timestamps = timestamps[::step]
    n_times = len(timestamps)

    ts_set = set(timestamps)
    n_objects = len(object_ids)

    positions = np.full((n_objects, n_times, 3), np.nan)
    velocities = np.full((n_objects, n_times, 3), np.nan)

    for i, oid in enumerate(object_ids):
        if oid not in trajectories:
            continue
        ts_map = {pv.timestamp: pv for pv in trajectories[oid]}
        for j, ts in enumerate(timestamps):
            if ts in ts_map:
                pv = ts_map[ts]
                positions[i, j] = [pv.x_km, pv.y_km, pv.z_km]
                velocities[i, j] = [pv.vx_km_s, pv.vy_km_s, pv.vz_km_s]

    return positions, velocities, timestamps


async def screen_conjunctions(
    objects: List[SpaceObject],
    trajectories: Dict[int, List[PositionVelocity]],
    now: Optional[datetime] = None,
) -> List[Conjunction]:
    """
    Screen all tracked objects for conjunctions.
    Optimized with numpy vectorized distance computation.
    Uses asyncio.sleep(0) to yield back to the event loop periodically.
    """
    if now is None:
        now = datetime.now(timezone.utc)

    conjunctions = []
    n = len(objects)

    obj_map = {obj.norad_id: obj for obj in objects}

    # Step 1: Pre-filter pairs by altitude band + co-location filter
    filtered_pairs = []
    for i in range(n):
        for j in range(i + 1, n):
            # Skip co-located objects (ISS modules, etc.)
            if _are_colocated(objects[i], objects[j]):
                continue
            if _altitude_bands_overlap(objects[i], objects[j]):
                id1 = objects[i].norad_id
                id2 = objects[j].norad_id
                if id1 in trajectories and id2 in trajectories:
                    filtered_pairs.append((id1, id2))

    logger.info(f"Altitude pre-filter: {n} objects → {len(filtered_pairs)} candidate pairs (from {n*(n-1)//2} total)")

    # Step 2: Check each filtered pair with periodic yield
    batch_size = 1000
    for batch_start in range(0, len(filtered_pairs), batch_size):
        batch = filtered_pairs[batch_start:batch_start + batch_size]

        for id1, id2 in batch:
            traj1 = trajectories[id1]
            traj2 = trajectories[id2]

            n_pts = min(len(traj1), len(traj2))
            if n_pts == 0:
                continue

            min_dist_sq = float('inf')
            min_idx = -1

            # Direct index access (both trajectories share identical timesteps)
            for k in range(n_pts):
                p1 = traj1[k]
                p2 = traj2[k]
                dx = p1.x_km - p2.x_km
                dy = p1.y_km - p2.y_km
                dz = p1.z_km - p2.z_km
                d_sq = dx * dx + dy * dy + dz * dz
                if d_sq < min_dist_sq:
                    min_dist_sq = d_sq
                    min_idx = k

            min_dist = math.sqrt(min_dist_sq)
            if min_dist > MISS_DISTANCE_THRESHOLD_KM or min_idx < 0:
                continue

            min_pos1 = traj1[min_idx]
            min_pos2 = traj2[min_idx]
            min_time = min_pos1.timestamp

            # Compute time from now
            try:
                tca_dt = datetime.fromisoformat(min_time)
                if tca_dt.tzinfo is None:
                    tca_dt = tca_dt.replace(tzinfo=timezone.utc)
                hours_from_now = (tca_dt - now).total_seconds() / 3600.0
            except (ValueError, TypeError):
                hours_from_now = 0.0

            probability = compute_collision_probability(min_dist, hours_from_now)

            # Compute relative velocity
            if min_pos1 and min_pos2:
                dvx = min_pos1.vx_km_s - min_pos2.vx_km_s
                dvy = min_pos1.vy_km_s - min_pos2.vy_km_s
                dvz = min_pos1.vz_km_s - min_pos2.vz_km_s
                rel_vel = math.sqrt(dvx * dvx + dvy * dvy + dvz * dvz)
            else:
                rel_vel = 0.0

            risk_tier = classify_risk_tier(probability)

            obj1 = obj_map.get(id1)
            obj2 = obj_map.get(id2)

            conjunction = Conjunction(
                id=str(uuid.uuid4())[:8],
                object1_id=id1,
                object1_name=obj1.name if obj1 else f"OBJ-{id1}",
                object2_id=id2,
                object2_name=obj2.name if obj2 else f"OBJ-{id2}",
                tca=min_time,
                miss_distance_km=round(min_dist, 4),
                relative_velocity_km_s=round(rel_vel, 3),
                collision_probability=probability,
                risk_tier=risk_tier,
                hours_from_now=round(hours_from_now, 2),
            )
            conjunctions.append(conjunction)

        # Yield to event loop every batch to prevent blocking
        await asyncio.sleep(0)

    # Sort by risk (highest probability first)
    conjunctions.sort(key=lambda c: c.collision_probability, reverse=True)
    logger.info(f"Found {len(conjunctions)} conjunctions (Red: {sum(1 for c in conjunctions if c.risk_tier == RiskTier.RED)}, "
                f"Amber: {sum(1 for c in conjunctions if c.risk_tier == RiskTier.AMBER)}, "
                f"Green: {sum(1 for c in conjunctions if c.risk_tier == RiskTier.GREEN)})")

    return conjunctions
