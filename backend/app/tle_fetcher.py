"""
ORBITGUARD — TLE Fetcher
Fetches orbital data from CelesTrak (free, no auth required).
Supports OMM JSON format with local file caching.
"""

import httpx
import json
import os
import time
import logging
from typing import List, Dict, Optional
from datetime import datetime, timezone
from pathlib import Path

from app.models import SpaceObject, ObjectType, OrbitRegime

logger = logging.getLogger("orbitguard.tle_fetcher")

# CelesTrak API base
CELESTRAK_BASE = "https://celestrak.org/NORAD/elements/gp.php"

# Cache directory
CACHE_DIR = Path(__file__).parent.parent / "cache"
CACHE_DIR.mkdir(exist_ok=True)

# Cache validity period (seconds) — 2 hours
CACHE_TTL = 7200

# TLE groups to fetch
TLE_GROUPS = {
    "stations": {
        "url_param": "GROUP=stations",
        "object_type": ObjectType.SATELLITE,
        "description": "Space stations (ISS, Tiangong, etc.)"
    },
    "starlink": {
        "url_param": "GROUP=starlink",
        "object_type": ObjectType.SATELLITE,
        "description": "SpaceX Starlink constellation"
    },
    "active": {
        "url_param": "GROUP=active",
        "object_type": ObjectType.SATELLITE,
        "description": "Active operational satellites"
    },
    "cosmos-2251-debris": {
        "url_param": "GROUP=cosmos-2251-debris",
        "object_type": ObjectType.DEBRIS,
        "description": "Cosmos 2251 collision debris"
    },
    "iridium-33-debris": {
        "url_param": "GROUP=iridium-33-debris",
        "object_type": ObjectType.DEBRIS,
        "description": "Iridium 33 collision debris"
    },
    "1999-025": {
        "url_param": "GROUP=1999-025",
        "object_type": ObjectType.DEBRIS,
        "description": "Fengyun-1C debris (2007 ASAT test)"
    },
}

# Subset of groups for quick startup (avoid downloading entire active catalog)
DEFAULT_GROUPS = ["stations", "starlink", "cosmos-2251-debris", "iridium-33-debris"]
# Starlink is huge - we limit to first N for performance
STARLINK_LIMIT = 80


def _classify_object_type(name: str, group_type: ObjectType) -> ObjectType:
    """Classify object type based on name and group"""
    name_upper = name.upper()
    if "DEB" in name_upper or "DEBRIS" in name_upper:
        return ObjectType.DEBRIS
    if "R/B" in name_upper or "ROCKET" in name_upper:
        return ObjectType.ROCKET_BODY
    if group_type == ObjectType.DEBRIS:
        return ObjectType.DEBRIS
    return group_type


def _determine_orbit_regime(mean_motion: float) -> OrbitRegime:
    """Determine orbit regime from mean motion (rev/day)"""
    if mean_motion <= 0:
        return OrbitRegime.LEO
    # Period in minutes
    period_min = 1440.0 / mean_motion
    # Approximate altitude from period using Kepler's third law
    # T = 2*pi*sqrt(a^3/mu), mu_earth = 398600.4418 km^3/s^2
    # a = (mu * (T/(2*pi))^2)^(1/3)
    import math
    mu = 398600.4418  # km^3/s^2
    T_sec = period_min * 60.0
    a_km = (mu * (T_sec / (2 * math.pi)) ** 2) ** (1.0 / 3.0)
    alt_km = a_km - 6371.0  # subtract Earth radius

    if alt_km < 2000:
        return OrbitRegime.LEO
    elif alt_km < 35000:
        return OrbitRegime.MEO
    else:
        return OrbitRegime.GEO


def _estimate_altitude(mean_motion: float) -> float:
    """Estimate altitude in km from mean motion"""
    import math
    if mean_motion <= 0:
        return 400.0
    mu = 398600.4418
    T_sec = (1440.0 / mean_motion) * 60.0
    a_km = (mu * (T_sec / (2 * math.pi)) ** 2) ** (1.0 / 3.0)
    return max(a_km - 6371.0, 0)


