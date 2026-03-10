/**
 * Socket.IO service — manages connected user rooms and emits negotiation events.
 *
 * Room strategy:
 *  - Every user joins a personal room:  userId  (for direct messages)
 *  - Every farm job gets its own room:  farmJob:<jobId>  (farmer + competing owners)
 *
 * Event flow:
 *  FARMER creates job
 *    → server emits  farmJobRequested   to each matching owner's personal room
 *
 *  OWNER makes offer
 *    → server emits  newCounterOffer    to farmer's personal room
 *    → server emits  newOfferReceived   to farmJob:<jobId> room (optional broadcast)
 *
 *  FARMER accepts offer
 *    → server emits  offerAccepted      to winning owner's personal room
 *    → server emits  offerRejected      to all other owners' personal rooms
 *
 *  FARMER rejects a single offer
 *    → server emits  offerRejected      to that owner's personal room
 */

let _io = null;

// Map of userId → Set<socket.id>  (supports multiple devices per user)
const connectedUsers = new Map();

// Map of userId → farmerId  (so we know which farmer to notify when owner submits offer)
// This is populated when an owner views / bids on a farm job
const ownerJobMap = new Map(); // ownerId → { jobId, farmerId }

/**
 * Initialise the service with the Socket.IO server instance.
 * Call once from server.js after `io` is created.
 */
const init = (io) => {
  _io = io;

  io.on('connection', (socket) => {
    const userId = socket.handshake.query.userId;
    const userRole = socket.handshake.query.userRole;

    console.log('\n🔌 ========================================');
    console.log('🔌 NEW WEBSOCKET CONNECTION');
    console.log('========================================');
    console.log(`Socket ID: ${socket.id}`);
    console.log(`User ID: ${userId || 'MISSING'}`);
    console.log(`User Role: ${userRole || 'N/A'}`);
    console.log(`IP Address: ${socket.handshake.address}`);
    console.log(`Transport: ${socket.conn.transport.name}`);

    if (!userId) {
      console.warn('⚠️  Socket connected without userId — REJECTING');
      console.log('========================================\n');
      return;
    }

    // ── Join personal room ───────────────────────────────────────────────
    socket.join(userId);
    console.log(`✅ User joined personal room: ${userId}`);

    // Track connected sockets per user (multi-device support)
    if (!connectedUsers.has(userId)) {
      connectedUsers.set(userId, new Set());
    }
    connectedUsers.get(userId).add(socket.id);

    // ✅ CRITICAL: Join user to their personal room for targeted notifications
    socket.join(String(userId));

    console.log(`✅ Socket connected successfully!`);
    console.log(`✅ User joined personal room: ${userId}`);
    console.log(`Total devices for this user: ${connectedUsers.get(userId).size}`);
    console.log(`Total connected users: ${connectedUsers.size}`);
    console.log('========================================\n');

    // ── Join a farm job room (owner subscribes to job updates) ───────────
    // Owner calls this after receiving farmJobRequested so they get
    // real-time updates (e.g. job cancelled, another offer accepted)
    socket.on('joinFarmJobRoom', ({ jobId }) => {
      if (!jobId) return;
      const room = `farmJob:${jobId}`;
      socket.join(room);
      console.log(`\n📌 JOIN FARM JOB ROOM`);
      console.log(`User ID: ${userId}`);
      console.log(`Job ID: ${jobId}`);
      console.log(`Room: ${room}`);
      console.log(`✅ User successfully joined room\n`);
    });

    socket.on('leaveFarmJobRoom', ({ jobId }) => {
      if (!jobId) return;
      const room = `farmJob:${jobId}`;
      socket.leave(room);
      console.log(`📤 userId=${userId} left room ${room}`);
    });

    // ── Farmer joins their own job room so they receive offer events ─────
    // Farmer calls this right after creating the job
    socket.on('subscribeFarmJob', ({ jobId }) => {
      if (!jobId) return;
      console.log(`\n🌾 SUBSCRIBE TO FARM JOB`);
      console.log(`User ID: ${userId} (Farmer)`);
      console.log(`Job ID: ${jobId}`);
      const room = `farmJob:${jobId}`;
      socket.join(room);
      console.log(`🌾 Farmer userId=${userId} subscribed to ${room}`);
    });

    // ── Disconnect ───────────────────────────────────────────────────────
    socket.on('disconnect', (reason) => {
      console.log('\n🔌 ========================================');
      console.log('🔌 WEBSOCKET DISCONNECTED');
      console.log('========================================');
      console.log(`Socket ID: ${socket.id}`);
      console.log(`User ID: ${userId}`);
      console.log(`Reason: ${reason}`);

      const sockets = connectedUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          connectedUsers.delete(userId);
          console.log(`❌ User ${userId} is now completely offline (no devices connected)`);
        } else {
          console.log(`⚠️  User ${userId} still has ${sockets.size} device(s) connected`);
        }
      }

      console.log(`Total connected users: ${connectedUsers.size}`);
      console.log('========================================\n');
    });
  });
};

