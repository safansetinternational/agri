const Review = require('../models/Review');
const Booking = require('../models/Booking');
const { ErrorResponse } = require('../middleware/error');

// @desc    Create review
// @route   POST /api/reviews
// @access  Private
exports.createReview = async (req, res, next) => {
  try {
    const { booking: bookingId, rating, detailedRatings, title, comment } = req.body;

    // Get booking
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
    let reviewee;
    let equipment = null;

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

    // Check if already reviewed
    const existingReview = await Review.findOne({
      booking: bookingId,
      reviewer: req.user.id
    });

    if (existingReview) {
      return res.status(400).json({
        success: false,
        message: 'You have already reviewed this booking'
      });
    }

    // Create review
    const review = await Review.create({
      booking: bookingId,
      reviewer: req.user.id,
      reviewee,
      equipment,
      rating,
      detailedRatings,
      title,
      comment
    });

    // Update booking with review reference
    if (req.user.id === booking.farmer.toString()) {
      booking.farmerReview = review._id;
    } else {
      booking.ownerReview = review._id;
    }
    await booking.save();

    const populatedReview = await Review.findById(review._id)
      .populate('reviewer', 'name profileImage')
      .populate('reviewee', 'name')
      .populate('equipment', 'name type');

    res.status(201).json({
      success: true,
      message: 'Review submitted successfully',
      data: populatedReview
    });
  } catch (error) {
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
