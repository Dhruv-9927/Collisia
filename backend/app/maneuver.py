"""
ORBITGUARD — Maneuver Recommendation Engine
Computes minimal delta-v evasive maneuvers for high-risk conjunctions.
Reports fuel cost and satellite life impact.
"""

import math
import logging
from typing import Optional
from datetime import datetime, timezone

from app.models import ManeuverRecommendation, Conjunction, RiskTier
from app.conjunction import compute_collision_probability, SAFETY_THRESHOLD_KM

logger = logging.getLogger("orbitguard.maneuver")

# Typical satellite parameters
SATELLITE_DRY_MASS_KG = 250.0       # Typical small satellite
SATELLITE_ISP_S = 220.0             # Specific impulse (hydrazine thruster)
SATELLITE_TOTAL_DV_BUDGET_MS = 150.0  # Total delta-v budget (m/s) for station-keeping
SATELLITE_MISSION_LIFE_YEARS = 5.0
G0 = 9.80665  # Standard gravity m/s^2

# Maneuver timing
DEFAULT_BURN_LEAD_TIME_HOURS = 2.0  # Execute burn 2 hours before TCA
MIN_LEAD_TIME_HOURS = 0.5


def _fuel_mass_for_delta_v(delta_v_ms: float, dry_mass_kg: float = SATELLITE_DRY_MASS_KG,
                            isp_s: float = SATELLITE_ISP_S) -> float:
    """
    Compute fuel mass required for a given delta-v using the Tsiolkovsky rocket equation.
    Δv = Isp * g0 * ln(m_initial / m_final)
    → m_fuel = m_dry * (exp(Δv / (Isp * g0)) - 1)
    """
    if delta_v_ms <= 0:
        return 0.0
    ve = isp_s * G0  # Exhaust velocity m/s
    mass_ratio = math.exp(delta_v_ms / ve)
    fuel_kg = dry_mass_kg * (mass_ratio - 1.0)
    return fuel_kg


def _satellite_life_consumed(delta_v_ms: float) -> float:
    """
    Translate delta-v cost into days of operational satellite life consumed.
    Based on the fraction of total station-keeping budget used.
    """
    total_life_days = SATELLITE_MISSION_LIFE_YEARS * 365.25
    fraction_used = delta_v_ms / SATELLITE_TOTAL_DV_BUDGET_MS
    return fraction_used * total_life_days


def _compute_miss_distance_after_burn(
    original_miss_km: float,
    delta_v_ms: float,
    hours_before_tca: float,
    burn_direction: str
) -> float:
    """
    Estimate new miss distance after a maneuver.
    
    A prograde/retrograde burn changes the semi-major axis, causing
    the satellite to drift in the along-track direction. The displacement
    after time t is approximately:
    
    Δr ≈ (3/2) * (Δv / v_orbital) * v_orbital * t = (3/2) * Δv * t
    
    where t is in seconds and Δv in km/s.
    
    This is the Clohessy-Wiltshire relative motion approximation.
    """
    delta_v_km_s = delta_v_ms / 1000.0
    t_seconds = hours_before_tca * 3600.0

    # Along-track displacement from CW equations
    displacement_km = 1.5 * delta_v_km_s * t_seconds

    # New miss distance (approximate — assumes burn is in the conjunction plane)
    new_miss = math.sqrt(original_miss_km ** 2 + displacement_km ** 2)
    return new_miss


