#!/usr/bin/env node

/**
 * Script to create sample data for the blog API
 * Usage: node create-sample-data.js
 */

require('dotenv').config();
const { initializeSampleData } = require('./sample-data');

console.log('🎯 Blog API Sample Data Creator');
console.log('================================\n');

// Run the sample data creation
initializeSampleData()
  .then(() => {
    console.log('\n🎉 Sample data creation completed successfully!');
    console.log('\n📝 You can now:');
    console.log('   1. Start the server: npm start');
    console.log('   2. Test the API: node test-api.js');
    console.log('   3. View data in MongoDB Compass or your preferred client');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Failed to create sample data:', error.message);
    process.exit(1);
  });
