# 🌾 Farm Job System - Complete End-to-End Guide

## 📋 **System Overview**

The farm job system connects **farmers** who need equipment with **equipment owners** who have that equipment available.

### **Key Concept:**
- ❌ Farmers do NOT select specific tractors/equipment
- ✅ Farmers select a CATEGORY (e.g., "tractor")
- ✅ System finds ALL owners who have equipment in that category
- ✅ Owners make offers with their specific equipment
- ✅ Farmer accepts the best offer

---

## 🏗️ **System Architecture**

```
┌─────────────┐      ┌──────────────┐      ┌────────────┐
│ FarmCategory│◄─────│  Equipment   │◄─────│    User    │
│   (Model)   │      │   (Model)    │      │  (Owner)   │
└─────────────┘      └──────────────┘      └────────────┘
       ▲                     ▲                     ▲
       │                     │                     │
       │                     └─────────┬───────────┘
       │                               │
       └───────────────────────────────┤
                                       │
                              ┌────────▼────────┐
                              │    FarmJob      │
                              │    (Model)      │
                              └─────────────────┘
                                       ▲
                                       │
                              ┌────────┴────────┐
                              │    User         │
                              │   (Farmer)      │
                              └─────────────────┘
```

---

## 🗂️ **Database Models**

### 1. **FarmCategory**
```javascript
{
  categoryName: "tractor",      // Lowercase category name
  description: "Heavy-duty tractors...",
  baseRate: 200,
  ratePerHour: 50,
  ratePerAcre: 30,
  estimatedDuration: 8
}
```

### 2. **Equipment** (Updated)
```javascript
{
  owner: ObjectId → User,
  name: "Massey Ferguson MF 375",
  type: "tractor",              // Must match FarmCategory.categoryName
  category: ObjectId → FarmCategory,  // NEW: Link to category
  brand: "Massey Ferguson",
  model: "MF 375",
  pricing: {
    hourlyRate: 50,
    perAcreRate: 30,
    operatorCharge: 20,
    transportCharge: 50
  },
  availability: {
    status: "available" | "rented" | "maintenance"
  }
}
```

### 3. **FarmJob** (Updated)
```javascript
{
  farmer: ObjectId → User,
  farmOwner: ObjectId → User,
  equipment: ObjectId → Equipment,  // NEW: Specific equipment assigned
  category: ObjectId → FarmCategory,
  farmLocation: {
    address: "Belvedere South, Harare...",
    coordinates: [31.033, -17.835]
  },
  acreage: 2.0,
  estimatedDuration: 4,
  jobDescription: "Need plowing for 2 acres",
  estimatedPrice: 330.0,
  actualJobPrice: 300.0,
  state: "requested" | "accepted" | "in_progress" | "completed"
}
```

### 4. **User** (Updated)
```javascript
{
  name: "John Owner",
  role: "owner" | "farmer",
  phone: "+263771234567",
  isOnline: true,
  isVerified: true,
  isActive: true
}
```

---

## 🔄 **Complete Flow (End-to-End)**

### **Phase 1: Setup (One-time)**

#### Step 1: Seed Farm Categories
```bash
cd /Users/learnmoremusikiri/Documents/ps/dr/farm-equipment-rental
node src/seedFarmCategories.js
```

**Output:**
```
🗑️  Cleared existing farm categories
✅ Seeded 8 farm categories:
   - tractor (ID: 65e123...)
   - harvester (ID: 65e124...)
   - plough (ID: 65e125...)
   ...
```

#### Step 2: Owner Registers Equipment
**POST /api/equipment**
```json
{
  "name": "John's Massey Ferguson Tractor",
  "type": "tractor",
  "brand": "Massey Ferguson",
  "model": "MF 375",
  "year": 2020,
  "horsePower": 75,
  "pricing": {
    "hourlyRate": 50,
    "perAcreRate": 30,
    "operatorCharge": 20,
    "transportCharge": 50
  },
  "location": {
    "coordinates": [31.05, -17.83],
    "address": "Harare"
  }
}
```

**What Happens:**
- Equipment created with type "tractor"
- Automatically linked to FarmCategory "tractor"
- Owner now has equipment available for jobs

---

### **Phase 2: Farmer Requests Job**

#### Farmer Submits Request
**POST /api/farmJob/request**
```json
{
  "category": "tractor",
  "farmLocationAddress": "Belvedere South, Harare",
  "farmLocationCoordinates": [31.033, -17.835],
  "acreage": 2.0,
  "estimatedDuration": 4,
  "jobDescription": "Need tractor for plowing 2 acres",
  "estimatedPrice": 330.0,
  "cropType": "wheat",
  "soilType": "clay",
  "operationType": "ploughing"
}
```

