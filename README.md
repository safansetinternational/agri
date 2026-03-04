# Farm Equipment Rental Backend API

A comprehensive Node.js REST API for a farming equipment rental platform with automatic price calculation based on multiple factors.

## Features

### Core Features
- **User Authentication & Authorization**: JWT-based authentication with role-based access control (Farmer, Owner, Admin)
- **Equipment Management**: Complete CRUD operations for farming equipment/tractors
- **Smart Booking System**: Automatic price calculation based on:
  - Farm area (acres)
  - Soil type and condition
  - Terrain difficulty
  - Distance from equipment location
  - Estimated working hours
  - Operator and fuel requirements
  - Urgency of booking
- **Location-Based Services**: Geospatial queries to find nearby equipment
- **Review & Rating System**: Comprehensive rating system for equipment and users
- **Booking Workflow**: Complete booking lifecycle management

### Automatic Price Calculation Factors
1. **Base Charges**: Area-based or hourly rate (whichever is higher)
2. **Distance Charge**: Transport cost based on distance from equipment
3. **Soil Difficulty**: Premium for clay, peat, or wet/waterlogged soil
4. **Terrain Charge**: Extra for hilly or rocky terrain
5. **Operator Charge**: If operator is required
6. **Fuel Charge**: If fuel is not included
7. **Urgency Charge**: Premium for same-day or rush bookings
8. **Volume Discounts**: Discounts for large farm areas

## Technology Stack

- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: JWT (jsonwebtoken)
- **Validation**: express-validator
- **Security**: helmet, bcryptjs, express-rate-limit
- **Geospatial**: geolib for distance calculations

## Project Structure

```
farm-equipment-rental/
├── src/
│   ├── config/
│   │   └── db.js              # Database configuration
│   ├── controllers/
│   │   ├── authController.js   # Authentication logic
│   │   ├── equipmentController.js
│   │   ├── bookingController.js
│   │   └── reviewController.js
│   ├── models/
│   │   ├── User.js
│   │   ├── Equipment.js
│   │   ├── Booking.js
│   │   └── Review.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── equipment.js
│   │   ├── bookings.js
│   │   └── reviews.js
│   ├── middleware/
│   │   ├── auth.js            # JWT verification & authorization
│   │   ├── error.js           # Error handling
│   │   └── validation.js      # Request validation
│   ├── utils/
│   │   └── pricingCalculator.js  # Automatic price calculation
│   └── server.js              # Application entry point
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Installation & Setup

### Prerequisites
- Node.js (v14 or higher)
- MongoDB (local or Atlas)
- npm or yarn

### Step 1: Clone and Install

```bash
# Navigate to project directory
cd farm-equipment-rental

# Install dependencies
npm install
```

### Step 2: Environment Configuration

```bash
# Copy .env.example to .env
cp .env.example .env

# Edit .env with your configuration
nano .env
```

Configure the following variables:

```env
NODE_ENV=development
PORT=5000
MONGO_URI=mongodb://localhost:27017/farm-equipment-rental
JWT_SECRET=your_secure_jwt_secret_change_this
JWT_EXPIRE=7d
```

### Step 3: Start MongoDB

```bash
# If using local MongoDB
mongod

# Or use MongoDB Atlas connection string in .env
```

### Step 4: Run the Server

```bash
# Development mode with auto-reload
npm run dev

# Production mode
npm start
```

Server will start at `http://localhost:5000`

## API Endpoints

### Authentication (`/api/auth`)

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/register` | Public | Register new user |
| POST | `/login` | Public | Login user |
| GET | `/me` | Private | Get current user |
| PUT | `/updatedetails` | Private | Update user profile |
| PUT | `/updatepassword` | Private | Change password |
| POST | `/logout` | Private | Logout user |

### Equipment (`/api/equipment`)

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/` | Public | Get all equipment (with filters) |
| GET | `/:id` | Public | Get single equipment |
| POST | `/` | Owner | Create new equipment |
| PUT | `/:id` | Owner | Update equipment |
| DELETE | `/:id` | Owner | Delete equipment |
| GET | `/owner/my-equipment` | Owner | Get my equipment listings |
| PUT | `/:id/availability` | Owner | Update availability |

### Bookings (`/api/bookings`)

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/` | Farmer | Create booking request |
| GET | `/` | Private | Get my bookings |
| GET | `/stats` | Private | Get booking statistics |
| GET | `/:id` | Private | Get single booking |
| PUT | `/:id/respond` | Owner | Approve/reject booking |
| PUT | `/:id/status` | Private | Update booking status |
| PUT | `/:id/cancel` | Private | Cancel booking |
| PUT | `/:id/complete` | Owner | Mark booking complete |

### Reviews (`/api/reviews`)

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/` | Private | Create review |
| GET | `/user/:userId` | Public | Get user reviews |
| GET | `/equipment/:equipmentId` | Public | Get equipment reviews |
| GET | `/my-reviews` | Private | Get my reviews |
| PUT | `/:id/helpful` | Private | Mark review helpful |
| PUT | `/:id/respond` | Private | Respond to review |

## API Usage Examples

### 1. Register User

