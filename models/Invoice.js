const mongoose = require("mongoose");

const PurchaseItemSchema = new mongoose.Schema(
  {
    itemName: {
      type: String,
      required: true,
      trim: true,
    },
    itemSize: {
      type: String,
      required: true,
    },
    itemQuantity: {
      type: Number,
      required: true,
      min: 1,
    },
    itemPrice: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const PaymentModeSchema = new mongoose.Schema(
  {
    mode: {
      type: String,
      enum: ["UPI", "Cash", "Card"],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const InvoiceSchema = new mongoose.Schema(
  {
    shopName: {
      type: String,
      default: "Agrawal Dresses",
      trim: true,
    },

    address: {
      type: String,
      default: "1st Floor SSV,G.T Road Gopgianj",
      trim: true,
    },

    mobile: {
      type: String,
      default: "+919935046223",
    },

    gstNo: {
      type: String,
      default: "9AGHPA8443L1Z4",
      uppercase: true,
    },

    billNumber: {    //date+000 eg.bill 87 of 15th feb,2026 will have 150226087
      type: Number,
      required: true,
      unique: true,
    },

    billDate: {
      type: String,
      required:false,
      default:""
    },
    billTime:{
      type:String,
      required:false,
      default:""
    },
    customerName: {
      type: String,
      trim: true,
      default:""
    },

    customerNo: {
      type: Number,
      default:""
    },

    purchaseItems: {
      type: [PurchaseItemSchema],
      required: true,
      validate: v => v.length >= 0,
    },

    billTotal: {
      type: Number,
      required: true,
      min: 0,
    },

    paymentMode: {
      type: [PaymentModeSchema],
      required: true,
      validate: v => v.length >= 0,
    },
    billStatus:{
      type: String,
      default: "Preparing",
      trim: true,
    },
    remark:{
      type:String,
      required:false
    }
  },
  {
    timestamps: true,
  }
);

InvoiceSchema.index({ billNumber: -1 });

module.exports = mongoose.model("Invoice", InvoiceSchema);
