"""
ORBITGUARD — Data Models
Pydantic models for space objects, conjunctions, maneuvers, and dashboard state.
"""

from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from enum import Enum


class ObjectType(str, Enum):
    SATELLITE = "satellite"
    DEBRIS = "debris"
    ROCKET_BODY = "rocket_body"
    UNKNOWN = "unknown"


class RiskTier(str, Enum):
    GREEN = "green"    # P < 1e-6
    AMBER = "amber"    # 1e-6 <= P < 1e-4
    RED = "red"        # P >= 1e-4


class OrbitRegime(str, Enum):
    LEO = "LEO"    # 160-2000 km
    MEO = "MEO"    # 2000-35786 km
    GEO = "GEO"    # ~35786 km


class PositionVelocity(BaseModel):
    """Position and velocity at a specific time in TEME frame"""
    timestamp: str
    x_km: float
    y_km: float
    z_km: float
    vx_km_s: float
    vy_km_s: float
    vz_km_s: float
    lat: Optional[float] = None
    lon: Optional[float] = None
    alt_km: Optional[float] = None


class SpaceObject(BaseModel):
    """A tracked space object (satellite or debris)"""
    norad_id: int
    name: str
    object_type: ObjectType = ObjectType.UNKNOWN
    intl_designator: Optional[str] = None
    epoch: Optional[str] = None
    mean_motion: Optional[float] = None
    eccentricity: Optional[float] = None
    inclination: Optional[float] = None
    ra_of_asc_node: Optional[float] = None
    arg_of_pericenter: Optional[float] = None
    mean_anomaly: Optional[float] = None
    bstar: Optional[float] = None
    altitude_km: Optional[float] = None
    orbit_regime: Optional[OrbitRegime] = None
    period_minutes: Optional[float] = None
    tle_line1: Optional[str] = None
    tle_line2: Optional[str] = None


class ManeuverRecommendation(BaseModel):
    """A recommended evasive maneuver"""
    burn_direction: str  # "prograde", "retrograde", "radial_in", "radial_out"
    delta_v_ms: float  # m/s
    burn_time_before_tca_min: float  # minutes before TCA to execute
    new_miss_distance_km: float
    new_probability: float
    fuel_cost_kg: float
    satellite_life_days_consumed: float
    explanation: str  # Plain-language explanation


class Conjunction(BaseModel):
    """A conjunction event between two objects"""
    id: str
    object1_id: int
    object1_name: str
    object2_id: int
    object2_name: str
    tca: str  # Time of closest approach (ISO format)
    miss_distance_km: float
    relative_velocity_km_s: float
    collision_probability: float
    risk_tier: RiskTier
    maneuver: Optional[ManeuverRecommendation] = None
    hours_from_now: float


class KesslerFragment(BaseModel):
    """A fragment generated from a simulated collision"""
    fragment_id: str
    parent_object1_id: int
    parent_object2_id: int
    altitude_km: float
    delta_v_ms: float  # Velocity perturbation magnitude


class KesslerEvent(BaseModel):
    """A Kessler cascade simulation result"""
    collision_time: str
    parent_object1: str
    parent_object2: str
    fragment_count: int
    cascade_conjunctions: List[Conjunction] = []
    fragments: List[KesslerFragment] = []
    cascade_risk_timeline: list = []  # [{time, new_conjunctions, cumulative_risk}]


class FuelBudgetEntry(BaseModel):
    """Fuel budget tracking for a satellite"""
    norad_id: int
    name: str
    total_delta_v_spent_ms: float
    maneuvers_performed: int
    fuel_remaining_percent: float
    estimated_life_days_remaining: float


class DashboardState(BaseModel):
    """Live dashboard state broadcast via WebSocket"""
    total_objects: int
    satellites_tracked: int
    debris_tracked: int
    active_conjunctions: int
    red_alerts: int
    amber_alerts: int
    green_alerts: int
    highest_risk_probability: float
    highest_risk_tier: RiskTier = RiskTier.GREEN
    pending_maneuvers: int
    last_tle_update: str
    conjunctions: List[Conjunction] = []
    timestamp: str
