const express = require('express');
const {
  createReview,
  getUserReviews,
  getEquipmentReviews,
  markHelpful,
  respondToReview,
  getMyReviews
} = require('../controllers/reviewController');
const { protect } = require('../middleware/auth');
const { reviewValidation, idValidation, validate } = require('../middleware/validation');

const router = express.Router();

// Public routes
router.get('/user/:userId', idValidation, validate, getUserReviews);
router.get('/equipment/:equipmentId', idValidation, validate, getEquipmentReviews);

// Protected routes
router.use(protect);

router.post('/', reviewValidation, validate, createReview);
router.get('/my-reviews', getMyReviews);
router.put('/:id/helpful', idValidation, validate, markHelpful);
router.put('/:id/respond', idValidation, validate, respondToReview);

module.exports = router;
