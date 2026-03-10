const mongoose = require('mongoose');

const farmJobSchema = new mongoose.Schema({
  // Linked relations
  farmer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Farmer is required']
  },
  farmOwner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  equipment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Equipment'
  },
  category: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'FarmCategory',
    required: [true, 'Category is required']
  },

  // Farm location
  farmLocation: {
    address: {
      type: String,
      required: [true, 'Farm address is required']
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: [true, 'Farm coordinates are required'],
      validate: {
        validator: function(v) {
          return v.length === 2;
        },
        message: 'Coordinates must be an array of [longitude, latitude]'
      }
    }
  },

  // Job details
  acreage: {
    type: Number,
    required: [true, 'Acreage is required'],
    default: 1
  },
  estimatedDuration: {
    type: Number,
    default: 8 // hours
  },

  // Pricing
  estimatedPrice: {
    type: Number,
    default: 0.01
  },
  suggestedPrice: {
    type: Number,
    default: 0.01
  },
  farmerOfferPrice: {
    type: Number
  },
  actualJobPrice: {
    type: Number,
    default: 0.01
  },

  // Job description
  jobDescription: {
    type: String,
    required: [true, 'Job description is required']
  },
  specialRequirements: {
    type: String,
    default: ''
  },

  // Additional details
  cropType: String,
  soilType: String,
  operationType: String,

  // Job state
  isCompleted: {
    type: Boolean,
    default: false
  },
  isAccepted: {
    type: Boolean,
    default: false
  },
  isPaymentDone: {
    type: Boolean,
    default: false
  },
  farmerArrived: {
    type: Boolean,
    default: false
  },
  ownerConfirmed: {
    type: Boolean,
    default: false
  },

  state: {
    type: String,
    enum: [
      'requested',      // Initial state when farmer creates job
      'negotiating',    // Offers are being exchanged
      'accepted',       // Farmer accepted an offer (also used as 'matched')
      'on_the_way',     // Owner is traveling to farm
      'arrived',        // Owner arrived at farm
      'in_progress',    // Work has started
      'completed',      // Job finished
      'cancelled'       // Job was cancelled
    ],
    default: 'requested'
  },

  // Timestamps
  startTime: Date,
  endTime: Date,
  actualDuration: {
    type: Number,
    default: 0
  },

  // Rating
  rating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },

  // Review references
  farmerReview: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Review'
  },
  ownerReview: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Review'
  },

  // Owner contact
  ownerPhone: String,

  // Images
  areaImages: [{
    type: String
  }]
}, {
  timestamps: true
});

// Index for geospatial queries
farmJobSchema.index({ 'farmLocation.coordinates': '2dsphere' });

module.exports = mongoose.model('FarmJob', farmJobSchema);