// ── Targeted emit helpers ─────────────────────────────────────────────────────

/**
 * Emit an event to a specific user's personal room.
 * Safe to call even if the user is currently offline (event is simply dropped).
 */
const emitToUser = (userId, event, payload) => {
  if (!_io) {
    console.warn('socketService.emitToUser called before init()');
    return;
  }
  _io.to(String(userId)).emit(event, payload);
  console.log(`📡 emitToUser → userId=${userId} event=${event}`);
};

/**
 * Emit an event to all members of an arbitrary room (e.g. farmJob:<jobId>).
 */
const emitToRoom = (room, event, payload) => {
  if (!_io) {
    console.warn('socketService.emitToRoom called before init()');
    return;
  }
  _io.to(String(room)).emit(event, payload);
  console.log(`📡 emitToRoom → room=${room} event=${event}`);
};

// ── Farm Job specific helpers ─────────────────────────────────────────────────

/**
 * Notify matching equipment owners that a new farm job is available.
 * Called from farmJobController.createFarmJobRequest
 *
 * @param {string[]} ownerIds  - Array of owner user IDs to notify
 * @param {object}   job       - The populated farm job document
 * @param {string}   categoryType - Equipment category name
 */
const notifyOwnersOfNewJob = (ownerIds, job, categoryType) => {
  if (!_io) {
    console.log('❌ Socket.IO not initialized - cannot send notifications');
    return;
  }

  console.log('\n🔔 ========================================');
  console.log('🔔 NOTIFYING OWNERS VIA WEBSOCKET');
  console.log('========================================');
  console.log(`Job ID: ${job._id}`);
  console.log(`Category: ${categoryType}`);
  console.log(`Number of owners: ${ownerIds.length}`);

  const payload = {
    jobId: job._id,
    job,
    category: categoryType,
    message: `New farm job request for ${categoryType}`,
    timestamp: new Date().toISOString(),
  };

  console.log('\n📦 Payload structure:');
  console.log(`  - jobId: ${payload.jobId}`);
  console.log(`  - category: ${payload.category}`);
  console.log(`  - message: ${payload.message}`);
  console.log(`  - timestamp: ${payload.timestamp}`);

  let notified = 0;
  console.log('\n📤 Emitting to each owner:');
  ownerIds.forEach((ownerId, index) => {
    const ownerIdStr = String(ownerId);
    console.log(`  ${index + 1}. Owner ID: ${ownerIdStr}`);
    console.log(`     Event: farmJobRequested`);
    console.log(`     Room: ${ownerIdStr}`);

    // Check if anyone is connected in this room
    const socketsInRoom = _io.sockets.adapter.rooms.get(ownerIdStr);
    if (socketsInRoom && socketsInRoom.size > 0) {
      console.log(`     ✅ ${socketsInRoom.size} socket(s) connected - notification will be delivered`);
    } else {
      console.log(`     ⚠️  NO SOCKETS connected - owner is offline`);
    }

    emitToUser(ownerIdStr, 'farmJobRequested', payload);
    notified++;
  });

  console.log(`\n📢 ✅ Notified ${notified} owner(s) of new farm job ${job._id}`);
  console.log('========================================\n');
};

