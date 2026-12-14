"use client";

import React, { useEffect, useState } from "react";
import { Tag, Plus, Trash2, Loader2, CheckCircle2, PauseCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import type { AwsEventItem } from "@/lib/event-config";

export const CouponsManager: React.FC<{ events: AwsEventItem[] }> = ({ events }) => {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [form, setForm] = useState({
    code: "",
    eventId: "",
    discountType: "PERCENT",
    discountValue: 20,
    minAmount: 0,
    maxUses: 0,
  });

  const loadCoupons = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/coupons", { cache: "no-store" });
      const data = await res.json();
      if (data.coupons) setCoupons(data.coupons);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCoupons();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          eventId: form.eventId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add coupon.");
      setMsg({ type: "success", text: `Coupon ${data.coupon.code} created!` });
      setShowAdd(false);
      setForm({ code: "", eventId: "", discountType: "PERCENT", discountValue: 20, minAmount: 0, maxUses: 0 });
      loadCoupons();
    } catch (err: any) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: any) => {
    try {
      await fetch("/api/admin/coupons", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: c.id, isActive: !c.is_active }),
      });
      loadCoupons();
    } catch {}
  };

  const deleteCoupon = async (id: string) => {
    if (!window.confirm("Delete this discount coupon?")) return;
    try {
      await fetch(`/api/admin/coupons?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      loadCoupons();
    } catch {}
  };

  return (
    <section className="mt-10 bg-white border border-border-subtle rounded-card p-5 shadow-subtle space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black font-display text-content-primary flex items-center gap-2">
            <Tag className="w-4 h-4 text-accent-primary" />
            <span>Discount Coupons &amp; Promo Codes ({coupons.length})</span>
          </h2>
          <p className="text-xs text-content-muted">
            Create percentage or flat ₹ discount codes scoped to one event or all events.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-input bg-accent-primary text-white text-xs font-bold hover:bg-accent-primary-hover"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAdd ? "Close Form" : "New Coupon Code"}</span>
        </button>
      </div>

      {msg && (
        <div
          className={`p-3 rounded-input text-xs font-semibold border ${
            msg.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
              : "bg-semantic-danger-soft border-semantic-danger/30 text-semantic-danger"
          }`}
        >
          {msg.text}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="p-4 rounded-card bg-bg-elevated/60 border border-border-subtle grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
        >
          <div>
            <label className="text-[10px] font-bold uppercase text-content-muted block mb-1">
              Coupon Code *
            </label>
            <input
              type="text"
              required
              placeholder="AWS50"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs font-mono font-bold uppercase"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-content-muted block mb-1">
              Scope Event
            </label>
            <select
              value={form.eventId}
              onChange={(e) => setForm({ ...form, eventId: e.target.value })}
              className="w-full bg-white border border-border-default rounded-input px-2 py-1.5 text-xs"
            >
              <option value="">All Events (Global)</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-content-muted block mb-1">
              Discount Type
            </label>
            <select
              value={form.discountType}
              onChange={(e) => setForm({ ...form, discountType: e.target.value })}
              className="w-full bg-white border border-border-default rounded-input px-2 py-1.5 text-xs"
            >
              <option value="PERCENT">% Off</option>
              <option value="FIXED">Flat ₹ Off</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-content-muted block mb-1">
              Value ({form.discountType === "PERCENT" ? "%" : "₹"})
            </label>
            <input
              type="number"
              min={1}
              required
              value={form.discountValue}
              onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
              className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs font-bold"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-content-muted block mb-1">
              Max Uses (0=∞)
            </label>
            <input
              type="number"
              min={0}
              value={form.maxUses}
              onChange={(e) => setForm({ ...form, maxUses: Number(e.target.value) })}
              className="w-full bg-white border border-border-default rounded-input px-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-1.5 rounded-input bg-accent-secondary text-white text-xs font-bold flex items-center justify-center gap-1.5 h-[32px]"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save Coupon</span>
          </button>
        </form>
      )}

      {loading ? (
        <div className="space-y-2 py-2">
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>
      ) : coupons.length === 0 ? (
        <p className="text-xs text-content-muted py-4">No discount coupons configured yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border-subtle text-content-muted">
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">Discount</th>
                <th className="py-2 pr-3">Event</th>
                <th className="py-2 pr-3">Usage</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {coupons.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-3 font-mono font-black text-accent-primary">{c.code}</td>
                  <td className="py-2.5 pr-3 font-semibold">
                    {c.discount_type === "PERCENT"
                      ? `${Number(c.discount_value)}% OFF`
                      : `₹${Number(c.discount_value)} OFF`}
                    {Number(c.min_amount) > 0 ? ` (Min ₹${Number(c.min_amount)})` : ""}
                  </td>
                  <td className="py-2.5 pr-3 text-content-secondary">
                    {c.events?.title || "All Events"}
                  </td>
                  <td className="py-2.5 pr-3 font-mono">
                    {c.used_count} / {Number(c.max_uses) > 0 ? c.max_uses : "∞"}
                  </td>
                  <td className="py-2.5 pr-3">
                    <button
                      type="button"
                      onClick={() => toggleActive(c)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        c.is_active
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-500 border border-slate-200"
                      }`}
                    >
                      {c.is_active ? <CheckCircle2 className="w-3 h-3" /> : <PauseCircle className="w-3 h-3" />}
                      <span>{c.is_active ? "Active" : "Paused"}</span>
                    </button>
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => deleteCoupon(c.id)}
                      className="p-1 text-semantic-danger hover:bg-semantic-danger-soft rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
