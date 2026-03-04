const { getDistance } = require('geolib');

/**
 * Calculate booking price based on multiple factors
 */
class PricingCalculator {
  constructor() {
    // Base multipliers
    this.soilTypeMultipliers = {
      'clay': 1.3,      // Harder to work with
      'loam': 1.0,      // Standard
      'sandy': 0.9,     // Easier
      'silt': 1.1,
      'peat': 1.2,
      'chalk': 1.15,
      'mixed': 1.1
    };

    this.terrainMultipliers = {
      'flat': 1.0,
      'slightly-sloped': 1.15,
      'hilly': 1.3,
      'rocky': 1.5
    };

    this.soilConditionMultipliers = {
      'dry': 1.0,
      'moist': 1.05,
      'wet': 1.2,
      'waterlogged': 1.4
    };

    this.urgencyMultipliers = {
      'same-day': 1.5,
      'next-day': 1.3,
      'within-week': 1.1,
      'normal': 1.0
    };
  }

  /**
   * Calculate total booking price
   * @param {Object} params - Pricing parameters
   * @returns {Object} Price breakdown
   */
  calculatePrice(params) {
    const {
      equipment,
      farmDetails,
      schedule,
      requirements,
      distance
    } = params;

    let pricing = {
      basePrice: 0,
      areaCharge: 0,
      hourlyCharge: 0,
      distanceCharge: 0,
      operatorCharge: 0,
      fuelCharge: 0,
      soilDifficultyCharge: 0,
      terrainCharge: 0,
      urgencyCharge: 0,
      discounts: 0,
      subtotal: 0,
      tax: 0,
      totalPrice: 0
    };

    // 1. Calculate base charges
    const estimatedHours = schedule.estimatedHours || this.estimateHours(
      farmDetails.areaInAcres,
      equipment.type
    );

    // Area-based charge
    pricing.areaCharge = farmDetails.areaInAcres * equipment.pricing.perAcreRate;

    // Hourly charge
    pricing.hourlyCharge = estimatedHours * equipment.pricing.hourlyRate;

    // Use the higher of area or hourly charge as base
    pricing.basePrice = Math.max(pricing.areaCharge, pricing.hourlyCharge);

    // 2. Distance charge
    if (distance && distance.value) {
      pricing.distanceCharge = this.calculateDistanceCharge(
        distance.value,
        equipment.pricing.transportCharge
      );
    }

    // 3. Operator charge
    if (requirements.operatorNeeded && equipment.pricing.operatorIncluded === false) {
      pricing.operatorCharge = estimatedHours * equipment.pricing.operatorCharge;
    }

    // 4. Fuel charge
    if (!requirements.fuelProvided && !equipment.pricing.fuelIncluded) {
      pricing.fuelCharge = this.estimateFuelCost(
        farmDetails.areaInAcres,
        estimatedHours,
        equipment.horsePower
      );
    }

    // 5. Soil difficulty charge
    const soilMultiplier = this.soilTypeMultipliers[farmDetails.soilType] || 1.0;
    if (soilMultiplier > 1.0) {
      pricing.soilDifficultyCharge = pricing.basePrice * (soilMultiplier - 1.0);
    }

    // 6. Terrain charge
    const terrainMultiplier = this.terrainMultipliers[farmDetails.terrainType] || 1.0;
    if (terrainMultiplier > 1.0) {
      pricing.terrainCharge = pricing.basePrice * (terrainMultiplier - 1.0);
    }

    // 7. Soil condition charge
    const conditionMultiplier = this.soilConditionMultipliers[farmDetails.currentCondition] || 1.0;
    if (conditionMultiplier > 1.0) {
      pricing.soilDifficultyCharge += pricing.basePrice * (conditionMultiplier - 1.0);
    }

    // 8. Urgency charge
    const urgency = this.calculateUrgency(schedule.requestedDate);
    const urgencyMultiplier = this.urgencyMultipliers[urgency] || 1.0;
    if (urgencyMultiplier > 1.0) {
      pricing.urgencyCharge = pricing.basePrice * (urgencyMultiplier - 1.0);
    }

    // 9. Calculate subtotal
    pricing.subtotal = 
      pricing.basePrice +
      pricing.distanceCharge +
      pricing.operatorCharge +
      pricing.fuelCharge +
      pricing.soilDifficultyCharge +
      pricing.terrainCharge +
      pricing.urgencyCharge;

    // 10. Apply discounts (can be based on area, loyalty, etc.)
    pricing.discounts = this.calculateDiscounts(farmDetails.areaInAcres, pricing.subtotal);
    pricing.subtotal -= pricing.discounts;

    // 11. Add tax (if applicable)
    pricing.tax = pricing.subtotal * 0.0; // Adjust tax rate as needed

    // 12. Calculate total
    pricing.totalPrice = Math.round(pricing.subtotal + pricing.tax);

    return pricing;
  }

