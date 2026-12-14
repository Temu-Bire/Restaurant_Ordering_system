import { useEffect, useMemo, useState, type FormEvent } from "react";

import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import Input from "../../../shared/components/ui/Input";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";
import {
  closeCashSession,
  getOpenCashSession,
  listCashSessions,
  openCashSession,
} from "../api/paymentsApi";
import type { CashSession, Payment } from "../types";

interface CashSessionPanelProps {
  payments: Payment[];
  /** Waiters open/close the session; admins only review it. */
  canManage: boolean;
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export default function CashSessionPanel({ payments, canManage }: CashSessionPanelProps) {
  const [openSession, setOpenSession] = useState<CashSession | null>(null);
  const [closedSessions, setClosedSessions] = useState<CashSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [openingFloat, setOpeningFloat] = useState("0");
  const [openNotes, setOpenNotes] = useState("");
  const [closingFloat, setClosingFloat] = useState("");
  const [closeNotes, setCloseNotes] = useState("");

  async function load() {
    try {
      const [open, closed] = await Promise.all([
        getOpenCashSession(),
        listCashSessions("CLOSED", 5),
      ]);
      setOpenSession(open);
      setClosedSessions(closed.data);
    } catch (err) {
      console.error(err);
      setError(errorMessage(err, "Could not load cash session."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const cashReceived = useMemo(() => {
    if (!openSession) return 0;
    const since = new Date(openSession.openedAt).getTime();
    return payments
      .filter(
        (p) =>
          p.paid &&
          p.method === "cash" &&
          new Date(p.date).getTime() >= since
      )
      .reduce((sum, p) => sum + p.amount, 0);
  }, [openSession, payments]);

  const expectedCash = openSession ? openSession.openingFloat + cashReceived : 0;
  const counted = Number(closingFloat);
  const variancePreview =
    closingFloat.trim() !== "" && !Number.isNaN(counted)
      ? counted - expectedCash
      : null;

  async function handleOpen(e: FormEvent) {
    e.preventDefault();
    const value = Number(openingFloat);
    if (openingFloat.trim() === "" || Number.isNaN(value) || value < 0) {
      setError("Enter an opening float of 0 or more.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await openCashSession({
        openingFloat: value,
        notes: openNotes.trim() || undefined,
      });
      setOpenNotes("");
      await load();
      setNotice("Cash session opened.");
    } catch (err) {
      console.error(err);
      setError(errorMessage(err, "Could not open the cash session."));
    } finally {
      setBusy(false);
    }
  }

  async function handleClose(e: FormEvent) {
    e.preventDefault();
    if (!openSession) return;
    if (closingFloat.trim() === "" || Number.isNaN(counted) || counted < 0) {
      setError("Enter the counted cash amount (0 or more).");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const closed = await closeCashSession(openSession.id, {
        closingFloat: counted,
        notes: closeNotes.trim() || undefined,
      });
      setClosingFloat("");
      setCloseNotes("");
      await load();
      setNotice(
        `Session closed. Expected ${formatCurrency(closed.expectedCash ?? 0)}, counted ${formatCurrency(closed.actualCash ?? counted)}, variance ${formatCurrency(closed.variance ?? 0)}.`
      );
    } catch (err) {
      console.error(err);
      setError(errorMessage(err, "Could not close the cash session."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Cash Session"
      action={
        openSession ? <Badge variant="paid">Open</Badge> : <Badge variant="unpaid">Closed</Badge>
      }
    >
      {loading ? (
        <p className="text-[13px] text-muted">Loading cash session…</p>
      ) : (
        <div className="space-y-5">
          {error && <p className="text-[13px] font-semibold text-danger">{error}</p>}
          {notice && <p className="text-[13px] font-semibold text-emerald-600">{notice}</p>}

          {openSession ? (
            <>
              <dl className="space-y-1.5 text-[13px]">
                <div className="flex justify-between">
                  <dt className="text-muted">Opened</dt>
                  <dd className="font-semibold text-foreground">
                    {formatTimeAgo(openSession.openedAt)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Opening float</dt>
                  <dd className="font-semibold text-foreground">
                    {formatCurrency(openSession.openingFloat)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Cash received since open</dt>
                  <dd className="font-semibold text-foreground">
                    {formatCurrency(cashReceived)}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-border/60 pt-1.5">
                  <dt className="text-muted">Expected cash</dt>
                  <dd className="font-bold text-foreground">
                    {formatCurrency(expectedCash)}
                  </dd>
                </div>
              </dl>

              {canManage ? (
                <form onSubmit={handleClose} className="space-y-4" noValidate>
                  <Input
                    id="cash-close-float"
                    label="Counted cash (ETB)"
                    type="number"
                    step="0.01"
                    min="0"
                    value={closingFloat}
                    onChange={(e) => setClosingFloat(e.target.value)}
                  />
                  <Input
                    id="cash-close-notes"
                    label="Notes (optional)"
                    value={closeNotes}
                    onChange={(e) => setCloseNotes(e.target.value)}
                  />
                  {variancePreview !== null && (
                    <p
                      className={`text-[13px] font-semibold ${
                        variancePreview === 0
                          ? "text-muted"
                          : "text-danger"
                      }`}
                    >
                      Variance: {formatCurrency(variancePreview)}
                    </p>
                  )}
                  <Button type="submit" fullWidth disabled={busy}>
                    {busy ? "Closing…" : "Close Session"}
                  </Button>
                </form>
              ) : (
                <p className="text-[13px] text-muted">
                  A waiter manages this session at the counter.
                </p>
              )}
            </>
          ) : canManage ? (
            <form onSubmit={handleOpen} className="space-y-4" noValidate>
              <p className="text-[13px] text-muted">
                No cash session is open. Open one before recording cash payments.
              </p>
              <Input
                id="cash-open-float"
                label="Opening float (ETB)"
                type="number"
                step="0.01"
                min="0"
                value={openingFloat}
                onChange={(e) => setOpeningFloat(e.target.value)}
              />
              <Input
                id="cash-open-notes"
                label="Notes (optional)"
                value={openNotes}
                onChange={(e) => setOpenNotes(e.target.value)}
              />
              <Button type="submit" fullWidth disabled={busy}>
                {busy ? "Opening…" : "Open Session"}
              </Button>
            </form>
          ) : (
            <p className="text-[13px] text-muted">No cash session is currently open.</p>
          )}

          {closedSessions.length > 0 && (
            <div>
              <h3 className="mb-2 text-[13px] font-bold text-foreground">
                Recent closed sessions
              </h3>
              <ul className="space-y-2 text-xs">
                {closedSessions.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between border-b border-border/40 py-1"
                  >
                    <div>
                      <span className="block font-semibold text-foreground">
                        {formatTimeAgo(s.openedAt)}
                        {s.closedAt ? ` → ${formatTimeAgo(s.closedAt)}` : ""}
                      </span>
                      <span className="text-muted">
                        Expected {formatCurrency(s.expectedCash ?? 0)} · Counted{" "}
                        {formatCurrency(s.actualCash ?? 0)}
                      </span>
                    </div>
                    <span
                      className={`font-mono font-bold ${
                        (s.variance ?? 0) === 0
                          ? "text-muted"
                          : "text-danger"
                      }`}
                    >
                      {formatCurrency(s.variance ?? 0)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
