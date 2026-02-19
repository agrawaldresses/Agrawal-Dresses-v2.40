const mongoose = require('mongoose');

const getISTTimestamp = () => {
  const timestamp = new Date();
  const offset = 5.5 * 60 * 60 * 1000; // IST offset in milliseconds
  return new Date(timestamp.getTime() + offset);
};

const LogSchema = new mongoose.Schema({
  message: {
    type: String,
    required: true,
    trim: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const Log = mongoose.model('Logs', LogSchema);

module.exports = Log;
