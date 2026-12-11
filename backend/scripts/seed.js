require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { connectRedis, disconnectRedis } = require('../config/redis');
const { invalidateAdminAnalyticsCache } = require('../services/cacheService');
const User = require('../models/User');
const Feedback = require('../models/Feedback');

const SAMPLE_FEEDBACK = [
  {
    category: 'Teaching and Faculty',
    rating: 5,
    description: 'Data structures lectures are well-paced and the lab sessions clarify complex algorithms.',
    sentiment: 'Positive',
    summary: 'Students appreciate clear lecture pacing and helpful lab sessions in Data Structures.',
    keywords: ['lectures', 'algorithms', 'labs'],
    identifiedIssue: 'No major issue reported',
    recommendations: ['Continue practical coding walkthroughs during labs.'],
    satisfactionLevel: 'Satisfied',
  },
  {
    category: 'Hostel Facilities',
    rating: 2,
    description: 'Hostel Wi-Fi in Block B disconnects frequently every evening during online assignments.',
    sentiment: 'Negative',
    summary: 'Students in Hostel Block B face frequent evening Wi-Fi disconnections.',
    keywords: ['wifi', 'hostel', 'disconnects'],
    identifiedIssue: 'Unstable Wi-Fi in Hostel Block B during peak evening hours',
    recommendations: ['Inspect and upgrade access points in Hostel Block B.'],
    satisfactionLevel: 'Dissatisfied',
  },
  {
    category: 'Library',
    rating: 4,
    description: 'Extended library reading room hours during exams are very helpful, though more power outlets are needed.',
    sentiment: 'Positive',
    summary: 'Extended exam hours in the library are appreciated, with a minor request for more power outlets.',
    keywords: ['library', 'exams', 'outlets'],
    identifiedIssue: 'Limited power outlets in reading rooms',
    recommendations: ['Install additional charging strips along study desks.'],
    satisfactionLevel: 'Satisfied',
  },
  {
    category: 'Food and Canteen',
    rating: 3,
    description: 'Canteen hygiene has improved, but lunch queues between 1 PM and 2 PM move very slowly.',
    sentiment: 'Neutral',
    summary: 'Canteen hygiene is good, though peak-hour lunch queues cause delays.',
    keywords: ['canteen', 'hygiene', 'queues'],
    identifiedIssue: 'Slow service during peak lunch hours',
    recommendations: ['Open an additional billing counter from 1 PM to 2 PM.'],
    satisfactionLevel: 'Neutral',
  },
  {
    category: 'Transportation',
    rating: 2,
    description: 'Morning shuttle bus on Route 3 is overcrowded and often arrives 15 minutes late.',
    sentiment: 'Negative',
    summary: 'Route 3 morning shuttle experiences overcrowding and schedule delays.',
    keywords: ['shuttle', 'bus', 'late'],
    identifiedIssue: 'Overcrowded and delayed morning shuttle on Route 3',
    recommendations: ['Add an extra morning bus trip on Route 3.'],
    satisfactionLevel: 'Dissatisfied',
  },
  {
    category: 'Infrastructure',
    rating: 4,
    description: 'Computer lab workstations are fast, but projector calibration in Seminar Hall 2 needs fixing.',
    sentiment: 'Positive',
    summary: 'Lab workstations perform well, while Seminar Hall 2 projector needs calibration.',
    keywords: ['workstations', 'projector', 'seminar'],
    identifiedIssue: 'Uncalibrated projector in Seminar Hall 2',
    recommendations: ['Schedule AV maintenance for Seminar Hall 2.'],
    satisfactionLevel: 'Satisfied',
  },
  {
    category: 'General Feedback',
    rating: 5,
    description: 'The new placement cell mock interview workshops boosted student confidence significantly.',
    sentiment: 'Positive',
    summary: 'Placement cell mock interview workshops received strong positive feedback.',
    keywords: ['placement', 'workshops', 'interviews'],
    identifiedIssue: 'No major issue reported',
    recommendations: ['Host monthly mock interview sessions for final-year students.'],
    satisfactionLevel: 'Satisfied',
  },
];

const upsertUser = async ({ name, email, password, role }) => {
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({ name, email, password, role });
  }
  return user;
};

const runSeed = async () => {
  try {
    await connectDB();
    await connectRedis();

    await upsertUser({
      name: 'Demo Admin',
      email: 'admin@college.edu',
      password: 'Password123!',
      role: 'admin',
    });

    const student = await upsertUser({
      name: 'Demo Student',
      email: 'student@college.edu',
      password: 'Password123!',
      role: 'student',
    });

    const existingCount = await Feedback.countDocuments();
    if (existingCount === 0) {
      await Feedback.insertMany(
        SAMPLE_FEEDBACK.map((item) => ({
          ...item,
          userId: student._id,
          aiAnalyzed: false,
        }))
      );
      console.log(`Seeded ${SAMPLE_FEEDBACK.length} sample feedback entries.`);
    } else {
      console.log(`Database already has ${existingCount} feedback entries; skipping sample insert.`);
    }

    await invalidateAdminAnalyticsCache();
    console.log('Seed complete. Demo logins: admin@college.edu / student@college.edu (Password123!)');
  } finally {
    await disconnectRedis();
    await mongoose.disconnect();
  }
};

runSeed().catch((err) => {
  console.error(`Seed failed: ${err.message}`);
  process.exit(1);
});
