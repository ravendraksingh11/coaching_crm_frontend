import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  FileText,
  RefreshCw,
  WalletCards,
} from "lucide-react";
import DataTable from "../../components/DataTable";
import { getMyFees, submitMyFeePayment } from "../../api/institute.api";

const currency = (amount) => `₹${Number(amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

export default function Fees() {
  const [fees, setFees] = useState([]);
  const [paymentForms, setPaymentForms] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await getMyFees();
      setFees(response.data || []);
      setError("");
    }
    catch (e) { setError(e.response?.data?.message || "Could not load your fees"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    let active = true;
    getMyFees()
      .then((response) => {
        if (!active) return;
        setFees(response.data || []);
        setError("");
      })
      .catch((e) => {
        if (active) setError(e.response?.data?.message || "Could not load your fees");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function refresh() {
    setLoading(true);
    setError("");
    load();
  }

  function updateForm(feeId, field, value) {
    setPaymentForms((current) => ({ ...current, [feeId]: { ...current[feeId], [field]: value } }));
  }
  async function submit(event, fee) {
    event.preventDefault();
    const form = paymentForms[fee.id] || {};
    setBusyId(fee.id); setError(""); setNotice("");
    try {
      const response = await submitMyFeePayment(fee.id, { amount: form.amount || fee.balance, paymentMethod: form.paymentMethod || "UPI", transactionId: form.transactionId });
      setNotice(response.message || "Payment submitted for review.");
      setPaymentForms((current) => ({ ...current, [fee.id]: {} }));
      await load();
    } catch (e) { setError(e.response?.data?.message || "Could not submit payment"); }
    finally { setBusyId(""); }
  }

  const columns = [
    {
      key: "title",
      header: "Fee",
      value: (fee) => fee.title,
      render: (fee) => (
        <>
          <strong>{fee.title}</strong>
          {fee.billing_period_start && (
            <small>
              {new Date(`${fee.billing_period_start}T00:00:00`).toLocaleDateString()} –{" "}
              {new Date(`${fee.billing_period_end}T00:00:00`).toLocaleDateString()}
            </small>
          )}
        </>
      ),
    },
    {
      key: "due_date",
      header: "Due date",
      value: (fee) =>
        fee.due_date
          ? new Date(`${fee.due_date}T00:00:00`).toLocaleDateString()
          : "—",
    },
    { key: "amount", header: "Amount", value: (fee) => currency(fee.amount) },
    {
      key: "paid",
      header: "Paid",
      value: (fee) => currency(fee.paid_amount),
    },
    {
      key: "balance",
      header: "Balance",
      value: (fee) => currency(fee.balance),
    },
    {
      key: "status",
      header: "Status",
      value: (fee) => fee.status,
      render: (fee) => (
        <span className="student-fee-status-wrap">
          <span className={`student-fee-status ${fee.status === "PAID" ? "paid" : "pending"}`}>
            <span />
            {fee.status}
          </span>
          {fee.submissions
            ?.filter((submission) => submission.status === "PENDING")
            .map((submission) => (
              <small key={submission.created_at}>
                Payment {currency(submission.amount)} pending review
              </small>
            ))}
        </span>
      ),
    },
    {
      key: "submit",
      header: "Submit fee",
      searchable: false,
      sortable: false,
      value: () => "",
      render: (fee) =>
        Number(fee.balance) > 0 ? (
          <form
            onSubmit={(event) => submit(event, fee)}
            className="student-fee-form student-fee-payment-form"
          >
            <input
              type="number"
              min="0.01"
              max={fee.balance}
              step="0.01"
              placeholder={String(fee.balance)}
              value={paymentForms[fee.id]?.amount || ""}
              onChange={(event) =>
                updateForm(fee.id, "amount", event.target.value)
              }
              aria-label="Payment amount"
              required
            />
            <select
              value={paymentForms[fee.id]?.paymentMethod || "UPI"}
              onChange={(event) =>
                updateForm(fee.id, "paymentMethod", event.target.value)
              }
              aria-label="Payment method"
            >
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="CASH">Cash</option>
              <option value="OTHER">Other</option>
            </select>
            <input
              value={paymentForms[fee.id]?.transactionId || ""}
              onChange={(event) =>
                updateForm(fee.id, "transactionId", event.target.value)
              }
              placeholder="Reference (optional)"
              aria-label="Payment reference"
            />
            <button disabled={busyId === fee.id}>
              {busyId === fee.id ? "Submitting…" : "Submit fee"}
            </button>
          </form>
        ) : (
          "—"
        ),
    },
  ];

  const outstandingFees = fees.filter((fee) => Number(fee.balance) > 0);
  const outstandingTotal = outstandingFees.reduce(
    (total, fee) => total + Number(fee.balance || 0),
    0,
  );
  const paidCount = fees.filter((fee) => fee.status === "PAID").length;

  if (loading && !fees.length) {
    return <div className="student-portal-loading" role="status">Loading your fee details…</div>;
  }

  return (
    <div className="page student-portal-page student-fees-page">
      <header className="student-portal-hero">
        <div>
          <span className="student-portal-eyebrow">PAYMENT OVERVIEW</span>
          <h1>My fees</h1>
          <p>Review your fee records and submit payments for outstanding balances.</p>
        </div>
        <button
          className="student-portal-refresh"
          type="button"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw size={16} className={loading ? "student-refresh-spinning" : ""} />
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </header>

      <section className="student-portal-stats student-fee-stats" aria-label="Fee summary">
        <article className="student-portal-stat">
          <span className="student-portal-stat-icon blue"><FileText size={19} /></span>
          <span><small>Fee records</small><strong>{fees.length.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="student-portal-stat-arrow" />
        </article>
        <article className="student-portal-stat">
          <span className="student-portal-stat-icon amber"><WalletCards size={19} /></span>
          <span><small>Outstanding</small><strong>{currency(outstandingTotal)}</strong></span>
          <ArrowUpRight size={16} className="student-portal-stat-arrow" />
        </article>
        <article className="student-portal-stat">
          <span className="student-portal-stat-icon green"><CheckCircle2 size={19} /></span>
          <span><small>Paid in full</small><strong>{paidCount.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="student-portal-stat-arrow" />
        </article>
        <article className="student-portal-stat">
          <span className="student-portal-stat-icon violet"><CreditCard size={19} /></span>
          <span><small>Needs payment</small><strong>{outstandingFees.length.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="student-portal-stat-arrow" />
        </article>
      </section>

      {error && <div className="student-portal-alert" role="alert">{error}</div>}
      {notice && <div className="student-fee-notice" role="status">{notice}</div>}

      {!fees.length ? (
        <div className="student-portal-empty">
          <span className="student-portal-empty-icon"><WalletCards size={23} /></span>
          <h2>No fee records yet</h2>
          <p>Your institute’s fee records will appear here when they’re assigned.</p>
        </div>
      ) : (
        <section className="student-portal-panel">
          <div className="student-portal-panel-heading">
            <div>
              <h2>Fee history</h2>
              <p>Review balances and submit payment details for confirmation.</p>
            </div>
            <span>{fees.length.toLocaleString("en-IN")} records</span>
          </div>
          <DataTable
            columns={columns}
            rows={fees}
            rowKey={(fee) => fee.id}
            searchPlaceholder="Search fees..."
            className="student-portal-table-wrap"
            cardClassName="student-portal-table-card"
            tableClassName="student-fees-table"
          />
        </section>
      )}
      <p className="student-fees-footnote">
        Submitted payments remain pending until your institute confirms receipt.
      </p>
    </div>
  );
}