/**
 * Notify the farmer that an owner has submitted an offer.
 * Called from farmJobController.makeOffer
 *
 * @param {string} farmerId   - The farmer's user ID
 * @param {object} offer      - The offer document (populated)
 * @param {object} job        - The farm job document
 */
const notifyFarmerOfNewOffer = (farmerId, offer, job) => {
  if (!_io) return;

  const payload = {
    jobId: job._id,
    bookingId: job._id,   // alias so Flutter code works with either field name
    farmJobId: job._id,
    offerId: offer._id,
    ownerId: offer.owner?._id || offer.owner,
    ownerName: offer.owner?.name || offer.owner?.fullName || 'Equipment Owner',
    equipmentName: offer.equipment?.name || offer.equipment?.model || 'Equipment',
    suggestedPrice: job.estimatedPrice,
    farmerOfferPrice: job.farmerOfferPrice,
    counterOffer: {
      totalCost: offer.offeredPrice || offer.totalCost,
      notes: offer.notes || offer.message || '',
    },
    message: `New offer received from an equipment owner`,
    timestamp: new Date().toISOString(),
  };

  // 1. Emit directly to farmer's personal room
  emitToUser(String(farmerId), 'newCounterOffer', payload);

  // 2. Also emit to the farmJob room (catches farmer on multiple devices)
  // emitToRoom(`farmJob:${job._id}`, 'newCounterOffer', payload);

  console.log(`💬 Notified farmer ${farmerId} of new offer on job ${job._id}`);
};

/**
 * Notify winning owner that farmer accepted their offer.
 * Notify all losing owners that their offer was rejected.
 * Called from farmJobController.acceptOffer
 *
 * @param {string}   winnerOwnerId  - The owner whose offer was accepted
 * @param {string[]} loserOwnerIds  - All other owners who submitted offers
 * @param {object}   job            - The farm job document
 * @param {object}   acceptedOffer  - The accepted offer document
 */
const notifyOfferOutcome = (winnerOwnerId, loserOwnerIds, job, acceptedOffer) => {
  if (!_io) return;

  // Notify winner with full job data for navigation
  emitToUser(String(winnerOwnerId), 'offerAccepted', {
    jobId: job._id,
    bookingId: job._id,
    offerId: acceptedOffer._id,
    finalPrice: {
      totalCost: acceptedOffer.offeredPrice || acceptedOffer.totalCost,
      notes: acceptedOffer.notes || '',
    },
    farmLocation: job.farmLocation,
    farmerName: job.farmer?.name || job.farmer?.fullName || 'Farmer',
    farmerPhone: job.farmer?.phone,
    message: 'Your offer has been accepted! Proceed to the farm.',
    timestamp: new Date().toISOString(),
    // Send full job data for the tracking screen
    job: {
      _id: job._id,
      state: job.state,
      status: job.state, // Alias for consistency
      farmer: {
        _id: job.farmer?._id,
        name: job.farmer?.name || job.farmer?.fullName,
        phone: job.farmer?.phone,
      },
      farmLocation: job.farmLocation,
      actualJobPrice: job.actualJobPrice || acceptedOffer.offeredPrice,
      category: job.category,
      acreage: job.acreage,
      estimatedDuration: job.estimatedDuration,
      jobDescription: job.jobDescription,
    },
  });

  console.log(`🎉 ========================================`);
  console.log(`🎉 OFFER ACCEPTED NOTIFICATION SENT`);
  console.log(`🎉 Winner Owner ID: ${winnerOwnerId}`);
  console.log(`🎉 Job ID: ${job._id}`);
  console.log(`🎉 Job State: ${job.state}`);
  console.log(`🎉 ========================================`);

  // Notify losers
  loserOwnerIds.forEach((ownerId) => {
    emitToUser(String(ownerId), 'offerRejected', {
      jobId: job._id,
      bookingId: job._id,
      reason: 'The farmer selected another offer.',
      message: 'Your offer was not selected for this job.',
      timestamp: new Date().toISOString(),
    });
  });

  // Notify the farmJob room that the job is now taken
  emitToRoom(`farmJob:${job._id}`, 'jobTaken', {
    jobId: job._id,
    message: 'This job has been assigned to an owner.',
    timestamp: new Date().toISOString(),
  });

  console.log(`🏆 Offer outcome notified: winner=${winnerOwnerId} losers=${loserOwnerIds.length}`);
};

