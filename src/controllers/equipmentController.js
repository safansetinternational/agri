const Equipment = require('../models/Equipment');
const { ErrorResponse } = require('../middleware/error');

// @desc    Get all equipment with filters
// @route   GET /api/equipment
// @access  Public
exports.getAllEquipment = async (req, res, next) => {
  try {
    const {
      type,
      minPrice,
      maxPrice,
      location,
      radius,
      soilType,
      rating,
      availability,
      search
    } = req.query;

    let query = { isActive: true };

    // Filter by type
    if (type) {
      query.type = type;
    }

    // Filter by price range
    if (minPrice || maxPrice) {
      query['pricing.perAcreRate'] = {};
      if (minPrice) query['pricing.perAcreRate'].$gte = Number(minPrice);
      if (maxPrice) query['pricing.perAcreRate'].$lte = Number(maxPrice);
    }

    // Filter by availability status
    if (availability) {
      query['availability.status'] = availability;
    }

    // Filter by rating
    if (rating) {
      query['rating.average'] = { $gte: Number(rating) };
    }

    // Filter by soil type compatibility
    if (soilType) {
      query['suitableFor.soilTypes'] = { $in: [soilType, 'all'] };
    }

    // Search by name, brand, or model
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { brand: { $regex: search, $options: 'i' } },
        { model: { $regex: search, $options: 'i' } }
      ];
    }

    let equipmentQuery = Equipment.find(query).populate('owner', 'name phone rating location');

    // Geospatial search if location and radius provided
    if (location && radius) {
      const [lng, lat] = location.split(',').map(Number);
      equipmentQuery = Equipment.find({
        ...query,
        'location.coordinates': {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [lng, lat]
            },
            $maxDistance: Number(radius) * 1000 // Convert km to meters
          }
        }
      }).populate('owner', 'name phone rating location');
    }

    // Pagination
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const startIndex = (page - 1) * limit;

    const total = await Equipment.countDocuments(query);
    const equipment = await equipmentQuery.skip(startIndex).limit(limit);

    const pagination = {
      current: page,
      totalPages: Math.ceil(total / limit),
      totalResults: total,
      hasNext: page * limit < total,
      hasPrev: page > 1
    };

    res.status(200).json({
      success: true,
      count: equipment.length,
      pagination,
      data: equipment
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single equipment
// @route   GET /api/equipment/:id
// @access  Public
exports.getEquipment = async (req, res, next) => {
  try {
    const equipment = await Equipment.findById(req.params.id)
      .populate('owner', 'name phone email rating location');

    if (!equipment) {
      return res.status(404).json({
        success: false,
        message: 'Equipment not found'
      });
    }

    res.status(200).json({
      success: true,
      data: equipment
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create new equipment
// @route   POST /api/equipment
// @access  Private (Owner only)
exports.createEquipment = async (req, res, next) => {
  try {
    console.log('\n--- Creating Equipment ---');
    console.log('User ID:', req.user.id);
    console.log('Request Data:', JSON.stringify(req.body, null, 2));

    // Add owner to req.body
    req.body.owner = req.user.id;

    const equipment = await Equipment.create(req.body);

    console.log('Equipment created successfully:', equipment._id);

    res.status(201).json({
      success: true,
      message: 'Equipment listed successfully',
      data: equipment
    });
  } catch (error) {
    console.error('Error creating equipment:', error.message);
    next(error);
  }
};

// @desc    Update equipment
// @route   PUT /api/equipment/:id
// @access  Private (Owner only)
exports.updateEquipment = async (req, res, next) => {
  try {
    let equipment = await Equipment.findById(req.params.id);

    if (!equipment) {
      return res.status(404).json({
        success: false,
        message: 'Equipment not found'
      });
    }

    // Make sure user is equipment owner
    if (equipment.owner.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this equipment'
      });
    }

    equipment = await Equipment.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });

    res.status(200).json({
      success: true,
      message: 'Equipment updated successfully',
      data: equipment
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete equipment
// @route   DELETE /api/equipment/:id
// @access  Private (Owner only)
exports.deleteEquipment = async (req, res, next) => {
  try {
    const equipment = await Equipment.findById(req.params.id);

    if (!equipment) {
      return res.status(404).json({
        success: false,
        message: 'Equipment not found'
      });
    }

    // Make sure user is equipment owner
    if (equipment.owner.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this equipment'
      });
    }

    // Soft delete - just mark as inactive
    equipment.isActive = false;
    await equipment.save();

    res.status(200).json({
      success: true,
      message: 'Equipment deleted successfully',
      data: {}
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get equipment by owner
// @route   GET /api/equipment/owner/my-equipment
// @access  Private (Owner only)
exports.getMyEquipment = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const startIndex = (page - 1) * limit;

    const total = await Equipment.countDocuments({ owner: req.user.id });
    const equipment = await Equipment.find({ owner: req.user.id })
      .skip(startIndex)
      .limit(limit)
      .sort('-createdAt');

    const pagination = {
      current: page,
      totalPages: Math.ceil(total / limit),
      totalResults: total
    };

    res.status(200).json({
      success: true,
      count: equipment.length,
      pagination,
      data: equipment
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update equipment availability
// @route   PUT /api/equipment/:id/availability
// @access  Private (Owner only)
exports.updateAvailability = async (req, res, next) => {
  try {
    const equipment = await Equipment.findById(req.params.id);

    if (!equipment) {
      return res.status(404).json({
        success: false,
        message: 'Equipment not found'
      });
    }

    // Make sure user is equipment owner
    if (equipment.owner.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this equipment'
      });
    }

    equipment.availability = {
      ...equipment.availability,
      ...req.body
    };

    await equipment.save();

    res.status(200).json({
      success: true,
      message: 'Availability updated successfully',
      data: equipment
    });
  } catch (error) {
    next(error);
  }
};
