"use client";

import { format } from "date-fns";
import { Pill } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { PAYMENT_METHOD_LABELS } from "@/lib/constants";

export interface ReceiptItem {
  medicineName: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
}

export interface ReceiptData {
  invoiceNumber: string;
  createdAt: string;
  cashierName: string;
  customerName: string | null;
  items: ReceiptItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod: string;
  status: string;
}

interface ReceiptProps {
  data: ReceiptData;
  /** Optional extra footer message. */
  footerNote?: string;
}

/**
 * Printable receipt. Renders a clean thermal-style layout that prints nicely
 * via `window.print()` when wrapped in a print-only container.
 */
export function Receipt({ data, footerNote }: ReceiptProps) {
  return (
    <div className="receipt mx-auto w-full max-w-[320px] rounded-lg border border-dashed border-border bg-white p-4 text-black print:border-0 print:shadow-none">
      {/* Header */}
      {/* NOTE: "MULUADU PHARMACY" + pharmacy contact info below is currently hardcoded.
          To use the configured pharmacy name/address/phone from Settings
          (GET /api/settings/public), fetch it from the parent and pass via
          a new prop on ReceiptProps, e.g. `pharmacyName`, `pharmacyAddress`. */}
      <div className="flex flex-col items-center text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 print:bg-transparent">
          <Pill className="h-5 w-5" />
        </div>
        <p className="mt-2 text-base font-bold tracking-tight">MULUADU PHARMACY</p>
        <p className="text-[11px] text-neutral-500">
          Pharmacy Management System
        </p>
        <p className="text-[10px] text-neutral-500">
          Bole Road · Addis Ababa · +251 11 200 0100
        </p>
      </div>

      <Separator className="my-3 border-dashed print:border-neutral-300" />

      {/* Meta */}
      <div className="space-y-1 text-[11px]">
        <div className="flex justify-between gap-2">
          <span className="text-neutral-500">Invoice</span>
          <span className="font-mono font-semibold">{data.invoiceNumber}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-neutral-500">Date</span>
          <span>{format(new Date(data.createdAt), "MMM d, yyyy hh:mm a")}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-neutral-500">Cashier</span>
          <span>{data.cashierName}</span>
        </div>
        {data.customerName && (
          <div className="flex justify-between gap-2">
            <span className="text-neutral-500">Customer</span>
            <span>{data.customerName}</span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span className="text-neutral-500">Payment</span>
          <span>{PAYMENT_METHOD_LABELS[data.paymentMethod as keyof typeof PAYMENT_METHOD_LABELS] ?? data.paymentMethod}</span>
        </div>
        {data.status && data.status !== "COMPLETED" && (
          <div className="flex justify-between gap-2">
            <span className="text-neutral-500">Status</span>
            <span className="font-semibold uppercase text-amber-700">{data.status}</span>
          </div>
        )}
      </div>

      <Separator className="my-3 border-dashed print:border-neutral-300" />

      {/* Items */}
      <table className="w-full text-[11px]">
        <thead>
          <tr className="text-left text-neutral-500">
            <th className="pb-1 font-medium">Item</th>
            <th className="pb-1 text-center font-medium">Qty</th>
            <th className="pb-1 text-right font-medium">Price</th>
            <th className="pb-1 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((it, i) => (
            <tr key={i} className="align-top">
              <td className="py-0.5 pr-1">{it.medicineName}</td>
              <td className="py-0.5 text-center">{it.quantity}</td>
              <td className="py-0.5 text-right">{money(it.unitPrice)}</td>
              <td className="py-0.5 text-right font-medium">{money(it.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <Separator className="my-3 border-dashed print:border-neutral-300" />

      {/* Totals */}
      <div className="space-y-1 text-[11px]">
        <Row label="Subtotal" value={money(data.subtotal)} />
        {data.discount > 0 && (
          <Row label="Discount" value={`- ${money(data.discount)}`} />
        )}
        {data.tax > 0 && <Row label="Tax" value={money(data.tax)} />}
        <Separator className="my-1 border-dashed print:border-neutral-300" />
        <div className="flex justify-between text-sm font-bold">
          <span>Total</span>
          <span>{money(data.total)}</span>
        </div>
      </div>

      <Separator className="my-3 border-dashed print:border-neutral-300" />

      {/* Footer */}
      <div className="text-center text-[11px] text-neutral-500">
        <p>Thank you for your purchase!</p>
        <p className="mt-0.5">Returns accepted within 7 days with receipt.</p>
        {footerNote && <p className="mt-1 text-neutral-400">{footerNote}</p>}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-neutral-500">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function money(n: number): string {
  return `ETB ${Number(n).toFixed(2)}`;
}

/** Wrap the receipt in a Dialog-friendly container with a print button. */
export function ReceiptWithPrint({ data, footerNote }: ReceiptProps) {
  return (
    <div className="space-y-4">
      <Receipt data={data} footerNote={footerNote} />
      <Button
        onClick={() => window.print()}
        className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
      >
        Print Receipt
      </Button>
    </div>
  );
}
