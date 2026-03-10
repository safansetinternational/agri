const mongoose = require('mongoose');

const farmCategorySchema = new mongoose.Schema({
  categoryName: {
    type: String,
    required: [true, 'Please provide a category name'],
    unique: true,
    trim: true,
    lowercase: true
  },
  description: {
    type: String,
    required: [true, 'Please provide a description']
  },
  baseRate: {
    type: Number,
    required: [true, 'Please provide a base rate'],
    default: 0
  },
  ratePerHour: {
    type: Number,
    required: [true, 'Please provide rate per hour'],
    default: 0
  },
  ratePerAcre: {
    type: Number,
    default: 0
  },
  estimatedDuration: {
    type: Number,
    default: 8 // hours
  },
  iconUrl: {
    type: String,
    default: 'default-category-icon.png'
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('FarmCategory', farmCategorySchema);
