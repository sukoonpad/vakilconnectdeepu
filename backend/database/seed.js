require('dotenv').config();
const db = require('../config/database');

const advocates = [
  {name:'Priya Sharma', email:'priya@vakil.in', phone:'+919876543210', bar:'D/2345/2012', specs:['Court Marriage','Family Law'], city:'Delhi', exp:12, fee:8500, rating:4.9, reviews:327, bio:'Specialist in court marriage registrations with 12+ years of experience.'},
  {name:'Rajesh Kumar', email:'rajesh@vakil.in', phone:'+919876543211', bar:'M/1203/2006', specs:['Criminal Defense'], city:'Mumbai', exp:18, fee:25000, rating:4.8, reviews:412, bio:'Senior criminal lawyer with High Court experience.'},
  {name:'Anita Desai', email:'anita@vakil.in', phone:'+919876543212', bar:'K/4567/2014', specs:['Property','Real Estate'], city:'Bangalore', exp:10, fee:12000, rating:4.7, reviews:256, bio:'Property law expert.'},
  {name:'Vikram Singh', email:'vikram@vakil.in', phone:'+919876543213', bar:'D/8901/2009', specs:['Divorce','Family Law'], city:'Delhi', exp:15, fee:18000, rating:4.9, reviews:589, bio:'Empathetic divorce lawyer.'},
  {name:'Sneha Reddy', email:'sneha@vakil.in', phone:'+919876543214', bar:'K/2341/2016', specs:['Corporate','Startups'], city:'Bangalore', exp:8, fee:35000, rating:4.8, reviews:187, bio:'Startup lawyer for Series A-D rounds.'},
  {name:'Mohammed Khan', email:'khan@vakil.in', phone:'+919876543215', bar:'M/5678/2010', specs:['Criminal','Cyber Crime'], city:'Mumbai', exp:14, fee:22000, rating:4.7, reviews:298, bio:'Cybercrime specialist.'},
  {name:'Kavita Menon', email:'kavita@vakil.in', phone:'+919876543216', bar:'T/3456/2013', specs:['Cheque Bounce','NI Act'], city:'Chennai', exp:11, fee:6500, rating:4.9, reviews:445, bio:'NI Act expert.'},
  {name:'Arjun Nair', email:'arjun@vakil.in', phone:'+919876543217', bar:'W/7890/2015', specs:['Labour','Employment'], city:'Kolkata', exp:9, fee:9500, rating:4.6, reviews:134, bio:'Employment law specialist.'}
];

async function seed() {
  console.log('🌱 Seeding database...');
  try {
    // Admin user
    await db.query(
      `INSERT INTO users (email, full_name, role, kyc_verified)
       VALUES ('admin@vakilconnect.in', 'Platform Admin', 'admin', TRUE)
       ON CONFLICT (email) DO NOTHING`
    );

    // Seed advocates
    for (const a of advocates) {
      const { rows } = await db.query(
        `INSERT INTO users (email, phone, full_name, role, kyc_verified)
         VALUES ($1, $2, $3, 'advocate', TRUE)
         ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING id`,
        [a.email, a.phone, a.name]
      );
      await db.query(
        `INSERT INTO advocates (user_id, bar_council_id, specializations, city, experience_years, starting_fee, rating, total_reviews, bio, verified, verification_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE, 'approved')
         ON CONFLICT (bar_council_id) DO NOTHING`,
        [rows[0].id, a.bar, a.specs, a.city, a.exp, a.fee, a.rating, a.reviews, a.bio]
      );
      console.log(`  ✓ ${a.name}`);
    }

    // Sample client
    const { rows: clientRows } = await db.query(
      `INSERT INTO users (email, phone, full_name, role)
       VALUES ('client@test.in', '+919999999999', 'Test Client', 'client')
       ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
       RETURNING id`
    );
    console.log(`  ✓ Test client created`);

    console.log('✅ Seeding complete!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  }
}

seed();
