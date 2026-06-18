const bcrypt = require('bcryptjs');
const db = require('./database');

module.exports = async function seed() {
  if (!await db.users.findOne({ username: 'admin' })) {
    await db.users.insert({ username:'admin', email:'admin@securebook.com', password: await bcrypt.hash('Admin@secure123',12), firstName:'Admin', lastName:'User', role:'admin', phone:'', bio:'', avatarFilename:null, enabled:true, createdAt:new Date().toISOString() });
    console.log('✓ admin / Admin@secure123');
  }
  if (!await db.users.findOne({ username: 'alice' })) {
    await db.users.insert({ username:'alice', email:'alice@example.com', password: await bcrypt.hash('Alice@secure456',12), firstName:'Alice', lastName:'Smith', role:'user', phone:'', bio:'', avatarFilename:null, enabled:true, createdAt:new Date().toISOString() });
    console.log('✓ alice / Alice@secure456');
  }
  if (await db.services.count({}) === 0) {
    for (const s of [
      { name:'Room Booking',        description:'Book a conference room',      durationMinutes:60,  price:50.00,  active:true },
      { name:'Equipment Rental',    description:'Rent AV or lab equipment',    durationMinutes:120, price:30.00,  active:true },
      { name:'Consultation Session',description:'One-on-one consultation',     durationMinutes:45,  price:100.00, active:true },
      { name:'Event Hall',          description:'Reserve the main event hall', durationMinutes:240, price:500.00, active:true },
    ]) await db.services.insert(s);
    console.log('✓ 4 services seeded');
  }
};
