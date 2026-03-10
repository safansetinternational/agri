const Review = require('../models/Review');
const Booking = require('../models/Booking');
const FarmJob = require('../models/FarmJob');
const { ErrorResponse } = require('../middleware/error');

// @desc    Create review
// @route   POST /api/reviews
// @access  Private
exports.createReview = async (req, res, next) => {
  try {
    const {
      booking: bookingId,
      jobId,
      ratedUser,
      rating,
      review,
      detailedRatings,
      title,
      comment
    } = req.body;

    let job = null;
    let reviewee = null;
    let equipment = null;
    let isFarmJob = false;

    // Check if this is a farm job review (new format)
    if (jobId || ratedUser) {
      isFarmJob = true;
      const farmJob = await FarmJob.findById(jobId)
        .populate('farmer', '_id name email')
        .populate('farmOwner', '_id name email')
        .populate('equipment', '_id name model');

      if (!farmJob) {
        return res.status(404).json({
          success: false,
          message: 'Farm job not found'
        });
      }

      // Check if job is completed
      if (farmJob.state !== 'completed' && !farmJob.isCompleted) {
        return res.status(400).json({
          success: false,
          message: 'Can only review completed jobs'
        });
      }

      // Determine reviewee based on user role
      if (req.user.id === farmJob.farmer._id.toString()) {
        // Farmer reviewing owner
        reviewee = farmJob.farmOwner?._id;
        equipment = farmJob.equipment?._id;
      } else if (req.user.id === farmJob.farmOwner?._id?.toString()) {
        // Owner reviewing farmer
        reviewee = farmJob.farmer._id;
      } else {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to review this job'
        });
      }

      job = farmJob;

    } else {
      // Original booking review (old format)
      const booking = await Booking.findById(bookingId);

      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Booking not found'
        });
      }

      // Check if booking is completed
      if (booking.status !== 'completed') {
        return res.status(400).json({
          success: false,
          message: 'Can only review completed bookings'
        });
      }

      // Determine reviewee based on reviewer role
      if (req.user.id === booking.farmer.toString()) {
        // Farmer reviewing owner/equipment
        reviewee = booking.owner;
        equipment = booking.equipment;
      } else if (req.user.id === booking.owner.toString()) {
        // Owner reviewing farmer
        reviewee = booking.farmer;
      } else {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to review this booking'
        });
      }

      job = booking;
    }

    // Check if already reviewed
    const existingReview = await Review.findOne({
      [isFarmJob ? 'farmJob' : 'booking']: job._id,
      reviewer: req.user.id
    });

    if (existingReview) {
      return res.status(400).json({
        success: false,
        message: isFarmJob ? 'You have already reviewed this job' : 'You have already reviewed this booking'
      });
    }

    // Create review
    const reviewData = {
      reviewer: req.user.id,
      reviewee,
      equipment,
      rating,
      detailedRatings,
      title,
      comment: comment || review // Support both 'comment' and 'review' field names
    };

    if (isFarmJob) {
      reviewData.farmJob = job._id;
    } else {
      reviewData.booking = job._id;
    }

    const reviewDoc = await Review.create(reviewData);

    // Update job/booking with review reference
    if (isFarmJob) {
      if (req.user.id === job.farmer._id.toString()) {
        job.farmerReview = reviewDoc._id;
      } else {
        job.ownerReview = reviewDoc._id;
      }
      await job.save();
    } else {
      if (req.user.id === job.farmer.toString()) {
        job.farmerReview = reviewDoc._id;
      } else {
        job.ownerReview = reviewDoc._id;
      }
      await job.save();
    }

    const populatedReview = await Review.findById(reviewDoc._id)
      .populate('reviewer', 'name profileImage')
      .populate('reviewee', 'name')
      .populate('equipment', 'name type');

    console.log('⭐ ========================================');
    console.log('⭐ REVIEW CREATED SUCCESSFULLY');
    console.log(`⭐ Reviewer: ${req.user.id}`);
    console.log(`⭐ Reviewee: ${reviewee}`);
    console.log(`⭐ Rating: ${rating} stars`);
    console.log(`⭐ Is Farm Job: ${isFarmJob}`);
    console.log('⭐ ========================================');

    res.status(201).json({
      success: true,
      message: 'Review submitted successfully',
      data: populatedReview
    });
  } catch (error) {
    console.error('❌ Error creating review:', error);
    next(error);
  }
};

// @desc    Get reviews for a user
// @route   GET /api/reviews/user/:userId
// @access  Public
exports.getUserReviews = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const startIndex = (page - 1) * limit;

    const total = await Review.countDocuments({ reviewee: req.params.userId });
    const reviews = await Review.find({ reviewee: req.params.userId })
      .populate('reviewer', 'name profileImage')
      .populate('equipment', 'name type brand model')
      .sort('-createdAt')
      .skip(startIndex)
      .limit(limit);

    const pagination = {
      current: page,
      totalPages: Math.ceil(total / limit),
      totalResults: total
    };

    res.status(200).json({
      success: true,
      count: reviews.length,
      pagination,
      data: reviews
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get reviews for equipment
// @route   GET /api/reviews/equipment/:equipmentId
// @access  Public
exports.getEquipmentReviews = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const startIndex = (page - 1) * limit;

    const total = await Review.countDocuments({ equipment: req.params.equipmentId });
    const reviews = await Review.find({ equipment: req.params.equipmentId })
      .populate('reviewer', 'name profileImage')
      .sort('-createdAt')
      .skip(startIndex)
      .limit(limit);

    const pagination = {
      current: page,
      totalPages: Math.ceil(total / limit),
      totalResults: total
    };

    res.status(200).json({
      success: true,
      count: reviews.length,
      pagination,
      data: reviews
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Mark review as helpful
// @route   PUT /api/reviews/:id/helpful
// @access  Private
exports.markHelpful = async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.id);

    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Review not found'
      });
    }

    // Check if user already marked as helpful
    if (review.helpful.users.includes(req.user.id)) {
      return res.status(400).json({
        success: false,
        message: 'You have already marked this review as helpful'
      });
    }

    review.helpful.users.push(req.user.id);
    review.helpful.count += 1;
    await review.save();

    res.status(200).json({
      success: true,
      message: 'Review marked as helpful',
      data: review
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Respond to review (for reviewee)
// @route   PUT /api/reviews/:id/respond
// @access  Private
exports.respondToReview = async (req, res, next) => {
  try {
    const { comment } = req.body;
    const review = await Review.findById(req.params.id);

    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Review not found'
      });
    }

    // Check if user is the reviewee
    if (review.reviewee.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Only the reviewee can respond to this review'
      });
    }

    review.response = {
      comment,
      respondedAt: new Date()
    };
    await review.save();

    res.status(200).json({
      success: true,
      message: 'Response added successfully',
      data: review
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get my reviews (reviews I've written)
// @route   GET /api/reviews/my-reviews
// @access  Private
exports.getMyReviews = async (req, res, next) => {
  try {
    const reviews = await Review.find({ reviewer: req.user.id })
      .populate('reviewee', 'name')
      .populate('equipment', 'name type')
      .populate('booking')
      .sort('-createdAt');

    res.status(200).json({
      success: true,
      count: reviews.length,
      data: reviews
    });
  } catch (error) {
    next(error);
  }
};
