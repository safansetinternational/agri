const express = require('express');
const {
  createBooking,
  getMyBookings,
  getBooking,
  respondToBooking,
  updateBookingStatus,
  cancelBooking,
  completeBooking,
  getBookingStats,
  ownerRespondToMultiEquipment,
  farmerSelectOwner
} = require('../controllers/bookingController');
const {
  submitCounterOffer,
  acceptOffer,
  rejectOffer,
  getOfferHistory
} = require('../controllers/negotiationController');
const { protect, authorize } = require('../middleware/auth');
const { bookingValidation, idValidation, validate } = require('../middleware/validation');
const upload = require('../middleware/upload');

const router = express.Router();

// All routes are protected
router.use(protect);

// Farmer can create bookings with image uploads
router.post(
  '/',
  authorize('farmer', 'admin'),
  upload.array('areaImages', 10), // Accept up to 10 images
  createBooking
);

// Get all bookings for current user
router.get('/', getMyBookings);

// Get booking statistics
router.get('/stats', getBookingStats);

// Get single booking
router.get('/:id', idValidation, validate, getBooking);

// Owner responds to booking
router.put(
  '/:id/respond',
  authorize('owner', 'admin'),
  idValidation,
  validate,
  respondToBooking
);

// Update booking status
router.put('/:id/status', idValidation, validate, updateBookingStatus);

// Cancel booking
router.put('/:id/cancel', idValidation, validate, cancelBooking);

// Complete booking (owner)
router.put(
  '/:id/complete',
  authorize('owner', 'admin'),
  idValidation,
  validate,
  completeBooking
);

// ── Negotiation routes ──────────────────────────────────────────────────────

// Get full offer history (farmer or owner)
router.get('/:id/offers', idValidation, validate, getOfferHistory);

// Owner submits a counter-offer
router.post(
  '/:id/negotiate',
  authorize('owner', 'admin'),
  idValidation,
  validate,
  submitCounterOffer
);

// Farmer accepts one counter-offer (locks in final price)
router.post(
  '/:id/accept-offer',
  authorize('farmer', 'admin'),
  idValidation,
  validate,
  acceptOffer
);

// Farmer rejects a specific counter-offer
router.post(
  '/:id/reject-offer',
  authorize('farmer', 'admin'),
  idValidation,
  validate,
  rejectOffer
);

// ── Multi-Equipment Booking routes ─────────────────────────────────────────

// Owner accepts/rejects multi-equipment request
router.post(
  '/:id/owner-response',
  authorize('owner', 'admin'),
  idValidation,
  validate,
  ownerRespondToMultiEquipment
);

// Farmer selects winning owner from accepted responses
router.post(
  '/:id/select-owner',
  authorize('farmer', 'admin'),
  idValidation,
  validate,
  farmerSelectOwner
);

module.exports = router;
