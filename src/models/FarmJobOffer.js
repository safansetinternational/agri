const mongoose = require('mongoose');

const farmJobOfferSchema = new mongoose.Schema({
  farmJob: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'FarmJob',
    required: true
  },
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
  offeredPrice: {
    type: Number,
    required: true
  },
  priceBreakdown: {
    equipmentCost: Number,
    operatorCost: Number,
    transportCost: Number,
    totalCost: Number
  },
  message: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected', 'expired'],
    default: 'pending'
  },
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours from now
  }
}, {
  timestamps: true
});

// Index for quick lookups
farmJobOfferSchema.index({ farmJob: 1, status: 1 });
farmJobOfferSchema.index({ owner: 1, status: 1 });

module.exports = mongoose.model('FarmJobOffer', farmJobOfferSchema);
