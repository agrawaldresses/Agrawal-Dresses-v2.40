const express = require("express");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const dotenv = require("dotenv").config();
const bodyParser = require("body-parser");
const mongoose = require('mongoose');
const https = require('https');
const cron = require('cron');
const TelegramBot = require("node-telegram-bot-api");
const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN);
const axios = require('axios');



const app = express();


// Middleware setup
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '60mb', extended: true }));
app.use(express.static("public"));
app.set("view engine", "ejs");




// Session setup
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: true,
    store: MongoStore.create({
      mongoUrl: process.env.MONGO_DB,
      collectionName: "sessions",
      ttl: 30 * 24 * 60 * 60, // 30 Days
    }),
    cookie: {
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days in milliseconds
      secure: false, // Set true if using HTTPS
      httpOnly: true // Protect against XSS attacks
    }
  })
);

// Connect to MongoDB
mongoose.connect(process.env.MONGO_DB, {
  maxpoolSize: 20,             // Keep 10 connections in the pool
  socketTimeoutMS: 30000,   // Close idle connections after 30 seconds of inactivity
  connectTimeoutMS: 5000,   // Max time to wait for a connection to be established
}).then(() => {console.log("Database connected"); })
  .catch(err => {console.error("Connection error", err); });

// Models
const User = require('./models/User');
const Product = require("./models/Product");
const WinterProduct = require("./models/WinterProduct");
const Log = require("./models/Logs");
const Order = require('./models/Order');


// Routes
const invoiceRoutes = require("./routes/invoice");
app.use("/invoice", invoiceRoutes);



app.get("/", async (req, res) => {
  try {
    let user=null;
    if(req.session.user){
      user=await User.findById(req.session.user._id).lean();
      if(user.status=="Admin"||user.status=="User"){
        return res.redirect("/stock-panel")
      }   
    }
    return res.redirect("/lander")
    

  } catch (err) {
    console.error('Error rendering index:', err);
    res.status(500).send('Server error');
  }
});

app.get("/lander", async (req, res) => {
  try {
    let user=null;
    if(req.session.user){
      user=await User.findById(req.session.user._id).lean();
    }
    res.render("public/lander",{user});
  } catch (err) {
    console.error('Error rendering index:', err);
    res.status(500).send('Server error');
  }
});

app.get("/stock-panel", async (req, res) => {
  try {
    let user=null;
    if(req.session.user){
      user=await User.findById(req.session.user._id).lean();
      if(user.status=="Admin"||user.status=="User"){
        return res.render("index",{user})
      }   
    }
    return res.redirect("/lander")
    
  } catch (err) {
    console.error('Error rendering index:', err);
    res.status(500).send('Server error');
  }
});



app.get("/terms-conditions", async (req, res) => {
  try {
    res.render("public/terms-conditions");
  } catch (err) {
    console.error('Error rendering index:', err);
    res.status(500).send('Server error');
  }
});

app.get("/scan-sale", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.redirect('/');
    }

    const user = await User.findById(req.session.user._id).lean();
    res.render("scan", { user });
  } catch (err) {
    console.error('Error rendering scan-sale page:', err);
    res.status(500).send('Server error');
  }
});

app.get("/products", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.redirect('/');
    }

    const user = await User.findById(req.session.user._id).lean();
    res.render("products", { user });
  } catch (err) {
    console.error('Error rendering products:', err);
    res.status(500).send('Server error');
  }
});

app.get("/customer-orders", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.redirect('/');
    }

    const user = await User.findById(req.session.user._id).lean();
    res.render("customer-orders", { user });
  } catch (err) {
    console.error('Error rendering products:', err);
    res.status(500).send('Server error');
  }
});


