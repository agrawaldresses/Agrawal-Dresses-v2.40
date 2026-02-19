const mongoose = require('mongoose');

const getISTTimestamp = () => {
    const timestamp = new Date();
    const offset = 5.5 * 60 * 60 * 1000; // IST offset in milliseconds
    return new Date(timestamp.getTime() + offset);
  };

const orderSchema = new mongoose.Schema({
    name: { type: String, required: true },
    mobileNumber: { type: String, required: true },
    orders: [
        {
            item: { type: String, required: true },
            itemSize: { type: String, required: true },
            quantity: { type: Number, required: true },
            orderStatus: { type: String, default: 'pending', enum: ['pending', 'processing', 'completed', 'cancelled'] },
            timeOfOrder: { type: Date,  default: getISTTimestamp },
        }
    ],
    notes: { type: String } // Optional: customer notes
});

module.exports = mongoose.model('Order', orderSchema);
