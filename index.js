require("dotenv").config();
const TelegramBot = require("node-telegram-bot-api");
const mongoose = require("mongoose");

const bot = new TelegramBot(process.env.BOT_TOKEN, { polling: true });

// MongoDB
mongoose.connect(process.env.MONGO_URI)
.then(()=>console.log("DB Connected"))
.catch(err=>console.log(err));

// Schemas
const userSchema = new mongoose.Schema({
  userId: Number,
  deals: { type: Number, default: 0 }
});

const dealSchema = new mongoose.Schema({
  seller: Number,
  buyer: Number,
  amount: Number,
  status: String
});

const User = mongoose.model("User", userSchema);
const Deal = mongoose.model("Deal", dealSchema);

// Temp memory for steps
let stepData = {};

// START
bot.onText(/\/start/, async (msg) => {
  const id = msg.chat.id;

  await User.findOneAndUpdate(
    { userId: id },
    { userId: id },
    { upsert: true }
  );

  bot.sendMessage(id,
`🔥 *Welcome to USDT TO INR*

Sell & Buy Crypto easily.`,
  {
    parse_mode: "Markdown",
    reply_markup: {
      inline_keyboard: [
        [{ text: "➕ Add Post", callback_data: "add" }],
        [{ text: "📊 Stats", callback_data: "stats" }]
      ]
    }
  });
});

// SINGLE CALLBACK HANDLER
bot.on("callback_query", async (q) => {
  const data = q.data;
  const userId = q.from.id;

  // ADD POST
  if (data === "add") {
    stepData[userId] = { step: 1 };
    return bot.sendMessage(userId, "Enter Buyer ID:");
  }

  // STATS
  if (data === "stats") {
    const u = await User.findOne({ userId });
    return bot.sendMessage(userId, `📊 Deals: ${u?.deals || 0}`);
  }

  // ACCEPT DEAL
  if (data.startsWith("accept_")) {
    const dealId = data.split("_")[1];
    const deal = await Deal.findById(dealId);

    if (!deal || deal.buyer !== userId)
      return bot.answerCallbackQuery(q.id, { text: "Not allowed" });

    deal.status = "accepted";
    await deal.save();

    bot.sendMessage(process.env.ADMIN_ID,
`💰 Deal Accepted

ID: ${dealId}
Amount: ${deal.amount}

Approve?`,
    {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "✅ Approve", callback_data: `approve_${dealId}` },
            { text: "❌ Reject", callback_data: `reject_${dealId}` }
          ]
        ]
      }
    });

    return bot.sendMessage(userId, "⏳ Waiting for admin approval");
  }

  // APPROVE
  if (data.startsWith("approve_")) {
    if (userId != process.env.ADMIN_ID) return;

    const dealId = data.split("_")[1];
    const deal = await Deal.findById(dealId);

    deal.status = "completed";
    await deal.save();

    await User.updateOne({ userId: deal.seller }, { $inc: { deals: 1 } });
    await User.updateOne({ userId: deal.buyer }, { $inc: { deals: 1 } });

    bot.sendMessage(deal.seller, "✅ Deal Completed");
    bot.sendMessage(deal.buyer, "✅ Deal Completed");
  }

  // REJECT
  if (data.startsWith("reject_")) {
    if (userId != process.env.ADMIN_ID) return;

    const dealId = data.split("_")[1];
    await Deal.findByIdAndDelete(dealId);

    bot.sendMessage(q.from.id, "❌ Deal Rejected");
  }
});

// MESSAGE FLOW (ADD FORMAT)
bot.on("message", async (msg) => {
  const id = msg.from.id;

  if (!stepData[id]) return;

  // STEP 1 Buyer
  if (stepData[id].step === 1) {
    stepData[id].buyer = parseInt(msg.text);
    stepData[id].step = 2;
    return bot.sendMessage(id, "Enter Amount:");
  }

  // STEP 2 Amount
  if (stepData[id].step === 2) {
    const amount = parseInt(msg.text);

    const deal = new Deal({
      seller: id,
      buyer: stepData[id].buyer,
      amount,
      status: "pending"
    });

    await deal.save();

    // SEND TO GROUP
    const post = await bot.sendMessage(process.env.GROUP_ID,
`🔥 *New Deal*

Seller: ${id}
Buyer: ${deal.buyer}
Amount: ${amount}`,
    {
      parse_mode: "Markdown"
    });

    await bot.pinChatMessage(process.env.GROUP_ID, post.message_id);

    // SEND TO BUYER
    bot.sendMessage(deal.buyer,
`💰 Deal Request

Amount: ${amount}`,
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: "✅ Accept", callback_data: `accept_${deal._id}` }]
        ]
      }
    });

    delete stepData[id];

    return bot.sendMessage(id, "✅ Deal Created & Posted");
  }
});
