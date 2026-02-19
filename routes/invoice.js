const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Invoice = require('../models/Invoice');

router.get('/dashboard',async (req, res) => {
    let user=null;
    if(req.session.user){
      user= await User.findById(req.session.user._id).lean();
      if(user.status=="Admin"||user.status=="User"){
        return res.render("invoice",{user})
      }   
    }
    else {
        res.redirect('/');
    }
});

router.get("/current-bill", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const lastBill = await Invoice.findOne()
      .sort({ billNumber: -1 })
      .lean();

    if (lastBill && lastBill.billStatus === "Preparing") {
      return res.json(lastBill);
    }

    res.json(null);
  } catch (err) {
    res.status(500).json({ message: "Error fetching bill" });
  }
});


router.post("/create-bill", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    // 1️⃣ Fetch last invoice ONLY
    const lastBill = await Invoice.findOne()
      .sort({ billNumber: -1 });

    // 2️⃣ If last bill is still Preparing → return it
    if (lastBill && lastBill.billStatus === "Preparing") {
      return res.json(lastBill);
    }

    // 3️⃣ Generate bill number
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, "0");
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const yy = String(today.getFullYear()).slice(-2);
    const prefix = `${dd}${mm}${yy}`;

    let nextCount = 1;

    if (lastBill && lastBill.billNumber.toString().startsWith(prefix)) {
      nextCount =
        Number(lastBill.billNumber.toString().slice(-3)) + 1;
    }

    const billNumber = Number(
      prefix + String(nextCount).padStart(3, "0")
    );

    // 4️⃣ Create new bill
    const invoice = await Invoice.create({
      billNumber,
      billStatus: "Preparing",
      purchaseItems: [],
      paymentMode: [],
      billTotal: 0,
    });

    res.status(201).json(invoice);
  } catch (err) {
    res.status(500).json({ message: "Failed to create bill" });
  }
});


router.patch("/:id/add-item", async (req, res) => {
  try {
    // 🔐 Auth check
    if (!req.session.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { itemName, itemSize, itemQuantity, itemPrice } = req.body;

    if (!itemName || !itemSize || !itemPrice) {
      return res.status(400).json({ message: "Invalid item data" });
    }

    const bill = await Invoice.findById(req.params.id);

    if (!bill) {
      return res.status(404).json({ message: "Bill not found" });
    }

    if (bill.billStatus !== "Preparing") {
      return res.status(400).json({ message: "Bill not editable" });
    }

    const qtyToAdd = Number(itemQuantity) || 1;
    const price = Number(itemPrice);

    // 🔍 Check if same item already exists
    const existingItem = bill.purchaseItems.find(item =>
      item.itemName === itemName &&
      item.itemSize === itemSize &&
      Number(item.itemPrice) === price
    );

    if (existingItem) {
      // ➕ Increase quantity
      existingItem.itemQuantity += qtyToAdd;
    } else {
      // ➕ Add new item
      bill.purchaseItems.push({
        itemName,
        itemSize,
        itemQuantity: qtyToAdd,
        itemPrice: price,
      });
    }

    // 🔄 Recalculate bill total
    bill.billTotal = bill.purchaseItems.reduce((sum, item) => {
      return sum + item.itemQuantity * item.itemPrice;
    }, 0);

    await bill.save();

    res.json(bill);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to add item" });
  }
});



router.patch("/:id/remove-item", async (req, res) => {
  try {
    // 🔐 Auth check
    if (!req.session.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { itemName, itemSize, itemQuantity, itemPrice } = req.body;

    const bill = await Invoice.findById(req.params.id);

    if (!bill) {
      return res.status(404).json({ message: "Bill not found" });
    }

    if (bill.billStatus !== "Preparing") {
      return res.status(400).json({ message: "Bill not editable" });
    }

    // 🔍 Find item index (exact match)
    const index = bill.purchaseItems.findIndex(item =>
      item.itemName === itemName &&
      item.itemSize === itemSize &&
      item.itemQuantity === Number(itemQuantity) &&
      item.itemPrice === Number(itemPrice)
    );

    if (index === -1) {
      return res.status(404).json({ message: "Item not found" });
    }

    // ❌ Remove item
    bill.purchaseItems.splice(index, 1);

    // 🔄 Recalculate bill total
    bill.billTotal = bill.purchaseItems.reduce((sum, item) => {
      return sum + item.itemQuantity * item.itemPrice;
    }, 0);

    await bill.save();

    res.json(bill);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to remove item" });
  }
});

router.patch("/:id/customer", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { customerName, customerNo } = req.body;

    if (!customerNo) {
      return res.status(400).json({ message: "Mobile number required" });
    }

    const bill = await Invoice.findById(req.params.id);

    if (!bill || bill.billStatus !== "Preparing") {
      return res.status(400).json({ message: "Bill not editable" });
    }

    bill.customerName = customerName || "";
    bill.customerNo = customerNo;

    await bill.save();

    res.json(bill);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to update customer" });
  }
});