def compute_maneuver(conjunction: Conjunction) -> Optional[ManeuverRecommendation]:
    """
    Compute the minimum delta-v maneuver to raise miss distance above safety threshold.
    
    Strategy:
    1. Try prograde burn (most fuel-efficient for along-track separation)
    2. Try retrograde burn
    3. Select the option requiring minimum delta-v
    4. Compute fuel cost and satellite life impact
    """
    if conjunction.risk_tier == RiskTier.GREEN:
        return None

    miss_dist = conjunction.miss_distance_km
    hours_from_now = conjunction.hours_from_now

    # Determine burn lead time
    burn_lead_hours = min(
        DEFAULT_BURN_LEAD_TIME_HOURS,
        max(hours_from_now - 0.25, MIN_LEAD_TIME_HOURS)
    )

    # Binary search for minimum delta-v that achieves safety threshold
    best_dv = None
    best_direction = None
    best_new_miss = None

    for direction in ["prograde", "retrograde"]:
        # Binary search between 0 and 10 m/s
        low, high = 0.0, 10.0
        for _ in range(50):  # Bisection iterations
            mid = (low + high) / 2.0
            new_miss = _compute_miss_distance_after_burn(
                miss_dist, mid, burn_lead_hours, direction
            )
            if new_miss >= SAFETY_THRESHOLD_KM:
                high = mid
            else:
                low = mid

        required_dv = high

        if best_dv is None or required_dv < best_dv:
            best_dv = required_dv
            best_direction = direction
            best_new_miss = _compute_miss_distance_after_burn(
                miss_dist, required_dv, burn_lead_hours, direction
            )

    if best_dv is None or best_dv <= 0:
        return None

    # Compute new probability
    new_probability = compute_collision_probability(
        best_new_miss, hours_from_now
    )

    # Compute fuel cost
    fuel_kg = _fuel_mass_for_delta_v(best_dv)
    life_days = _satellite_life_consumed(best_dv)

    # Generate explanation
    explanation = _generate_explanation(
        conjunction, best_direction, best_dv, burn_lead_hours,
        miss_dist, best_new_miss, conjunction.collision_probability,
        new_probability, fuel_kg, life_days
    )

    return ManeuverRecommendation(
        burn_direction=best_direction,
        delta_v_ms=round(best_dv, 4),
        burn_time_before_tca_min=round(burn_lead_hours * 60, 1),
        new_miss_distance_km=round(best_new_miss, 3),
        new_probability=new_probability,
        fuel_cost_kg=round(fuel_kg, 4),
        satellite_life_days_consumed=round(life_days, 2),
        explanation=explanation,
    )


def _generate_explanation(
    conjunction: Conjunction,
    direction: str,
    delta_v: float,
    burn_lead_hours: float,
    old_miss: float,
    new_miss: float,
    old_prob: float,
    new_prob: float,
    fuel_kg: float,
    life_days: float,
) -> str:
    """Generate a plain-language explanation of the maneuver recommendation"""
    return (
        f"CONJUNCTION ALERT: {conjunction.object1_name} and {conjunction.object2_name} "
        f"are predicted to pass within {old_miss:.3f} km of each other "
        f"at {conjunction.tca} (in {conjunction.hours_from_now:.1f} hours).\n\n"
        f"Current collision probability: {old_prob:.2e} ({conjunction.risk_tier.value.upper()} risk)\n"
        f"Relative velocity at closest approach: {conjunction.relative_velocity_km_s:.1f} km/s\n\n"
        f"RECOMMENDED ACTION: Execute a {direction} burn of {delta_v:.3f} m/s, "
        f"{burn_lead_hours * 60:.0f} minutes before the predicted closest approach.\n\n"
        f"WHY THIS BURN: A {direction} burn adjusts the satellite's orbital period, "
        f"causing it to {'speed up' if direction == 'prograde' else 'slow down'} relative to the debris. "
        f"Over the {burn_lead_hours:.1f}-hour lead time, this creates sufficient along-track separation "
        f"to clear the conjunction.\n\n"
        f"RESULT: Miss distance increases from {old_miss:.3f} km to {new_miss:.3f} km. "
        f"Collision probability drops from {old_prob:.2e} to {new_prob:.2e}.\n\n"
        f"COST: {fuel_kg:.3f} kg of propellant ({delta_v:.3f} m/s from station-keeping budget). "
        f"This maneuver consumes approximately {life_days:.1f} days of the satellite's "
        f"operational lifetime budget."
    )


def compute_maneuvers_for_conjunctions(
    conjunctions: list,
) -> list:
    """Compute maneuvers for all non-green conjunctions"""
    for conj in conjunctions:
        if conj.risk_tier != RiskTier.GREEN:
            maneuver = compute_maneuver(conj)
            conj.maneuver = maneuver
    return conjunctions