**Backend Processing:**
```javascript
1. Receive category name: "tractor"
2. Find FarmCategory with categoryName = "tractor"
3. Find ALL Equipment where type = "tractor" AND status = "available"
4. Get unique owners from equipment list
5. Notify all owners via WebSocket

Example:
- Found 5 equipment items (type: "tractor")
- Owned by 3 different owners
- Notify 3 owners: Owner A, Owner B, Owner C
```

**Response:**
```json
{
  "success": true,
  "data": {
    "_id": "65e789...",
    "farmer": {...},
    "category": {...},
    "state": "requested"
  },
  "message": "Farm job request sent to 3 available owner(s)"
}
```

**WebSocket Notification (to owners):**
```json
{
  "event": "farmJobRequested",
  "data": {
    "job": {...},
    "message": "New farm job request for tractor"
  }
}
```

---

### **Phase 3: Owners Make Offers**

#### Owner A Makes Offer
**POST /api/farmJob/65e789.../offer**
```json
{
  "equipmentId": "65e456...",  // John's tractor ID
  "offeredPrice": 300.0,
  "message": "I can do it today with my Massey Ferguson"
}
```

**Backend Processing:**
```javascript
1. Verify equipment exists and belongs to Owner A
2. Verify equipment type = "tractor" (matches job category)
3. Notify farmer via WebSocket
```

**WebSocket Notification (to farmer):**
```json
{
  "event": "farmOwnerOffer",
  "data": {
    "jobId": "65e789...",
    "owner": {
      "id": "65e123...",
      "name": "John Owner",
      "phone": "+263771234567",
      "rating": { "average": 4.5, "count": 20 }
    },
    "equipment": {
      "id": "65e456...",
      "name": "John's Massey Ferguson Tractor",
      "type": "tractor",
      "brand": "Massey Ferguson",
      "model": "MF 375",
      "horsePower": 75,
      "images": [...]
    },
    "offeredPrice": 300.0,
    "message": "I can do it today..."
  }
}
```

#### Owner B Makes Offer
**POST /api/farmJob/65e789.../offer**
```json
{
  "equipmentId": "65e457...",  // Different tractor
  "offeredPrice": 280.0,
  "message": "Available tomorrow morning"
}
```

---

### **Phase 4: Farmer Accepts Offer**

#### Farmer Accepts Owner B's Offer
**POST /api/farmJob/65e789.../accept**
```json
{
  "ownerId": "65e124...",      // Owner B
  "equipmentId": "65e457...",  // Owner B's tractor
  "agreedPrice": 280.0
}
```

**Backend Processing:**
```javascript
1. Verify farmer owns this job request
2. Verify equipment belongs to ownerId
3. Update FarmJob:
   - farmOwner = ownerId
   - equipment = equipmentId
   - actualJobPrice = 280.0
   - state = "accepted"
   - ownerPhone = "+263771234567"
4. Update Equipment availability.status = "rented"
5. Notify Owner B via WebSocket
```

**Response:**
```json
{
  "success": true,
  "data": {
    "_id": "65e789...",
    "farmer": {...},
    "farmOwner": {
      "name": "Owner B",
      "phone": "+263771234567",
      "rating": {...}
    },
    "equipment": {
      "name": "John Deere 5075E",
      "type": "tractor",
      "brand": "John Deere",
      ...
    },
    "actualJobPrice": 280.0,
    "state": "accepted",
    "ownerPhone": "+263771234567"
  },
  "message": "Offer accepted successfully. You can now contact the owner."
}
```

**Mobile App Shows:**
```
✅ Job Accepted!

Equipment: John Deere 5075E
Owner: Owner B
Phone: +263771234567
Price: $280.00

[Call Owner Button]
```

---

### **Phase 5: Job Execution**

#### 1. Farmer Arrives
**PUT /api/farmJob/65e789.../status**
```json
{
  "farmerArrived": true
}
```

#### 2. Start Job
**PUT /api/farmJob/65e789.../status**
```json
{
  "startJob": true
}
```
- Updates state to "in_progress"
- Records startTime

#### 3. Complete Job
**PUT /api/farmJob/65e789.../status**
```json
{
  "jobCompleted": true
}
```
- Updates state to "completed"
- Records endTime
- Calculates actualDuration
- Sets equipment back to "available"

#### 4. Owner Confirms
**PUT /api/farmJob/65e789.../status**
```json
{
  "ownerConfirmed": true
}
```

#### 5. Payment
**PUT /api/farmJob/65e789.../status**
```json
{
  "paymentDone": true
}
```

---

## 🧪 **Testing the Complete Flow**

### Prerequisites
```bash
# 1. Start MongoDB
# 2. Start Backend
cd /Users/learnmoremusikiri/Documents/ps/dr/farm-equipment-rental
npm run dev

# 3. Seed Categories
node src/seedFarmCategories.js
```

### Test Scenario

#### Setup: Create Test Users
```bash
# Register Owner
POST /api/auth/register
{
  "name": "John Owner",
  "email": "owner@test.com",
  "password": "123456",
  "phone": "0771234567",
  "role": "owner"
}

# Register Farmer
POST /api/auth/register
{
  "name": "Mary Farmer",
  "email": "farmer@test.com",
  "password": "123456",
  "phone": "0777654321",
  "role": "farmer"
}
```