app.get("/charts", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.redirect('/');
    }

    const user = await User.findById(req.session.user._id).lean();

    // Fetch products from both collections
    const [products, winterProducts] = await Promise.all([
      Product.find().lean(),
      WinterProduct.find().lean()
    ]);

    // Merge them into a single array
    const allProducts = [...products, ...winterProducts];

    // Generate size list: [4, 6, 8, ..., 46]
    const allSizes = Array.from({ length: 22 }, (_, i) => (i * 2) + 4);

    // Filter sizes that have at least one non-zero quantity across both collections
    const validSizes = allSizes.filter(size => {
      return allProducts.some(product =>
        product.type?.some(entry => parseInt(entry.size) === size && entry.quantity > 0)
      );
    });

    res.render("chart", { user, products: allProducts, sizes: validSizes });

  } catch (err) {
    console.error('Error rendering charts:', err);
    res.status(500).send('Server error');
  }
});

app.get("/logs", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.redirect('/');
    }

    const user = await User.findById(req.session.user._id).lean();
    const logs = await Log.find().sort({ createdAt: -1 }).lean();

    // Helper to convert to IST only if server is UTC
    const isUTC = new Date().getTimezoneOffset() === 0;

    const formattedLogs = logs.map(log => {
      const date = new Date(log.createdAt);

      let formattedDate;
      if (isUTC) {
        // shift UTC -> IST
        const utc = date.getTime() + date.getTimezoneOffset() * 60000;
        const ist = new Date(utc + 5.5 * 60 * 60 * 1000);
        formattedDate = ist.toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        });
      } else {
        // already local time (e.g. on dev machine)
        formattedDate = date.toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        });
      }

      return { ...log, createdAt: formattedDate };
    });

    res.render("logs", { user, logs: formattedLogs });

  } catch (err) {
    console.error('Error rendering logs:', err);
    res.status(500).send('Server error');
  }
});


