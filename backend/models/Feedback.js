const mongoose = require('mongoose');

const FEEDBACK_CATEGORIES = [
  'Teaching and Faculty',
  'Infrastructure',
  'Hostel Facilities',
  'Food and Canteen',
  'Transportation',
  'Library',
  'General Feedback',
];

const feedbackSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required'],
  },
  category: {
    type: String,
    required: [true, 'Category is required'],
    enum: {
      values: FEEDBACK_CATEGORIES,
      message: 'Please select a valid feedback category',
    },
  },
  rating: {
    type: Number,
    required: [true, 'Rating is required'],
    min: [1, 'Rating must be between 1 and 5'],
    max: [5, 'Rating must be between 1 and 5'],
    validate: {
      validator: Number.isInteger,
      message: 'Rating must be a whole number between 1 and 5',
    },
  },
  description: {
    type: String,
    required: [true, 'Feedback description is required'],
    trim: true,
    minlength: [5, 'Feedback description must be at least 5 characters'],
    maxlength: [2000, 'Feedback description cannot exceed 2000 characters'],
  },
  sentiment: {
    type: String,
    enum: ['Positive', 'Negative', 'Neutral'],
    default: 'Neutral',
  },
  summary: {
    type: String,
    default: '',
    trim: true,
  },
  keywords: {
    type: [String],
    default: [],
  },
  identifiedIssue: {
    type: String,
    default: '',
    trim: true,
  },
  recommendations: {
    type: [String],
    default: [],
  },
  satisfactionLevel: {
    type: String,
    enum: ['Satisfied', 'Neutral', 'Dissatisfied'],
    default: 'Neutral',
  },
  aiAnalyzed: {
    type: Boolean,
    default: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

feedbackSchema.index({ userId: 1, createdAt: -1 });
feedbackSchema.index({ category: 1, sentiment: 1 });

const Feedback = mongoose.model('Feedback', feedbackSchema);
Feedback.CATEGORIES = FEEDBACK_CATEGORIES;

module.exports = Feedback;
