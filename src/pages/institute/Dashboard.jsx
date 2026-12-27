import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  GraduationCap,
  Layers,
  Plus,
  RefreshCw,
  UserCheck,
  UserRound,
  Users,
  WalletCards,
} from "lucide-react";

import { getDashboard, receiveFee } from "../../api/institute.api";
import DataTable from "../../components/DataTable";

const currency = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  async function loadDashboard() {
    setRefreshing(true);
    try {
      const result = await getDashboard();
      setData(result.data);
      setError("");
    } catch (requestError) {
      console.error(requestError);
      setError(
        requestError.response?.data?.message ||
          "We couldn’t load your dashboard. Please try again.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function markFeeReceived(fee) {
    const balance = Number(fee.balance || 0);
    const amount = window.prompt(
      `Amount received (balance ${currency(balance)}):`,
      balance.toFixed(2),
    );
    if (amount === null) return;

    try {
      await receiveFee(fee.fee_id, {
        amount: Number(amount),
        paymentMethod: "CASH",
      });
      await loadDashboard();
    } catch (requestError) {
      window.alert(
        requestError.response?.data?.message ||
          "Could not record the fee payment",
      );
    }
  }

  useEffect(() => {
    let active = true;

    getDashboard()
      .then((result) => {
        if (!active) return;
        setData(result.data);
        setError("");
      })
      .catch((requestError) => {
        if (!active) return;
        console.error(requestError);
        setError(
          requestError.response?.data?.message ||
            "We couldn’t load your dashboard. Please try again.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="institute-dashboard dashboard-loading" role="status">
        <span className="dashboard-loading-mark">
          <GraduationCap size={24} />
        </span>
        <strong>Getting your institute ready</strong>
        <span>Loading your latest overview…</span>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="institute-dashboard dashboard-error" role="alert">
        <strong>Dashboard unavailable</strong>
        <p>{error}</p>
        <button type="button" onClick={loadDashboard}>
          <RefreshCw size={16} />
          Try again
        </button>
      </div>
    );
  }

  const stats = data.stats || {};
  const feeSummary = data.fees?.summary || {};
  const oneTimeSummary = feeSummary.ONE_TIME || {};
  const monthlySummary = feeSummary.MONTHLY || {};
  const pendingFeeTotal =
    Number(oneTimeSummary.pendingAmount || 0) +
    Number(monthlySummary.pendingAmount || 0);
  const receivedFeeTotal =
    Number(oneTimeSummary.receivedAmount || 0) +
    Number(monthlySummary.receivedAmount || 0);
  const feeTotal = pendingFeeTotal + receivedFeeTotal;
  const pendingFeePercent = feeTotal
    ? (pendingFeeTotal / feeTotal) * 100
    : 0;

  const metrics = [
    {
      label: "Students",
      value: Number(stats.students || 0).toLocaleString("en-IN"),
      note: "Learners enrolled",
      icon: Users,
      color: "blue",
    },
    {
      label: "Teachers",
      value: Number(stats.teachers || 0).toLocaleString("en-IN"),
      note: "Teaching team",
      icon: UserCheck,
      color: "violet",
    },
    {
      label: "Parents",
      value: Number(stats.parents || 0).toLocaleString("en-IN"),
      note: "Connected families",
      icon: UserRound,
      color: "amber",
    },
    {
      label: "Courses",
      value: Number(stats.courses || 0).toLocaleString("en-IN"),
      note: "Learning programs",
      icon: BookOpen,
      color: "green",
    },
    {
      label: "Batches",
      value: Number(stats.batches || 0).toLocaleString("en-IN"),
      note: "Active class groups",
      icon: Layers,
      color: "cyan",
    },
    {
      label: "Tests",
      value: Number(stats.tests || 0).toLocaleString("en-IN"),
      note: "Assessments created",
      icon: ClipboardCheck,
      color: "rose",
    },
  ];

  const pendingFeeColumns = [
    {
      key: "student",
      header: "Student",
      value: (fee) => fee.student_name,
      render: (fee) => (
        <span className="dashboard-fee-student">
          <strong>{fee.student_name}</strong>
          <small>{fee.batch_name || fee.admission_number || "Student"}</small>
        </span>
      ),
    },
    {
      key: "due",
      header: "Due date",
      value: (fee) => (fee.due_date ? String(fee.due_date).slice(0, 10) : "—"),
    },
    {
      key: "balance",
      header: "Balance",
      value: (fee) => currency(fee.balance),
    },
    {
      key: "action",
      header: "",
      searchable: false,
      sortable: false,
      value: () => "",
      render: (fee) => (
        <button
          className="dashboard-receive-button"
          type="button"
          onClick={() => markFeeReceived(fee)}
          aria-label={`Receive payment from ${fee.student_name}`}
        >
          Receive
        </button>
      ),
    },
  ];

  const feeGroups = [
    {
      key: "ONE_TIME",
      title: "One-time fees",
      records: data.fees?.oneTimePending || [],
      summary: oneTimeSummary,
    },
    {
      key: "MONTHLY",
      title: "Monthly fees",
      records: data.fees?.monthlyPending || [],
      summary: monthlySummary,
    },
  ];

  const shortcuts = [
    {
      title: "Add a student",
      description: "Welcome a new learner to your institute.",
      to: "/institute/students/create",
      icon: Plus,
      color: "blue",
    },
    {
      title: "Take attendance",
      description: "Keep today’s class records up to date.",
      to: "/institute/attendance",
      icon: GraduationCap,
      color: "violet",
    },
    {
      title: "Manage fees",
      description: "Review collections and outstanding dues.",
      to: "/institute/fees",
      icon: WalletCards,
      color: "green",
    },
  ];

  return (
    <div className="page institute-dashboard">
      <header className="institute-dashboard-header">
        <div>
          <span className="dashboard-eyebrow">INSTITUTE OVERVIEW</span>
          <h1>Your institute, at a glance.</h1>
          <p>Here’s what’s happening across your learning community.</p>
        </div>
        <div className="dashboard-header-actions">
          <button
            className="dashboard-refresh"
            type="button"
            onClick={loadDashboard}
            disabled={refreshing}
          >
            <RefreshCw
              size={17}
              className={refreshing ? "dashboard-spinning" : ""}
            />
            {refreshing ? "Updating" : "Refresh"}
          </button>
          <Link
            className="dashboard-primary-action"
            to="/institute/students/create"
          >
            <Plus size={17} />
            Add student
          </Link>
        </div>
      </header>

      {error && (
        <div className="dashboard-inline-error" role="alert">
          {error}
          <button type="button" onClick={loadDashboard}>
            Retry
          </button>
        </div>
      )}

      <section className="dashboard-metrics" aria-label="Institute statistics">
        {metrics.map(({ label, value, note, icon: Icon, color }) => (
          <article className="dashboard-metric-card" key={label}>
            <span className={`dashboard-metric-icon ${color}`}>
              <Icon size={20} strokeWidth={2} />
            </span>
            <div className="dashboard-metric-copy">
              <span>{label}</span>
              <strong>{value}</strong>
              <small>{note}</small>
            </div>
            <span className="dashboard-metric-arrow" aria-hidden="true">
              <ArrowUpRight size={17} />
            </span>
          </article>
        ))}
      </section>

      <section
        className="dashboard-collection"
        aria-labelledby="collection-title"
      >
        <div className="dashboard-section-heading">
          <div>
            <span className="dashboard-eyebrow">FINANCE</span>
            <h2 id="collection-title">Fee collection</h2>
            <p>A clear snapshot of received fees and outstanding dues.</p>
          </div>
          <Link className="dashboard-text-link" to="/institute/fees">
            View fee management <ArrowUpRight size={16} />
          </Link>
        </div>

        <div className="dashboard-collection-content">
          <div className="dashboard-collection-overview">
            <div
              className={`dashboard-donut ${feeTotal ? "" : "is-empty"}`}
              role="img"
              aria-label={`${pendingFeePercent.toFixed(1)}% pending, ${(100 - pendingFeePercent).toFixed(1)}% received`}
              style={{ "--pending-angle": `${pendingFeePercent}%` }}
            >
              <div className="dashboard-donut-center">
                <span>Total tracked</span>
                <strong>{currency(feeTotal)}</strong>
              </div>
            </div>
            <div className="dashboard-collection-legend">
              <div>
                <span className="dashboard-legend-dot pending" />
                <span>Pending</span>
                <strong>{currency(pendingFeeTotal)}</strong>
              </div>
              <div>
                <span className="dashboard-legend-dot received" />
                <span>Received</span>
                <strong>{currency(receivedFeeTotal)}</strong>
              </div>
            </div>
            <div
              className="dashboard-collection-progress"
              aria-hidden="true"
            >
              <span
                className="pending"
                style={{ width: `${pendingFeePercent}%` }}
              />
              <span
                className="received"
                style={{ width: `${100 - pendingFeePercent}%` }}
              />
            </div>
            <span className="dashboard-progress-caption">
              {feeTotal
                ? `${(100 - pendingFeePercent).toFixed(0)}% collected`
                : "No fee activity yet"}
            </span>
          </div>

          <div className="dashboard-fee-breakdown">
            {feeGroups.map(({ key, title, summary }) => (
              <article className="dashboard-fee-type" key={key}>
                <span
                  className={`dashboard-fee-type-icon ${key === "MONTHLY" ? "monthly" : ""}`}
                >
                  <CreditCard size={18} />
                </span>
                <div>
                  <span>{title}</span>
                  <strong>{currency(summary.pendingAmount)}</strong>
                </div>
                <small>{Number(summary.pendingCount || 0)} outstanding</small>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        className="dashboard-pending-section"
        aria-labelledby="pending-title"
      >
        <div className="dashboard-section-heading dashboard-pending-heading">
          <div>
            <span className="dashboard-eyebrow">FOLLOW UP</span>
            <h2 id="pending-title">Pending fee items</h2>
            <p>Review outstanding balances and record a payment.</p>
          </div>
        </div>
        <div className="dashboard-pending-grid">
          {feeGroups.map(({ key, title, records, summary }) => (
            <article className="dashboard-pending-card" key={key}>
              <header>
                <div>
                  <h3>{title}</h3>
                  <p>
                    {Number(summary.pendingCount || 0)} items ·{" "}
                    {currency(summary.pendingAmount)} due
                  </p>
                </div>
                <span className="dashboard-pending-count">
                  {Number(summary.pendingCount || 0)}
                </span>
              </header>
              {records.length ? (
                <DataTable
                  columns={pendingFeeColumns}
                  rows={records}
                  rowKey={(fee) => fee.fee_id}
                  showSearch={false}
                  showPagination={false}
                  emptyMessage="No pending fee items."
                  tableClassName="dashboard-pending-table"
                />
              ) : (
                <div className="dashboard-no-dues">
                  <span>All caught up</span>
                  <p>No pending fee items.</p>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <section
        className="dashboard-shortcuts-section"
        aria-labelledby="shortcuts-title"
      >
        <div className="dashboard-section-heading">
          <div>
            <span className="dashboard-eyebrow">MAKE IT HAPPEN</span>
            <h2 id="shortcuts-title">Quick actions</h2>
          </div>
        </div>
        <div className="dashboard-shortcuts">
          {shortcuts.map(({ title, description, to, icon: Icon, color }) => (
            <Link className="dashboard-shortcut" key={title} to={to}>
              <span className={`dashboard-shortcut-icon ${color}`}>
                <Icon size={19} />
              </span>
              <span className="dashboard-shortcut-copy">
                <strong>{title}</strong>
                <small>{description}</small>
              </span>
              <ArrowUpRight
                className="dashboard-shortcut-arrow"
                size={18}
              />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
