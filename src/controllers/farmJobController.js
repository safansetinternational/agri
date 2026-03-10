const FarmJob = require('../models/FarmJob');
const FarmJobOffer = require('../models/FarmJobOffer');
const FarmCategory = require('../models/FarmCategory');
const Equipment = require('../models/Equipment');
const socketService = require('../utils/socketService');
// ─────────────────────────────────────────────────────────────────────────────
// @desc    Create farm job request (Farmer selects category only)
// @route   POST /api/farmJob/request
// @access  Private (Farmer)
// ─────────────────────────────────────────────────────────────────────────────
exports.createFarmJobRequest = async (req, res, next) => {
  try {
    const {
      category,
      farmLocationAddress,
      farmLocationCoordinates,
      acreage,
      estimatedDuration,
      jobDescription,
      estimatedPrice,
      farmerOfferPrice,
      cropType,
      soilType,
      operationType
    } = req.body;

    // Validate required fields
    if (!category || !farmLocationAddress || !farmLocationCoordinates || !acreage || !jobDescription) {
      return res.status(400).json({
        success: false,
        message: 'Please provide: category, farmLocationAddress, farmLocationCoordinates, acreage, jobDescription'
      });
    }

    console.log("request of ")
    // Parse coordinates if sent as string
    let coordinates = farmLocationCoordinates;
    if (typeof farmLocationCoordinates === 'string') {
      try {
        coordinates = JSON.parse(farmLocationCoordinates);
      } catch {
        return res.status(400).json({
          success: false,
          message: 'Invalid coordinates format. Expected [longitude, latitude]'
        });
      }
    }

    // Resolve category — accept either ObjectId or category name string
    let categoryId = category;
    if (!categoryId.match(/^[0-9a-fA-F]{24}$/)) {
      const found = await FarmCategory.findOne({
        categoryName: { $regex: new RegExp(`^${category}$`, 'i') }
      });

      if (!found) {
        const all = await FarmCategory.find({}, 'categoryName');
        return res.status(400).json({
          success: false,
          message: `Category "${category}" not found. Available: ${all.map(c => c.categoryName).join(', ')}`
        });
      }
      categoryId = found._id;
    }

    // Create the farm job
    const farmJob = await FarmJob.create({
      farmer: req.user.id,
      category: categoryId,
      farmLocation: {
        address: farmLocationAddress,
        coordinates
      },
      acreage: parseFloat(acreage) || 1,
      estimatedDuration: parseInt(estimatedDuration) || 4,
      jobDescription,
      estimatedPrice: parseFloat(estimatedPrice) || 0,
      farmerOfferPrice: farmerOfferPrice ? parseFloat(farmerOfferPrice) : undefined,
      cropType,
      soilType,
      operationType,
      state: 'requested',
      areaImages: req.files ? req.files.map(f => f.path) : []
    });

    await farmJob.populate(['category', 'farmer']);

    // Find the category name for equipment matching
    const foundCategory = await FarmCategory.findById(categoryId);
    const categoryType = foundCategory ? foundCategory.categoryName : null;

    // console.log('\n========================================');
    // console.log('🔍 SEARCHING FOR MATCHING EQUIPMENT OWNERS');
    // console.log('========================================');
    // console.log(`Farm Job ID: ${farmJob._id}`);
    // console.log(`Category Type: ${categoryType}`);
    // console.log(`Search Criteria:`);
    // console.log(`  - type: ${categoryType} (case-insensitive)`);
    // console.log(`  - isActive: true`);
    // console.log(`  - availability.status: available`);
    // console.log(`  - owner.isActive: true`);

    // Find all available equipment of this category type
    const equipmentList = await Equipment.find({
      type: { $regex: new RegExp(`^${categoryType}$`, 'i') },
      isActive: true,
      isVerified: true,
      'availability.status': 'available'
    }).populate({
      path: 'owner',
      match: { isActive: true },
      select: '_id name isActive isVerified email phone'
    });

    // console.log(`\n📊 Total equipment found: ${equipmentList.length}`);

    // Log each equipment found
    if (equipmentList.length > 0) {
      console.log('\n📋 Equipment Details:');
      equipmentList.forEach((eq, index) => {
        if (eq.owner) {
          console.log(`  ${index + 1}. Equipment: ${eq.name || 'Unnamed'} (${eq._id})`);
          console.log(`     Type: ${eq.type}`);
          console.log(`     Owner: ${eq.owner.name || 'Unknown'} (${eq.owner._id})`);
          console.log(`     Owner Email: ${eq.owner.email || 'N/A'}`);
          console.log(`     Owner Active: ${eq.owner.isActive}`);
          console.log(`     Equipment Status: ${eq.availability?.status || 'Unknown'}`);
        } else {
          console.log(`  ${index + 1}. Equipment: ${eq.name || 'Unnamed'} - NO OWNER (will be skipped)`);
        }
      });
    } else {
      console.log('⚠️  No matching equipment found!');
      console.log('Possible reasons:');
      console.log('  - No equipment of this type exists');
      console.log('  - All equipment is inactive (isActive: false)');
      console.log('  - All equipment is unavailable (availability.status != "available")');
    }

    // Collect unique active owners
    const ownerMap = new Map();
    equipmentList.forEach(equip => {
      if (equip.owner && equip.owner._id) {
        ownerMap.set(equip.owner._id.toString(), equip.owner);
      }
    });

    const ownerIds = Array.from(ownerMap.keys());

    console.log(`\n👥 Unique owners to notify: ${ownerIds.length}`);
    if (ownerIds.length > 0) {
      console.log('Owner Details:');
      ownerIds.forEach((ownerId, index) => {
        const owner = ownerMap.get(ownerId);
        console.log(`  ${index + 1}. Owner ID: ${ownerId}`);
        console.log(`     Name: ${owner?.name || 'Unknown'}`);
        console.log(`     Email: ${owner?.email || 'N/A'}`);
        console.log(`     Phone: ${owner?.phone || 'N/A'}`);
        console.log(`     Active: ${owner?.isActive}`);
      });
    }

    console.log('\n🔔 ========================================');
    if (ownerIds.length > 0) {
      console.log('🔔 SENDING WEBSOCKET NOTIFICATIONS...');
      console.log(`Event: farmJobRequested`);
      console.log(`Recipients: ${ownerIds.length} owner(s)`);
      socketService.notifyOwnersOfNewJob(ownerIds, farmJob, categoryType);
      console.log(`✅ ${ownerIds.length} owner(s) notified for job ${farmJob._id}`);
    } else {
      console.log(`⚠️  NO OWNERS TO NOTIFY - No matching equipment found`);
      console.log(`Category searched: "${categoryType}"`);
    }
    console.log('========================================\n');

    res.status(201).json({
      success: true,
      data: farmJob,
      message: `Farm job request sent to ${ownerIds.length} available owner(s)`
    });
  } catch (error) {
    console.error('createFarmJobRequest error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc    Get all farm jobs (with optional filters)
// @route   GET /api/farmJob
// @access  Private
// ─────────────────────────────────────────────────────────────────────────────
exports.getAllFarmJobs = async (req, res, next) => {
  try {
    const { state, category, page = 1, limit = 20 } = req.query;
    const user = req.user;

    const filter = {};

    // Farmers see their own jobs; owners see jobs matching their equipment
    if (user.role === 'farmer') {
      filter.farmer = user.id;
    } else if (user.role === 'owner') {
      // Find this owner's equipment types
      const ownerEquipment = await Equipment.find(
        { owner: user.id, isActive: true },
        'type category'
      );

      const types = [...new Set(ownerEquipment.map(e => e.type))];
      const categoryIds = [...new Set(ownerEquipment.map(e => e.category?.toString()).filter(Boolean))];

      // Find categories matching equipment types
      const matchingCategories = await FarmCategory.find({
        categoryName: { $in: types.map(t => new RegExp(`^${t}$`, 'i')) }
      });

      const allCategoryIds = [
        ...categoryIds,
        ...matchingCategories.map(c => c._id.toString())
      ];

      filter.category = { $in: allCategoryIds };
      filter.state = { $in: ['requested', 'negotiating'] }; // Only open jobs
    }

    if (state) filter.state = state;
    if (category) filter.category = category;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [jobs, total] = await Promise.all([
      FarmJob.find(filter)
        .populate('farmer', 'name phone profileImage')
        .populate('category', 'categoryName')
        .populate('equipment', 'name model type')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      FarmJob.countDocuments(filter)
    ]);

    res.status(200).json({
      success: true,
      data: jobs,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('getAllFarmJobs error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc    Get a single farm job by ID
// @route   GET /api/farmJob/:id
// @access  Private
// ─────────────────────────────────────────────────────────────────────────────
exports.getFarmJobById = async (req, res, next) => {
  try {
    const farmJob = await FarmJob.findById(req.params.id)
      .populate('farmer', 'name phone profileImage rating')
      .populate('category', 'categoryName')
      .populate('equipment', 'name model type pricing')
      .populate('farmOwner', 'name phone');

    if (!farmJob) {
      return res.status(404).json({ success: false, message: 'Farm job not found' });
    }

    res.status(200).json({ success: true, data: farmJob });
  } catch (error) {
    console.error('getFarmJobById error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc    Get all offers for a farm job
// @route   GET /api/farmJob/:id/offers
// @access  Private
// ─────────────────────────────────────────────────────────────────────────────
exports.getJobOffers = async (req, res, next) => {
  try {
    const { id: jobId } = req.params;

    // Verify job exists and user is authorised
    const farmJob = await FarmJob.findById(jobId);
    if (!farmJob) {
      return res.status(404).json({ success: false, message: 'Farm job not found' });
    }

    // Farmer can see all offers; owner can only see their own
    const filter = { farmJob: jobId };
    if (req.user.role === 'owner') {
      filter.owner = req.user.id;
    }

    const offers = await FarmJobOffer.find(filter)
      .populate('owner', 'name phone profileImage rating')
      .populate('equipment', 'name model type brand images pricing')
      .sort({ offeredPrice: 1 }); // cheapest first

    res.status(200).json({
      success: true,
      count: offers.length,
      data: offers
    });
  } catch (error) {
    console.error('getJobOffers error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc    Equipment owner submits an offer on a farm job
// @route   POST /api/farmJob/:id/offer
// @access  Private (Owner)
// ─────────────────────────────────────────────────────────────────────────────
exports.makeOffer = async (req, res, next) => {
  try {
    const { offeredPrice, message, equipmentId, priceBreakdown } = req.body;
    const jobId = req.params.id;
    const ownerId = req.user.id;

    if (!offeredPrice) {
      return res.status(400).json({ success: false, message: 'offeredPrice is required' });
    }

    if (!equipmentId) {
      return res.status(400).json({ success: false, message: 'equipmentId is required' });
    }

    // Load and validate the farm job
    const farmJob = await FarmJob.findById(jobId).populate('farmer', '_id name');
    if (!farmJob) {
      return res.status(404).json({ success: false, message: 'Farm job not found' });
    }

    if (!['requested', 'negotiating'].includes(farmJob.state)) {
      return res.status(400).json({
        success: false,
        message: `Job is "${farmJob.state}" and no longer accepting offers`
      });
    }

    // Verify owner owns the equipment
    const equipment = await Equipment.findOne({ _id: equipmentId, owner: ownerId });
    if (!equipment) {
      return res.status(403).json({
        success: false,
        message: 'Equipment not found or does not belong to you'
      });
    }

    // Prevent duplicate offers from the same owner on the same job
    const existing = await FarmJobOffer.findOne({ farmJob: jobId, owner: ownerId });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'You have already submitted an offer for this job'
      });
    }

    // Build price breakdown — use provided breakdown or calculate from equipment pricing
    const price = parseFloat(offeredPrice);
    const breakdown = priceBreakdown || {
      equipmentCost: price * 0.6,
      operatorCost: equipment.pricing.operatorIncluded ? price * 0.25 : 0,
      transportCost: equipment.pricing.transportCharge || price * 0.15,
      totalCost: price
    };

    // Create the offer in FarmJobOffer collection
    const offer = await FarmJobOffer.create({
      farmJob: jobId,
      owner: ownerId,
      equipment: equipmentId,
      offeredPrice: price,
      priceBreakdown: {
        equipmentCost: breakdown.equipmentCost || 0,
        operatorCost: breakdown.operatorCost || 0,
        transportCost: breakdown.transportCost || 0,
        totalCost: breakdown.totalCost || price
      },
      message: message || '',
      status: 'pending'
    });

    // Populate for the socket payload
    await offer.populate([
      { path: 'owner', select: 'name fullName phone profileImage' },
      { path: 'equipment', select: 'name model type brand images' }
    ]);

    // Move job to 'negotiating' state now that it has at least one offer
    if (farmJob.state === 'requested') {
      farmJob.state = 'negotiating';
      await farmJob.save();
    }

    console.log(`💼 Owner ${ownerId} offered ${price} on job ${jobId}`);

    // ── Notify farmer in real time ────────────────────────────────────────
    const farmerId = farmJob.farmer?._id?.toString() || farmJob.farmer?.toString();
    if (farmerId) {
      socketService.notifyFarmerOfNewOffer(farmerId, offer, farmJob);
    }

    res.status(201).json({
      success: true,
      data: offer,
      message: 'Offer submitted successfully'
    });
  } catch (error) {
    console.error('makeOffer error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc    Farmer accepts one offer — all other pending offers auto-rejected
// @route   POST /api/farmJob/:id/accept
// @access  Private (Farmer)
// ─────────────────────────────────────────────────────────────────────────────
exports.acceptOffer = async (req, res, next) => {
  try {
    const { offerId } = req.body;
    const jobId = req.params.id;
    const farmerId = req.user.id;

    if (!offerId) {
      return res.status(400).json({ success: false, message: 'offerId is required' });
    }

    const farmJob = await FarmJob.findById(jobId).populate('farmer', '_id');
    if (!farmJob) {
      return res.status(404).json({ success: false, message: 'Farm job not found' });
    }

    // Only the job's farmer can accept
    const jobFarmerId = farmJob.farmer?._id?.toString() || farmJob.farmer?.toString();
    if (jobFarmerId !== farmerId) {
      return res.status(403).json({ success: false, message: 'Not authorised' });
    }

    // Load the winning offer
    const winningOffer = await FarmJobOffer.findOne({ _id: offerId, farmJob: jobId })
      .populate('owner', '_id name phone')
      .populate('equipment', 'name model type');

    if (!winningOffer) {
      return res.status(404).json({ success: false, message: 'Offer not found' });
    }

    if (winningOffer.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: `Offer is already "${winningOffer.status}"`
      });
    }

    // Accept the winner
    winningOffer.status = 'accepted';
    await winningOffer.save();

    // Reject all other pending offers for this job
    const losingOffers = await FarmJobOffer.find({
      farmJob: jobId,
      _id: { $ne: offerId },
      status: 'pending'
    }).populate('owner', '_id');

    const loserOwnerIds = losingOffers.map(
      o => o.owner?._id?.toString() || o.owner?.toString()
    ).filter(Boolean);

    if (losingOffers.length > 0) {
      await FarmJobOffer.updateMany(
        { farmJob: jobId, _id: { $ne: offerId }, status: 'pending' },
        { status: 'rejected' }
      );
    }

    // Update farm job state → accepted (ready for owner to start journey)
    farmJob.state = 'accepted';
    farmJob.isAccepted = true;
    farmJob.farmOwner = winningOffer.owner._id || winningOffer.owner;
    farmJob.equipment = winningOffer.equipment._id || winningOffer.equipment;
    farmJob.actualJobPrice = winningOffer.offeredPrice;
    await farmJob.save();

    console.log(`✅ Job ${jobId} accepted — winner: ${winningOffer.owner._id}, losers: ${loserOwnerIds.length}`);

    // ── Notify all parties via socket ─────────────────────────────────────
    const winnerOwnerId = winningOffer.owner?._id?.toString() || winningOffer.owner?.toString();
    socketService.notifyOfferOutcome(winnerOwnerId, loserOwnerIds, farmJob, winningOffer);

    res.status(200).json({
      success: true,
      data: {
        farmJob,
        acceptedOffer: winningOffer,
        rejectedCount: losingOffers.length
      },
      message: 'Offer accepted successfully'
    });
  } catch (error) {
    console.error('acceptOffer error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc    Farmer rejects a specific offer
// @route   POST /api/farmJob/:id/reject
// @access  Private (Farmer)
// ─────────────────────────────────────────────────────────────────────────────
exports.rejectOffer = async (req, res, next) => {
  try {
    const { offerId, reason } = req.body;
    const jobId = req.params.id;
    const farmerId = req.user.id;

    if (!offerId) {
      return res.status(400).json({ success: false, message: 'offerId is required' });
    }

    const farmJob = await FarmJob.findById(jobId).populate('farmer', '_id');
    if (!farmJob) {
      return res.status(404).json({ success: false, message: 'Farm job not found' });
    }

    // Only the job's farmer can reject
    const jobFarmerId = farmJob.farmer?._id?.toString() || farmJob.farmer?.toString();
    if (jobFarmerId !== farmerId) {
      return res.status(403).json({ success: false, message: 'Not authorised' });
    }

    // Load the offer
    const offer = await FarmJobOffer.findOne({ _id: offerId, farmJob: jobId })
      .populate('owner', '_id name');

    if (!offer) {
      return res.status(404).json({ success: false, message: 'Offer not found' });
    }

    if (offer.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: `Offer is already "${offer.status}"`
      });
    }

    // Reject the offer
    offer.status = 'rejected';
    offer.rejectionReason = reason;
    await offer.save();

    console.log(`❌ Offer ${offerId} rejected by farmer ${farmerId}`);

    // Notify the owner
    const ownerId = offer.owner?._id?.toString() || offer.owner?.toString();
    if (ownerId) {
      socketService.emitToUser(ownerId, 'offerRejected', {
        offerId,
        jobId,
        reason: reason || 'No reason provided',
        message: 'Your offer has been declined by the farmer',
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      data: offer,
      message: 'Offer rejected successfully'
    });
  } catch (error) {
    console.error('rejectOffer error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc    Update job status (arrival, start, complete, payment)
// @route   PUT /api/farmJob/:id/status
// @access  Private
// ─────────────────────────────────────────────────────────────────────────────
exports.updateJobStatus = async (req, res, next) => {
  try {
    const { status, message, actualDuration } = req.body;
    const jobId = req.params.id;
    const ownerId = req.user.id;  // Assuming owner is making the update

    console.log('\n📍 ========================================');
    console.log('📍 JOB STATUS UPDATE REQUEST');
    console.log('========================================');
    console.log(`Job ID: ${jobId}`);
    console.log(`New Status: ${status}`);
    console.log(`Message: ${message || 'No message'}`);
    console.log(`Owner ID: ${ownerId}`);

    const farmJob = await FarmJob.findById(jobId)
      .populate('farmer', '_id name email phone')
      .populate('farmOwner', '_id name email phone')
      .populate('equipment', '_id name model');

    if (!farmJob) {
      return res.status(404).json({ success: false, message: 'Farm job not found' });
    }

    // Updated valid transitions to include equipment owner workflow
    const validTransitions = {
      requested:    ['negotiating', 'cancelled'],
      negotiating:  ['accepted', 'cancelled'],
      accepted:     ['on_the_way', 'cancelled'],     // Owner accepted, can start journey
      on_the_way:   ['arrived', 'cancelled'],        // Owner traveling to farm
      arrived:      ['in_progress', 'cancelled'],    // Owner at farm location
      in_progress:  ['completed'],                   // Work started
      completed:    [],                               // Final state
      cancelled:    []                                // Final state
    };

    if (!validTransitions[farmJob.state]?.includes(status)) {
      console.log(`❌ Invalid transition: "${farmJob.state}" → "${status}"`);
      return res.status(400).json({
        success: false,
        message: `Cannot transition from "${farmJob.state}" to "${status}". Valid transitions: ${validTransitions[farmJob.state]?.join(', ') || 'none'}`
      });
    }

    // Update job status
    farmJob.state = status;

    // Set timestamps based on status
    if (status === 'on_the_way') {
      farmJob.departureTime = new Date();
    } else if (status === 'arrived') {
      farmJob.arrivalTime = new Date();
    } else if (status === 'in_progress') {
      farmJob.startTime = new Date();
    } else if (status === 'completed') {
      farmJob.endTime = new Date();
      farmJob.isCompleted = true;
      if (actualDuration) farmJob.actualDuration = actualDuration;
    }

    await farmJob.save();
    console.log(`✅ Job status updated to: ${status}`);

    // Get populated data for notifications
    const farmerId = farmJob.farmer?._id?.toString();
    const owner = farmJob.farmOwner;

    // Notify farmer of status update via WebSocket
    if (farmerId && owner) {
      const customMessage = message || `Equipment is ${status.replace('_', ' ')}`;
      socketService.notifyFarmerOfStatusUpdate(farmerId, farmJob, status, customMessage, owner);
    }

    console.log('📍 ========================================\n');

    res.status(200).json({
      success: true,
      data: farmJob,
      message: `Job status updated to ${status}`
    });
  } catch (error) {
    console.error('📍 ❌ updateJobStatus error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc    Cancel a farm job
// @route   DELETE /api/farmJob/:id
// @access  Private (Farmer who created it)
// ─────────────────────────────────────────────────────────────────────────────
exports.cancelFarmJob = async (req, res, next) => {
  try {
    const jobId = req.params.id;
    const userId = req.user.id;

    const farmJob = await FarmJob.findById(jobId).populate('farmer', '_id');
    if (!farmJob) {
      return res.status(404).json({ success: false, message: 'Farm job not found' });
    }

    const jobFarmerId = farmJob.farmer?._id?.toString() || farmJob.farmer?.toString();
    if (jobFarmerId !== userId && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorised to cancel this job' });
    }

    if (['completed', 'cancelled'].includes(farmJob.state)) {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel a job that is already "${farmJob.state}"`
      });
    }

    farmJob.state = 'cancelled';
    await farmJob.save();

    // Reject all pending offers and notify their owners
    const pendingOffers = await FarmJobOffer.find({ farmJob: jobId, status: 'pending' })
      .populate('owner', '_id');

    if (pendingOffers.length > 0) {
      await FarmJobOffer.updateMany(
        { farmJob: jobId, status: 'pending' },
        { status: 'rejected' }
      );

      pendingOffers.forEach(offer => {
        const ownerId = offer.owner?._id?.toString() || offer.owner?.toString();
        if (ownerId) {
          socketService.emitToUser(ownerId, 'jobCancelled', {
            jobId,
            message: 'The farmer has cancelled this job.',
            timestamp: new Date().toISOString()
          });
        }
      });
    }

    // Notify the farmJob room
    socketService.emitToRoom(`farmJob:${jobId}`, 'jobCancelled', {
      jobId,
      message: 'Job has been cancelled.',
      timestamp: new Date().toISOString()
    });

    res.status(200).json({ success: true, message: 'Farm job cancelled successfully' });
  } catch (error) {
    console.error('cancelFarmJob error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};