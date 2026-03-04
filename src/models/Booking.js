const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  farmer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  equipment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Equipment',
    required: false  // Made optional for type-based bookings
  },
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false  // Made optional for type-based bookings
  },

  // Type-based booking support
  equipmentType: {
    type: String,
    enum: ['tractor', 'harvester', 'plough', 'seeder', 'sprayer', 'cultivator', 'rotavator', 'thresher', 'other'],
    required: false  // Required when equipment is not specified
  },
  isTypeBased: {
    type: Boolean,
    default: false  // True when booking is by type, not specific equipment
  },

  // Multi-equipment booking support
  selectedEquipment: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Equipment'
  }],
  isMultiEquipment: {
    type: Boolean,
    default: false  // True when multiple equipment selected
  },

  // Owner responses for multi-equipment bookings
  ownerResponses: [{
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    equipment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Equipment',
      required: true
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'selected', 'not-selected'],
      default: 'pending'
    },
    offerPrice: {
      totalCost: Number,
      notes: String
    },
    respondedAt: Date,
    message: String
  }],

  // Selected owner after farmer chooses
  selectedOwner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  selectedEquipmentFinal: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Equipment'
  },
  farmerSelectedAt: Date,

  // Farm details
  farmDetails: {
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true
      },
      address: {
        type: String,
        required: true
      },
      city: String,
      state: String,
      country: {
        type: String,
        default: 'USA'
      }
    },
    areaInAcres: {
      type: Number,
      required: [true, 'Please specify farm area in acres'],
      min: [0.1, 'Area must be at least 0.1 acres']
    },
    landAreaUnit: {
      type: String,
      enum: ['acres', 'hectares', 'sqm'],
      default: 'acres'
    },
    areaImages: [{
      url: String,
      publicId: String
    }],
    soilType: {
      type: String,
      enum: ['clay', 'loam', 'sandy', 'silt', 'peat', 'chalk', 'mixed', 'black_cotton', 'red_soil', 'other']
    },
    cropType: String,
    terrainType: {
      type: String,
      enum: ['flat', 'slightly-sloped', 'hilly', 'rocky'],
      default: 'flat'
    },
    currentCondition: {
      type: String,
      enum: ['dry', 'moist', 'wet', 'waterlogged'],
      default: 'moist'
    }
  },

  // Service details
  serviceType: {
    type: String,
    enum: ['ploughing', 'harrowing', 'seeding', 'spraying', 'harvesting', 'cultivation', 'planting', 'transportation', 'other']
  },
  serviceDescription: String,
  workDescription: String,

  // Scheduling
  schedule: {
    requestedDate: {
      type: Date,
      required: true
    },
    startDate: Date,
    endDate: Date,
    estimatedHours: {
      type: Number,
      required: true
    },
    preferredTimeSlot: {
      type: String,
      enum: ['morning', 'afternoon', 'evening', 'full-day'],
      default: 'full-day'
    }
  },

  // Pricing breakdown
  pricing: {
    basePrice: Number,
    areaCharge: Number,
    hourlyCharge: Number,
    equipmentCost: Number,
    distanceCharge: Number,
    operatorCharge: Number,
    operatorCost: Number,
    fuelCharge: Number,
    transportCost: Number,
    transportCharge: Number,
    soilDifficultyCharge: Number, // Extra charge for difficult soil
    terrainCharge: Number, // Extra charge for difficult terrain
    urgencyCharge: Number, // Rush booking charge
    additionalCosts: {
      type: Number,
      default: 0
    },
    discounts: {
      type: Number,
      default: 0
    },
    subtotal: Number,
    tax: {
      type: Number,
      default: 0
    },
    totalPrice: {
      type: Number,
      required: true
    },
    notes: String
  },

  // Price negotiation
  suggestedPrice: {
    equipmentCost: Number,
    operatorCost: Number,
    transportCost: Number,
    additionalCosts: Number,
    totalCost: Number,
    notes: String
  },
  // Farmer's own willing-to-pay price submitted alongside the suggested price
  farmerOfferPrice: {
    totalCost: { type: Number, required: false },
    notes: String,
    offeredAt: { type: Date, default: Date.now }
  },
  ownerPrice: {
    equipmentCost: Number,
    operatorCost: Number,
    transportCost: Number,
    additionalCosts: Number,
    totalCost: Number,
    notes: String
  },
  finalPrice: {
    equipmentCost: Number,
    operatorCost: Number,
    transportCost: Number,
    additionalCosts: Number,
    totalCost: Number,
    notes: String
  },
  offerHistory: [{
    offeredBy: {
      type: String,
      enum: ['farmer', 'owner'],
      required: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    totalCost: { type: Number, required: true },
    notes: String,
    offeredAt: {
      type: Date,
      default: Date.now
    },
    status: {
      type: String,
      enum: ['active', 'countered', 'accepted', 'rejected'],
      default: 'active'
    }
  }],

  // Distance calculation
  distance: {
    value: Number, // in kilometers
    calculatedAt: Date
  },

  // Status tracking
  status: {
    type: String,
    enum: [
      'pending',      // Waiting for owner approval
      'approved',     // Owner approved
      'rejected',     // Owner rejected
      'confirmed',    // Payment confirmed
      'in-progress',  // Work started
      'completed',    // Work finished
      'cancelled',    // Cancelled by either party
      'disputed'      // Issue raised
    ],
    default: 'pending'
  },

  // Additional requirements
  requirements: {
    operatorNeeded: {
      type: Boolean,
      default: true
    },
    fuelProvided: {
      type: Boolean,
      default: false
    },
    additionalEquipment: [String],
    specialInstructions: String
  },

  // Payment tracking
  payment: {
    method: {
      type: String,
      enum: ['cash', 'mobile-money', 'bank-transfer', 'card'],
      default: 'cash'
    },
    status: {
      type: String,
      enum: ['pending', 'partial', 'completed', 'refunded'],
      default: 'pending'
    },
    paidAmount: {
      type: Number,
      default: 0
    },
    transactionId: String,
    paidAt: Date
  },

  // Approval/Rejection
  ownerResponse: {
    status: String,
    message: String,
    respondedAt: Date
  },

  // Completion details
  completion: {
    actualHours: Number,
    actualStartTime: Date,
    actualEndTime: Date,
    fuelUsed: Number,
    notesFromOperator: String,
    notesFromFarmer: String,
    completedAt: Date
  },

  // Reviews (populated after completion)
  farmerReview: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Review'
  },
  ownerReview: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Review'
  },

  // Cancellation
  cancellation: {
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reason: String,
    cancelledAt: Date,
    refundAmount: Number
  },

  // Tracking
  notes: String,
  history: [{
    status: String,
    note: String,
    timestamp: {
      type: Date,
      default: Date.now
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  }]
}, {
  timestamps: true
});

// Index for efficient querying
bookingSchema.index({ farmer: 1, status: 1 });
bookingSchema.index({ owner: 1, status: 1 });
bookingSchema.index({ equipment: 1, status: 1 });
bookingSchema.index({ 'schedule.requestedDate': 1 });

// Add to history before saving
bookingSchema.pre('save', function(next) {
  if (this.isModified('status')) {
    this.history.push({
      status: this.status,
      timestamp: new Date()
    });
  }
  next();
});

module.exports = mongoose.model('Booking', bookingSchema);
