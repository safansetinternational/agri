# ✅ Farm Job Offer System - Fixed!

## 🐛 **Problem**

Mobile app was trying to fetch offers from the wrong endpoint:
```
GET /api/bookings/69aa35c9b7036ff249d262ac/offers  ❌ 404 Not Found
```

**Why it failed:**
- Farm jobs use `/api/farmJob` routes
- Bookings use `/api/bookings` routes
- App was calling booking endpoint for a farm job

---

## ✅ **Solution**

### 1. **Created FarmJobOffer Model**
Stores all offers made by equipment owners:

```javascript
// src/models/FarmJobOffer.js
{
  farmJob: ObjectId,           // Which farm job
  owner: ObjectId,             // Who made the offer
  equipment: ObjectId,         // Which equipment
  offeredPrice: Number,        // Price offered
  priceBreakdown: {...},       // Detailed breakdown
  message: String,             // Owner's message
  status: "pending" | "accepted" | "rejected"
}
```

### 2. **Added Offers Endpoint**
```
GET /api/farmJob/:id/offers
```

**Returns:**
```json
{
  "success": true,
  "count": 2,
  "data": [
    {
      "_id": "65e...",
      "farmJob": "69aa35...",
      "owner": {
        "name": "John Owner",
        "phone": "+263771234567",
        "rating": { "average": 4.5, "count": 20 }
      },
      "equipment": {
        "name": "Massey Ferguson MF 375",
        "type": "tractor",
        "brand": "Massey Ferguson",
        "model": "MF 375",
        "horsePower": 75,
        "images": [...]
      },
      "offeredPrice": 300.0,
      "message": "Available today, can start at 8am",
      "status": "pending",
      "createdAt": "2024-03-06T..."
    }
  ]
}
```

### 3. **Updated Owner Make Offer**
When owner makes offer, it's now STORED in database:

```javascript
POST /api/farmJob/:id/offer
{
  "equipmentId": "65e456...",
  "offeredPrice": 300.0,
  "message": "Available today",
  "priceBreakdown": {
    "equipmentCost": 200,
    "operatorCost": 80,
    "transportCost": 50,
    "totalCost": 330
  }
}
```

**What happens:**
1. ✅ Validates equipment belongs to owner
2. ✅ Checks equipment matches job category
3. ✅ Stores offer in database
4. ✅ Notifies farmer via WebSocket
5. ✅ Returns success

### 4. **Updated Mobile App**
Changed to use farm job endpoint:

```dart
// OLD (booking system):
final response = await _apiService.getOfferHistory(widget.bookingId);

// NEW (farm job system):
final response = await _apiService.getFarmJobOffers(widget.bookingId);
```

**API Service method:**
```dart
Future<Map<String, dynamic>> getFarmJobOffers(String farmJobId) async {
  final response = await http.get(
    Uri.parse('${ApiConstants.baseUrl}/api/farmJob/$farmJobId/offers'),
    headers: _getHeaders(),
  );
  return await _handleResponse(response);
}
```

---

## 🔄 **Complete Offer Flow**

### **Step 1: Farmer Requests Job**
```
POST /api/farmJob/request
{
  "category": "tractor",
  "acreage": 10,
  ...
}

Response: { jobId: "69aa35..." }
```

### **Step 2: Mobile App Shows Waiting Screen**
```dart
Navigator.push(
  context,
  MaterialPageRoute(
    builder: (context) => BookingOffersScreen(
      bookingId: jobId, // "69aa35..."
    ),
  ),
);
```

### **Step 3: Screen Starts Polling**
```dart
// Polls every 10 seconds
Timer.periodic(Duration(seconds: 10), (timer) {
  _loadOffers();
});

void _loadOffers() async {
  final response = await _apiService.getFarmJobOffers(jobId);
  // Updates UI with offers
}
```

**Initial state:**
```
GET /api/farmJob/69aa35.../offers
Response: { count: 0, data: [] }

UI shows: "Waiting for offers from equipment owners..."
```

### **Step 4: Owner Makes Offer**
```
POST /api/farmJob/69aa35.../offer
{
  "equipmentId": "65e456...",
  "offeredPrice": 300.0
}
```

**Offer stored in database:**
```javascript
{
  _id: "65e789...",
  farmJob: "69aa35...",
  owner: "65e123...",
  equipment: "65e456...",
  offeredPrice: 300.0,
  status: "pending"
}
```

### **Step 5: Farmer's Screen Auto-Refreshes**
```
GET /api/farmJob/69aa35.../offers (10 seconds later)
Response: {
  count: 1,
  data: [{ owner, equipment, offeredPrice: 300 }]
}
```

**UI updates to show:**
```
┌───────────────────────────────┐
│ 1 Offer Received!             │
├───────────────────────────────┤
│ John Owner                    │
│ Massey Ferguson MF 375        │
│ Price: $300.00                │
│ "Available today at 8am"      │
│                               │
│ [View Details] [Accept]       │
└───────────────────────────────┘
```

### **Step 6: More Owners Make Offers**
```
Owner B: POST /api/farmJob/69aa35.../offer { price: 280 }
Owner C: POST /api/farmJob/69aa35.../offer { price: 320 }
```

**Next poll (10 seconds later):**
```
GET /api/farmJob/69aa35.../offers
Response: { count: 3, data: [...] }
```

**UI shows all offers sorted by price:**
```
┌───────────────────────────────┐
│ 3 Offers Received!            │
├───────────────────────────────┤
│ Owner B - $280  ⭐ Best Price │
│ Owner A - $300                │
│ Owner C - $320                │
└───────────────────────────────┘
```

### **Step 7: Farmer Accepts Offer**
```
POST /api/farmJob/69aa35.../accept
{
  "ownerId": "65e124...",      // Owner B
  "equipmentId": "65e457...",
  "agreedPrice": 280.0
}
```

