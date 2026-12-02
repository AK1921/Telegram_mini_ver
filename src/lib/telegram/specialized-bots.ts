import prisma from "../prisma";
import { ITelegramProvider, InlineKeyboardButton } from "./types";

const DEFAULT_RESTAURANT_MENU = [
  { name: "Margherita Pizza", price: 299 },
  { name: "Paneer Tikka Bowl", price: 249 },
  { name: "Crispy Garlic Bread", price: 149 },
  { name: "Cold Coffee", price: 119 },
];

export async function handleSpecializedBotMode(params: {
  organizationId: string;
  contact: any;
  chatId: string;
  inboundText: string;
  provider: ITelegramProvider;
}): Promise<{ handled: boolean; replyText?: string; telegramMessageId?: string }> {
  const { organizationId, contact, chatId, inboundText, provider } = params;

  const modeRow = await prisma.chatbotFlow.findFirst({
    where: { organizationId, triggerType: "ACTIVE_BOT_MODE", isPublished: true },
  });
  if (!modeRow) return { handled: false };

  let mode = "STANDARD";
  let config: any = {};
  try {
    const parsed = JSON.parse(modeRow.nodesJson || "{}");
    mode = parsed.mode || "STANDARD";
    config = parsed.config || {};
  } catch {
    return { handled: false };
  }

  if (mode === "STANDARD") return { handled: false };

  let customFields: Record<string, any> = {};
  try {
    customFields = JSON.parse(contact.customFieldsJson || "{}");
  } catch {}

  const lower = inboundText.trim().toLowerCase();

  // ==========================================
  // 1. RESTAURANT MENU, CART & ONLINE CHECKOUT
  // ==========================================
  if (mode === "RESTAURANT") {
    const menu: Array<{ name: string; price: number }> =
      Array.isArray(config.menu) && config.menu.length > 0 ? config.menu : DEFAULT_RESTAURANT_MENU;

    let cart: Array<{ name: string; price: number; qty: number }> = Array.isArray(
      customFields.restaurantCart
    )
      ? customFields.restaurantCart
      : [];

    if (inboundText.startsWith("rest_add:")) {
      const [, dishName, priceStr] = inboundText.split(":");
      const price = Number(priceStr || 0);
      const existing = cart.find((c) => c.name === dishName);
      if (existing) existing.qty += 1;
      else cart.push({ name: dishName, price, qty: 1 });

      await prisma.contact.update({
        where: { id: contact.id },
        data: { customFieldsJson: JSON.stringify({ ...customFields, restaurantCart: cart }) },
      });

      const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
      const text = `✅ Added <b>${dishName}</b> (₹${price}) to your cart!\n\n🛒 Items: ${cart.reduce((s, c) => s + c.qty, 0)} | Total: <b>₹${total}</b>`;
      const buttons: InlineKeyboardButton[][] = [
        [
          { text: "🛒 View Cart & Pay", callback_data: "rest_cart" },
          { text: "🍽️ Add More Dishes", callback_data: "rest_menu" },
        ],
      ];
      const res = await provider.sendMessage({ chatId, text, parseMode: "HTML", buttons });
      return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
    }

    if (inboundText === "rest_clear") {
      await prisma.contact.update({
        where: { id: contact.id },
        data: { customFieldsJson: JSON.stringify({ ...customFields, restaurantCart: [] }) },
      });
      const text = "🗑️ Your cart has been cleared. Tap below to browse the menu.";
      const res = await provider.sendMessage({
        chatId,
        text,
        buttons: [[{ text: "🍽️ Show Menu", callback_data: "rest_menu" }]],
      });
      return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
    }

    if (inboundText === "rest_cart") {
      if (cart.length === 0) {
        const text = "🛒 Your cart is empty. Select a dish from the menu below!";
        const res = await provider.sendMessage({
          chatId,
          text,
          buttons: [[{ text: "🍽️ Open Menu", callback_data: "rest_menu" }]],
        });
        return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
      }
      const lines = cart.map((c) => `• ${c.name} × ${c.qty} — ₹${c.price * c.qty}`).join("\n");
      const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
      const text = `🛒 <b>Your Order Cart</b>\n\n${lines}\n\n<b>Total: ₹${total}</b>`;
      const buttons: InlineKeyboardButton[][] = [
        [{ text: "💳 Confirm & Pay Online", callback_data: "rest_checkout" }],
        [
          { text: "🍽️ Add More", callback_data: "rest_menu" },
          { text: "🗑️ Clear Cart", callback_data: "rest_clear" },
        ],
      ];
      const res = await provider.sendMessage({ chatId, text, parseMode: "HTML", buttons });
      return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
    }

    if (inboundText === "rest_checkout") {
      if (cart.length === 0) {
        const text = "Your cart is empty! Please select dishes first.";
        const res = await provider.sendMessage({ chatId, text });
        return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
      }
      const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
      const order = await prisma.portalOrder.create({
        data: {
          organizationId,
          contactId: contact.id,
          customerName: contact.name,
          chatId,
          itemsJson: JSON.stringify(cart.map((c, i) => ({ id: `tg_${i}`, ...c }))),
          totalAmount: total,
          currency: "INR",
          paymentMethod: "UPI",
          paymentStatus: "PENDING",
          orderStatus: "NEW",
        },
      });
      await prisma.contact.update({
        where: { id: contact.id },
        data: { customFieldsJson: JSON.stringify({ ...customFields, restaurantCart: [] }) },
      });

      const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
      const payUrl = `${base}/checkout/${order.id}`;
      const isHttps = base.startsWith("https://");
      const text = `🍽️ <b>Order #${order.id.slice(-6).toUpperCase()} Created!</b>\n\n<b>Total: ₹${total}</b>\n\nTap below to pay online (UPI, Card, Telegram Pay, or COD):${isHttps ? "" : `\n${payUrl}`}`;
      const res = await provider.sendMessage({
        chatId,
        text,
        parseMode: "HTML",
        buttons: isHttps
          ? [
              [{ text: `💳 Pay ₹${total} Online (UPI / Card / Wallet)`, url: payUrl }],
              [{ text: "📞 Call Support", callback_data: "call_support" }],
            ]
          : [[{ text: "📞 Call Support", callback_data: "call_support" }]],
      });
      return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
    }

    // Default Restaurant Menu view (/start, menu, hi, rest_menu, etc.)
    const menuLines = menu.map((d) => `• <b>${d.name}</b> — ₹${d.price}`).join("\n");
    const buttons: InlineKeyboardButton[][] = menu.map((d) => [
      { text: `➕ ${d.name} (₹${d.price})`, callback_data: `rest_add:${d.name}:${d.price}` },
    ]);
    buttons.push([
      { text: "🛒 View Cart & Pay", callback_data: "rest_cart" },
      { text: "📞 Call Support", callback_data: "call_support" },
    ]);
    const text = `🍽️ <b>Welcome to our Restaurant Bot!</b>\n\nSelect multiple dishes below to add to your cart:\n\n${menuLines}`;
    const res = await provider.sendMessage({ chatId, text, parseMode: "HTML", buttons });
    return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
  }

  // ==========================================
  // 2. APPOINTMENT BOOKING BOT
  // ==========================================
  if (mode === "APPOINTMENT") {
    if (inboundText.startsWith("appt_svc:")) {
      const serviceName = inboundText.replace("appt_svc:", "");
      const text = `📅 Selected: <b>${serviceName}</b>\n\nChoose an available date &amp; time slot:`;
      const buttons: InlineKeyboardButton[][] = [
        [{ text: "Dec 05 • 10:00 AM", callback_data: `appt_slot:${serviceName}|2026-12-05|10:00 AM` }],
        [{ text: "Dec 05 • 02:00 PM", callback_data: `appt_slot:${serviceName}|2026-12-05|02:00 PM` }],
        [{ text: "Dec 06 • 11:00 AM", callback_data: `appt_slot:${serviceName}|2026-12-06|11:00 AM` }],
      ];
      const res = await provider.sendMessage({ chatId, text, parseMode: "HTML", buttons });
      return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
    }

    if (inboundText.startsWith("appt_slot:")) {
      const payload = inboundText.replace("appt_slot:", "");
      const [serviceName, slotDate, slotTime] = payload.split("|");
      await prisma.portalAppointment.create({
        data: {
          organizationId,
          contactId: contact.id,
          customerName: contact.name,
          chatId,
          serviceName: serviceName || "Consultation",
          slotDate: slotDate || "2026-12-05",
          slotTime: slotTime || "10:00 AM",
          status: "CONFIRMED",
        },
      });
      const text = `✅ <b>Appointment Confirmed!</b>\n\n• <b>Service:</b> ${serviceName}\n• <b>Date:</b> ${slotDate}\n• <b>Time:</b> ${slotTime}\n\nWe look forward to speaking with you!`;
      const res = await provider.sendMessage({ chatId, text, parseMode: "HTML" });
      return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
    }

    const text = `📅 <b>Appointment Booking Bot</b>\n\nSelect a service to view available slots:`;
    const buttons: InlineKeyboardButton[][] = [
      [{ text: "💼 Product Demo", callback_data: "appt_svc:Product Demo" }],
      [{ text: "🩺 1-on-1 Consultation", callback_data: "appt_svc:1-on-1 Consultation" }],
      [{ text: "🛠️ Technical Support Call", callback_data: "appt_svc:Technical Support Call" }],
      [{ text: "📞 Call Support Now", callback_data: "call_support" }],
    ];
    const res = await provider.sendMessage({ chatId, text, parseMode: "HTML", buttons });
    return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
  }

  // ==========================================
  // 3. RESEARCH & DATA GATHERING BOT
  // ==========================================
  if (mode === "RESEARCH") {
    const state = customFields.researchState || { step: 0, answers: {} };

    if (lower === "/start" || lower === "research" || state.step === 0) {
      await prisma.contact.update({
        where: { id: contact.id },
        data: {
          customFieldsJson: JSON.stringify({
            ...customFields,
            researchState: { step: 1, answers: {} },
          }),
        },
      });
      const text = `📊 <b>Research &amp; Data Gathering Bot</b>\n\nQuestion 1/3: What is the <b>main topic or goal</b> you want us to research/analyze?`;
      const res = await provider.sendMessage({ chatId, text, parseMode: "HTML" });
      return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
    }

    if (state.step === 1) {
      const answers = { ...state.answers, "Topic / Goal": inboundText };
      await prisma.contact.update({
        where: { id: contact.id },
        data: {
          customFieldsJson: JSON.stringify({
            ...customFields,
            researchState: { step: 2, answers },
          }),
        },
      });
      const text = `👍 Got it! Question 2/3: Who is the <b>target audience or market</b>?`;
      const res = await provider.sendMessage({ chatId, text, parseMode: "HTML" });
      return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
    }

    if (state.step === 2) {
      const answers = { ...state.answers, "Target Audience": inboundText };
      await prisma.contact.update({
        where: { id: contact.id },
        data: {
          customFieldsJson: JSON.stringify({
            ...customFields,
            researchState: { step: 3, answers },
          }),
        },
      });
      const text = `📝 Question 3/3: Any <b>key data points, budget, or timeline</b> to include?`;
      const res = await provider.sendMessage({ chatId, text, parseMode: "HTML" });
      return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
    }

    // Step 3 -> Save ResearchEntry & send summary
    const answers = { ...state.answers, "Key Data / Timeline": inboundText };
    const topic = answers["Topic / Goal"] || "Telegram Research";
    const summary = Object.entries(answers)
      .map(([k, v]) => `${k}: ${v}`)
      .join(" | ");

    await prisma.researchEntry.create({
      data: {
        organizationId,
        contactId: contact.id,
        chatId,
        topic,
        answersJson: JSON.stringify(answers),
        summary,
      },
    });

    await prisma.contact.update({
      where: { id: contact.id },
      data: {
        customFieldsJson: JSON.stringify({
          ...customFields,
          researchState: { step: 0, answers: {} },
        }),
      },
    });

    const text = `✅ <b>Research Data Saved &amp; Summarized!</b>\n\n• <b>Topic:</b> ${topic}\n• <b>Audience:</b> ${answers["Target Audience"]}\n• <b>Details:</b> ${answers["Key Data / Timeline"]}\n\nSend <code>/start</code> anytime to start another research entry.`;
    const res = await provider.sendMessage({ chatId, text, parseMode: "HTML" });
    return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
  }

  return { handled: false };
}

