const Booking = require('../models/Booking');
const Equipment = require('../models/Equipment');
const User = require('../models/User');
const pricingCalculator = require('../utils/pricingCalculator');
const { ErrorResponse } = require('../middleware/error');
const { uploadMultipleToCloudinary } = require('../utils/cloudinary');
const socketService = require('../utils/socketService');

// Helper function for multi-equipment bookings
const createMultiEquipmentBooking = async (req, res, next, requestData) => {
  try {
    console.log('\n--- Creating Multi-Equipment Booking ---');

    const {
      selectedEquipment: equipmentIds,
      farmDetails,
      schedule,
      serviceType,
      requirements,
      workDescription,
      farmerOfferPrice,
      serviceDescription
    } = requestData;

    // Validate equipment IDs
    const equipment = await Equipment.find({
      _id: { $in: equipmentIds },
      isActive: true,
      'availability.status': 'available'
    }).populate('owner', 'name phone email');

    if (equipment.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No available equipment found from your selection.'
      });
    }

    console.log(`Found ${equipment.length} available equipment items`);

    // Upload area images if provided
    let areaImages = [];
    if (req.files && req.files.length > 0) {
      try {
        areaImages = await uploadMultipleToCloudinary(req.files, 'booking-requests');
      } catch (uploadError) {
        console.error('Image upload error:', uploadError);
      }
    }

    // Prepare farm details
    const farmDetailsWithImages = {
      ...farmDetails,
      areaImages,
      landAreaUnit: requestData.landAreaUnit || 'acres',
      areaInAcres: requestData.landArea || farmDetails?.areaInAcres
    };

    // Prepare schedule data
    const scheduleData = schedule || {
      requestedDate: new Date(),
      estimatedHours: requestData.estimatedHours || 4
    };

    // Create initial owner responses (all pending)
    const ownerResponses = equipment.map(eq => ({
      owner: eq.owner._id,
      equipment: eq._id,
      status: 'pending',
      respondedAt: null
    }));

    // Get unique owners
    const uniqueOwners = [...new Set(equipment.map(eq => eq.owner._id.toString()))];
    console.log(`Notifying ${uniqueOwners.length} unique owners`);

    // Create multi-equipment booking
    const booking = await Booking.create({
      farmer: req.user.id,
      selectedEquipment: equipmentIds,
      isMultiEquipment: true,
      farmDetails: farmDetailsWithImages,
      serviceType: requestData.operationType || serviceType,
      serviceDescription: serviceDescription || workDescription,
      workDescription: workDescription,
      schedule: scheduleData,
      farmerOfferPrice: farmerOfferPrice || null,
      ownerResponses: ownerResponses,
      requirements: requirements || {},
      status: 'pending'
    });

    // Populate the created booking
    const populatedBooking = await Booking.findById(booking._id)
      .populate('farmer', 'name phone location')
      .populate('selectedEquipment', 'name type brand model images pricing')
      .populate('ownerResponses.owner', 'name phone')
      .populate('ownerResponses.equipment', 'name type');

    // Notify each unique owner about the request
    uniqueOwners.forEach(ownerId => {
      const ownerEquipment = equipment.filter(eq => eq.owner._id.toString() === ownerId);

      socketService.emitToUser(ownerId, 'newMultiEquipmentRequest', {
        bookingId: booking._id,
        farmer: { id: req.user.id, name: req.user.name },
        yourEquipment: ownerEquipment.map(eq => ({
          id: eq._id,
          name: eq.name,
          type: eq.type
        })),
        serviceType: requestData.operationType || serviceType,
        requestedDate: scheduleData.requestedDate,
        farmerOfferPrice: farmerOfferPrice || null,
        farmLocation: farmDetails?.location?.address,
        estimatedHours: scheduleData.estimatedHours,
        areaInAcres: farmDetailsWithImages.areaInAcres,
        message: `A farmer has requested equipment! You can accept or reject.`
      });
    });

    console.log('Multi-equipment booking created successfully:', booking._id);

    res.status(201).json({
      success: true,
      message: `Request sent to ${uniqueOwners.length} owners. Wait for their responses!`,
      data: populatedBooking,
      ownersNotified: uniqueOwners.length
    });
  } catch (error) {
    console.error('Multi-equipment booking creation error:', error);
    next(error);
  }
};

