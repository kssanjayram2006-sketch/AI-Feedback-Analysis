const mongoose = require('mongoose');

const aiConversationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required'],
  },
  question: {
    type: String,
    required: [true, 'Question is required'],
    trim: true,
    maxlength: [500, 'Question cannot exceed 500 characters'],
  },
  answer: {
    type: String,
    required: [true, 'Answer is required'],
  },
  retrievedFeedbackIds: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Feedback',
    },
  ],
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

aiConversationSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('AIConversation', aiConversationSchema);
