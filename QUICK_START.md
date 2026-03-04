# Quick Start Guide

## Getting Started in 5 Minutes

### 1. Install Dependencies
```bash
npm install
```

### 2. Setup Environment
```bash
cp .env.example .env
```

Edit `.env` and set:
```env
MONGO_URI=mongodb://localhost:27017/farm-equipment-rental
JWT_SECRET=my_super_secret_jwt_key_change_this_in_production
```

### 3. Start MongoDB
Make sure MongoDB is running:
```bash
# If using local MongoDB
mongod

# Or use MongoDB Atlas and update MONGO_URI in .env
```

### 4. Start Server
```bash
npm run dev
```

Server will start at `http://localhost:5000`

### 5. Test the API

#### Register an Owner
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Equipment Owner",
    "email": "owner@test.com",
    "phone": "1234567890",
    "password": "password123",
    "role": "owner",
    "location": {
      "coordinates": [31.0492, -17.8252],
      "address": "Equipment Street",
      "city": "Harare"
    }
  }'
```

Save the token from the response!

#### Create Equipment Listing
```bash
curl -X POST http://localhost:5000/api/equipment \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \
  -d '{
    "name": "John Deere Tractor",
    "type": "tractor",
    "brand": "John Deere",
    "model": "5075E",
    "year": 2022,
    "horsePower": 75,
    "pricing": {
      "hourlyRate": 150,
      "dailyRate": 1000,
      "perAcreRate": 50
    },
    "location": {
      "coordinates": [31.0492, -17.8252],
      "address": "Equipment Center"
    },
    "serviceRadius": 50
  }'
```

#### Register a Farmer
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Farmer",
    "email": "farmer@test.com",
    "phone": "0987654321",
    "password": "password123",
    "role": "farmer"
  }'
```

#### Create a Booking Request (Auto-calculated Price)
```bash
curl -X POST http://localhost:5000/api/bookings \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer FARMER_TOKEN_HERE" \
  -d '{
    "equipment": "EQUIPMENT_ID_HERE",
    "farmDetails": {
      "location": {
        "coordinates": [31.1234, -17.7890],
        "address": "My Farm"
      },
      "areaInAcres": 25,
      "soilType": "clay",
      "terrainType": "flat",
      "currentCondition": "moist"
    },
    "serviceType": "ploughing",
    "schedule": {
      "requestedDate": "2026-01-15T08:00:00.000Z",
      "estimatedHours": 10
    },
    "requirements": {
      "operatorNeeded": true,
      "fuelProvided": false
    }
  }'
```

The response will include automatic price calculation!

## Import Postman Collection

1. Open Postman
2. Import `postman_collection.json`
3. Set the `token` variable after logging in
4. Start testing all endpoints!

## Key Features to Test

1. **Automatic Pricing**: Create bookings and see prices calculated based on multiple factors
2. **Location Search**: Search equipment with location and radius
3. **Booking Workflow**: Create → Approve → Complete → Review
4. **Filters**: Filter equipment by type, price, soil type, etc.

## Common Issues

### MongoDB Connection Error
- Make sure MongoDB is running
- Check MONGO_URI in .env

### Authentication Error
- Make sure to include `Authorization: Bearer TOKEN` header
- Token expires after 7 days (configurable in .env)

### Role Permission Error
- Farmers can create bookings
- Owners can create equipment
- Make sure you're using the correct user role

## Next Steps

1. Explore all API endpoints in README.md
2. Test the automatic price calculation with different parameters
3. Try geospatial queries for nearby equipment
4. Implement frontend integration
5. Add payment gateway integration

## Support

For questions: support@famba247.com