// Helper function for type-based bookings
const createTypeBasedBooking = async (req, res, next, requestData) => {
  try {
    console.log('\n--- Creating Type-Based Booking ---');

    const {
      equipmentType,
      farmDetails,
      schedule,
      serviceType,
      requirements,
      workDescription,
      farmerOfferPrice,
      serviceDescription
    } = requestData;

    // Upload area images to Cloudinary if provided
    let areaImages = [];
    if (req.files && req.files.length > 0) {
      try {
        areaImages = await uploadMultipleToCloudinary(req.files, 'booking-requests');
      } catch (uploadError) {
        console.error('Image upload error:', uploadError);
      }
    }

    // Prepare farm details with area images
    const farmDetailsWithImages = {
      ...farmDetails,
      areaImages,
      landAreaUnit: requestData.landAreaUnit || 'acres',
      areaInAcres: requestData.landArea || farmDetails?.areaInAcres
    };

    // Find all available equipment of this type within service radius
    let matchingEquipment = [];

    if (farmDetails?.location?.coordinates) {
      const [lng, lat] = farmDetails.location.coordinates;

      // Find equipment by type and location
      matchingEquipment = await Equipment.find({
        type: equipmentType,
        isActive: true,
        'availability.status': 'available',
        'location.coordinates': {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [lng, lat]
            },
            $maxDistance: 100000 // 100km radius, adjust as needed
          }
        }
      }).populate('owner', 'name phone email');

      console.log(`Found ${matchingEquipment.length} matching equipment items`);
    } else {
      // If no location provided, just find by type
      matchingEquipment = await Equipment.find({
        type: equipmentType,
        isActive: true,
        'availability.status': 'available'
      }).populate('owner', 'name phone email');

      console.log(`Found ${matchingEquipment.length} matching equipment items (no location filter)`);
    }

    if (matchingEquipment.length === 0) {
      return res.status(404).json({
        success: false,
        message: `No available ${equipmentType} found in your area. Try expanding your search radius or selecting a different equipment type.`
      });
    }

    // Get unique owners
    const ownerIds = [...new Set(matchingEquipment.map(eq => eq.owner._id.toString()))];
    console.log(`Notifying ${ownerIds.length} unique owners`);

    // Prepare schedule data
    const scheduleData = schedule || {
      requestedDate: new Date(),
      estimatedHours: requestData.estimatedHours || 4
    };

    // Create initial offer history if farmer provided a price
    const initialOfferHistory = [];
    if (farmerOfferPrice?.totalCost) {
      initialOfferHistory.push({
        offeredBy: 'farmer',
        userId: req.user.id,
        totalCost: farmerOfferPrice.totalCost,
        notes: farmerOfferPrice.notes || '',
        status: 'active'
      });
    }

    // Create a type-based booking request
    const booking = await Booking.create({
      farmer: req.user.id,
      equipmentType: equipmentType,
      isTypeBased: true,
      farmDetails: farmDetailsWithImages,
      serviceType: requestData.operationType || serviceType,
      serviceDescription: serviceDescription || workDescription,
      workDescription: workDescription,
      schedule: scheduleData,
      farmerOfferPrice: farmerOfferPrice || null,
      offerHistory: initialOfferHistory,
      requirements: requirements || {},
      status: 'pending'
    });

    // Populate the created booking
    const populatedBooking = await Booking.findById(booking._id)
      .populate('farmer', 'name phone location');

    // Notify all matching owners via socket
    const notificationData = {
      bookingId: booking._id,
      farmer: { id: req.user.id, name: req.user.name },
      equipmentType: equipmentType,
      serviceType: requestData.operationType || serviceType,
      requestedDate: scheduleData.requestedDate,
      farmerOfferPrice: farmerOfferPrice || null,
      farmLocation: farmDetails?.location?.address,
      estimatedHours: scheduleData.estimatedHours,
      areaInAcres: farmDetailsWithImages.areaInAcres,
      message: `A farmer is looking for ${equipmentType}. Send your offer!`
    };

    ownerIds.forEach(ownerId => {
      console.log('Notifying owner:', ownerId);
      socketService.emitToUser(ownerId, 'newTypeBasedBookingRequest', notificationData);
    });

    console.log('Type-based booking created successfully:', booking._id);

    res.status(201).json({
      success: true,
      message: `Booking request sent to ${ownerIds.length} owners with ${equipmentType}. Waiting for their offers.`,
      data: populatedBooking,
      ownersNotified: ownerIds.length
    });
  } catch (error) {
    console.error('Type-based booking creation error:', error);
    next(error);
  }
};

