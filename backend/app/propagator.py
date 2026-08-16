"""
ORBITGUARD — SGP4 Propagation Engine
Converts TLE/OMM data into position/velocity vectors across a 72-hour window.
Uses sgp4 library with numpy array acceleration for performance.
"""

import math
import logging
import numpy as np
from datetime import datetime, timedelta, timezone
from typing import List, Dict, Tuple, Optional
from sgp4.api import Satrec, WGS72
from sgp4 import exporter

from app.models import SpaceObject, PositionVelocity

logger = logging.getLogger("orbitguard.propagator")

# Earth constants
EARTH_RADIUS_KM = 6371.0
MU_EARTH = 398600.4418  # km^3/s^2
J2000_EPOCH = datetime(2000, 1, 1, 12, 0, 0, tzinfo=timezone.utc)

# Propagation config
PROPAGATION_WINDOW_HOURS = 72
STEP_FINE_SECONDS = 60       # 1-minute steps for first 24h
STEP_COARSE_SECONDS = 300    # 5-minute steps for 24-72h
FINE_WINDOW_HOURS = 24


def _datetime_to_jd(dt: datetime) -> Tuple[float, float]:
    """Convert datetime to Julian Date (jd, fr) pair for sgp4"""
    # Julian Date calculation
    y = dt.year
    m = dt.month
    d = dt.day
    if m <= 2:
        y -= 1
        m += 12
    A = int(y / 100)
    B = 2 - A + int(A / 4)
    jd = int(365.25 * (y + 4716)) + int(30.6001 * (m + 1)) + d + B - 1524.5
    # Fractional day
    fr = (dt.hour + dt.minute / 60.0 + dt.second / 3600.0 + dt.microsecond / 3600000000.0) / 24.0
    return jd, fr


def _teme_to_ecef(x, y, z, dt: datetime) -> Tuple[float, float, float]:
    """
    Convert TEME coordinates to ECEF (approximate).
    Uses Greenwich Mean Sidereal Time rotation.
    """
    # Julian centuries from J2000
    jd, fr = _datetime_to_jd(dt)
    T = ((jd - 2451545.0) + fr) / 36525.0

    # Greenwich Mean Sidereal Time (degrees)
    gmst_deg = (280.46061837 + 360.98564736629 * ((jd - 2451545.0) + fr)
                + 0.000387933 * T * T - T * T * T / 38710000.0) % 360.0
    gmst_rad = math.radians(gmst_deg)

    # Rotate from TEME to ECEF
    cos_g = math.cos(gmst_rad)
    sin_g = math.sin(gmst_rad)
    x_ecef = cos_g * x + sin_g * y
    y_ecef = -sin_g * x + cos_g * y
    z_ecef = z

    return x_ecef, y_ecef, z_ecef


def _ecef_to_lla(x, y, z) -> Tuple[float, float, float]:
    """Convert ECEF coordinates to Lat/Lon/Alt"""
    r = math.sqrt(x * x + y * y + z * z)
    lon = math.degrees(math.atan2(y, x))
    lat = math.degrees(math.asin(z / r)) if r > 0 else 0
    alt = r - EARTH_RADIUS_KM
    return lat, lon, alt


def create_satrec_from_object(obj: SpaceObject) -> Optional[Satrec]:
    """Create an sgp4 Satrec from a SpaceObject's TLE lines or orbital elements"""
    try:
        if obj.tle_line1 and obj.tle_line2:
            sat = Satrec.twoline2rv(obj.tle_line1, obj.tle_line2)
            return sat
        elif all(v is not None for v in [
            obj.mean_motion, obj.eccentricity, obj.inclination,
            obj.ra_of_asc_node, obj.arg_of_pericenter, obj.mean_anomaly,
            obj.bstar, obj.epoch
        ]):
            # Build from OMM elements using WGS72 gravity model
            sat = Satrec()
            # Parse epoch
            epoch_dt = datetime.fromisoformat(obj.epoch.replace("Z", "+00:00"))
            epoch_jd, epoch_fr = _datetime_to_jd(epoch_dt)

            sat.sgp4init(
                WGS72,
                'i',  # improved mode
                obj.norad_id,
                (epoch_jd + epoch_fr) - 2433281.5,  # epoch as days since 1949-12-31
                obj.bstar,
                0.0,  # ndot (not used in SGP4)
                0.0,  # nddot (not used in SGP4)
                obj.eccentricity,
                math.radians(obj.arg_of_pericenter),
                math.radians(obj.inclination),
                math.radians(obj.mean_anomaly),
                obj.mean_motion * (2 * math.pi / 1440.0),  # rev/day to rad/min
                math.radians(obj.ra_of_asc_node),
            )
            return sat
        else:
            logger.warning(f"Insufficient data to create Satrec for {obj.name} ({obj.norad_id})")
            return None
    except Exception as e:
        logger.warning(f"Error creating Satrec for {obj.name} ({obj.norad_id}): {e}")
        return None