/**
 * Notify an owner that their specific offer was manually rejected by the farmer.
 * Called from farmJobController when farmer rejects one offer (not all).
 */
const notifyOfferRejected = (ownerId, job, offerId) => {
  emitToUser(String(ownerId), 'offerRejected', {
    jobId: job._id,
    bookingId: job._id,
    offerId,
    reason: 'The farmer declined your offer.',
    message: 'Your offer was declined.',
    timestamp: new Date().toISOString(),
  });
};

/**
 * Notify the farmer of job status updates from the equipment owner.
 * Called from farmJobController when owner updates job status (on the way, arrived, started, completed)
 *
 * @param {string} farmerId    - The farmer's user ID
 * @param {object} job         - The farm job document
 * @param {string} status      - New status: on_the_way, arrived, in_progress, completed
 * @param {string} message     - Status update message
 * @param {object} owner       - The equipment owner document
 */
const notifyFarmerOfStatusUpdate = (farmerId, job, status, message, owner) => {
  if (!_io) return;

  console.log('\n📍 ========================================');
  console.log('📍 NOTIFYING FARMER OF JOB STATUS UPDATE');
  console.log('========================================');
  console.log(`Job ID: ${job._id}`);
  console.log(`Farmer ID: ${farmerId}`);
  console.log(`New Status: ${status}`);
  console.log(`Message: ${message}`);
  console.log(`Owner: ${owner?.name || 'Unknown'}`);

  const payload = {
    jobId: job._id,
    status,
    message,
    ownerName: owner?.name || owner?.fullName || 'Equipment Owner',
    ownerPhone: owner?.phone || '',
    ownerId: owner?._id,
    equipment: job.equipment?.name || job.equipment?.model || 'Equipment',
    equipmentId: job.equipment?._id,
    farmLocation: job.farmLocation,
    actualJobPrice: job.actualJobPrice,
    timestamp: new Date().toISOString(),
  };

  console.log('\n📦 Payload:');
  console.log(`  - status: ${status}`);
  console.log(`  - message: ${message}`);
  console.log(`  - ownerName: ${payload.ownerName}`);
  console.log(`  - ownerPhone: ${payload.ownerPhone}`);

  // Emit to farmer's personal room
  emitToUser(String(farmerId), 'jobStatusUpdate', payload);

  // Also emit to the farmJob room (catches farmer on multiple devices)
  // emitToRoom(`farmJob:${job._id}`, 'jobStatusUpdate', payload);

  // Check if anyone is connected
  const socketsInRoom = _io.sockets.adapter.rooms.get(String(farmerId));
  if (socketsInRoom && socketsInRoom.size > 0) {
    console.log(`📍 ✅ ${socketsInRoom.size} socket(s) connected - notification will be delivered`);
  } else {
    console.log(`📍 ⚠️  NO SOCKETS connected - farmer is offline`);
  }

  console.log(`📍 ✅ Farmer notified of ${status} status update`);
  console.log('========================================\n');
};

module.exports = {
  init,
  emitToUser,
  emitToRoom,
  connectedUsers,
  // Farm job helpers
  notifyOwnersOfNewJob,
  notifyFarmerOfNewOffer,
  notifyOfferOutcome,
  notifyOfferRejected,
  notifyFarmerOfStatusUpdate,
};