// @desc    Create booking request with automatic price calculation
// @route   POST /api/bookings
// @access  Private (Farmer)
exports.createBooking = async (req, res, next) => {
  try {
    console.log('\n--- Creating Booking ---');
    console.log('User ID:', req.user.id);
    console.log('Request Data:', JSON.stringify(req.body, null, 2));

    // Parse JSON data from body
    let requestData;

    // Handle both regular JSON and multipart form data
    if (req.body.data) {
      requestData = typeof req.body.data === 'string' ? JSON.parse(req.body.data) : req.body.data;
    } else {
      requestData = req.body;
    }

    const {
      equipment: equipmentId,
      equipmentType,  // NEW: for type-based bookings
      farmDetails,
      schedule,
      serviceType,
      requirements,
      workDescription,
      suggestedPrice,
      farmerOfferPrice,   // farmer's own willing-to-pay total
      landArea,
      landAreaUnit,
      operationType,
      cropType,
      soilType,
      estimatedHours
    } = requestData;

    // Check booking type: multi-equipment, type-based, or single equipment
    const isMultiEquipment = requestData.selectedEquipment && Array.isArray(requestData.selectedEquipment) && requestData.selectedEquipment.length > 0;
    const isTypeBased = !!equipmentType && !equipmentId && !isMultiEquipment;

    if (isMultiEquipment) {
      console.log('Multi-equipment booking requested:', requestData.selectedEquipment.length, 'items');
      // Handle multi-equipment booking
      return await createMultiEquipmentBooking(req, res, next, requestData);
    }

    if (isTypeBased) {
      console.log('Type-based booking requested for:', equipmentType);
      // Handle type-based booking
      return await createTypeBasedBooking(req, res, next, requestData);
    }

    // Get equipment details for equipment-specific booking
    const equipment = await Equipment.findById(equipmentId).populate('owner');

    if (!equipment) {
      console.error('Equipment not found:', equipmentId);
      return res.status(404).json({
        success: false,
        message: 'Equipment not found'
      });
    }

    // Check if equipment is available
    if (equipment.availability.status !== 'available') {
      console.log('Equipment not available:', equipment.availability.status);
      return res.status(400).json({
        success: false,
        message: 'Equipment is not available at the moment'
      });
    }

    // Upload area images to Cloudinary if provided
    let areaImages = [];
    if (req.files && req.files.length > 0) {
      try {
        areaImages = await uploadMultipleToCloudinary(req.files, 'booking-requests');
      } catch (uploadError) {
        console.error('Image upload error:', uploadError);
        // Continue without images if upload fails
      }
    }

    // Prepare farm details with area images
    const farmDetailsWithImages = {
      ...farmDetails,
      areaImages,
      landAreaUnit: landAreaUnit || 'acres',
      areaInAcres: landArea || farmDetails?.areaInAcres
    };

    // Check if equipment can service the location
    if (farmDetails?.location?.coordinates) {
      const serviceCheck = pricingCalculator.canServiceLocation(
        equipment.location,
        farmDetails.location,
        equipment.serviceRadius
      );

      if (!serviceCheck.canService) {
        return res.status(400).json({
          success: false,
          message: `Equipment cannot service this location. Maximum service radius is ${equipment.serviceRadius}km. Your location is ${serviceCheck.distance}km away.`
        });
      }
    }

    // Calculate distance if coordinates provided
    let distance = null;
    if (farmDetails?.location?.coordinates) {
      distance = pricingCalculator.calculateDistance(
        equipment.location.coordinates,
        farmDetails.location.coordinates
      );
    }

    // Prepare schedule data
    const scheduleData = schedule || {
      requestedDate: new Date(),
      estimatedHours: estimatedHours || 4
    };

    // Calculate pricing or use suggested price
    let pricing = {};
    if (suggestedPrice) {
      pricing = {
        equipmentCost: suggestedPrice.equipmentCost || 0,
        operatorCost: suggestedPrice.operatorCost || 0,
        transportCost: suggestedPrice.transportCost || 0,
        additionalCosts: suggestedPrice.additionalCosts || 0,
        totalPrice: suggestedPrice.totalCost || 0
      };
    } else if (farmDetails && scheduleData) {
      pricing = pricingCalculator.calculatePrice({
        equipment,
        farmDetails: farmDetailsWithImages,
        schedule: scheduleData,
        requirements: requirements || {},
        distance: distance?.value || 0
      });
    }

    // Seed the initial offer history with the farmer's offer price (if provided)
    const initialOfferHistory = [];
    if (farmerOfferPrice?.totalCost) {
      initialOfferHistory.push({
        offeredBy: 'farmer',
        userId: req.user.id,
        totalCost: farmerOfferPrice.totalCost,
        notes: farmerOfferPrice.notes || '',
        status: 'active'
      });
    }

    // Create booking
    const booking = await Booking.create({
      farmer: req.user.id,
      equipment: equipmentId,
      owner: equipment.owner._id,
      farmDetails: farmDetailsWithImages,
      serviceType: operationType || serviceType,
      serviceDescription: req.body.serviceDescription,
      workDescription: workDescription,
      schedule: scheduleData,
      pricing,
      suggestedPrice: suggestedPrice || pricing,
      farmerOfferPrice: farmerOfferPrice || null,
      offerHistory: initialOfferHistory,
      distance,
      requirements: requirements || {},
      status: 'pending'
    });

    // Populate the created booking
    const populatedBooking = await Booking.findById(booking._id)
      .populate('equipment', 'name type brand model images')
      .populate('farmer', 'name phone location')
      .populate('owner', 'name phone');

    // Notify the equipment owner via socket
    socketService.emitToUser(String(equipment.owner._id), 'newBookingRequest', {
      bookingId: booking._id,
      farmer: { id: req.user.id, name: req.user.name },
      equipmentName: equipment.name,
      serviceType: operationType || serviceType,
      requestedDate: scheduleData.requestedDate,
      suggestedPrice: suggestedPrice || pricing,
      farmerOfferPrice: farmerOfferPrice || null,
      message: 'A farmer has sent you a booking request with a price offer.'
    });

    res.status(201).json({
      success: true,
      message: 'Booking request created successfully. Waiting for owner approval.',
      data: populatedBooking
    });
  } catch (error) {
    console.error('Booking creation error:', error);
    next(error);
  }
};