  /**
   * Estimate working hours based on area and equipment type
   */
  estimateHours(areaInAcres, equipmentType) {
    // Average acres per hour based on equipment type
    const acresPerHour = {
      'tractor': 2.5,
      'harvester': 3.0,
      'plough': 2.0,
      'seeder': 3.5,
      'sprayer': 5.0,
      'cultivator': 2.5,
      'rotavator': 2.0,
      'thresher': 1.5,
      'other': 2.0
    };

    const rate = acresPerHour[equipmentType] || 2.0;
    const hours = Math.ceil(areaInAcres / rate);
    
    // Add buffer time for setup and breaks
    return hours + Math.ceil(hours * 0.2);
  }

  /**
   * Calculate distance-based transport charge
   */
  calculateDistanceCharge(distanceInKm, baseTransportCharge) {
    const ratePerKm = parseFloat(process.env.DISTANCE_RATE_PER_KM) || 5;
    
    if (distanceInKm <= 10) {
      return baseTransportCharge || 0;
    }
    
    // Charge for distance beyond 10km
    const additionalDistance = distanceInKm - 10;
    return (baseTransportCharge || 0) + (additionalDistance * ratePerKm);
  }

  /**
   * Estimate fuel cost
   */
  estimateFuelCost(areaInAcres, hours, horsePower) {
    // Rough estimate: 1 HP = 0.2 liters per hour
    const litersPerHour = (horsePower * 0.2);
    const totalLiters = litersPerHour * hours;
    const fuelPricePerLiter = 1.5; // USD, adjust as needed
    
    return Math.round(totalLiters * fuelPricePerLiter);
  }

  /**
   * Calculate urgency level
   */
  calculateUrgency(requestedDate) {
    const now = new Date();
    const requested = new Date(requestedDate);
    const hoursDiff = (requested - now) / (1000 * 60 * 60);

    if (hoursDiff < 24) return 'same-day';
    if (hoursDiff < 48) return 'next-day';
    if (hoursDiff < 168) return 'within-week';
    return 'normal';
  }

  /**
   * Calculate discounts
   */
  calculateDiscounts(areaInAcres, subtotal) {
    let discount = 0;

    // Volume discount for large areas
    if (areaInAcres > 50) {
      discount += subtotal * 0.10; // 10% discount
    } else if (areaInAcres > 20) {
      discount += subtotal * 0.05; // 5% discount
    }

    return Math.round(discount);
  }

  /**
   * Calculate distance between two coordinates
   */
  calculateDistance(coord1, coord2) {
    // coord1 and coord2 should be { latitude, longitude }
    const distance = getDistance(
      { latitude: coord1[1], longitude: coord1[0] },
      { latitude: coord2[1], longitude: coord2[0] }
    );
    
    // Convert meters to kilometers
    return {
      value: parseFloat((distance / 1000).toFixed(2)),
      calculatedAt: new Date()
    };
  }

  /**
   * Check if equipment can service the location
   */
  canServiceLocation(equipmentLocation, farmLocation, serviceRadius) {
    const distance = this.calculateDistance(
      equipmentLocation.coordinates,
      farmLocation.coordinates
    );

    return {
      canService: distance.value <= serviceRadius,
      distance: distance.value
    };
  }
}

module.exports = new PricingCalculator();
