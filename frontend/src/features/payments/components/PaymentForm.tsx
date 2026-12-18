import { useState, type FormEvent } from "react";

import Button from "../../../shared/components/ui/Button";
import Input from "../../../shared/components/ui/Input";
import Select from "../../../shared/components/ui/Select";
import {
  paymentOptions,
  type Order,
  type PaymentMethod,
} from "../../orders/types";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { paymentStatusOptions } from "../types";

export interface PaymentInput {
  orderId: string;
  amount: number;
  method: PaymentMethod;
  paid: boolean;
}

interface RecordPaymentFormProps {
  payableOrders: Order[];
  initialOrderId?: string;
  onSubmit: (input: PaymentInput) => Promise<void> | void;
}

export function orderKey(o: Order): string {
  return o.uuid ?? o.id;
}

export default function RecordPaymentForm({
  payableOrders,
  initialOrderId,
  onSubmit,
}: RecordPaymentFormProps) {
  const matchInitial = payableOrders.find(
    (o) => o.uuid === initialOrderId || o.id === initialOrderId
  );
  const firstOrder = matchInitial ?? payableOrders[0];
  const firstKey = firstOrder ? orderKey(firstOrder) : "";

  const totalOf = (key: string) => {
    const found = payableOrders.find((o) => o.uuid === key || o.id === key);
    return (found?.total ?? 0).toFixed(2);
  };

  const [orderId, setOrderId] = useState(firstKey);
  const [amount, setAmount] = useState(totalOf(firstKey));
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [status, setStatus] = useState("paid");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (payableOrders.length === 0) {
    return <p className="text-[13px] text-muted">All active orders are already paid.</p>;
  }

  function changeOrder(id: string) {
    setOrderId(id);
    setAmount(totalOf(id));
    setError("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = Number(amount);

    if (!orderId) {
      setError("Select an order first");
      return;
    }
    if (!amount.trim() || Number.isNaN(value) || value <= 0) {
      setError("Enter an amount greater than 0");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      await onSubmit({ orderId, amount: value, method, paid: status === "paid" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record payment");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Select
        id="pay-order"
        label="Order"
        value={orderId}
        options={payableOrders.map((o) => ({
          value: orderKey(o),
          label: `#${o.id} · ${o.customerName || "Guest"} (${formatCurrency(o.total)})`,
        }))}
        onChange={(e) => changeOrder(e.target.value)}
      />
      <Input
        id="pay-amount"
        label="Amount (ETB)"
        type="number"
        step="0.01"
        min="0"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        error={error}
      />
      <Select
        id="pay-method"
        label="Method"
        value={method}
        options={paymentOptions}
        onChange={(e) => setMethod(e.target.value as PaymentMethod)}
      />
      <Select
        id="pay-status"
        label="Status"
        value={status}
        options={paymentStatusOptions}
        onChange={(e) => setStatus(e.target.value)}
      />
      <Button type="submit" fullWidth disabled={submitting}>
        {submitting ? "Saving..." : "Save & Generate Receipt"}
      </Button>
    </form>
  );
}
