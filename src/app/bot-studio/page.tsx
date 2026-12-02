"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePortalUser } from "@/lib/client-session";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  UtensilsCrossed,
  CalendarClock,
  SearchCheck,
  Plus,
  ShoppingCart,
  ExternalLink,
  Send,
  Trash2,
  ArrowLeft,
  CheckCircle2,
} from "lucide-react";

interface Dish {
  id: string;
  name: string;
  category: string;
  price: number;
}

const DEFAULT_MENU: Dish[] = [
  { id: "d1", name: "Margherita Pizza", category: "Mains", price: 299 },
  { id: "d2", name: "Paneer Tikka Bowl", category: "Mains", price: 249 },
  { id: "d3", name: "Crispy Garlic Bread", category: "Starters", price: 149 },
  { id: "d4", name: "Cold Coffee / Mint Cooler", category: "Drinks", price: 119 },
];

export default function BotStudioPage() {
  const { user, authLoading } = usePortalUser();
  const [activeTab, setActiveTab] = useState<"restaurant" | "appointments" | "research">("restaurant");
  const [contacts, setContacts] = useState<any[]>([]);
  const [selectedContactId, setSelectedContactId] = useState("");
  const [sendToTelegram, setSendToTelegram] = useState(true);
  const [statusMsg, setStatusMsg] = useState("");

  // Restaurant state
  const [menu, setMenu] = useState<Dish[]>(DEFAULT_MENU);
  const [newDishName, setNewDishName] = useState("");
  const [newDishCat, setNewDishCat] = useState("Mains");
  const [newDishPrice, setNewDishPrice] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [orders, setOrders] = useState<any[]>([]);

  // Appointment state
  const [serviceName, setServiceName] = useState("Product Demo & Consultation");
  const [slotDate, setSlotDate] = useState("2026-12-05");
  const [slotTime, setSlotTime] = useState("11:00 AM");
  const [apptNotes, setApptNotes] = useState("");
  const [appointments, setAppointments] = useState<any[]>([]);

  // Research state
  const [researchTopic, setResearchTopic] = useState("Customer Feedback & Market Needs");
  const [qGoal, setQGoal] = useState("");
  const [qBudget, setQBudget] = useState("");
  const [qTimeline, setQTimeline] = useState("");
  const [qNotes, setQNotes] = useState("");
  const [researchEntries, setResearchEntries] = useState<any[]>([]);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      fetch("/api/contacts").then((r) => (r.ok ? r.json() : { contacts: [] })),
      fetch("/api/studio/orders").then((r) => (r.ok ? r.json() : { orders: [] })),
      fetch("/api/studio/appointments").then((r) => (r.ok ? r.json() : { appointments: [] })),
      fetch("/api/studio/research").then((r) => (r.ok ? r.json() : { entries: [] })),
    ]).then(([cData, oData, aData, rData]) => {
      const list = cData.contacts || [];
      setContacts(list);
      if (list[0]?.id) setSelectedContactId(list[0].id);
      setOrders(oData.orders || []);
      setAppointments(aData.appointments || []);
      setResearchEntries(rData.entries || []);
    });
  }, [user]);

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Loading Multi-Bot Studio...
      </div>
    );
  }

  const selectedContact = contacts.find((c) => c.id === selectedContactId);

  const addDish = () => {
    const price = Number(newDishPrice);
    if (!newDishName.trim() || !price || price <= 0) return;
    setMenu((prev) => [
      ...prev,
      { id: "d_" + Date.now(), name: newDishName.trim(), category: newDishCat, price },
    ]);
    setNewDishName("");
    setNewDishPrice("");
  };

  const toggleQty = (id: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  };

  const cartItems = menu
    .filter((d) => (cart[d.id] || 0) > 0)
    .map((d) => ({ id: d.id, name: d.name, price: d.price, qty: cart[d.id] }));

  const cartTotal = cartItems.reduce((sum, it) => sum + it.price * it.qty, 0);

  const handleCreateOrder = async () => {
    if (cartItems.length === 0) return;
    setStatusMsg("");
    const res = await fetch("/api/studio/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: selectedContact?.name || "Walk-in / Telegram Customer",
        chatId: selectedContact?.telegramChatId || "",
        contactId: selectedContact?.id || null,
        items: cartItems,
        currency: "INR",
        paymentMethod,
        sendToTelegram,
        appBaseUrl: window.location.origin,
      }),
    });
    const data = await res.json();
    if (res.ok && data.order) {
      setOrders((prev) => [data.order, ...prev]);
      setCart({});
      setStatusMsg(
        `Order #${data.order.id.slice(-6).toUpperCase()} created! Opening online payment gateway...`
      );
      window.open(`/checkout/${data.order.id}`, "_blank");
    } else {
      setStatusMsg(data.error || "Failed to create order");
    }
  };

  const handleBookAppointment = async () => {
    setStatusMsg("");
    const res = await fetch("/api/studio/appointments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: selectedContact?.name || "Telegram Subscriber",
        chatId: selectedContact?.telegramChatId || "",
        contactId: selectedContact?.id || null,
        serviceName,
        slotDate,
        slotTime,
        notes: apptNotes,
        sendToTelegram,
      }),
    });
    const data = await res.json();
    if (res.ok && data.appointment) {
      setAppointments((prev) => [data.appointment, ...prev]);
      setApptNotes("");
      setStatusMsg("Appointment booked and confirmation sent!");
    } else {
      setStatusMsg(data.error || "Failed to book appointment");
    }
  };

  const handleSaveResearch = async () => {
    setStatusMsg("");
    const res = await fetch("/api/studio/research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic: researchTopic,
        answers: {
          "Primary Goal": qGoal,
          "Budget Range": qBudget,
          Timeline: qTimeline,
          "Key Findings": qNotes,
        },
        chatId: selectedContact?.telegramChatId || "",
        contactId: selectedContact?.id || null,
        sendToTelegram,
      }),
    });
    const data = await res.json();
    if (res.ok && data.entry) {
      setResearchEntries((prev) => [data.entry, ...prev]);
      setQGoal("");
      setQBudget("");
      setQTimeline("");
      setQNotes("");
      setStatusMsg("Research data gathered and summarized!");
    } else {
      setStatusMsg(data.error || "Failed to save research");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      <Sidebar user={user} />
      <div className="flex-1 lg:pl-[var(--sidebar-w,240px)] flex flex-col min-w-0">
        <Header user={user} />

        <main className="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                <Link href="/chatbot" className="inline-flex items-center gap-1 hover:text-[#B26CFF]">
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Chatbot Builder
                </Link>
              </div>
              <h1 className="text-2xl font-bold tracking-tight">Multi-Bot Studio</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Isolated bots for Restaurant Menu &amp; Online Payments, Appointment Booking, and Research Data Gathering.
              </p>
            </div>

            <div className="flex items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2">
              <select
                value={selectedContactId}
                onChange={(e) => setSelectedContactId(e.target.value)}
                className="text-xs bg-transparent outline-none font-medium"
              >
                <option value="">No Subscriber Selected</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.telegramChatId || c.phoneNumber})
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 text-xs text-slate-500 border-l border-slate-200 dark:border-slate-800 pl-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendToTelegram}
                  onChange={(e) => setSendToTelegram(e.target.checked)}
                />
                Send to Telegram
              </label>
            </div>
          </div>

          {statusMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {statusMsg}
            </div>
          )}

          {/* Mode Tabs */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: "restaurant", label: "Restaurant Menu & Payments", icon: UtensilsCrossed },
              { id: "appointments", label: "Appointment Booking", icon: CalendarClock },
              { id: "research", label: "Research & Data Gathering", icon: SearchCheck },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id as any)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all ${
                    active
                      ? "bg-[#B26CFF] text-white border-[#B26CFF] shadow-md shadow-[#B26CFF]/20"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#B26CFF]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: RESTAURANT BOT */}
          {activeTab === "restaurant" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                  <h2 className="text-sm font-bold">Add New Dish to Menu</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <input
                      value={newDishName}
                      onChange={(e) => setNewDishName(e.target.value)}
                      placeholder="Dish name (e.g. Biryani)"
                      className="sm:col-span-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                    />
                    <select
                      value={newDishCat}
                      onChange={(e) => setNewDishCat(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                    >
                      <option>Starters</option>
                      <option>Mains</option>
                      <option>Drinks</option>
                      <option>Desserts</option>
                    </select>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        value={newDishPrice}
                        onChange={(e) => setNewDishPrice(e.target.value)}
                        placeholder="₹ Price"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                      />
                      <button
                        type="button"
                        onClick={addDish}
                        className="px-3 py-2 rounded-xl bg-[#B26CFF] text-white text-xs font-semibold flex items-center gap-1 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold">Menu Items (Select Multiple Dishes)</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {menu.map((dish) => {
                      const qty = cart[dish.id] || 0;
                      return (
                        <div
                          key={dish.id}
                          className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                        >
                          <div>
                            <p className="text-xs font-bold">{dish.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {dish.category} • <span className="font-semibold text-[#B26CFF]">₹{dish.price}</span>
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleQty(dish.id, -1)}
                              className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                            >
                              -
                            </button>
                            <span className="w-5 text-center text-xs font-mono">{qty}</span>
                            <button
                              type="button"
                              onClick={() => toggleQty(dish.id, 1)}
                              className="w-7 h-7 rounded-lg bg-[#B26CFF] text-white text-xs font-bold"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              onClick={() => setMenu((p) => p.filter((x) => x.id !== dish.id))}
                              className="p-1 text-slate-400 hover:text-rose-500"
                              title="Remove dish"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Cart & Checkout */}
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-[#B26CFF]" /> Order Cart &amp; Checkout
                  </h2>
                  {cartItems.length === 0 ? (
                    <p className="text-xs text-slate-400">Select dishes from the menu to build an order.</p>
                  ) : (
                    <div className="space-y-2">
                      {cartItems.map((it) => (
                        <div key={it.id} className="flex justify-between text-xs">
                          <span>
                            {it.name} × {it.qty}
                          </span>
                          <span className="font-mono">₹{it.price * it.qty}</span>
                        </div>
                      ))}
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between font-bold text-sm">
                        <span>Total</span>
                        <span className="text-[#B26CFF]">₹{cartTotal}</span>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Default Payment Gateway Mode
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <option value="UPI">UPI / QR Pay</option>
                      <option value="CARD">Credit / Debit Card</option>
                      <option value="TELEGRAM_PAY">Telegram Pay</option>
                      <option value="COD">Cash on Delivery</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={cartItems.length === 0}
                    onClick={handleCreateOrder}
                    className="w-full py-2.5 rounded-xl bg-[#B26CFF] hover:bg-[#9b4dff] disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <Send className="w-3.5 h-3.5" /> Create Order &amp; Open Payment Gateway
                  </button>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Recent Orders</h3>
                  {orders.length === 0 ? (
                    <p className="text-xs text-slate-400">No orders yet.</p>
                  ) : (
                    orders.slice(0, 6).map((o) => (
                      <div key={o.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold">
                            #{o.id.slice(-6).toUpperCase()} • {o.customerName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {o.currency} {o.totalAmount} • {o.paymentMethod} •{" "}
                            <span className={o.paymentStatus === "PAID" ? "text-emerald-500 font-bold" : "text-amber-500 font-bold"}>
                              {o.paymentStatus}
                            </span>
                          </p>
                        </div>
                        <Link
                          href={`/checkout/${o.id}`}
                          target="_blank"
                          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-[#B26CFF]"
                          title="Open Payment Gateway"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: APPOINTMENT BOOKING */}
          {activeTab === "appointments" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                <h2 className="text-sm font-bold">Book Subscriber Appointment</h2>
                <div className="space-y-3">
                  <input
                    value={serviceName}
                    onChange={(e) => setServiceName(e.target.value)}
                    placeholder="Service / Consultation Name"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="date"
                      value={slotDate}
                      onChange={(e) => setSlotDate(e.target.value)}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <select
                      value={slotTime}
                      onChange={(e) => setSlotTime(e.target.value)}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <option>10:00 AM</option>
                      <option>11:00 AM</option>
                      <option>02:00 PM</option>
                      <option>04:30 PM</option>
                      <option>06:00 PM</option>
                    </select>
                  </div>
                  <input
                    value={apptNotes}
                    onChange={(e) => setApptNotes(e.target.value)}
                    placeholder="Notes (optional)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleBookAppointment}
                    className="w-full py-2.5 rounded-xl bg-[#B26CFF] hover:bg-[#9b4dff] text-white text-xs font-bold"
                  >
                    Confirm Appointment &amp; Notify on Telegram
                  </button>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold">Booked Appointments ({appointments.length})</h2>
                <div className="space-y-2.5">
                  {appointments.map((a) => (
                    <div key={a.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex justify-between items-center text-xs">
                      <div>
                        <p className="font-bold">{a.serviceName}</p>
                        <p className="text-slate-500">
                          {a.customerName} • {a.slotDate} at {a.slotTime}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-bold text-[10px]">
                        {a.status}
                      </span>
                    </div>
                  ))}
                  {appointments.length === 0 && <p className="text-xs text-slate-400">No appointments booked yet.</p>}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: RESEARCH & DATA GATHERING */}
          {activeTab === "research" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold">Research &amp; Data Gathering Form</h2>
                <input
                  value={researchTopic}
                  onChange={(e) => setResearchTopic(e.target.value)}
                  placeholder="Research Topic"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
                <input
                  value={qGoal}
                  onChange={(e) => setQGoal(e.target.value)}
                  placeholder="Primary Goal / Requirement"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    value={qBudget}
                    onChange={(e) => setQBudget(e.target.value)}
                    placeholder="Budget Range"
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <input
                    value={qTimeline}
                    onChange={(e) => setQTimeline(e.target.value)}
                    placeholder="Timeline"
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <textarea
                  rows={3}
                  value={qNotes}
                  onChange={(e) => setQNotes(e.target.value)}
                  placeholder="Collected insights / findings..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSaveResearch}
                  className="w-full py-2.5 rounded-xl bg-[#B26CFF] hover:bg-[#9b4dff] text-white text-xs font-bold"
                >
                  Save Research &amp; Send Summary
                </button>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold">Gathered Research Summaries ({researchEntries.length})</h2>
                <div className="space-y-2.5">
                  {researchEntries.map((r) => (
                    <div key={r.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
                      <p className="font-bold">{r.topic}</p>
                      <p className="text-slate-500">{r.summary}</p>
                    </div>
                  ))}
                  {researchEntries.length === 0 && <p className="text-xs text-slate-400">No research entries yet.</p>}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

