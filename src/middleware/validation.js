const { body, param, validationResult } = require('express-validator');

// Handle validation errors
exports.validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }
  next();
};

// User validation rules
exports.registerValidation = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Please provide a valid email'),
  body('phone').matches(/^[0-9]{10,15}$/).withMessage('Please provide a valid phone number'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('role').optional().isIn(['farmer', 'owner']).withMessage('Invalid role')
];

exports.loginValidation = [
  body('email').isEmail().withMessage('Please provide a valid email'),
  body('password').notEmpty().withMessage('Password is required')
];

// Equipment validation rules
exports.equipmentValidation = [
  body('name').trim().notEmpty().withMessage('Equipment name is required'),
  body('type').isIn(['tractor', 'harvester', 'plough', 'seeder', 'sprayer', 'cultivator', 'rotavator', 'thresher', 'other'])
    .withMessage('Invalid equipment type'),
  body('brand').trim().notEmpty().withMessage('Brand is required'),
  body('model').trim().notEmpty().withMessage('Model is required'),
  body('year').isInt({ min: 1950, max: new Date().getFullYear() + 1 }).withMessage('Invalid year'),
  body('horsePower').isFloat({ min: 1 }).withMessage('Horse power must be a positive number'),
  body('pricing.hourlyRate').isFloat({ min: 0 }).withMessage('Hourly rate must be a positive number'),
  body('pricing.dailyRate').isFloat({ min: 0 }).withMessage('Daily rate must be a positive number'),
  body('pricing.perAcreRate').isFloat({ min: 0 }).withMessage('Per acre rate must be a positive number'),
  body('serviceRadius').isFloat({ min: 1 }).withMessage('Service radius must be at least 1 km')
];

// Booking validation rules
exports.bookingValidation = [
  body('equipment').isMongoId().withMessage('Invalid equipment ID'),
  body('farmDetails.areaInAcres').isFloat({ min: 0.1 }).withMessage('Farm area must be at least 0.1 acres'),
  body('farmDetails.soilType').isIn(['clay', 'loam', 'sandy', 'silt', 'peat', 'chalk', 'mixed'])
    .withMessage('Invalid soil type'),
  body('farmDetails.location.coordinates').isArray({ min: 2, max: 2 })
    .withMessage('Location coordinates must be [longitude, latitude]'),
  body('farmDetails.location.address').trim().notEmpty().withMessage('Farm address is required'),
  body('serviceType').isIn(['ploughing', 'harrowing', 'seeding', 'spraying', 'harvesting', 'cultivation', 'other'])
    .withMessage('Invalid service type'),
  body('schedule.requestedDate').isISO8601().withMessage('Invalid date format'),
  body('schedule.estimatedHours').optional().isFloat({ min: 1 }).withMessage('Estimated hours must be at least 1')
];

// Review validation rules
exports.reviewValidation = [
  body('booking').isMongoId().withMessage('Invalid booking ID'),
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('comment').trim().notEmpty().withMessage('Comment is required')
    .isLength({ max: 1000 }).withMessage('Comment cannot exceed 1000 characters')
];

// ID parameter validation
exports.idValidation = [
  param('id').isMongoId().withMessage('Invalid ID format')
];