**Backend updates:**
1. ✅ FarmJob: farmOwner = Owner B, equipment = his tractor
2. ✅ Equipment: status = "rented"
3. ✅ Offer (Owner B): status = "accepted"
4. ✅ Other Offers: status = "rejected"
5. ✅ Notifies Owner B: "Farmer accepted your offer!"

**Response:**
```json
{
  "success": true,
  "data": {
    "farmOwner": {
      "name": "Owner B",
      "phone": "+263771234567"
    },
    "equipment": {...},
    "state": "accepted"
  }
}
```

**UI shows:**
```
✅ Offer Accepted!

Equipment: John Deere 5075E
Owner: Owner B
Phone: +263771234567
Price: $280.00

[📞 Call Owner]
```

---

## 🎯 **Key Differences: Farm Jobs vs Bookings**

| Feature | Bookings (Old) | Farm Jobs (New) |
|---------|---------------|-----------------|
| **Endpoint** | `/api/bookings` | `/api/farmJob` |
| **Offers Storage** | In Booking model | Separate FarmJobOffer model |
| **Farmer Selects** | Specific equipment | Category only |
| **Who Notified** | One owner | All owners with that category |
| **Offers Endpoint** | `/api/bookings/:id/offers` | `/api/farmJob/:id/offers` |
| **Offer Model** | Part of booking | FarmJobOffer collection |
| **Equipment Assigned** | At booking creation | After farmer accepts offer |

---

## 🧪 **Testing the Offer Flow**

### Test 1: No Offers Yet
```bash
# Farmer creates job
POST /api/farmJob/request
Response: { jobId: "69aa35..." }

# Check offers (should be empty)
GET /api/farmJob/69aa35.../offers
Response: { count: 0, data: [] }
```

### Test 2: Owner Makes Offer
```bash
# Owner makes offer
POST /api/farmJob/69aa35.../offer
{
  "equipmentId": "65e456...",
  "offeredPrice": 300.0,
  "message": "Available today"
}
Response: { success: true }

# Check offers (should have 1)
GET /api/farmJob/69aa35.../offers
Response: {
  count: 1,
  data: [{
    owner: { name: "John" },
    equipment: { name: "Massey Ferguson" },
    offeredPrice: 300
  }]
}
```

### Test 3: Multiple Offers
```bash
# Owner A offers $300
POST /api/farmJob/69aa35.../offer
{ equipmentId: "...", offeredPrice: 300 }

# Owner B offers $280
POST /api/farmJob/69aa35.../offer
{ equipmentId: "...", offeredPrice: 280 }

# Owner C offers $320
POST /api/farmJob/69aa35.../offer
{ equipmentId: "...", offeredPrice: 320 }

# Check offers (sorted by price)
GET /api/farmJob/69aa35.../offers
Response: { count: 3, data: [280, 300, 320] }
```

### Test 4: Accept Offer
```bash
# Farmer accepts Owner B's offer ($280)
POST /api/farmJob/69aa35.../accept
{
  "ownerId": "65e124...",
  "equipmentId": "65e457...",
  "agreedPrice": 280
}

# Check offers (Owner B = accepted, others = rejected)
GET /api/farmJob/69aa35.../offers
Response: {
  count: 3,
  data: [
    { owner: "B", status: "accepted" },
    { owner: "A", status: "rejected" },
    { owner: "C", status: "rejected" }
  ]
}
```

---

## 📊 **Server Logs to Expect**

### When Farmer Requests Job:
```
📝 Request Body: { category: 'tractor', ... }
🔍 Looking for category: "tractor"
✅ Category "tractor" found! ID: 65e123...
🌾 New farm job requested by farmer ...
📢 Notifying 3 equipment owner(s)
✅ All 3 equipment owner(s) notified
POST /api/farmJob/request 200 ✅
```

### When Mobile App Polls for Offers:
```
--- Get Farm Job Offers ---
Farm Job ID: 69aa35c9b7036ff249d262ac
📋 Found 0 offer(s) for job 69aa35...
GET /api/farmJob/69aa35.../offers 200 ✅
```

### When Owner Makes Offer:
```
✅ New offer created from John Owner
📧 Notifying farmer via WebSocket
POST /api/farmJob/69aa35.../offer 200 ✅
```

### When Polling Again (after offer):
```
--- Get Farm Job Offers ---
Farm Job ID: 69aa35c9b7036ff249d262ac
📋 Found 1 offer(s) for job 69aa35...
GET /api/farmJob/69aa35.../offers 200 ✅
```

---

## ✅ **Summary of Changes**

### Backend:
1. ✅ Created `FarmJobOffer` model
2. ✅ Updated `makeOffer` to store offers in database
3. ✅ Added `GET /api/farmJob/:id/offers` endpoint
4. ✅ Updated `acceptOffer` to mark offers as accepted/rejected
5. ✅ Added offer status tracking

### Mobile App:
1. ✅ Added `getFarmJobOffers()` method to ApiService
2. ✅ Updated `BookingOffersScreen` to use farm job endpoint
3. ✅ Kept polling mechanism (every 10 seconds)

### API Constants:
1. ✅ Already had `farmJobOffers()` helper method

---

## 🎉 **Result**

**Before:**
```
❌ GET /api/bookings/.../offers → 404 Not Found
❌ No offers stored
❌ Polling failed
```

**After:**
```
✅ GET /api/farmJob/.../offers → 200 OK
✅ Offers stored in database
✅ Polling works
✅ Real-time updates every 10 seconds
✅ Farmer sees all offers
✅ Can accept offers
✅ Equipment assigned correctly
```

**The offer system is now fully functional!** 🚀
