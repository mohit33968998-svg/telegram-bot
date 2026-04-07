const { Telegraf, Markup } = require('telegraf');
const express = require('express');
const bot = new Telegraf(process.env.BOT_TOKEN);

const ADMIN = 7952793528;
const MAIN_GROUP = -1003577641778

let users = {};
let deals = [];

// START
bot.start((ctx)=>{
  ctx.reply(
`💎 *Welcome to USDT TO INR*

Sell & Buy Crypto easily.
Click below to start.`,
{
  parse_mode: "Markdown",
  ...Markup.inlineKeyboard([
    [Markup.button.callback("➕ Add Post","add")],
    [Markup.button.callback("📊 Stats","stats")]
  ])
});
});

// ADD
bot.action("add",(ctx)=>{
  users[ctx.from.id] = {};
  ctx.reply("Select Type", Markup.inlineKeyboard([
    [Markup.button.callback("Sell","sell")],
    [Markup.button.callback("Buy","buy")],
    [Markup.button.callback("Cancel","cancel")]
  ]));
});

// TYPE
bot.action(["sell","buy"], (ctx)=>{
  users[ctx.from.id].type = ctx.match[0];

  ctx.reply("Select Crypto", Markup.inlineKeyboard([
    [Markup.button.callback("USDT","c_USDT")],
    [Markup.button.callback("BNB","c_BNB")],
    [Markup.button.callback("SOL","c_SOL")],
    [Markup.button.callback("USDC","c_USDC")],
    [Markup.button.callback("Cancel","cancel")]
  ]));
});

// CRYPTO
bot.action(/c_(.+)/,(ctx)=>{
  users[ctx.from.id].crypto = ctx.match[1];
  ctx.reply("Enter USD Amount (Min $1)");
});

// AMOUNT + RATE (unified text handler)
bot.on("text",(ctx)=>{
  let u = users[ctx.from.id];
  if(!u) return;

  const text = ctx.message.text.trim();
  const num = Number(text);

  if(!u.amount){
    if(text !== "" && !isNaN(num)){
      u.amount = text;

      ctx.reply("Select Chain", Markup.inlineKeyboard([
        [Markup.button.callback("Any","ch_ANY")],
        [Markup.button.callback("TRC20","ch_TRC20")],
        [Markup.button.callback("BEP20","ch_BEP20")],
        [Markup.button.callback("ERC20","ch_ERC20")],
        [Markup.button.callback("Polygon","ch_POLY")],
        [Markup.button.callback("Cancel","cancel")]
      ]));
    } else {
      ctx.reply("⚠️ Please enter a valid number for the amount.");
    }
  } else if(!u.rate){
    if(text !== "" && !isNaN(num)){
      u.rate = text;

      ctx.reply("Payment Method", Markup.inlineKeyboard([
        [Markup.button.callback("UPI","p_UPI")],
        [Markup.button.callback("Bank","p_Bank")],
        [Markup.button.callback("IMPS","p_IMPS")],
        [Markup.button.callback("Cancel","cancel")]
      ]));
    } else {
      ctx.reply("⚠️ Please enter a valid number for the rate.");
    }
  }
});

// CHAIN
bot.action(/ch_(.+)/,(ctx)=>{
  users[ctx.from.id].chain = ctx.match[1];

  ctx.reply("Funds Source", Markup.inlineKeyboard([
    [Markup.button.callback("Legit","f_Legit")],
    [Markup.button.callback("Gaming","f_Gaming")],
    [Markup.button.callback("Mixed","f_Mixed")],
    [Markup.button.callback("Other","f_Other")],
    [Markup.button.callback("Cancel","cancel")]
  ]));
});

// FUNDS
bot.action(/f_(.+)/,(ctx)=>{
  users[ctx.from.id].fund = ctx.match[1];
  ctx.reply("Enter Rate (e.g. 90, 92, 95, 100...)");
});

// PAYMENT
bot.action(/p_(.+)/,(ctx)=>{
  let u = users[ctx.from.id];
  u.payment = ctx.match[1];

  let preview = `
⭐ #${u.type.toUpperCase()}

⭐ Crypto: ${u.crypto}
⭐ Quantity: $${u.amount}
⭐ Chain: ${u.chain}
⭐ Funds Source: ${u.fund}
⭐ Rate: ${u.rate}
⭐ Payment Method: ${u.payment}

⭐ DM: @${ctx.from.username}
`;

  ctx.reply(preview, Markup.inlineKeyboard([
    [Markup.button.callback("Post","post")],
    [Markup.button.callback("Cancel","cancel")]
  ]));
});

// POST
bot.action("post", async (ctx)=>{
  let u = users[ctx.from.id];

  let msg = `
⭐ #${u.type.toUpperCase()}

⭐ Crypto: ${u.crypto}
⭐ Quantity: ${u.amount}
⭐ Chain: ${u.chain}
⭐ Funds Source: ${u.fund}
⭐ Rate: ${u.rate}
⭐ Payment Method: ${u.payment}

⭐ DM: @${ctx.from.username}
`;

  try {
    let sent = await bot.telegram.sendMessage(MAIN_GROUP, msg);
    await bot.telegram.pinChatMessage(MAIN_GROUP, sent.message_id);
    ctx.reply("✅ Posted & Pinned to the group!");
  } catch (err) {
    console.error("Failed to post/pin message to group:", err);
    ctx.reply("❌ Failed to post to the group. Please check bot permissions and try again.");
  }
});

// STATS
bot.action("stats",(ctx)=>{
  ctx.reply("📊 Stats coming soon");
});

// CANCEL
bot.action("cancel",(ctx)=>{
  delete users[ctx.from.id];
  ctx.reply("❌ Cancelled");
});

// ADMIN COMMANDS
bot.command("add",(ctx)=>{
  if(ctx.from.id !== ADMIN) return;
  ctx.reply("Deal Added (fee cut)");
});

bot.command("release",(ctx)=>{
  if(ctx.from.id !== ADMIN) return;
  ctx.reply("Amount Released");
});

bot.command("running",(ctx)=>{
  ctx.reply("Running deals");
});

// WEBHOOK SETUP
const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const DOMAIN = process.env.RAILWAY_PUBLIC_DOMAIN;
const SECRET_PATH = `/telegraf/${bot.secretPathComponent()}`;

app.post(SECRET_PATH, (req, res) => {
  bot.handleUpdate(req.body, res).catch((err) => {
    console.error("Error handling update:", err);
    if (!res.headersSent) res.sendStatus(500);
  });
});

app.get('/', (_req, res) => res.send('Bot is running.'));

app.listen(PORT, async () => {
  const webhookUrl = `https://${DOMAIN}${SECRET_PATH}`;
  try {
    await bot.telegram.setWebhook(webhookUrl);
    console.log(`Webhook set to ${webhookUrl}`);
  } catch (err) {
    console.error("Failed to set webhook:", err);
  }
  console.log(`Server listening on port ${PORT}`);
});
