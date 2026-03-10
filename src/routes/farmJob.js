const express = require('express');
const router = express.Router();
const {
  createFarmJobRequest,
  getAllFarmJobs,
  getFarmJobById,
  getJobOffers,
  makeOffer,
  acceptOffer,
  rejectOffer,
  updateJobStatus,
  cancelFarmJob
} = require('../controllers/farmJobController');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');

// Farm job request (Farmer selects category, not specific equipment)
router.post('/request', protect, upload.array('areaImages', 10), createFarmJobRequest);

// Get all farm jobs (with filtering)
router.get('/', protect, getAllFarmJobs);

// Get farm job by ID
router.get('/:id', protect, getFarmJobById);

// Get all offers for a farm job (for farmer to see)
router.get('/:id/offers', protect, getJobOffers);

// Owner makes offer
router.post('/:id/offers', protect, makeOffer);

// Farmer accepts offer
router.post('/:id/accept', protect, acceptOffer);

// Farmer rejects offer
router.post('/:id/reject', protect, rejectOffer);

// Update job status (arrival, start, completion, payment)
router.put('/:id/status', protect, updateJobStatus);

// Cancel job
router.delete('/:id', protect, cancelFarmJob);

module.exports = router;
