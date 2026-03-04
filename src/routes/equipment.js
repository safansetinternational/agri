const express = require('express');
const {
  getAllEquipment,
  getEquipment,
  createEquipment,
  updateEquipment,
  deleteEquipment,
  getMyEquipment,
  updateAvailability
} = require('../controllers/equipmentController');
const { protect, authorize } = require('../middleware/auth');
const { equipmentValidation, idValidation, validate } = require('../middleware/validation');

const router = express.Router();

// Public routes
router.get('/', getAllEquipment);
router.get('/:id', idValidation, validate, getEquipment);

// Protected routes - Owner only
router.post(
  '/',
  protect,
  authorize('owner', 'admin'),
  equipmentValidation,
  validate,
  createEquipment
);

router.put(
  '/:id',
  protect,
  authorize('owner', 'admin'),
  idValidation,
  validate,
  updateEquipment
);

router.delete(
  '/:id',
  protect,
  authorize('owner', 'admin'),
  idValidation,
  validate,
  deleteEquipment
);

router.get(
  '/owner/my-equipment',
  protect,
  authorize('owner', 'admin'),
  getMyEquipment
);

router.put(
  '/:id/availability',
  protect,
  authorize('owner', 'admin'),
  idValidation,
  validate,
  updateAvailability
);

module.exports = router;
