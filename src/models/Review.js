const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  booking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking'
  },
  farmJob: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'FarmJob'
  },
  reviewer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  reviewee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  equipment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Equipment'
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  // Detailed ratings
  detailedRatings: {
    equipment: {
      type: Number,
      min: 1,
      max: 5
    },
    service: {
      type: Number,
      min: 1,
      max: 5
    },
    communication: {
      type: Number,
      min: 1,
      max: 5
    },
    punctuality: {
      type: Number,
      min: 1,
      max: 5
    },
    value: {
      type: Number,
      min: 1,
      max: 5
    }
  },
  title: {
    type: String,
    maxlength: 100
  },
  comment: {
    type: String,
    maxlength: 1000
  },
  images: [{
    url: String,
    public_id: String
  }],
  helpful: {
    count: {
      type: Number,
      default: 0
    },
    users: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }]
  },
  response: {
    comment: String,
    respondedAt: Date
  },
  isVerified: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Ensure one review per user per booking/job
// Note: Uniqueness is validated in the controller to support both bookings and farm jobs
reviewSchema.index({ booking: 1, reviewer: 1 });
reviewSchema.index({ farmJob: 1, reviewer: 1 });

// Update user and equipment ratings after review
reviewSchema.statics.updateRatings = async function(revieweeId, equipmentId) {
  const User = mongoose.model('User');
  const Equipment = mongoose.model('Equipment');
  
  // Update user rating
  const userStats = await this.aggregate([
    { $match: { reviewee: revieweeId } },
    {
      $group: {
        _id: null,
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 }
      }
    }
  ]);

  if (userStats.length > 0) {
    await User.findByIdAndUpdate(revieweeId, {
      'rating.average': Math.round(userStats[0].avgRating * 10) / 10,
      'rating.count': userStats[0].count
    });
  }

  // Update equipment rating if provided
  if (equipmentId) {
    const equipmentStats = await this.aggregate([
      { $match: { equipment: equipmentId } },
      {
        $group: {
          _id: null,
          avgRating: { $avg: '$rating' },
          count: { $sum: 1 }
        }
      }
    ]);

    if (equipmentStats.length > 0) {
      await Equipment.findByIdAndUpdate(equipmentId, {
        'rating.average': Math.round(equipmentStats[0].avgRating * 10) / 10,
        'rating.count': equipmentStats[0].count
      });
    }
  }
};

// Update ratings after save
reviewSchema.post('save', async function() {
  await this.constructor.updateRatings(this.reviewee, this.equipment);
});

module.exports = mongoose.model('Review', reviewSchema);
