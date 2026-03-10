const express = require('express');
const http = require('http');
const { Server: SocketIOServer } = require('socket.io');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/db');
const { errorHandler } = require('./middleware/error');
const socketService = require('./utils/socketService');

// Load env vars
dotenv.config();

// Connect to database
connectDB();

const app = express();

// Body parser
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Security middleware
app.use(helmet());

// CORS
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true
}));

// Logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Rate limiting
const limiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later',
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  // Skip checking x-forwarded-for header in development
  skip: (req) => process.env.NODE_ENV === 'development'
});
app.use('/api/', limiter);

// Mount routers
app.use('/api/auth', require('./routes/auth'));
app.use('/api/equipment', require('./routes/equipment'));
app.use('/api/bookings', require('./routes/bookings'));
app.use('/api/reviews', require('./routes/reviews'));
app.use('/api/farmJob', require('./routes/farmJob'));

// Health check route
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString()
  });
});

// Welcome route
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to Farm Equipment Rental API',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      equipment: '/api/equipment',
      bookings: '/api/bookings',
      reviews: '/api/reviews',
      farmJob: '/api/farmJob',
      health: '/health'
    }
  });
});

// Error handler (must be last)
app.use(errorHandler);

// Handle 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found'
  });
});

const PORT = process.env.PORT || 4000;
const HOST = '0.0.0.0';

// Wrap express app in a raw HTTP server so Socket.IO can share it
const server = http.createServer(app);

// Initialise Socket.IO
const io = new SocketIOServer(server, {
  cors: {
    origin: process.env.FRONTEND_URL || '*',
    methods: ['GET', 'POST']
  },
  transports: ['websocket', 'polling']
});

// Bootstrap the socket service so controllers can reach it
socketService.init(io);

// Attach io to app for use in controllers via req.app.get('io')
app.set('io', io);



server.listen(PORT,HOST, () => {
  console.log(`
    ╔═══════════════════════════════════════════════╗
    ║  Farm Equipment Rental API Server            ║
    ║  Environment: ${process.env.NODE_ENV || 'development'}                      ║
    ║  Port: ${PORT}                                  ║
    ║  URL: ${HOST} :${PORT}                 ║
    ╚═══════════════════════════════════════════════╝
  `);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  console.log(`Error: ${err.message}`);
  server.close(() => process.exit(1));
});

module.exports = app;