// @desc    Get all bookings for current user
// @route   GET /api/bookings
// @access  Private
exports.getMyBookings = async (req, res, next) => {
  try {
    const { status, role } = req.query;
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const startIndex = (page - 1) * limit;

    let query = {};

    // Determine which bookings to show based on user role
    if (req.user.role === 'farmer' || role === 'farmer') {
      query.farmer = req.user.id;
    } else if (req.user.role === 'owner' || role === 'owner') {
      query.owner = req.user.id;
    } else {
      // Admin can see all
      query = status ? { status } : {};
    }

    // Filter by status if provided
    if (status) {
      query.status = status;
    }

    const total = await Booking.countDocuments(query);
    const bookings = await Booking.find(query)
      .populate('equipment', 'name type brand model images pricing')
      .populate('farmer', 'name phone location rating')
      .populate('owner', 'name phone location rating')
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
      count: bookings.length,
      pagination,
      data: bookings
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single booking
// @route   GET /api/bookings/:id
// @access  Private
exports.getBooking = async (req, res, next) => {
  try {
    console.log('\n--- Get Booking Request ---');
    console.log('Booking ID:', req.params.id);
    console.log('Requesting User ID:', req.user.id);
    console.log('Requesting User Role:', req.user.role);

    const booking = await Booking.findById(req.params.id)
      .populate('equipment')
      .populate('farmer', 'name phone email location rating')
      .populate('owner', 'name phone email location rating');

    if (!booking) {
      console.error('Booking not found:', req.params.id);
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    console.log('Booking Farmer ID:', booking.farmer?._id || booking.farmer);
    console.log('Booking Owner ID:', booking.owner?._id || booking.owner);

    // Check authorization - handle both populated and unpopulated references
    const farmerId = booking.farmer?._id ? booking.farmer._id.toString() : booking.farmer?.toString();
    const ownerId = booking.owner?._id ? booking.owner._id.toString() : booking.owner?.toString();

    console.log('Parsed Farmer ID:', farmerId);
    console.log('Parsed Owner ID:', ownerId);
    console.log('User ID:', req.user.id);
    console.log('Is Farmer:', farmerId === req.user.id);
    console.log('Is Owner:', ownerId === req.user.id);
    console.log('Is Admin:', req.user.role === 'admin');

    if (
      farmerId !== req.user.id &&
      ownerId !== req.user.id &&
      req.user.role !== 'admin'
    ) {
      console.error('Authorization failed - User not authorized to view this booking');
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this booking'
      });
    }

    console.log('Authorization successful');

    res.status(200).json({
      success: true,
      data: booking
    });
  } catch (error) {
    console.error('Error fetching booking:', error.message);
    next(error);
  }
};

// @desc    Owner approves/rejects booking
// @route   PUT /api/bookings/:id/respond
// @access  Private (Owner)
exports.respondToBooking = async (req, res, next) => {
  try {
    console.log('\n--- Respond to Booking ---');
    console.log('Booking ID:', req.params.id);
    console.log('User ID:', req.user.id);
    console.log('Response:', req.body);

    const { status, message } = req.body;
    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      console.error('Booking not found:', req.params.id);
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    const ownerId = booking.owner?._id ? booking.owner._id.toString() : booking.owner?.toString();
    console.log('Booking Owner ID:', ownerId);
    console.log('Is Owner:', ownerId === req.user.id);

    // Check if user is the owner
    if (ownerId !== req.user.id) {
      console.error('Authorization failed - User is not the owner');
      return res.status(403).json({
        success: false,
        message: 'Not authorized to respond to this booking'
      });
    }

    // Check if booking is in pending state
    if (booking.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'Can only respond to pending bookings'
      });
    }

    // Validate status
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status must be either approved or rejected'
      });
    }

    // Update booking
    booking.status = status;
    booking.ownerResponse = {
      status,
      message,
      respondedAt: new Date()
    };

    // If approved, optionally update equipment availability
    if (status === 'approved') {
      const equipment = await Equipment.findById(booking.equipment);
      if (equipment) {
        equipment.availability.status = 'rented';
        await equipment.save();
      }
    }

    await booking.save();

    res.status(200).json({
      success: true,
      message: `Booking ${status} successfully`,
      data: booking
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update booking status
// @route   PUT /api/bookings/:id/status
// @access  Private
exports.updateBookingStatus = async (req, res, next) => {
  try {
    console.log('\n--- Update Booking Status ---');
    console.log('Booking ID:', req.params.id);
    console.log('User ID:', req.user.id);
    console.log('New Status:', req.body.status);

    const { status, notes } = req.body;
    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      console.error('Booking not found:', req.params.id);
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    const farmerId = booking.farmer?._id ? booking.farmer._id.toString() : booking.farmer?.toString();
    const ownerId = booking.owner?._id ? booking.owner._id.toString() : booking.owner?.toString();

    console.log('Booking Farmer ID:', farmerId);
    console.log('Booking Owner ID:', ownerId);

    // Check authorization
    const isAuthorized =
      farmerId === req.user.id ||
      ownerId === req.user.id ||
      req.user.role === 'admin';

    console.log('Is Authorized:', isAuthorized);

    if (!isAuthorized) {
      console.error('Authorization failed - User not authorized to update this booking');
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this booking'
      });
    }

    // Validate status transitions
    const validTransitions = {
      'pending': ['approved', 'rejected', 'cancelled'],
      'approved': ['confirmed', 'cancelled'],
      'confirmed': ['in-progress', 'cancelled'],
      'in-progress': ['completed', 'disputed'],
      'completed': ['disputed'],
      'cancelled': [],
      'rejected': [],
      'disputed': ['completed']
    };

    if (!validTransitions[booking.status].includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot transition from ${booking.status} to ${status}`
      });
    }

    booking.status = status;
    if (notes) {
      booking.notes = notes;
    }

    // Update completion details if status is completed
    if (status === 'completed') {
      booking.completion.completedAt = new Date();
    }

    await booking.save();

    res.status(200).json({
      success: true,
      message: 'Booking status updated successfully',
      data: booking
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel booking
// @route   PUT /api/bookings/:id/cancel
// @access  Private
exports.cancelBooking = async (req, res, next) => {
  try {
    console.log('\n--- Cancel Booking ---');
    console.log('Booking ID:', req.params.id);
    console.log('User ID:', req.user.id);
    console.log('Reason:', req.body.reason);

    const { reason } = req.body;
    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      console.error('Booking not found:', req.params.id);
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    const farmerId = booking.farmer?._id ? booking.farmer._id.toString() : booking.farmer?.toString();
    const ownerId = booking.owner?._id ? booking.owner._id.toString() : booking.owner?.toString();

    console.log('Booking Farmer ID:', farmerId);
    console.log('Booking Owner ID:', ownerId);

    // Check authorization
    const isAuthorized =
      farmerId === req.user.id ||
      ownerId === req.user.id;

    console.log('Is Authorized:', isAuthorized);

    if (!isAuthorized) {
      console.error('Authorization failed - User not authorized to cancel this booking');
      return res.status(403).json({
        success: false,
        message: 'Not authorized to cancel this booking'
      });
    }

    // Check if booking can be cancelled
    if (['completed', 'cancelled'].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: 'Cannot cancel this booking'
      });
    }

    booking.status = 'cancelled';
    booking.cancellation = {
      cancelledBy: req.user.id,
      reason,
      cancelledAt: new Date()
    };

    // Release equipment if it was marked as rented
    const equipment = await Equipment.findById(booking.equipment);
    if (equipment && equipment.availability.status === 'rented') {
      equipment.availability.status = 'available';
      await equipment.save();
    }

    await booking.save();

    res.status(200).json({
      success: true,
      message: 'Booking cancelled successfully',
      data: booking
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update completion details
// @route   PUT /api/bookings/:id/complete
// @access  Private (Owner)
exports.completeBooking = async (req, res, next) => {
  try {
    const { actualHours, fuelUsed, notesFromOperator } = req.body;
    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    // Check if user is the owner
    if (booking.owner.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to complete this booking'
      });
    }

    booking.status = 'completed';
    booking.completion = {
      actualHours,
      fuelUsed,
      notesFromOperator,
      actualEndTime: new Date(),
      completedAt: new Date()
    };

    // Release equipment
    const equipment = await Equipment.findById(booking.equipment);
    if (equipment) {
      equipment.availability.status = 'available';
      equipment.totalBookings += 1;
      await equipment.save();
    }

    await booking.save();

    res.status(200).json({
      success: true,
      message: 'Booking marked as completed',
      data: booking
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get booking statistics
// @route   GET /api/bookings/stats
// @access  Private
exports.getBookingStats = async (req, res, next) => {
  try {
    let query = {};

    if (req.user.role === 'farmer') {
      query.farmer = req.user.id;
    } else if (req.user.role === 'owner') {
      query.owner = req.user.id;
    }

    const stats = await Booking.aggregate([
      { $match: query },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalRevenue: { $sum: '$pricing.totalPrice' }
        }
      }
    ]);

    const totalBookings = await Booking.countDocuments(query);
    const totalRevenue = await Booking.aggregate([
      { $match: { ...query, status: 'completed' } },
      { $group: { _id: null, total: { $sum: '$pricing.totalPrice' } } }
    ]);

    res.status(200).json({
      success: true,
      data: {
        totalBookings,
        totalRevenue: totalRevenue[0]?.total || 0,
        byStatus: stats
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Owner accepts/rejects multi-equipment request
// @route   POST /api/bookings/:id/owner-response
// @access  Private (Owner)
exports.ownerRespondToMultiEquipment = async (req, res, next) => {
  try {
    console.log('\n--- Owner Response to Multi-Equipment Request ---');
    console.log('Booking ID:', req.params.id);
    console.log('Owner ID:', req.user.id);
    console.log('Response:', req.body);

    const { equipmentId, status, offerPrice, message } = req.body;

    if (!['accepted', 'rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status must be either accepted or rejected'
      });
    }

    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      console.error('Booking not found:', req.params.id);
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    if (!booking.isMultiEquipment) {
      return res.status(400).json({
        success: false,
        message: 'This is not a multi-equipment booking'
      });
    }

    // Find owner's response entry
    const responseIndex = booking.ownerResponses.findIndex(
      r => r.owner.toString() === req.user.id && r.equipment.toString() === equipmentId
    );

    if (responseIndex === -1) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to respond to this request'
      });
    }

    // Update owner response
    booking.ownerResponses[responseIndex].status = status;
    booking.ownerResponses[responseIndex].respondedAt = new Date();
    booking.ownerResponses[responseIndex].message = message;

    if (status === 'accepted' && offerPrice) {
      booking.ownerResponses[responseIndex].offerPrice = offerPrice;
    }

    await booking.save();

    // Populate for response
    const updatedBooking = await Booking.findById(booking._id)
      .populate('farmer', 'name phone')
      .populate('selectedEquipment', 'name type brand model')
      .populate('ownerResponses.owner', 'name phone')
      .populate('ownerResponses.equipment', 'name type');

    // Notify farmer about the response
    socketService.emitToUser(String(booking.farmer), 'ownerRespondedToRequest', {
      bookingId: booking._id,
      owner: { id: req.user.id, name: req.user.name },
      equipmentId,
      status,
      offerPrice,
      message,
      totalAccepted: booking.ownerResponses.filter(r => r.status === 'accepted').length,
      totalResponded: booking.ownerResponses.filter(r => r.status !== 'pending').length,
      notification: `${req.user.name} has ${status} your equipment request!`
    });

    console.log('Owner response saved successfully');

    res.status(200).json({
      success: true,
      message: `Request ${status} successfully`,
      data: updatedBooking
    });
  } catch (error) {
    console.error('Error in owner response:', error.message);
    next(error);
  }
};

// @desc    Farmer selects winning owner
// @route   POST /api/bookings/:id/select-owner
// @access  Private (Farmer)
exports.farmerSelectOwner = async (req, res, next) => {
  try {
    console.log('\n--- Farmer Selects Owner ---');
    console.log('Booking ID:', req.params.id);
    console.log('Farmer ID:', req.user.id);
    console.log('Selection:', req.body);

    const { ownerId, equipmentId } = req.body;

    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      console.error('Booking not found:', req.params.id);
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    if (booking.farmer.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Only the farmer can select an owner'
      });
    }

    if (!booking.isMultiEquipment) {
      return res.status(400).json({
        success: false,
        message: 'This is not a multi-equipment booking'
      });
    }

    // Find the selected owner's response
    const selectedResponse = booking.ownerResponses.find(
      r => r.owner.toString() === ownerId && r.equipment.toString() === equipmentId && r.status === 'accepted'
    );

    if (!selectedResponse) {
      return res.status(400).json({
        success: false,
        message: 'Selected owner has not accepted the request or not found'
      });
    }

    // Update booking with selection
    booking.selectedOwner = ownerId;
    booking.selectedEquipmentFinal = equipmentId;
    booking.owner = ownerId; // Set main owner
    booking.equipment = equipmentId; // Set main equipment
    booking.farmerSelectedAt = new Date();
    booking.status = 'approved'; // Move to approved status

    // Update all responses
    booking.ownerResponses.forEach(response => {
      if (response.owner.toString() === ownerId && response.equipment.toString() === equipmentId) {
        response.status = 'selected';
      } else if (response.status === 'accepted') {
        response.status = 'not-selected';
      }
    });

    await booking.save();

    // Update equipment availability
    const equipment = await Equipment.findById(equipmentId);
    if (equipment) {
      equipment.availability.status = 'rented';
      await equipment.save();
    }

    // Populate for response
    const updatedBooking = await Booking.findById(booking._id)
      .populate('farmer', 'name phone')
      .populate('selectedOwner', 'name phone email')
      .populate('selectedEquipmentFinal', 'name type brand model')
      .populate('selectedEquipment', 'name type')
      .populate('ownerResponses.owner', 'name phone')
      .populate('ownerResponses.equipment', 'name type');

    // Notify selected owner
    socketService.emitToUser(String(ownerId), 'farmerSelectedYou', {
      bookingId: booking._id,
      farmer: { id: req.user.id, name: req.user.name },
      equipmentId,
      notification: `Congratulations! ${req.user.name} selected your equipment!`
    });

    // Notify other owners who were accepted but not selected
    booking.ownerResponses.forEach(response => {
      if (response.status === 'not-selected') {
        socketService.emitToUser(String(response.owner), 'farmerSelectedOther', {
          bookingId: booking._id,
          notification: 'The farmer selected another owner for this request.'
        });
      }
    });

    console.log('Farmer selection completed successfully');

    res.status(200).json({
      success: true,
      message: 'Owner selected successfully. Booking is now approved!',
      data: updatedBooking
    });
  } catch (error) {
    console.error('Error in farmer selection:', error.message);
    next(error);
  }
};