def _parse_omm_json(data: List[Dict], group_type: ObjectType) -> List[SpaceObject]:
    """Parse OMM JSON format from CelesTrak into SpaceObject list"""
    objects = []
    for item in data:
        try:
            norad_id = int(item.get("NORAD_CAT_ID", 0))
            name = item.get("OBJECT_NAME", f"UNKNOWN-{norad_id}")
            mean_motion = float(item.get("MEAN_MOTION", 0))
            eccentricity = float(item.get("ECCENTRICITY", 0))
            inclination = float(item.get("INCLINATION", 0))

            obj = SpaceObject(
                norad_id=norad_id,
                name=name,
                object_type=_classify_object_type(name, group_type),
                intl_designator=item.get("OBJECT_ID", ""),
                epoch=item.get("EPOCH", ""),
                mean_motion=mean_motion,
                eccentricity=eccentricity,
                inclination=inclination,
                ra_of_asc_node=float(item.get("RA_OF_ASC_NODE", 0)),
                arg_of_pericenter=float(item.get("ARG_OF_PERICENTER", 0)),
                mean_anomaly=float(item.get("MEAN_ANOMALY", 0)),
                bstar=float(item.get("BSTAR", 0)),
                altitude_km=_estimate_altitude(mean_motion),
                orbit_regime=_determine_orbit_regime(mean_motion),
                period_minutes=1440.0 / mean_motion if mean_motion > 0 else None,
                tle_line1=item.get("TLE_LINE1"),
                tle_line2=item.get("TLE_LINE2"),
            )
            objects.append(obj)
        except (ValueError, KeyError, TypeError) as e:
            logger.warning(f"Failed to parse object: {e}")
            continue
    return objects


def _get_cache_path(group_name: str) -> Path:
    """Get cache file path for a group"""
    return CACHE_DIR / f"{group_name}.json"


def _is_cache_valid(cache_path: Path) -> bool:
    """Check if cached data is still valid"""
    if not cache_path.exists():
        return False
    mtime = cache_path.stat().st_mtime
    return (time.time() - mtime) < CACHE_TTL


async def fetch_tle_group(
    group_name: str,
    force_refresh: bool = False,
    limit: Optional[int] = None
) -> List[SpaceObject]:
    """
    Fetch TLE data for a specific group from CelesTrak.
    Uses local cache to respect rate limits.
    """
    if group_name not in TLE_GROUPS:
        logger.error(f"Unknown TLE group: {group_name}")
        return []

    group_info = TLE_GROUPS[group_name]
    cache_path = _get_cache_path(group_name)

    # Check cache first (unless force refresh)
    if not force_refresh and _is_cache_valid(cache_path):
        logger.info(f"Using cached data for {group_name}")
        try:
            with open(cache_path, "r") as f:
                data = json.load(f)
            objects = _parse_omm_json(data, group_info["object_type"])
            if limit:
                objects = objects[:limit]
            return objects
        except (json.JSONDecodeError, IOError) as e:
            logger.warning(f"Cache read error for {group_name}: {e}")

    # Fetch from CelesTrak
    url = f"{CELESTRAK_BASE}?{group_info['url_param']}&FORMAT=json"
    logger.info(f"Fetching TLE data from CelesTrak: {group_name}")

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(url)
            response.raise_for_status()
            data = response.json()

            # Cache the response
            with open(cache_path, "w") as f:
                json.dump(data, f)
            logger.info(f"Cached {len(data)} objects for {group_name}")

            objects = _parse_omm_json(data, group_info["object_type"])
            if limit:
                objects = objects[:limit]
            return objects

    except httpx.HTTPError as e:
        logger.error(f"HTTP error fetching {group_name}: {e}")
        # Fall back to cache even if expired
        if cache_path.exists():
            logger.info(f"Falling back to expired cache for {group_name}")
            with open(cache_path, "r") as f:
                data = json.load(f)
            objects = _parse_omm_json(data, group_info["object_type"])
            if limit:
                objects = objects[:limit]
            return objects
        return []
    except Exception as e:
        logger.error(f"Unexpected error fetching {group_name}: {e}")
        return []


async def fetch_all_objects(
    groups: Optional[List[str]] = None,
    force_refresh: bool = False
) -> List[SpaceObject]:
    """
    Fetch all tracked objects from configured CelesTrak groups.
    Returns deduplicated list of SpaceObjects.
    """
    if groups is None:
        groups = DEFAULT_GROUPS

    all_objects: List[SpaceObject] = []
    seen_ids = set()

    for group_name in groups:
        limit = STARLINK_LIMIT if group_name == "starlink" else None
        objects = await fetch_tle_group(group_name, force_refresh=force_refresh, limit=limit)
        for obj in objects:
            if obj.norad_id not in seen_ids:
                seen_ids.add(obj.norad_id)
                all_objects.append(obj)

    logger.info(f"Total unique objects fetched: {len(all_objects)}")
    return all_objects


def get_last_update_time() -> Optional[str]:
    """Get the most recent cache update timestamp"""
    latest = 0
    for group_name in DEFAULT_GROUPS:
        cache_path = _get_cache_path(group_name)
        if cache_path.exists():
            mtime = cache_path.stat().st_mtime
            if mtime > latest:
                latest = mtime
    if latest > 0:
        return datetime.fromtimestamp(latest, tz=timezone.utc).isoformat()
    return None