```bash
POST /api/auth/register
Content-Type: application/json

{
  "name": "John Farmer",
  "email": "john@example.com",
  "phone": "1234567890",
  "password": "password123",
  "role": "farmer",
  "location": {
    "coordinates": [31.0492, -17.8252],
    "address": "123 Farm Road",
    "city": "Harare",
    "country": "Zimbabwe"
  }
}
```

### 2. Login

```bash
POST /api/auth/login
Content-Type: application/json

{
  "email": "john@example.com",
  "password": "password123"
}

Response:
{
  "success": true,
  "data": {
    "user": { ... },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

### 3. Create Equipment Listing

```bash
POST /api/equipment
Authorization: Bearer {token}
Content-Type: application/json

{
  "name": "John Deere 5075E",
  "type": "tractor",
  "brand": "John Deere",
  "model": "5075E",
  "year": 2022,
  "horsePower": 75,
  "fuelType": "diesel",
  "pricing": {
    "hourlyRate": 150,
    "dailyRate": 1000,
    "perAcreRate": 50,
    "operatorIncluded": true,
    "operatorCharge": 0,
    "fuelIncluded": false,
    "transportCharge": 100,
    "minimumHours": 4
  },
  "location": {
    "coordinates": [31.0492, -17.8252],
    "address": "Farm Equipment Center",
    "city": "Harare"
  },
  "serviceRadius": 50,
  "suitableFor": {
    "soilTypes": ["all"],
    "operations": ["ploughing", "harrowing", "cultivation"]
  }
}
```

### 4. Create Booking Request (Automatic Price Calculation)

```bash
POST /api/bookings
Authorization: Bearer {token}
Content-Type: application/json

{
  "equipment": "equipment_id_here",
  "farmDetails": {
    "location": {
      "coordinates": [31.1234, -17.7890],
      "address": "My Farm, Rural Area",
      "city": "Marondera"
    },
    "areaInAcres": 25,
    "soilType": "clay",
    "terrainType": "slightly-sloped",
    "currentCondition": "moist",
    "cropType": "maize"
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
}

Response includes automatic price calculation:
{
  "success": true,
  "data": {
    "pricing": {
      "basePrice": 1250,
      "areaCharge": 1250,
      "hourlyCharge": 1500,
      "distanceCharge": 225,
      "operatorCharge": 0,
      "fuelCharge": 180,
      "soilDifficultyCharge": 375,
      "terrainCharge": 187.5,
      "urgencyCharge": 0,
      "discounts": 65,
      "totalPrice": 2152.5
    },
    ...
  }
}
```

### 5. Search Equipment with Filters

```bash
GET /api/equipment?type=tractor&location=31.0492,-17.8252&radius=50&soilType=clay&minPrice=50&maxPrice=200
```

### 6. Owner Approves Booking

```bash
PUT /api/bookings/{booking_id}/respond
Authorization: Bearer {token}
Content-Type: application/json

{
  "status": "approved",
  "message": "Confirmed! I'll be there on the requested date."
}
```

## Price Calculation Details

The system automatically calculates prices based on:

### Soil Type Multipliers
- Clay: 1.3x (harder to work)
- Loam: 1.0x (standard)
- Sandy: 0.9x (easier)
- Peat: 1.2x
- Mixed: 1.1x

### Terrain Multipliers
- Flat: 1.0x
- Slightly Sloped: 1.15x
- Hilly: 1.3x
- Rocky: 1.5x

### Soil Condition Multipliers
- Dry: 1.0x
- Moist: 1.05x
- Wet: 1.2x
- Waterlogged: 1.4x

### Urgency Multipliers
- Same day: 1.5x
- Next day: 1.3x
- Within week: 1.1x
- Normal: 1.0x

### Volume Discounts
- > 50 acres: 10% discount
- > 20 acres: 5% discount

## Security Features

- JWT-based authentication
- Password hashing with bcrypt
- Role-based access control
- Request rate limiting
- Input validation and sanitization
- Helmet.js security headers
- CORS configuration

## Error Handling

All errors return consistent JSON format:

```json
{
  "success": false,
  "message": "Error description",
  "errors": []
}
```

## Database Models

### User
- Authentication & profile info
- Role-based permissions
- Location data
- Rating system

### Equipment
- Complete equipment details
- Pricing configuration
- Availability management
- Geospatial location
- Soil/terrain compatibility

### Booking
- Farm details with location
- Automatic price calculation
- Status workflow
- Payment tracking
- Completion details

### Review
- Rating & feedback
- Detailed ratings breakdown
- Helpful marking system

## Development

```bash
# Run in development mode
npm run dev

# Run tests
npm test
```

## Deployment Considerations

1. Set `NODE_ENV=production`
2. Use strong JWT_SECRET
3. Configure MongoDB Atlas for production
4. Set up proper CORS origins
5. Configure rate limiting
6. Set up SSL/TLS
7. Use environment-specific configs
8. Set up monitoring and logging

## Future Enhancements

- [ ] Payment gateway integration
- [ ] Real-time notifications (Socket.io)
- [ ] Image upload to cloud storage
- [ ] SMS notifications
- [ ] Equipment tracking (GPS)
- [ ] Insurance integration
- [ ] Multi-language support
- [ ] Advanced analytics dashboard
- [ ] Mobile app push notifications

## License

ISC

## Support

For support, email support@famba247.com
