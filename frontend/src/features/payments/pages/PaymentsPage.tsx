import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  PlusCircle,
  Printer,
  Smartphone,
  X,
} from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import DataTable, { type Column } from "../../../shared/components/ui/DataTable";
import FilterTabs from "../../../shared/components/ui/FilterTabs";
import Modal from "../../../shared/components/ui/Modal";
import StatCard from "../../../shared/components/ui/StatCard";
import RecordPaymentForm, { type PaymentInput } from "../components/PaymentForm";
import CashSessionPanel from "../components/CashSessionPanel";
import type { Payment } from "../types";
import { PAYMENT_LABEL, type PaymentMethod } from "../../orders/types";
import { listPayments, recordPayment, refundPayment } from "../api/paymentsApi";
import { listOrders } from "../../orders/api/ordersApi";
import type { Order } from "../../orders/types";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";

type PaymentStatusFilter = "all" | "paid" | "pending" | "failed" | "refunded";

function matchesOrder(p: Payment, o: Order): boolean {
  if (o.uuid && p.orderId === o.uuid) return true;
  if (p.orderId === o.id) return true;
  if (p.orderNumber != null && o.id === `ORD-${p.orderNumber}`) return true;
  return false;
}

export default function PaymentsPage({
  role,
  embedded = false,
}: {
  role: "staff" | "admin";
  embedded?: boolean;
}) {
  const { t } = useTranslation();
  const [list, setList] = useState<Payment[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [prefillId, setPrefillId] = useState<string | undefined>();
  const [formKey, setFormKey] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [refundTarget, setRefundTarget] = useState<Payment | null>(null);
  const [refundReason, setRefundReason] = useState("Customer request");
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundError, setRefundError] = useState("");
  const [statusFilter, setStatusFilter] = useState<PaymentStatusFilter>("all");
  const [methodFilter, setMethodFilter] = useState<"all" | PaymentMethod>("all");
  const [search, setSearch] = useState("");

  const loadAll = useCallback(async () => {
    try {
      setErrorMessage("");
      const [paymentsRes, ordersRes] = await Promise.all([
        listPayments(),
        listOrders(),
      ]);
      setList(paymentsRes);
      setOrders(ordersRes);
    } catch (err) {
      console.error(err);
      setErrorMessage(err instanceof Error ? err.message : "Failed to load payments");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Orders that still need a paid payment
  const payable = orders.filter(
    (o) =>
      o.status !== "cancelled" &&
      !o.payment.paid &&
      !list.some((p) => p.paid && matchesOrder(p, o))
  );

  const totalFor = (method: PaymentMethod) =>
    list
      .filter((p) => p.paid && p.method === method)
      .reduce((sum, p) => sum + p.amount, 0);

  const displayOrderCode = (p: Payment) => {
    if (p.orderNumber != null) return `#ORD-${p.orderNumber}`;
    const matched = orders.find((o) => matchesOrder(p, o));
    if (matched) return `#${matched.id}`;
    return `#${p.orderId.slice(0, 8)}`;
  };

  const statusOf = (p: Payment) =>
    String(p.status ?? (p.paid ? "PAID" : "PENDING")).toUpperCase();

  const matchesStatus = (p: Payment) => {
    const status = statusOf(p);
    switch (statusFilter) {
      case "paid":
        return p.paid || status === "PAID";
      case "pending":
        return !p.paid && (status === "PENDING" || status === "UNPAID");
      case "failed":
        return status === "FAILED" || status === "EXPIRED";
      case "refunded":
        return status === "REFUNDED";
      default:
        return true;
    }
  };

  const q = search.trim().replace(/^#/, "").toLowerCase();
  const filtered = list.filter((p) => {
    const matchesMethod = methodFilter === "all" || p.method === methodFilter;
    const haystack = [
      p.receipt ?? "",
      displayOrderCode(p),
      p.orderId,
      p.orderNumber != null ? String(p.orderNumber) : "",
      formatCurrency(p.amount),
      PAYMENT_LABEL[p.method] ?? p.method,
    ]
      .join(" ")
      .toLowerCase();
    return matchesStatus(p) && matchesMethod && (q === "" || haystack.includes(q));
  });

  const statusCounts = {
    all: list.length,
    paid: list.filter((p) => p.paid || statusOf(p) === "PAID").length,
    pending: list.filter(
      (p) => !p.paid && ["PENDING", "UNPAID"].includes(statusOf(p))
    ).length,
    failed: list.filter((p) => ["FAILED", "EXPIRED"].includes(statusOf(p))).length,
    refunded: list.filter((p) => statusOf(p) === "REFUNDED").length,
  };

  const hasActiveFilters =
    statusFilter !== "all" || methodFilter !== "all" || search.trim() !== "";

  function clearFilters() {
    setStatusFilter("all");
    setMethodFilter("all");
    setSearch("");
  }

  async function record(input: PaymentInput) {
    setErrorMessage("");
    const saved = await recordPayment(input);
    await loadAll();
    setPrefillId(undefined);
    setFormKey((k) => k + 1);
    setModalOpen(false);
    setNotice(
      saved.receipt
        ? `Payment recorded (Receipt ${saved.receipt}).`
        : "Payment record saved."
    );
    setTimeout(() => setNotice(""), 4000);
  }

  function startRecord(orderId: string) {
    setPrefillId(orderId);
    setFormKey((k) => k + 1);
    if (role === "admin") setModalOpen(true);
  }

  function startRefund(payment: Payment) {
    setRefundTarget(payment);
    setRefundReason("Customer request");
    setRefundError("");
  }

  function closeRefund() {
    if (refundBusy) return;
    setRefundTarget(null);
    setRefundError("");
  }

  async function confirmRefund() {
    if (!refundTarget) return;
    const label = displayOrderCode(refundTarget);
    const reason = refundReason.trim();
    if (!reason) {
      setRefundError("Please enter a reason for the refund.");
      return;
    }

    try {
      setRefundBusy(true);
      setRefundError("");
      setErrorMessage("");
      await refundPayment(refundTarget.id, reason);
      await loadAll();
      setRefundTarget(null);
      setNotice(`Refund processed for ${label}.`);
      setTimeout(() => setNotice(""), 4000);
    } catch (err) {
      console.error(err);
      setRefundError(
        err instanceof Error ? err.message : "The refund could not be processed."
      );
    } finally {
      setRefundBusy(false);
    }
  }

  const renderStatus = (p: Payment) => {
    const isRefunded = p.status === "REFUNDED";
    return (
      <Badge variant={isRefunded ? "cancelled" : p.paid ? "paid" : "unpaid"}>
        {isRefunded ? "Refunded" : p.paid ? "Paid" : "Unpaid"}
      </Badge>
    );
  };

  const renderActions = (p: Payment) => {
    if (p.paid) {
      return (
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            <Printer className="size-3.5" />
            <span>Print</span>
          </button>
          {role === "admin" && (
            <button
              type="button"
              onClick={() => startRefund(p)}
              className="inline-flex items-center gap-1 font-semibold text-danger hover:underline"
            >
              <span>Refund</span>
            </button>
          )}
        </div>
      );
    }

    if (p.status === "REFUNDED") {
      return <span className="text-xs text-muted">Refunded</span>;
    }

    if (role === "staff") {
      return (
        <button
          type="button"
          onClick={() => startRecord(p.orderId)}
          className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
        >
          <PlusCircle className="size-3.5" />
          <span>Record</span>
        </button>
      );
    }

    return null;
  };

  const columns: Column<Payment>[] = [
    {
      header: "Receipt",
      cell: (p) => (
        <span className="font-mono text-xs font-semibold text-foreground">
          {p.receipt ?? "—"}
        </span>
      ),
    },
    {
      header: "Order",
      cell: (p) => (
        <span className="font-mono font-bold text-foreground">
          {displayOrderCode(p)}
        </span>
      ),
    },
    { header: "Amount", cell: (p) => formatCurrency(p.amount) },
    { header: "Method", cell: (p) => PAYMENT_LABEL[p.method] ?? p.method },
    {
      header: "Status",
      cell: (p) => renderStatus(p),
    },
    { header: "Time", cell: (p) => formatTimeAgo(p.date) },
    {
      header: "",
      className: "text-right",
      cell: (p) => renderActions(p),
    },
  ];

  const table = (
    <Card className="rounded-2xl shadow-xs overflow-hidden">
      {loading ? (
        <p className="py-10 text-center text-sm text-muted">{t("loading")}</p>
      ) : filtered.length === 0 ? (
        <p className="py-10 text-center text-xs font-medium text-muted">
          {list.length === 0
            ? "No payment records yet."
            : "No payments match these filters."}
        </p>
      ) : (
        <>
          {/* Stacked mobile cards avoid a cramped horizontal table on phones */}
          <div className="divide-y divide-border md:hidden">
            {filtered.map((p) => (
              <div key={p.id} className="space-y-2 p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-foreground">
                      {displayOrderCode(p)}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-muted">
                      Receipt {p.receipt ?? "—"}
                    </p>
                  </div>
                  {renderStatus(p)}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {formatCurrency(p.amount)} · {PAYMENT_LABEL[p.method] ?? p.method}
                  </span>
                  <span className="text-[11px] text-muted">{formatTimeAgo(p.date)}</span>
                </div>
                <div className="flex justify-end">{renderActions(p)}</div>
              </div>
            ))}
          </div>
          <div className="hidden md:block">
            <DataTable
              columns={columns}
              data={filtered}
              getRowKey={(p) => p.id}
              emptyMessage="No payment records yet."
            />
          </div>
        </>
      )}
    </Card>
  );

  const form = (
    <RecordPaymentForm
      key={formKey}
      payableOrders={payable}
      initialOrderId={prefillId}
      onSubmit={record}
    />
  );

  return (
    <>
      {!embedded && (
        <PageHeader
          title={t("navPayments")}
          description={
            role === "admin"
              ? "Recorded payments, cash sessions & refunds"
              : "Record in-person payments, manage cash session & print receipts"
          }
          action={
            <Button variant="outline" size="sm" onClick={() => void loadAll()}>
              Refresh
            </Button>
          }
        />
      )}

      {notice && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-success">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice("")} aria-label="Dismiss notice">
            <X className="size-4" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-danger">
          <span className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            {errorMessage}
          </span>
          <button type="button" onClick={() => setErrorMessage("")} aria-label="Dismiss error">
            <X className="size-4" />
          </button>
        </div>
      )}

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Cash Collected"
          value={formatCurrency(totalFor("cash"))}
          icon={<Banknote className="size-6" />}
          tone="primary"
        />
        <StatCard
          label="Card Collected"
          value={formatCurrency(totalFor("card"))}
          icon={<CreditCard className="size-6" />}
          tone="info"
        />
        <StatCard
          label="Mobile (Chapa)"
          value={formatCurrency(totalFor("mobile"))}
          icon={<Smartphone className="size-6" />}
          tone="purple"
        />
      </div>

      <div className="mb-4 rounded-2xl border border-border bg-surface p-3.5 shadow-xs">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div className="overflow-x-auto pb-1">
            <FilterTabs<PaymentStatusFilter>
              value={statusFilter}
              onChange={setStatusFilter}
              tabs={[
                { value: "all", label: "All", count: statusCounts.all },
                { value: "paid", label: "Paid", count: statusCounts.paid },
                { value: "pending", label: "Pending", count: statusCounts.pending },
                { value: "failed", label: "Failed", count: statusCounts.failed },
                { value: "refunded", label: "Refunded", count: statusCounts.refunded },
              ]}
            />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select
              value={methodFilter}
              onChange={(e) =>
                setMethodFilter(e.target.value as "all" | PaymentMethod)
              }
              aria-label="Filter by payment method"
              className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
            >
              <option value="all">All methods</option>
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="mobile">Mobile (Chapa)</option>
            </select>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search receipt, order, amount..."
              aria-label="Search payments"
              className="w-full rounded-xl border border-border bg-surface px-3 py-1.5 text-xs text-foreground placeholder:text-muted focus:outline-hidden focus:ring-1 focus:ring-primary sm:w-56"
            />
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-border px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:text-foreground"
              >
                <X className="size-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {role === "staff" ? (
        <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
          {table}
          <div className="space-y-5">
            <Card title="Record In-Person Payment" className="rounded-2xl shadow-xs">
              {form}
            </Card>
            <CashSessionPanel payments={list} canManage />
          </div>
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[1fr_340px]">
          {table}
          <CashSessionPanel payments={list} canManage={false} />
          <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Payment">
            {form}
          </Modal>
        </div>
      )}

      <Modal
        open={refundTarget !== null}
        onClose={closeRefund}
        title="Confirm Refund"
      >
        {refundTarget && (
          <div className="space-y-4">
            <p className="text-sm text-foreground">
              Refund <strong>{formatCurrency(refundTarget.amount)}</strong> for order{" "}
              <strong>{displayOrderCode(refundTarget)}</strong>?
            </p>
            <div>
              <label
                htmlFor="refund-reason"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                Reason for refund
              </label>
              <textarea
                id="refund-reason"
                rows={3}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="e.g. Customer request, wrong item delivered"
                className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-hidden focus:border-primary"
                autoFocus
              />
            </div>
            {refundError && (
              <p className="flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-medium text-danger">
                <AlertCircle className="size-4 shrink-0" />
                {refundError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={closeRefund} disabled={refundBusy}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => void confirmRefund()}
                disabled={refundBusy || !refundReason.trim()}
              >
                {refundBusy ? "Processing..." : "Process Refund"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