#### Step 1: Owner Creates Equipment
```bash
# Login as Owner
POST /api/auth/login
{ "email": "owner@test.com", "password": "123456" }

# Create Tractor
POST /api/equipment
Authorization: Bearer <owner_token>
{
  "name": "My Massey Ferguson Tractor",
  "type": "tractor",
  "brand": "Massey Ferguson",
  "model": "MF 375",
  "year": 2020,
  "horsePower": 75,
  "fuelType": "diesel",
  "pricing": {
    "hourlyRate": 50,
    "dailyRate": 400,
    "perAcreRate": 30,
    "operatorIncluded": true,
    "operatorCharge": 20,
    "transportCharge": 50,
    "minimumHours": 4
  },
  "location": {
    "coordinates": [31.05, -17.83],
    "address": "Harare, Zimbabwe"
  },
  "serviceRadius": 50
}
```

#### Step 2: Farmer Requests Job
```bash
# Login as Farmer
POST /api/auth/login
{ "email": "farmer@test.com", "password": "123456" }

# Create Farm Job Request
POST /api/farmJob/request
Authorization: Bearer <farmer_token>
{
  "category": "tractor",
  "farmLocationAddress": "Belvedere South, Harare",
  "farmLocationCoordinates": [31.033, -17.835],
  "acreage": 2.0,
  "estimatedDuration": 4,
  "jobDescription": "Need plowing for 2 acres of wheat field",
  "estimatedPrice": 330.0,
  "cropType": "wheat",
  "soilType": "clay",
  "operationType": "ploughing"
}

# Expected Output:
# ✅ "Farm job request sent to 1 available owner(s)"
# ✅ Owner receives WebSocket notification
```

#### Step 3: Owner Makes Offer
```bash
# Get Equipment ID (from Step 1 response)
equipmentId = "..."

# Make Offer
POST /api/farmJob/<jobId>/offer
Authorization: Bearer <owner_token>
{
  "equipmentId": "<equipmentId>",
  "offeredPrice": 300.0,
  "message": "Available today, can start at 8am"
}

# Expected Output:
# ✅ "Offer sent to farmer successfully"
# ✅ Farmer receives WebSocket notification with equipment details
```

#### Step 4: Farmer Accepts Offer
```bash
# Accept Offer
POST /api/farmJob/<jobId>/accept
Authorization: Bearer <farmer_token>
{
  "ownerId": "<ownerId>",
  "equipmentId": "<equipmentId>",
  "agreedPrice": 300.0
}

# Expected Output:
# ✅ Job state = "accepted"
# ✅ Equipment assigned to job
# ✅ Equipment status = "rented"
# ✅ Farmer gets owner's phone number
```

#### Step 5: Execute Job
```bash
# Farmer Arrived
PUT /api/farmJob/<jobId>/status
Authorization: Bearer <farmer_token>
{ "farmerArrived": true }

# Start Job
PUT /api/farmJob/<jobId>/status
Authorization: Bearer <owner_token>
{ "startJob": true }

# Complete Job
PUT /api/farmJob/<jobId>/status
Authorization: Bearer <farmer_token>
{ "jobCompleted": true }

# Equipment automatically set back to "available"
```

---

## 📊 **API Endpoints Summary**

| Method | Endpoint | Description | Who |
|--------|----------|-------------|-----|
| POST | `/api/farmJob/request` | Create job request | Farmer |
| GET | `/api/farmJob` | Get all jobs | Both |
| GET | `/api/farmJob/:id` | Get job details | Both |
| POST | `/api/farmJob/:id/offer` | Make offer | Owner |
| POST | `/api/farmJob/:id/accept` | Accept offer | Farmer |
| PUT | `/api/farmJob/:id/status` | Update status | Both |
| DELETE | `/api/farmJob/:id` | Cancel job | Farmer |

---

## ✅ **What's Different Now**

### **Before (Broken):**
```
❌ Farmer → Selects category "tractor"
❌ Backend → Looks for users with farmCategories field
❌ No users found (field didn't exist properly)
❌ No owners notified
```

### **After (Working):**
```
✅ Farmer → Selects category "tractor"
✅ Backend → Finds Equipment where type="tractor"
✅ Backend → Gets unique owners from equipment
✅ Backend → Notifies owners
✅ Owners → Make offers with their specific equipment
✅ Farmer → Accepts offer and gets equipment + owner details
```

---

## 🎉 **Ready to Test!**

1. ✅ Seed categories
2. ✅ Register owner and farmer
3. ✅ Owner creates equipment
4. ✅ Farmer requests job
5. ✅ Owner makes offer
6. ✅ Farmer accepts
7. ✅ Job completed!

**Everything should work end-to-end now!** 🚀