app.post('/sale/scan', async (req, res) => {
  const qrString = req.body.qr || '';
  const parts = qrString.trim().split(' ');

  if (parts.length < 2) {
    console.warn("Unexpected QR format:", qrString);
    return res.status(400).json({ error: "Invalid QR format" });
  }

  const size = parts.pop();
  const productName = parts.join(' ');

  console.log(">> sale/scan received:");
  console.log("   • productName:", productName);
  console.log("   • size:", size);

  try {
    let product = await Product.findOne({ name: productName });

    if (!product) {
      product = await WinterProduct.findOne({ name: productName });
     if(!product){
      return res.status(404).json({ error: "Product not found" });
     }
    }

    const sizeEntry = product.type.find(entry => entry.size === size);

    if (!sizeEntry) {
      return res.status(400).json({ error: `Size ${size} is out of stock entry.` });
    }

    if (sizeEntry.quantity <= 0) {
      return res.status(400).json({ error: `Size ${size} is out of stock` });
    }

    // Reduce quantity
    sizeEntry.quantity -= 1;
    await product.save();

    // ✅ Create a sale log
    const username = req.session.user?.username || "Unknown User";
    await Log.create({
      message: `${username} has made a 🛒sale of "${productName}" (Size ${size})`
    });

    return res.json({ status: 'ok', productName, size });
  } catch (err) {
    console.error("Error in /sale/scan:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});
app.post('/return/scan', async (req, res) => {
  const qrString = req.body.qr || '';
  const parts = qrString.trim().split(' ');

  if (parts.length < 2) {
    console.warn("Unexpected QR format for return:", qrString);
    return res.status(400).json({ error: "Invalid QR format" });
  }

  const size = parts.pop();
  const productName = parts.join(' ');

  console.log(">> return/scan received:");
  console.log("   • productName:", productName);
  console.log("   • size:", size);

  try {
    let product = await Product.findOne({ name: productName });
    if (!product) {
      product = await WinterProduct.findOne({ name: productName });
     if(!product){
      return res.status(404).json({ error: "Product not found" });
     }
    }

    const sizeEntry = product.type.find(entry => entry.size === size);
    if (!sizeEntry) {
      return res.status(400).json({ error: `Size ${size} not available for this product` });
    }

    // Increase quantity
    sizeEntry.quantity += 1;
    await product.save();

    // ✅ Create a return log
    const username = req.session.user?.username || "Unknown User";
    await Log.create({
      message: `${username} has processed a 🔄 return of "${productName}" (Size ${size})`
    });

    return res.json({ status: 'ok', productName, size });
  } catch (err) {
    console.error("Error in /return/scan:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});


app.post('/create-products', async (req, res) => {
  try {
    const { name, season } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'Product name is required.' });
    }

    let product;
    if (season === 'Winter') {
      product = new WinterProduct({
        name,
        type: [] 
      });
    } else {
      product = new Product({
        name,
        type: [] 
      });
    }

    await product.save();

    const username = req.session.user?.username || "Unknown User";
    await Log.create({
      message: `${username} has created the 🆕product "${product.name}" in ${season || 'summer'}`
    });

    res.status(201).json({ message: 'Product created successfully', product });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});


app.get('/list/regular-products', async (req, res) => {
  const products = await Product.find({}, 'name'); // only return names + _id
  res.json(products);
});

app.get('/list/winter-products', async (req, res) => {
  const products = await WinterProduct.find({}, 'name'); // only return names + _id
  res.json(products);
});

// GET /api/products/:id
app.get('/api/products/:id', async (req, res) => {
  let product = await Product.findById(req.params.id);
  if (!product)
  {
    product = await WinterProduct.findById(req.params.id);
  }
  if(!product)
  {
    return res.status(404).json({ message: 'Product not found' });
  } 
  res.json(product);
});

//Patch the Add or Delete Stock

app.patch('/api/products/:id/add', async (req, res) => {
  const { size, quantityToAdd } = req.body;

  if (!size || typeof quantityToAdd !== 'number' || quantityToAdd <= 0) {
    return res.status(400).json({ message: 'Invalid size or quantity' });
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    let product = await Product.findById(req.params.id).session(session);

    if (!product) {
      product = await WinterProduct.findById(req.params.id).session(session);
       if(!product){
        await session.abortTransaction();
        session.endSession();
        return res.status(404).json({ message: 'Product not found' });
       }
    }

    // Check if size already exists
    const variant = product.type.find(v => v.size === size);
    if (variant) {
      // Size exists, just increase quantity
      variant.quantity += quantityToAdd;
    } else {
      // Size doesn't exist, push new variant
      product.type.push({ size, quantity: quantityToAdd });
    }

    await product.save({ session });

    // Create log entry inside same transaction
    const username = req.session.user?.username || "Unknown User";
    await Log.create([{
      message: `${username} has ➕added stock to "${product.name}" (Size ${size}) with ${quantityToAdd} quantity`
    }], { session });

    // Commit transaction if everything is successful
    await session.commitTransaction();
    session.endSession();

    res.json({ message: 'Quantity updated', product });


    // Call CheckOrder after stock update
    await AuditOrder()

  } catch (err) {
    // Rollback everything if any error occurs
    await session.abortTransaction();
    session.endSession();
    console.error(err);
    res.status(500).json({ message: 'Failed to update product', error: err.message });
  }
});

app.patch('/api/products/:id/remove', async (req, res) => {
  const { size, quantityToRemove } = req.body;

  if (!size || typeof quantityToRemove !== 'number' || quantityToRemove <= 0) {
    return res.status(400).json({ message: 'Invalid input' });
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    let product = await Product.findById(req.params.id).session(session);
   
    if (!product) {
      product = await WinterProduct.findById(req.params.id).session(session);
       if(!product){
        await session.abortTransaction();
        session.endSession();
        return res.status(404).json({ message: 'Product not found' });
       }
    }

    const variant = product.type.find(v => v.size === size);
    if (!variant) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ message: 'Size not found in product' });
    }

    if (variant.quantity < quantityToRemove) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ message: 'Not enough stock to remove that quantity' });
    }

    // Update quantity
    variant.quantity -= quantityToRemove;

    // Optionally remove the variant if quantity hits zero
    // product.type = product.type.filter(v => v.quantity > 0);

    await product.save({ session });

    // Create log entry inside same transaction
    const username = req.session.user?.username || "Unknown User";
    await Log.create([{
      message: `${username} has ➖removed stock from "${product.name}" (Size ${size}) — ${quantityToRemove} removed`
    }], { session });

    // Commit the transaction if all operations succeed
    await session.commitTransaction();
    session.endSession();

    res.json({ message: 'Quantity removed', product });
  } catch (err) {
    // Rollback everything if any error occurs
    await session.abortTransaction();
    session.endSession();
    console.error(err);
    res.status(500).json({ message: 'Failed to remove quantity', error: err.message });
  }
});







