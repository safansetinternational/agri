const mongoose = require('mongoose');

const equipmentSchema = new mongoose.Schema({
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: [true, 'Please provide equipment name'],
    trim: true
  },
  type: {
    type: String,
    required: [true, 'Please specify equipment type'],
    enum: [
      'tractor',
      'harvester',
      'plough',
      'seeder',
      'sprayer',
      'cultivator',
      'rotavator',
      'thresher',
      'other'
    ]
  },
  category: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'FarmCategory'
  },
  brand: {
    type: String,
    required: true
  },
  model: {
    type: String,
    required: true
  },
  year: {
    type: Number,
    required: true,
    min: 1950,
    max: new Date().getFullYear() + 1
  },
  horsePower: {
    type: Number,
    required: [true, 'Please specify horsepower']
  },
  fuelType: {
    type: String,
    enum: ['diesel', 'petrol', 'electric', 'hybrid'],
    default: 'diesel'
  },
  specifications: {
    engineCapacity: String,
    transmissionType: String,
    hydraulicCapacity: String,
    ptoType: String,
    weight: Number,
    dimensions: {
      length: Number,
      width: Number,
      height: Number
    }
  },
  features: [String],
  attachments: [String], // e.g., plough, rotavator, etc.
  
  // Pricing
  pricing: {
    hourlyRate: {
      type: Number,
      required: true
    },
    dailyRate: {
      type: Number,
      required: true
    },
    perAcreRate: {
      type: Number,
      required: true
    },
    operatorIncluded: {
      type: Boolean,
      default: false
    },
    operatorCharge: {
      type: Number,
      default: 0
    },
    fuelIncluded: {
      type: Boolean,
      default: false
    },
    transportCharge: {
      type: Number,
      default: 0
    },
    minimumHours: {
      type: Number,
      default: 4
    }
  },

  // Availability
  availability: {
    status: {
      type: String,
      enum: ['available', 'rented', 'maintenance', 'unavailable'],
      default: 'available'
    },
    availableFrom: Date,
    availableTo: Date,
    workingDays: {
      type: [String],
      enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
      default: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    },
    workingHours: {
      start: {
        type: String,
        default: '06:00'
      },
      end: {
        type: String,
        default: '18:00'
      }
    }
  },

  // Location
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number] // [longitude, latitude]
    },
    address: String,
    city: String,
    state: String,
    country: String,
    zipCode: String
  },
  serviceRadius: {
    type: Number,
    default: 50, // km
    required: true
  },

  // Condition
  condition: {
    type: String,
    enum: ['excellent', 'good', 'fair', 'poor'],
    default: 'good'
  },
  lastMaintenanceDate: Date,
  
  // Images
  images: [{
    url: String,
    public_id: String
  }],
  
  // Documents
  documents: {
    registrationCertificate: String,
    insurance: String,
    fitnessCertificate: String
  },

  // Performance metrics
  rating: {
    average: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    count: {
      type: Number,
      default: 0
    }
  },
  totalBookings: {
    type: Number,
    default: 0
  },
  
  // Operational requirements
  suitableFor: {
    soilTypes: {
      type: [String],
      enum: ['clay', 'loam', 'sandy', 'silt', 'peat', 'chalk', 'all'],
      default: ['all']
    },
    crops: [String],
    operations: [String] // e.g., ploughing, harrowing, seeding
  },

  isActive: {
    type: Boolean,
    default: true
  },
  isVerified: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Index for geospatial queries
equipmentSchema.index({ 'location.coordinates': '2dsphere' });

// Virtual for calculating efficiency
equipmentSchema.virtual('efficiency').get(function() {
  if (this.totalBookings === 0) return 0;
  return (this.rating.average * this.totalBookings) / 100;
});

module.exports = mongoose.model('Equipment', equipmentSchema);
