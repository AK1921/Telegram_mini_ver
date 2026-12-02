"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CreditCard, Smartphone, Send, Banknote, CheckCircle2, ShoppingBag, ShieldCheck } from "lucide-react";

interface OrderItem {
  id: string;
  name: string;
  price: number;
  qty: number;
}

export default function CheckoutPage() {
  const params = useParams();
  const orderId = String(params.orderId || "");
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/studio/orders?id=${encodeURIComponent(orderId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.order) {
          setOrder(d.order);
          setPaymentMethod(d.order.paymentMethod || "UPI");
        } else {
          setError(d.error || "Order not found");
        }
      })
      .catch(() => setError("Failed to load order"))
      .finally(() => setLoading(false));
  }, [orderId]);

  const handlePay = async () => {
    setPaying(true);
    setError("");
    try {
      const res = await fetch("/api/studio/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: orderId,
          paymentMethod,
          paymentStatus: "PAID",
          orderStatus: "CONFIRMED",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Payment failed");
      setOrder(data.order);
    } catch (err: any) {
      setError(err.message || "Payment failed");
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center text-sm">
        Loading Payment Gateway...
      </div>
    );
  }

  if (error && !order) {
    return (
      <div className="min-h-screen bg-slate-950 text-rose-400 flex items-center justify-center text-sm">
        {error}
      </div>
    );
  }

  const items: OrderItem[] = (() => {
    try {
      return JSON.parse(order.itemsJson || "[]");
    } catch {
      return [];
    }
  })();

  const isPaid = order.paymentStatus === "PAID";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-purple-950 text-white flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#B26CFF] flex items-center justify-center">
              <ShoppingBag className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold">Online Payment Gateway</h1>
              <p className="text-xs text-slate-400">
                Order #{order.id.slice(-6).toUpperCase()} • {order.customerName}
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-bold px-3 py-1 rounded-full ${
              isPaid ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-400"
            }`}
          >
            {order.paymentStatus}
          </span>
        </div>

        <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2.5">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Order Summary</p>
          {items.map((item, idx) => (
            <div key={idx} className="flex items-center justify-between text-sm">
              <span>
                {item.name} <span className="text-slate-400">× {item.qty}</span>
              </span>
              <span className="font-mono">
                {order.currency} {(Number(item.price) * Number(item.qty)).toFixed(2)}
              </span>
            </div>
          ))}
          <div className="pt-2.5 border-t border-slate-800 flex items-center justify-between font-bold text-base">
            <span>Total Payable</span>
            <span className="text-[#B26CFF] font-mono">
              {order.currency} {Number(order.totalAmount).toFixed(2)}
            </span>
          </div>
        </div>

        {isPaid ? (
          <div className="bg-emerald-950/40 border border-emerald-800 rounded-2xl p-5 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
            <h2 className="font-bold text-base text-emerald-300">Payment Successful!</h2>
            <p className="text-xs text-slate-300">
              Paid {order.currency} {Number(order.totalAmount).toFixed(2)} via{" "}
              <strong>{order.paymentMethod}</strong>. Your order is now{" "}
              <strong>{order.orderStatus}</strong>.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Select Payment Method
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: "UPI", label: "UPI / QR Pay", icon: Smartphone },
                { id: "CARD", label: "Credit / Debit Card", icon: CreditCard },
                { id: "TELEGRAM_PAY", label: "Telegram Pay", icon: Send },
                { id: "COD", label: "Cash on Delivery", icon: Banknote },
              ].map((m) => {
                const Icon = m.icon;
                const active = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                      active
                        ? "border-[#B26CFF] bg-[#B26CFF]/15 text-white"
                        : "border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700"
                    }`}
                  >
                    <Icon className="w-4 h-4 text-[#B26CFF]" />
                    <span className="text-xs font-semibold">{m.label}</span>
                  </button>
                );
              })}
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="button"
              onClick={handlePay}
              disabled={paying}
              className="w-full py-3.5 rounded-xl bg-[#B26CFF] hover:bg-[#9b4dff] disabled:opacity-60 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#B26CFF]/25"
            >
              <ShieldCheck className="w-4 h-4" />
              {paying
                ? "Processing Payment..."
                : `Pay ${order.currency} ${Number(order.totalAmount).toFixed(2)} Now`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