def generate_timesteps(
    start: datetime,
    hours: float = PROPAGATION_WINDOW_HOURS,
    fine_step_s: int = STEP_FINE_SECONDS,
    coarse_step_s: int = STEP_COARSE_SECONDS,
    fine_hours: float = FINE_WINDOW_HOURS
) -> List[datetime]:
    """Generate timesteps with fine resolution for near-term and coarse for far-term"""
    timesteps = []
    current = start
    end = start + timedelta(hours=hours)
    fine_end = start + timedelta(hours=fine_hours)

    while current < min(fine_end, end):
        timesteps.append(current)
        current += timedelta(seconds=fine_step_s)

    while current < end:
        timesteps.append(current)
        current += timedelta(seconds=coarse_step_s)

    return timesteps


def propagate_object(
    obj: SpaceObject,
    timesteps: List[datetime]
) -> List[PositionVelocity]:
    """Propagate a single space object across all timesteps"""
    sat = create_satrec_from_object(obj)
    if sat is None:
        return []

    positions = []
    for dt in timesteps:
        try:
            jd, fr = _datetime_to_jd(dt)
            error, pos_teme, vel_teme = sat.sgp4(jd, fr)

            if error != 0:
                continue

            # Convert TEME to ECEF then to LLA
            x_ecef, y_ecef, z_ecef = _teme_to_ecef(
                pos_teme[0], pos_teme[1], pos_teme[2], dt
            )
            lat, lon, alt = _ecef_to_lla(x_ecef, y_ecef, z_ecef)

            pv = PositionVelocity(
                timestamp=dt.isoformat(),
                x_km=pos_teme[0],
                y_km=pos_teme[1],
                z_km=pos_teme[2],
                vx_km_s=vel_teme[0],
                vy_km_s=vel_teme[1],
                vz_km_s=vel_teme[2],
                lat=lat,
                lon=lon,
                alt_km=alt,
            )
            positions.append(pv)

        except Exception as e:
            logger.debug(f"Propagation error for {obj.name} at {dt}: {e}")
            continue

    return positions


def propagate_batch(
    objects: List[SpaceObject],
    timesteps: List[datetime]
) -> Dict[int, List[PositionVelocity]]:
    """
    Propagate multiple objects across all timesteps.
    Returns dict mapping norad_id -> list of PositionVelocity.
    Uses numpy vectorization where possible for performance.
    """
    results = {}

    # Convert timesteps to JD arrays for batch processing
    jd_array = np.zeros(len(timesteps))
    fr_array = np.zeros(len(timesteps))
    for i, dt in enumerate(timesteps):
        jd, fr = _datetime_to_jd(dt)
        jd_array[i] = jd
        fr_array[i] = fr

    for obj in objects:
        sat = create_satrec_from_object(obj)
        if sat is None:
            continue

        positions = []
        for i, dt in enumerate(timesteps):
            try:
                error, pos_teme, vel_teme = sat.sgp4(jd_array[i], fr_array[i])
                if error != 0:
                    continue

                x_ecef, y_ecef, z_ecef = _teme_to_ecef(
                    pos_teme[0], pos_teme[1], pos_teme[2], dt
                )
                lat, lon, alt = _ecef_to_lla(x_ecef, y_ecef, z_ecef)

                pv = PositionVelocity(
                    timestamp=dt.isoformat(),
                    x_km=pos_teme[0],
                    y_km=pos_teme[1],
                    z_km=pos_teme[2],
                    vx_km_s=vel_teme[0],
                    vy_km_s=vel_teme[1],
                    vz_km_s=vel_teme[2],
                    lat=lat,
                    lon=lon,
                    alt_km=alt,
                )
                positions.append(pv)
            except Exception:
                continue

        if positions:
            results[obj.norad_id] = positions

    logger.info(f"Propagated {len(results)} objects across {len(timesteps)} timesteps")
    return results


def get_position_at_time(
    obj: SpaceObject,
    dt: datetime
) -> Optional[PositionVelocity]:
    """Get position/velocity for a single object at a specific time"""
    positions = propagate_object(obj, [dt])
    return positions[0] if positions else None


def teme_to_3d_scene(x_km: float, y_km: float, z_km: float, scale: float = 1.0 / 6371.0) -> Tuple[float, float, float]:
    """
    Convert TEME coordinates to Three.js scene coordinates.
    Earth radius = 1 unit in scene. Scale factor = 1/6371.
    """
    return (x_km * scale, z_km * scale, -y_km * scale)
