/**
 * Negotiation Controller
 *
 * Implements the multi-party price negotiation flow:
 *
 *   1. Farmer creates booking with suggestedPrice (system) + farmerOfferPrice (manual)
 *      → owner receives `newBookingRequest` socket event  (handled in bookingController)
 *
 *   2. Owner sends a counter-offer price          POST /api/bookings/:id/negotiate
 *      → farmer receives `newCounterOffer` socket event
 *
 *   3. Farmer accepts one counter-offer           POST /api/bookings/:id/accept-offer
 *      → accepted owner receives `offerAccepted` socket event
 *      → all other owners with active offers receive `offerRejected` socket event
 *
 *   4. Farmer rejects a specific counter-offer    POST /api/bookings/:id/reject-offer
 *      → owner receives `offerRejected` socket event
 */

const Booking = require('../models/Booking');
const socketService = require('../utils/socketService');

// ---------------------------------------------------------------------------
// POST /api/bookings/:id/negotiate
// Owner submits a counter-offer price for a booking
// @access Private (owner)
// ---------------------------------------------------------------------------
exports.submitCounterOffer = async (req, res, next) => {
  try {
    console.log('\n--- Submit Counter Offer ---');
    console.log('Booking ID:', req.params.id);
    console.log('User ID:', req.user.id);
    console.log('Counter Offer:', req.body);

    const { totalCost, notes } = req.body;

    if (!totalCost || isNaN(Number(totalCost))) {
      console.error('Invalid totalCost:', totalCost);
      return res.status(400).json({ success: false, message: 'totalCost is required and must be a number' });
    }

    const booking = await Booking.findById(req.params.id)
      .populate('farmer', 'name')
      .populate('equipment', 'name');

    if (!booking) {
      console.error('Booking not found:', req.params.id);
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const ownerId = booking.owner?.toString();
    console.log('Booking Owner ID:', ownerId);
    console.log('Is Owner:', ownerId === req.user.id);

    // Only the booking's owner can counter-offer
    if (ownerId !== req.user.id) {
      console.error('Authorization failed - User is not the owner');
      return res.status(403).json({ success: false, message: 'Not authorised to negotiate this booking' });
    }

    // Only allow negotiation while the booking is pending
    if (!['pending', 'approved'].includes(booking.status)) {
      return res.status(400).json({ success: false, message: `Cannot negotiate a booking with status "${booking.status}"` });
    }

    // Mark any previous active offer from this owner as countered
    booking.offerHistory.forEach((offer) => {
      if (String(offer.userId) === req.user.id && offer.status === 'active') {
        offer.status = 'countered';
      }
    });

    // Push the new offer
    const newOffer = {
      offeredBy: 'owner',
      userId: req.user.id,
      totalCost: Number(totalCost),
      notes: notes || '',
      status: 'active'
    };
    booking.offerHistory.push(newOffer);

    // Store the latest owner price for quick reference
    booking.ownerPrice = { totalCost: Number(totalCost), notes };

    await booking.save();

    // Notify the farmer via socket
    socketService.emitToUser(String(booking.farmer._id), 'newCounterOffer', {
      bookingId: booking._id,
      offerId: booking.offerHistory[booking.offerHistory.length - 1]._id,
      ownerId: req.user.id,
      ownerName: req.user.name,
      equipmentName: booking.equipment?.name,
      suggestedPrice: booking.suggestedPrice,
      farmerOfferPrice: booking.farmerOfferPrice,
      counterOffer: { totalCost: Number(totalCost), notes },
      message: `The equipment owner has sent you a counter-offer of ${totalCost}.`
    });

    res.status(200).json({
      success: true,
      message: 'Counter-offer submitted successfully.',
      data: { offerId: booking.offerHistory[booking.offerHistory.length - 1]._id, totalCost, notes }
    });
  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// POST /api/bookings/:id/accept-offer
// Farmer accepts one counter-offer; all others are marked rejected
// Body: { offerId }
// @access Private (farmer)
// ---------------------------------------------------------------------------
exports.acceptOffer = async (req, res, next) => {
  try {
    console.log('\n--- Accept Offer ---');
    console.log('Booking ID:', req.params.id);
    console.log('User ID:', req.user.id);
    console.log('Offer ID:', req.body.offerId);

    const { offerId } = req.body;

    if (!offerId) {
      console.error('Missing offerId');
      return res.status(400).json({ success: false, message: 'offerId is required' });
    }

    const booking = await Booking.findById(req.params.id)
      .populate('owner', 'name');

    if (!booking) {
      console.error('Booking not found:', req.params.id);
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const farmerId = booking.farmer?.toString();
    console.log('Booking Farmer ID:', farmerId);
    console.log('Is Farmer:', farmerId === req.user.id);

    if (farmerId !== req.user.id) {
      console.error('Authorization failed - User is not the farmer');
      return res.status(403).json({ success: false, message: 'Only the farmer can accept offers' });
    }

    // Find the target offer
    const targetOffer = booking.offerHistory.id(offerId);
    if (!targetOffer) {
      return res.status(404).json({ success: false, message: 'Offer not found in this booking' });
    }

    if (targetOffer.status !== 'active') {
      return res.status(400).json({ success: false, message: `Cannot accept an offer with status "${targetOffer.status}"` });
    }

    // Accept the chosen offer, reject all other active offers
    const rejectedOwnerIds = [];
    booking.offerHistory.forEach((offer) => {
      if (String(offer._id) === String(offerId)) {
        offer.status = 'accepted';
      } else if (offer.status === 'active') {
        offer.status = 'rejected';
        if (offer.offeredBy === 'owner') {
          rejectedOwnerIds.push(String(offer.userId));
        }
      }
    });

    // Record the final agreed price
    booking.finalPrice = {
      totalCost: targetOffer.totalCost,
      notes: targetOffer.notes
    };

    // Move booking to approved
    booking.status = 'approved';
    booking.ownerResponse = {
      status: 'approved',
      message: 'Price negotiation accepted by farmer.',
      respondedAt: new Date()
    };

    await booking.save();

    // Notify the accepted owner
    socketService.emitToUser(String(targetOffer.userId), 'offerAccepted', {
      bookingId: booking._id,
      offerId,
      finalPrice: booking.finalPrice,
      farmerName: req.user.name,
      message: `Your price offer of ${targetOffer.totalCost} has been accepted by the farmer.`
    });

    // Notify rejected owners
    rejectedOwnerIds.forEach((ownerId) => {
      socketService.emitToUser(ownerId, 'offerRejected', {
        bookingId: booking._id,
        message: 'The farmer has accepted another offer. Your offer was not selected.'
      });
    });

    res.status(200).json({
      success: true,
      message: 'Offer accepted. Booking is now approved.',
      data: { finalPrice: booking.finalPrice, bookingStatus: booking.status }
    });
  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// POST /api/bookings/:id/reject-offer
// Farmer rejects a specific counter-offer
// Body: { offerId, reason }
// @access Private (farmer)
// ---------------------------------------------------------------------------
exports.rejectOffer = async (req, res, next) => {
  try {
    console.log('\n--- Reject Offer ---');
    console.log('Booking ID:', req.params.id);
    console.log('User ID:', req.user.id);
    console.log('Offer ID:', req.body.offerId);

    const { offerId, reason } = req.body;

    if (!offerId) {
      console.error('Missing offerId');
      return res.status(400).json({ success: false, message: 'offerId is required' });
    }

    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      console.error('Booking not found:', req.params.id);
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const farmerId = booking.farmer?.toString();
    console.log('Booking Farmer ID:', farmerId);
    console.log('Is Farmer:', farmerId === req.user.id);

    if (farmerId !== req.user.id) {
      console.error('Authorization failed - User is not the farmer');
      return res.status(403).json({ success: false, message: 'Only the farmer can reject offers' });
    }

    const targetOffer = booking.offerHistory.id(offerId);
    if (!targetOffer) {
      return res.status(404).json({ success: false, message: 'Offer not found' });
    }

    if (targetOffer.status !== 'active') {
      return res.status(400).json({ success: false, message: `Cannot reject an offer with status "${targetOffer.status}"` });
    }

    targetOffer.status = 'rejected';
    await booking.save();

    // Notify the owner whose offer was rejected
    if (targetOffer.offeredBy === 'owner') {
      socketService.emitToUser(String(targetOffer.userId), 'offerRejected', {
        bookingId: booking._id,
        offerId,
        reason: reason || 'Farmer rejected the offer.',
        message: 'Your price offer has been rejected by the farmer.'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Offer rejected.',
      data: { offerId, status: 'rejected' }
    });
  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// GET /api/bookings/:id/offers
// Get all offers/history for a booking (visible to both farmer and owner)
// @access Private
// ---------------------------------------------------------------------------
exports.getOfferHistory = async (req, res, next) => {
  try {
    console.log('\n--- Get Offer History ---');
    console.log('Booking ID:', req.params.id);
    console.log('User ID:', req.user.id);
    console.log('User Role:', req.user.role);

    const booking = await Booking.findById(req.params.id)
      .select('suggestedPrice farmerOfferPrice ownerPrice finalPrice offerHistory status farmer owner');

    if (!booking) {
      console.error('Booking not found:', req.params.id);
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    console.log('Booking Farmer:', booking.farmer);
    console.log('Booking Owner:', booking.owner);

    const farmerId = booking.farmer?.toString();
    const ownerId = booking.owner?.toString();

    console.log('Parsed Farmer ID:', farmerId);
    console.log('Parsed Owner ID:', ownerId);
    console.log('Is Farmer:', farmerId === req.user.id);
    console.log('Is Owner:', ownerId === req.user.id);
    console.log('Is Admin:', req.user.role === 'admin');

    const isParty =
      farmerId === req.user.id ||
      ownerId === req.user.id ||
      req.user.role === 'admin';

    console.log('Is Party:', isParty);

    if (!isParty) {
      console.error('Authorization failed - User not a party to this booking');
      return res.status(403).json({ success: false, message: 'Not authorised to view this booking' });
    }

    console.log('Authorization successful');

    res.status(200).json({
      success: true,
      data: {
        suggestedPrice: booking.suggestedPrice,
        farmerOfferPrice: booking.farmerOfferPrice,
        ownerPrice: booking.ownerPrice,
        finalPrice: booking.finalPrice,
        offerHistory: booking.offerHistory,
        bookingStatus: booking.status
      }
    });
  } catch (error) {
    console.error('Error fetching offer history:', error.message);
    next(error);
  }
};
