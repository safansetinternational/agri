const mongoose = require('mongoose');
const dotenv = require('dotenv');
const FarmCategory = require('./models/FarmCategory');

// Load env vars
dotenv.config();

// Connect to database
mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
});

const categories = [
  {
    categoryName: 'tractor',
    description: 'Heavy-duty tractors for plowing, tilling, and general farm work',
    baseRate: 200,
    ratePerHour: 50,
    ratePerAcre: 30,
    estimatedDuration: 8
  },
  {
    categoryName: 'harvester',
    description: 'Combine harvesters for efficient crop harvesting',
    baseRate: 300,
    ratePerHour: 75,
    ratePerAcre: 50,
    estimatedDuration: 6
  },
  {
    categoryName: 'plough',
    description: 'Ploughs for breaking and turning soil',
    baseRate: 150,
    ratePerHour: 40,
    ratePerAcre: 25,
    estimatedDuration: 8
  },
  {
    categoryName: 'cultivator',
    description: 'Cultivators for preparing seedbeds and controlling weeds',
    baseRate: 180,
    ratePerHour: 45,
    ratePerAcre: 28,
    estimatedDuration: 8
  },
  {
    categoryName: 'seeder',
    description: 'Seeders and planters for precise seed placement',
    baseRate: 220,
    ratePerHour: 55,
    ratePerAcre: 35,
    estimatedDuration: 6
  },
  {
    categoryName: 'sprayer',
    description: 'Sprayers for applying fertilizers and pesticides',
    baseRate: 140,
    ratePerHour: 35,
    ratePerAcre: 20,
    estimatedDuration: 4
  },
  {
    categoryName: 'trailer',
    description: 'Trailers for transporting crops and materials',
    baseRate: 120,
    ratePerHour: 30,
    ratePerAcre: 15,
    estimatedDuration: 4
  },
  {
    categoryName: 'other',
    description: 'Other farm equipment and machinery',
    baseRate: 160,
    ratePerHour: 40,
    ratePerAcre: 25,
    estimatedDuration: 6
  }
];

const seedCategories = async () => {
  try {
    // Clear existing categories
    await FarmCategory.deleteMany({});
    console.log('🗑️  Cleared existing farm categories');

    // Insert new categories
    const createdCategories = await FarmCategory.insertMany(categories);
    console.log(`✅ Seeded ${createdCategories.length} farm categories:`);
    createdCategories.forEach(cat => {
      console.log(`   - ${cat.categoryName} (ID: ${cat._id})`);
    });

    process.exit(0);
  } catch (error) {
    console.error('Error seeding categories:', error);
    process.exit(1);
  }
};

seedCategories();