//Customer Order Handling API's

app.post('/create-order', async (req, res) => {
  try {
      const { customerName, customerNumber, productName, size, quantityToOrder, notes } = req.body;

      // Basic validation
      if (!customerName || !customerNumber || !productName || !size || !quantityToOrder || quantityToOrder <= 0) {
          return res.status(400).json({ success: false, message: 'Please provide valid order details.' });
      }

      // Check if customer already exists
      let existingOrder = await Order.findOne({ mobileNumber: customerNumber });

      if (existingOrder) {
          // If customer exists, push new product into orders array
          existingOrder.orders.push({ item: productName, itemSize: size,quantity:quantityToOrder});
          await existingOrder.save();
      } else {
          // If new customer, create fresh record
          const newOrder = new Order({
              name: customerName,
              mobileNumber: customerNumber,
              orders: [{ item: productName, itemSize: size, quantity: quantityToOrder }],
              notes: notes || ''
          });
          await newOrder.save();
      }

      res.json({ success: true, message: 'Order placed successfully.' });

      await sendPendingOrders();

  } catch (err) {
      console.error('Error creating order:', err);
      res.status(500).json({ success: false, message: 'Server error while placing order.' });
  }
});

app.get('/all-orders', async (req, res) => {
  try {
    // 1. Fetch all users with their orders
    const allUsers = await Order.find({});

    // 2. Flatten orders into single array
    let allOrders = [];
    allUsers.forEach(user => {
      user.orders.forEach(order => {
        allOrders.push({
          name: user.name,
          mobileNumber: user.mobileNumber,
          item: order.item,
          itemSize: order.itemSize,
          quantity: order.quantity,
          orderStatus: order.orderStatus,
          timeOfOrder: order.timeOfOrder,
          notes: user.notes || null
        });
      });
    });

    // 3. Sort array by status priority + latest first
    const statusPriority = {
      pending: 1,
      processing: 2,
      completed: 3,
      cancelled: 4
    };

    allOrders.sort((a, b) => {
      // First sort by priority
      const priorityDiff = statusPriority[a.orderStatus] - statusPriority[b.orderStatus];
      if (priorityDiff !== 0) return priorityDiff;

      // If same status, sort by timeOfOrder descending (latest first)
      return new Date(b.timeOfOrder) - new Date(a.timeOfOrder);
    });

    // 4. Send JSON response
    res.json(allOrders);

  } catch (err) {
    console.error('Error fetching all orders:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

async function sendPendingOrders() {
  console.log('Sending Order Detail to Owner');

  try {
    // 1. Find all orders with at least one pending item
    const pendingOrders = await Order.find({ 'orders.orderStatus': 'pending' });

    if (pendingOrders.length === 0) {
      console.log('No pending orders found.');
      return;
    }

    for (const order of pendingOrders) {
      // 2. Filter only pending items in this order
      const pendingItems = order.orders.filter(o => o.orderStatus === 'pending');
      if (pendingItems.length === 0) continue;

      // 3. Prepare message text
      let message = `📦 *New Order from ${order.name}*\n`;
      message += `📱 Mobile: ${order.mobileNumber}\n`;
      message += `\n*Items:*\n`;
      pendingItems.forEach(item => {
        message += `- ${item.item} (${item.itemSize}) x ${item.quantity}\n`;
      });
      if (order.notes) message += `\n📝 Notes: ${order.notes}`;

      // 4. Send message via Telegram
      await bot.sendMessage(1512470102, message, { parse_mode: 'Markdown' });

      // 5. Update status of these items to 'processing'
      order.orders.forEach(item => {
        if (item.orderStatus === 'pending') {
          item.orderStatus = 'processing';
        }
      });
      await order.save();
    }

    console.log('Order details sent and updated successfully.');
  } catch (err) {
    console.error('Error while sending order details:', err);
  }
}

async function AuditOrder() {
  try {
    console.log('Running full order audit...');

    // 1. Fetch all pending orders
    const pendingOrders = await Order.find({ 
      'orders.orderStatus': { $in: ['pending', 'processing'] }
    }); 
    if (pendingOrders.length === 0) {
      console.log('No pending orders to audit.');
      return;
    }

    for (const order of pendingOrders) {
      let allItemsAvailable = true;

      // 2. Check stock availability for each pending item
      for (const item of order.orders.filter(o => ['pending', 'processing'].includes(o.orderStatus))) {
        const product = await Product.findOne({ name: item.item });
        if (!product) {
          allItemsAvailable = false;
          break;
        }

        const variant = product.type.find(v => v.size === item.itemSize);
        if (!variant || variant.quantity < item.quantity) {
          allItemsAvailable = false;
          break;
        }
      }

      // 3. If all items are available → notify customer + mark completed
      if (allItemsAvailable) {
        const message = 
          `Hello ${order.name},\n` +
          `This is *Agrawal Dresses* 🏪\n` +
          `Good news! Your ST. Thomas School uniform order is now ready for pickup:\n\n` +
          order.orders.map(o => `- ${o.item} (Size ${o.itemSize}) x ${o.quantity}`).join('\n') +
          `\n\nPlease visit our shop to collect your items.`;
          const encodedMessage = encodeURIComponent(message);
          const waLink = `https://wa.me/91${order.mobileNumber}?text=${encodedMessage}`
          
        await bot.sendMessage(1512470102, `${message} link :- ${waLink} `, { parse_mode: 'Markdown' });



        // 4. Update status to completed
        order.orders.forEach(o => {
          if (o.orderStatus === 'pending'||o.orderStatus === 'processing') {
            o.orderStatus = 'completed';
          }
        });

        await order.save();
        console.log(`Order for ${order.name} marked as completed and customer notified.`);
      } else {
        console.log(`Order for ${order.name} is still waiting for stock.`);
      }
    }

    console.log('AuditOrder finished.');
  } catch (err) {
    console.error('Error in AuditOrder:', err);
  }
}

//CHarts Analysis

app.get("/give-logs", async (req, res) => {
    try {
        // Fetch logs from the database, sorting by newest first
        const logs = await Log.find().sort({ createdAt: -1 }).lean();
        res.json(logs); // Send logs as JSON response
    } catch (err) {
        console.error('Error fetching logs:', err);
        res.status(500).json({ error: 'Server error fetching logs' });
    }
});

//AuditOrder()


// Create a cron job that runs once every 24 hours (at midnight)
const AuditOrderJob = new cron.CronJob('0 0 * * *', async function () {
  await AuditOrder();
  console.log('Daily order audit completed.');
});

// Start the cron job
AuditOrderJob.start();











//Authenticating API's

app.post('/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
      return res.status(400).json({ message: 'Username and password are required.' });
  }

  try {
      let user = await User.findOne({ username });


      if (!user || user.password !== password) {
        return res.status(401).json({ message: 'Invalid username or password.' });
    }

    req.session.user = user;

      res.status(200).json({ message: 'Login successful.' });

  } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ message: 'Server error. Please try again later.' });
  }
});

app.get('/auth/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});





const backendUrl = 'https://agrawaldresses.onrender.com/health'; // change to your actual Render URL

const keepAliveJob = new cron.CronJob('*/3 * * * *', function () {
  //console.log('⏰ Pinging self to prevent sleep...');

  https.get(backendUrl, (res) => {
    if (res.statusCode === 200) {
      console.log('✅ Self-ping success. Server is awake.');
    } else {
      console.error(`⚠️ Ping failed. Status: ${res.statusCode}`);
    }
  }).on('error', (err) => {
    console.error('🚨 Error in keep-alive ping:', err.message);
  });
});

keepAliveJob.start();

app.get('/health', (req, res) => {
  res.send('OK');
});


const PORT = process.env.PORT || 3000;
const HOST = '::'; // Listen on all IPv6 addresses

const server = app.listen(PORT, HOST, () => {
  console.log(`Server running on http://[${HOST}]:${PORT}`);
});