router.patch("/:id/add-payment", async (req, res) => {
  try {
    // 🔐 Auth check
    if (!req.session.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { mode } = req.body;
    if (!mode) {
      return res.status(400).json({ message: "Mode required" });
    }

    const bill = await Invoice.findById(req.params.id);

    if (!bill || bill.billStatus !== "Preparing") {
      return res.status(400).json({ message: "Invalid bill state" });
    }

    // 🚫 Prevent duplicate payment modes (recommended)
    const alreadyExists = bill.paymentMode.some(p => p.mode === mode);
    if (alreadyExists) {
      return res.status(400).json({ message: "Payment mode already added" });
    }

    // 💡 First payment mode → auto-fill billTotal
    const amount =
      bill.paymentMode.length === 0 ? bill.billTotal : 0;

    bill.paymentMode.push({ mode, amount });

    await bill.save();

    res.json(bill);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to add payment mode" });
  }
});


router.patch("/:id/update-payment", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { index, amount } = req.body;

    const bill = await Invoice.findById(req.params.id);
    if (!bill || bill.billStatus !== "Preparing") {
      return res.status(400).json({ message: "Invalid bill state" });
    }

    if (!bill.paymentMode[index]) {
      return res.status(404).json({ message: "Payment not found" });
    }

    bill.paymentMode[index].amount = Number(amount) || 0;
    await bill.save();

    res.json(bill);
  } catch (err) {
    res.status(500).json({ message: "Failed to update payment" });
  }
});

router.patch("/:id/complete", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const bill = await Invoice.findById(req.params.id);

    const { dateStr, timeStr } = req.body;

    if (!bill) {
      return res.status(404).json({ message: "Bill not found" });
    }

    if (bill.billStatus !== "Preparing") {
      return res.status(400).json({ message: "Bill already processed" });
    }

    // (Optional safety – recommended)
    const totalPaid = bill.paymentMode.reduce(
      (sum, p) => sum + Number(p.amount || 0),
      0
    );

    if (totalPaid !== bill.billTotal) {
      return res.status(400).json({
        message: "Payment total does not match bill total",
      });
    }

    bill.billStatus = "Completed";
    bill.billDate=dateStr;
    bill.billTime=timeStr;
    
    await bill.save();

    res.json(bill);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to complete bill" });
  }
});


router.delete("/:id/cancel", async (req, res) => {
  try {
    // 🔐 Auth check
    if (!req.session.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const bill = await Invoice.findById(req.params.id);

    if (!bill) {
      return res.status(404).json({ message: "Bill not found" });
    }

    // 🚫 Only Preparing bills can be cancelled
    if (bill.billStatus !== "Preparing") {
      return res.status(400).json({
        message: "Only preparing bills can be cancelled",
      });
    }

    await Invoice.findByIdAndDelete(req.params.id);

    return res.status(200).json({ message: "Bill cancelled and deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to cancel bill" });
  }
});

router.get("/list", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { filter = "all" } = req.query;

    let fromDate = null;
    let toDate = new Date();

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    switch (filter) {
      case "today":
        fromDate = new Date(today);
        break;

      case "yesterday":
        fromDate = new Date(today);
        fromDate.setDate(fromDate.getDate() - 1);
        toDate = new Date(fromDate);
        break;

      case "last7days":
        fromDate = new Date(today);
        fromDate.setDate(fromDate.getDate() - 6);
        break;

      case "last1month":
        fromDate = new Date(today);
        fromDate.setMonth(fromDate.getMonth() - 1);
        break;

      case "last3months":
        fromDate = new Date(today);
        fromDate.setMonth(fromDate.getMonth() - 3);
        break;

      case "last6months":
        fromDate = new Date(today);
        fromDate.setMonth(fromDate.getMonth() - 6);
        break;

      case "last1year":
        fromDate = new Date(today);
        fromDate.setFullYear(fromDate.getFullYear() - 1);
        break;

      case "all":
      default:
        fromDate = null;
    }

    let query = { billStatus: "Completed" };

    if (fromDate) {
      const startPrefix = formatDDMMYY(fromDate);
      const endPrefix = formatDDMMYY(toDate);

      query.billNumber = {
        $gte: Number(startPrefix + "000"),
        $lte: Number(endPrefix + "999"),
      };
    }

    const bills = await Invoice.find(query)
      .sort({ billNumber: -1 })
      .lean();

    res.json(bills);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch invoices" });
  }
});

function formatDDMMYY(date) {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yy = String(date.getFullYear()).slice(-2);
  return `${dd}${mm}${yy}`;
}


router.get("/bill-details/:billNumber", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const billNumber = Number(req.params.billNumber);

    if (!billNumber) {
      return res.status(400).json({ message: "Invalid bill number" });
    }

    const bill = await Invoice.findOne({
      billNumber,
      billStatus: "Completed",
    }).lean();

    if (!bill) {
      return res.status(404).json({ message: "Bill not found" });
    }

    res.json(bill);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch bill details" });
  }
});















module.exports = router;