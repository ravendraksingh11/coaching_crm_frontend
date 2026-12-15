import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  CalendarDays,
  CreditCard,
  Download,
  FileText,
  Layers,
  RefreshCw,
  Receipt,
  Users,
  Wallet,
} from "lucide-react";
import DataTable from "../../components/DataTable";
import {
  approveFeeSubmission,
  applyStudentFeeAdjustment,
  assignFeeStructure,
  getBatches,
  getFeeDashboard,
  getFeeReport,
  getFeeReminders,
  getFeeStructures,
  getFeeTransactions,
  getPaymentDetails,
  getPaymentHistory,
  getPendingFeeSubmissions,
  getCourses,
  getStudents,
  createFeeStructure,
  receiveFee,
  refundPayment,
  setFeeStructureStatus,
} from "../../api/institute.api";

const paymentModes = [
  ["CASH", "Cash"],
  ["UPI", "UPI"],
  ["BANK_TRANSFER", "Bank Transfer"],
  ["ONLINE_PAYMENT", "Online Payment"],
  ["OTHER", "Other"],
];

const feeReportTypes = [
  ["daily_collection", "Daily collection"],
  ["monthly_collection", "Monthly collection"],
  ["outstanding_fees", "Outstanding fees"],
  ["overdue_fees", "Overdue fees"],
  ["batch_collection", "Batch-wise collection"],
  ["student_ledger", "Student payment ledger"],
  ["payment_mode", "Payment-mode report"],
  ["adjustments_refunds", "Discounts and refunds"],
];

function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function localIsoDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateOnly(value) {
  if (!value) return "—";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(value))
    ? new Date(`${value}T00:00:00`)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function downloadCsv(filename, rows) {
  if (!rows.length) return;
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function makeRequestKey() {
  return globalThis.crypto?.randomUUID?.() || `fee-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function Fees() {
  const now = new Date();
  const [section, setSection] = useState("fees");
  const [status, setStatus] = useState("ALL");
  const [frequency, setFrequency] = useState("ALL");
  const [startDate, setStartDate] = useState(localIsoDate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [endDate, setEndDate] = useState(localIsoDate(now));
  const [batchId, setBatchId] = useState("");
  const [fees, setFees] = useState([]);
  const [summary, setSummary] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [payments, setPayments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [batches, setBatches] = useState([]);
  const [students, setStudents] = useState([]);
  const [structures, setStructures] = useState([]);
  const [structureForm, setStructureForm] = useState({
    title: "",
    courseId: "",
    batchId: "",
    feeType: "TUITION",
    feeFrequency: "ONE_TIME",
    amount: "",
    customIntervalMonths: "",
    installmentCount: "1",
    dueDay: "1",
  });
  const [selectedStructure, setSelectedStructure] = useState(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [assignmentForm, setAssignmentForm] = useState({
    startDate: localIsoDate(),
    discountAmount: "0",
    scholarshipAmount: "0",
  });
  const [adjustmentTarget, setAdjustmentTarget] = useState(null);
  const [adjustmentForm, setAdjustmentForm] = useState({
    adjustmentType: "DISCOUNT",
    amount: "",
    reason: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [collectingFee, setCollectingFee] = useState(null);
  const [collection, setCollection] = useState(null);
  const [savingPayment, setSavingPayment] = useState(false);
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundForm, setRefundForm] = useState({ amount: "", reason: "" });
  const [paymentDetails, setPaymentDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [reportType, setReportType] = useState("daily_collection");
  const [reportRows, setReportRows] = useState([]);
  const [reminderDaysAhead, setReminderDaysAhead] = useState(7);
  const [reminders, setReminders] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const filters = {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      };
      const [dashboard, transactions, history, requests] = await Promise.all([
        getFeeDashboard(filters),
        getFeeTransactions({
          ...filters,
          status: status === "ALL" ? undefined : status,
          frequency: frequency === "ALL" ? undefined : frequency,
          batchId: batchId || undefined,
        }),
        getPaymentHistory({
          ...filters,
          search: search || undefined,
          paymentMethod: paymentMethod || undefined,
        }),
        getPendingFeeSubmissions(),
      ]);
      setSummary(dashboard.data);
      setFees(transactions.data || []);
      setPayments(history.data || []);
      setSubmissions(requests.data || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load fee records.");
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, status, frequency, batchId, search, paymentMethod]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let active = true;
    Promise.all([getCourses(), getBatches(), getStudents(), getFeeStructures()])
      .then(([courseResponse, batchResponse, studentResponse, structureResponse]) => {
        if (!active) return;
        setCourses(courseResponse.data || []);
        setBatches(batchResponse.data || []);
        setStudents(studentResponse.data || []);
        setStructures(structureResponse.data || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Could not load course and batch filters.");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (section !== "reports") return undefined;
    let active = true;
    getFeeReport({
      type: reportType,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    })
      .then((response) => { if (active) setReportRows(response.data || []); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Could not load fee report.");
      });
    return () => { active = false; };
  }, [section, reportType, startDate, endDate]);

  useEffect(() => {
    if (section !== "reminders") return undefined;
    let active = true;
    getFeeReminders({ daysAhead: reminderDaysAhead })
      .then((response) => { if (active) setReminders(response.data || []); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Could not load fee reminders.");
      });
    return () => { active = false; };
  }, [section, reminderDaysAhead]);

  async function confirmSubmission(submission) {
    try {
      await approveFeeSubmission(submission.id);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not confirm submitted payment.");
    }
  }

  async function reloadStructures() {
    const response = await getFeeStructures();
    setStructures(response.data || []);
  }

  async function submitStructure(event) {
    event.preventDefault();
    setError("");
    try {
      await createFeeStructure({
        ...structureForm,
        amount: Number(structureForm.amount),
        installmentCount: Number(structureForm.installmentCount),
        customIntervalMonths: structureForm.feeFrequency === "CUSTOM"
          ? Number(structureForm.customIntervalMonths)
          : null,
        dueDay: Number(structureForm.dueDay),
      });
      setStructureForm((current) => ({ ...current, title: "", amount: "" }));
      await reloadStructures();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not save fee structure.");
    }
  }

  async function toggleStructure(structure) {
    setError("");
    try {
      await setFeeStructureStatus(structure.id, !structure.active);
      await reloadStructures();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not update fee structure.");
    }
  }

  async function submitAssignment(event) {
    event.preventDefault();
    if (!selectedStructure || !selectedStudentIds.length) return;
    setSavingPayment(true);
    setError("");
    try {
      await assignFeeStructure(selectedStructure.id, {
        studentIds: selectedStudentIds,
        ...assignmentForm,
      });
      setSelectedStructure(null);
      setSelectedStudentIds([]);
      await Promise.all([load(), reloadStructures()]);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not assign fee structure.");
    } finally {
      setSavingPayment(false);
    }
  }

  async function submitAdjustment(event) {
    event.preventDefault();
    if (!adjustmentTarget || savingPayment) return;
    setSavingPayment(true);
    setError("");
    try {
      await applyStudentFeeAdjustment(adjustmentTarget.student_id, adjustmentTarget.fee_id, {
        ...adjustmentForm,
        amount: Number(adjustmentForm.amount),
      });
      setAdjustmentTarget(null);
      setAdjustmentForm({ adjustmentType: "DISCOUNT", amount: "", reason: "" });
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not apply fee adjustment.");
    } finally {
      setSavingPayment(false);
    }
  }

  function openCollection(fee) {
    setCollectingFee(fee);
    setCollection({
      amount: Number(fee.balance).toFixed(2),
      paymentDate: localIsoDate(),
      paymentMethod: "CASH",
      transactionId: "",
      remarks: "",
      idempotencyKey: makeRequestKey(),
    });
  }

  async function submitCollection(event) {
    event.preventDefault();
    if (!collectingFee || !collection || savingPayment) return;
    setSavingPayment(true);
    setError("");
    try {
      const response = await receiveFee(collectingFee.fee_id, collection);
      await load();
      setCollectingFee(null);
      if (response.data?.payment?.id) await openPaymentDetails(response.data.payment.id);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not record payment.");
    } finally {
      setSavingPayment(false);
    }
  }

  async function openPaymentDetails(paymentId) {
    setLoadingDetails(true);
    setPaymentDetails(null);
    try {
      const response = await getPaymentDetails(paymentId);
      setPaymentDetails(response.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load payment details.");
    } finally {
      setLoadingDetails(false);
    }
  }

  function printReceipt(payment) {
    const printWindow = window.open("", "_blank", "width=800,height=700");
    if (!printWindow) {
      setError("Allow pop-ups to print or save this receipt.");
      return;
    }
    printWindow.opener = null;
    const lines = [
      ["Receipt number", payment.receipt_number],
      ["Student", payment.student_name],
      ["Admission number", payment.admission_number],
      ["Course / batch", [payment.course_name, payment.batch_name].filter(Boolean).join(" / ") || "—"],
      ["Fee item", payment.fee_title_snapshot || payment.title || "—"],
      ["Payment date", dateOnly(payment.payment_date)],
      ["Payment mode", payment.payment_method],
      ["Transaction reference", payment.transaction_id || "—"],
      ["Amount received", money(payment.amount)],
      ["Remaining balance", payment.balance_after == null ? "—" : money(payment.balance_after)],
      ["Recorded by", payment.recorded_by || "—"],
      ["Remarks", payment.remarks || "—"],
    ];
    printWindow.document.write(`<!doctype html><html><head><title>Receipt ${escapeHtml(payment.receipt_number)}</title><style>
      body{font:15px Arial,sans-serif;color:#1f2937;padding:40px}.receipt{max-width:720px;margin:auto;border:1px solid #cbd5e1;border-radius:12px;padding:32px}
      h1{margin:0;color:#1e3a8a}.sub{color:#64748b;margin:8px 0 24px}.row{display:flex;justify-content:space-between;gap:20px;padding:12px 0;border-bottom:1px solid #e2e8f0}
      .row strong{text-align:right}.amount{font-size:22px;color:#047857}.signature{margin-top:60px;text-align:right}.signature span{display:inline-block;width:210px;border-top:1px solid #64748b;padding-top:8px}
      @media print{body{padding:0}.receipt{border:0}}
    </style></head><body><main class="receipt"><h1>${escapeHtml(payment.institute_name || "Institute")}</h1>
      <p class="sub">${escapeHtml([payment.institute_address, payment.institute_phone, payment.institute_email].filter(Boolean).join(" · "))}</p>
      <h2>Payment receipt</h2>${lines.map(([label, value]) => `<div class="row"><span>${escapeHtml(label)}</span><strong class="${label === "Amount received" ? "amount" : ""}">${escapeHtml(value)}</strong></div>`).join("")}
      <div class="signature"><span>Authorized signature</span></div></main><script>window.onload=()=>window.print()</script></body></html>`);
    printWindow.document.close();
  }

  async function submitRefund(event) {
    event.preventDefault();
    if (!refundTarget || savingPayment) return;
    setSavingPayment(true);
    try {
      await refundPayment(refundTarget.id, {
        ...refundForm,
        idempotencyKey: makeRequestKey(),
      });
      setRefundTarget(null);
      setRefundForm({ amount: "", reason: "" });
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not record refund.");
    } finally {
      setSavingPayment(false);
    }
  }

  const feeColumns = [
    {
      key: "student",
      header: "Student",
      value: (fee) => fee.student_name,
      render: (fee) => <><strong>{fee.student_name}</strong><small>{fee.admission_number}</small></>,
    },
    { key: "batch", header: "Batch", value: (fee) => fee.batch_name || "—" },
    { key: "type", header: "Fee type", value: (fee) => `${fee.fee_type} · ${fee.fee_frequency.replaceAll("_", " ")}` },
    {
      key: "period",
      header: "Fee period",
      value: (fee) => `${dateOnly(fee.billing_period_start)} – ${dateOnly(fee.billing_period_end)}`,
    },
    { key: "dueDate", header: "Due date", value: (fee) => dateOnly(fee.due_date) },
    { key: "amount", header: "Total fee", value: (fee) => money(fee.amount) },
    { key: "received", header: "Received", value: (fee) => money(fee.paid_amount) },
    { key: "balance", header: "Balance", value: (fee) => money(fee.balance) },
    { key: "status", header: "Status", value: (fee) => fee.status },
    {
      key: "action",
      header: "Action",
      sortable: false,
      searchable: false,
      value: () => "",
      render: (fee) => (
        <div className="fee-row-actions">
          {fee.balance > 0 ? <button type="button" onClick={() => openCollection(fee)}>Collect fee</button> : <span>Paid</span>}
          {fee.balance > 0 && (
            <button type="button" className="secondary-button" onClick={() => {
              setAdjustmentTarget(fee);
              setAdjustmentForm({ adjustmentType: "DISCOUNT", amount: "", reason: "" });
            }}>Adjust</button>
          )}
        </div>
      ),
    },
  ];

  const paymentColumns = [
    { key: "receipt", header: "Receipt", value: (payment) => payment.receipt_number },
    {
      key: "student",
      header: "Student",
      value: (payment) => `${payment.student_name} ${payment.admission_number}`,
      render: (payment) => <><strong>{payment.student_name}</strong><small>{payment.admission_number}</small></>,
    },
    { key: "paymentDate", header: "Payment date", value: (payment) => dateOnly(payment.payment_date) },
    { key: "amount", header: "Amount", value: (payment) => `${payment.payment_type === "REFUND" ? "Refund · " : ""}${money(payment.amount)}` },
    { key: "method", header: "Payment mode", value: (payment) => payment.payment_method.replaceAll("_", " ") },
    { key: "reference", header: "Transaction reference", value: (payment) => payment.transaction_id || "—" },
    { key: "fee", header: "Fee type", value: (payment) => payment.fee_title_snapshot || "—" },
    { key: "recordedBy", header: "Recorded by", value: (payment) => payment.recorded_by || "—" },
    {
      key: "actions",
      header: "Actions",
      sortable: false,
      searchable: false,
      value: () => "",
      render: (payment) => (
        <div className="fee-row-actions">
          <button type="button" className="secondary-button" onClick={() => void openPaymentDetails(payment.id)}>View / receipt</button>
          {payment.payment_type === "PAYMENT" && (
            <button type="button" className="danger-button" onClick={() => {
              setRefundTarget(payment);
              setRefundForm({ amount: Number(payment.amount).toFixed(2), reason: "" });
            }}>Refund</button>
          )}
        </div>
      ),
    },
  ];

  const submissionColumns = [
    {
      key: "student",
      header: "Student",
      value: (submission) => submission.student_name,
      render: (submission) => <><strong>{submission.student_name}</strong><small>{submission.admission_number}</small></>,
    },
    { key: "fee", header: "Fee", value: (submission) => submission.fee_title },
    { key: "amount", header: "Amount", value: (submission) => money(submission.amount) },
    { key: "method", header: "Method", value: (submission) => submission.payment_method },
    { key: "reference", header: "Reference", value: (submission) => submission.transaction_id || "—" },
    { key: "submitted", header: "Submitted", value: (submission) => dateOnly(submission.created_at) },
    {
      key: "action",
      header: "Action",
      sortable: false,
      searchable: false,
      value: () => "",
      render: (submission) => <button type="button" onClick={() => void confirmSubmission(submission)}>Confirm received</button>,
    },
  ];

  const reportExportRows = reportRows.length
    ? [
      Object.keys(reportRows[0]).map((key) => key.replaceAll("_", " ")),
      ...reportRows.map((row) => Object.values(row)),
    ]
    : [];
  const exportRows = section === "history"
    ? [
      ["Receipt", "Student", "Admission number", "Date", "Amount", "Type", "Method", "Reference", "Fee", "Recorded by"],
      ...payments.map((payment) => [
        payment.receipt_number, payment.student_name, payment.admission_number, dateOnly(payment.payment_date),
        payment.amount, payment.payment_type, payment.payment_method, payment.transaction_id,
        payment.fee_title_snapshot, payment.recorded_by,
      ]),
    ]
    : section === "reports"
      ? reportExportRows
      : section === "reminders"
        ? [
          ["Student", "Admission number", "Phone", "Fee item", "Due date", "Reminder status", "Balance"],
          ...reminders.map((item) => [
            item.student_name, item.admission_number, item.phone, item.fee_item,
            dateOnly(item.due_date), item.reminder_status, item.balance,
          ]),
        ]
        : [
      ["Student", "Admission number", "Batch", "Fee type", "Period start", "Period end", "Due date", "Total", "Received", "Balance", "Status"],
      ...fees.map((fee) => [
        fee.student_name, fee.admission_number, fee.batch_name, fee.fee_type, fee.billing_period_start,
        fee.billing_period_end, fee.due_date, fee.amount, fee.paid_amount, fee.balance, fee.status,
      ]),
    ];
  const reportColumns = reportRows.length
    ? Object.keys(reportRows[0]).map((key) => ({
      key,
      header: key.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
      value: (row) => key.includes("date") || key === "period"
        ? dateOnly(row[key])
        : row[key] != null && Number.isFinite(Number(row[key])) && /amount|balance|billed|received|collection|total/i.test(key)
          ? money(row[key])
          : row[key] ?? "—",
    }))
    : [];
  const reminderColumns = [
    { key: "student_name", header: "Student", value: (item) => `${item.student_name} · ${item.admission_number}` },
    { key: "phone", header: "Contact", value: (item) => item.phone || "—" },
    { key: "fee_item", header: "Fee item", value: (item) => item.fee_item },
    { key: "due_date", header: "Due date", value: (item) => dateOnly(item.due_date) },
    { key: "reminder_status", header: "Reminder", value: (item) => item.reminder_status.replaceAll("_", " ") },
    { key: "balance", header: "Balance", value: (item) => money(item.balance) },
  ];

  return (
    <div className="page fee-management-page">
      <div className="page-header fee-page-header">
        <div>
          <div className="fee-page-eyebrow"><CreditCard size={15} aria-hidden="true" /> FEE MANAGEMENT</div>
          <h1>Fees</h1>
          <p>Track fee balances, record collections, and review payment history.</p>
        </div>
        <div className="fee-row-actions fee-header-actions">
          <button type="button" className="secondary-button fee-export-button" onClick={() => downloadCsv(`fee-${section}-${localIsoDate()}.csv`, exportRows)}><Download size={16} aria-hidden="true" /> Export CSV</button>
          <button type="button" className="fee-refresh-button" onClick={() => void load()}><RefreshCw size={16} aria-hidden="true" /> Refresh</button>
        </div>
      </div>
      {error && <div className="error" role="alert">{error}</div>}

      <section className="dashboard-card fee-date-filter">
        <div className="fee-filter-heading"><CalendarDays size={18} aria-hidden="true" /><div><strong>Reporting period</strong><small>Choose the dates used for fee totals and activity.</small></div></div>
        <label>From<input type="date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} /></label>
        <label>To<input type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} /></label>
      </section>

      <div className="stats-grid fee-summary-grid">
        <div className="stat-card fee-stat-card fee-stat-collected"><span className="fee-stat-icon"><Wallet size={20} aria-hidden="true" /></span><div><p>Total collection</p><h2>{summary ? money(summary.totalCollection) : "—"}</h2><small>For selected dates</small></div></div>
        <div className="stat-card fee-stat-card fee-stat-outstanding"><span className="fee-stat-icon"><CreditCard size={20} aria-hidden="true" /></span><div><p>Total outstanding</p><h2>{summary ? money(summary.totalOutstanding) : "—"}</h2><small>Across all fee records</small></div></div>
        <div className="stat-card fee-stat-card fee-stat-students"><span className="fee-stat-icon"><Users size={20} aria-hidden="true" /></span><div><p>Collected students</p><h2>{summary?.collectedStudents ?? "—"}</h2><small>For selected dates</small></div></div>
        <div className="stat-card fee-stat-card fee-stat-overdue"><span className="fee-stat-icon"><Bell size={20} aria-hidden="true" /></span><div><p>Overdue students</p><h2>{summary?.overdueStudents ?? "—"}</h2><small>Needs follow-up</small></div></div>
      </div>

      <div className="fee-section-tabs" role="tablist" aria-label="Fee sections">
        <button type="button" role="tab" aria-selected={section === "fees"} className={section === "fees" ? "" : "secondary-button"} onClick={() => setSection("fees")}><CreditCard size={16} aria-hidden="true" /> Fee transactions</button>
        <button type="button" role="tab" aria-selected={section === "history"} className={section === "history" ? "" : "secondary-button"} onClick={() => setSection("history")}><Receipt size={16} aria-hidden="true" /> Payment history</button>
        <button type="button" role="tab" aria-selected={section === "structures"} className={section === "structures" ? "" : "secondary-button"} onClick={() => setSection("structures")}><Layers size={16} aria-hidden="true" /> Fee structures</button>
        <button type="button" role="tab" aria-selected={section === "reports"} className={section === "reports" ? "" : "secondary-button"} onClick={() => setSection("reports")}><FileText size={16} aria-hidden="true" /> Reports</button>
        <button type="button" role="tab" aria-selected={section === "reminders"} className={section === "reminders" ? "" : "secondary-button"} onClick={() => setSection("reminders")}><Bell size={16} aria-hidden="true" /> Reminders</button>
      </div>

      {section === "fees" && (
        <>
          <section className="dashboard-card fee-filters">
            <label>Search student<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or admission number" /></label>
            <label>Batch<select value={batchId} onChange={(event) => setBatchId(event.target.value)}><option value="">All batches</option>{batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}</select></label>
            <label>Fee frequency<select value={frequency} onChange={(event) => setFrequency(event.target.value)}><option value="ALL">All frequencies</option><option value="ONE_TIME">One-time</option><option value="MONTHLY">Monthly</option><option value="QUARTERLY">Quarterly</option><option value="HALF_YEARLY">Half-yearly</option><option value="CUSTOM">Custom</option></select></label>
          </section>
          <div className="fee-status-tabs" role="tablist" aria-label="Filter fees by status">
            {[["ALL", "All Fees"], ["PENDING", "Pending"], ["PAID", "Paid"], ["PARTIAL", "Partial"], ["OVERDUE", "Overdue"]].map(([value, label]) => (
              <button type="button" key={value} aria-pressed={status === value} className={status === value ? "" : "secondary-button"} onClick={() => setStatus(value)}>{label}</button>
            ))}
          </div>
          <section className="dashboard-card">
            <h2>Fee transactions</h2>
            {loading ? <div className="page-loading">Loading fee records…</div> : (
              <DataTable columns={feeColumns} rows={fees} rowKey={(fee) => fee.fee_id} searchPlaceholder="Search student or admission number..." emptyMessage="No fee items match these filters." />
            )}
          </section>
        </>
      )}

      {section === "history" && (
        <section className="dashboard-card">
          <div className="fee-history-toolbar">
            <h2>Payment history</h2>
            <label>Payment mode<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="">All modes</option>{paymentModes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          </div>
          {loading ? <div className="page-loading">Loading payment history…</div> : (
            <DataTable columns={paymentColumns} rows={payments} rowKey={(payment) => payment.id} searchPlaceholder="Search student, admission number, or receipt..." emptyMessage="No payments were found for these dates." />
          )}
        </section>
      )}

      {section === "structures" && (
        <>
          <section className="dashboard-card">
            <h2>Create a fee structure</h2>
            <form className="fee-structure-form" onSubmit={submitStructure}>
              <label>Fee name<input required maxLength="255" value={structureForm.title} onChange={(event) => setStructureForm((current) => ({ ...current, title: event.target.value }))} placeholder="e.g. Annual tuition" /></label>
              <label>Course<select value={structureForm.courseId} onChange={(event) => setStructureForm((current) => ({ ...current, courseId: event.target.value, batchId: "" }))}><option value="">All courses / batch-only</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}</select></label>
              <label>Batch<select value={structureForm.batchId} onChange={(event) => setStructureForm((current) => ({ ...current, batchId: event.target.value }))}><option value="">Course-wide</option>{batches.filter((batch) => !structureForm.courseId || batch.course_id === structureForm.courseId).map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}</select></label>
              <label>Fee type<select value={structureForm.feeType} onChange={(event) => setStructureForm((current) => ({ ...current, feeType: event.target.value }))}><option value="TUITION">Tuition</option><option value="ADMISSION">Admission</option><option value="CUSTOM">Custom charge</option></select></label>
              <label>Payment schedule<select value={structureForm.feeFrequency} onChange={(event) => setStructureForm((current) => ({ ...current, feeFrequency: event.target.value, installmentCount: event.target.value === "ONE_TIME" ? "1" : current.installmentCount }))}><option value="ONE_TIME">One-time</option><option value="MONTHLY">Monthly installments</option><option value="QUARTERLY">Quarterly installments</option><option value="HALF_YEARLY">Half-yearly installments</option><option value="CUSTOM">Custom installments</option></select></label>
              <label>Total fee amount<input type="number" min="0.01" step="0.01" required value={structureForm.amount} onChange={(event) => setStructureForm((current) => ({ ...current, amount: event.target.value }))} /></label>
              {structureForm.feeFrequency !== "ONE_TIME" && <label>Number of installments<input type="number" min="1" max="120" required value={structureForm.installmentCount} onChange={(event) => setStructureForm((current) => ({ ...current, installmentCount: event.target.value }))} /></label>}
              {structureForm.feeFrequency === "CUSTOM" && <label>Months between installments<input type="number" min="1" max="120" required value={structureForm.customIntervalMonths} onChange={(event) => setStructureForm((current) => ({ ...current, customIntervalMonths: event.target.value }))} /></label>}
              <label>Due day of month<input type="number" min="1" max="28" required value={structureForm.dueDay} onChange={(event) => setStructureForm((current) => ({ ...current, dueDay: event.target.value }))} /></label>
              <button type="submit">Save fee structure</button>
            </form>
          </section>
          <section className="dashboard-card">
            <h2>Course and batch fee structures</h2>
            {structures.length ? (
              <DataTable
                columns={[
                  { key: "title", header: "Fee", value: (item) => item.title },
                  { key: "scope", header: "Course / batch", value: (item) => [item.course_name, item.batch_name].filter(Boolean).join(" / ") || "—" },
                  { key: "feeType", header: "Type", value: (item) => item.fee_type },
                  { key: "frequency", header: "Schedule", value: (item) => `${item.fee_frequency.replaceAll("_", " ")}${item.fee_frequency !== "ONE_TIME" ? ` · ${item.installment_count} installments` : ""}` },
                  { key: "amount", header: "Total fee", value: (item) => money(item.amount) },
                  { key: "status", header: "Status", value: (item) => item.active ? "Active" : "Inactive" },
                  {
                    key: "actions", header: "Actions", sortable: false, searchable: false, value: () => "",
                    render: (item) => (
                      <div className="fee-row-actions">
                        {item.active && <button type="button" onClick={() => {
                          setSelectedStructure(item);
                          setSelectedStudentIds([]);
                          setAssignmentForm({ startDate: localIsoDate(), discountAmount: "0", scholarshipAmount: "0" });
                        }}>Assign</button>}
                        <button type="button" className="secondary-button" onClick={() => void toggleStructure(item)}>{item.active ? "Deactivate" : "Activate"}</button>
                      </div>
                    ),
                  },
                ]}
                rows={structures}
                rowKey={(item) => item.id}
                emptyMessage="No fee structures have been created."
              />
            ) : <p>No fee structures have been created.</p>}
          </section>
        </>
      )}

      {section === "reports" && (
        <section className="dashboard-card">
          <div className="fee-history-toolbar">
            <h2>Fee reports</h2>
            <label>Report<select value={reportType} onChange={(event) => setReportType(event.target.value)}>
              {feeReportTypes.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select></label>
          </div>
          {reportRows.length ? (
            <DataTable columns={reportColumns} rows={reportRows} rowKey={(row, index) => row.id || row.receipt_number || `${reportType}-${index}`} emptyMessage="No report records match these dates." />
          ) : <p>No report records match these dates.</p>}
        </section>
      )}

      {section === "reminders" && (
        <section className="dashboard-card">
          <div className="fee-history-toolbar">
            <div>
              <h2>Fee reminders</h2>
              <p>Review upcoming, due-today, and overdue balances. No messages are sent because no messaging provider is configured.</p>
            </div>
            <label>Upcoming window<select value={reminderDaysAhead} onChange={(event) => setReminderDaysAhead(Number(event.target.value))}>
              {[0, 3, 7, 14, 30, 60, 90].map((days) => <option value={days} key={days}>{days === 0 ? "Due today and overdue" : `${days} days`}</option>)}
            </select></label>
          </div>
          {reminders.length
            ? <DataTable columns={reminderColumns} rows={reminders} rowKey={(item) => item.fee_id} emptyMessage="No reminders are due in this window." />
            : <p>No reminders are due in this window.</p>}
        </section>
      )}

      <section className="dashboard-card">
        <div className="fee-submissions-heading">
          <div><h2>Student payment submissions</h2><p>Review and confirm payments submitted by students.</p></div>
          <span>{submissions.length} pending</span>
        </div>
        {submissions.length ? (
          <DataTable columns={submissionColumns} rows={submissions} rowKey={(submission) => submission.id} searchPlaceholder="Search submissions..." />
        ) : <p>No student payment submissions awaiting review.</p>}
      </section>

      {collectingFee && collection && (
        <div className="fee-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingPayment) setCollectingFee(null); }}>
          <form className="fee-modal" onSubmit={submitCollection}>
            <h2>Collect fee</h2>
            <p className="fee-modal-student"><strong>{collectingFee.student_name}</strong> · {collectingFee.admission_number}</p>
            <p>{collectingFee.title} · {collectingFee.batch_name || "No batch"} · Due {dateOnly(collectingFee.due_date)}</p>
            <div className="fee-amount-summary">
              <span>Total fee <strong>{money(collectingFee.amount)}</strong></span>
              <span>Already received <strong>{money(collectingFee.paid_amount)}</strong></span>
              <span>Outstanding <strong>{money(collectingFee.balance)}</strong></span>
            </div>
            <div className="fee-modal-grid">
              <label>Amount being collected<input type="number" min="0.01" max={collectingFee.balance} step="0.01" required value={collection.amount} onChange={(event) => setCollection((current) => ({ ...current, amount: event.target.value }))} /></label>
              <label>Payment date<input type="date" required value={collection.paymentDate} onChange={(event) => setCollection((current) => ({ ...current, paymentDate: event.target.value }))} /></label>
              <label>Payment mode<select required value={collection.paymentMethod} onChange={(event) => setCollection((current) => ({ ...current, paymentMethod: event.target.value }))}>{paymentModes.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
              <label>Transaction reference<input maxLength="255" value={collection.transactionId} onChange={(event) => setCollection((current) => ({ ...current, transactionId: event.target.value }))} /></label>
              <label className="fee-modal-wide">Remarks<textarea maxLength="2000" rows="3" value={collection.remarks} onChange={(event) => setCollection((current) => ({ ...current, remarks: event.target.value }))} /></label>
            </div>
            <div className="fee-modal-actions">
              <button type="button" className="secondary-button" disabled={savingPayment} onClick={() => setCollectingFee(null)}>Cancel</button>
              <button type="submit" disabled={savingPayment}>{savingPayment ? "Recording…" : "Record payment"}</button>
            </div>
          </form>
        </div>
      )}

      {refundTarget && (
        <div className="fee-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingPayment) setRefundTarget(null); }}>
          <form className="fee-modal fee-refund-modal" onSubmit={submitRefund}>
            <h2>Record refund</h2>
            <p>{refundTarget.receipt_number} · {refundTarget.student_name} · Original payment {money(refundTarget.amount)}</p>
            <label>Refund amount<input type="number" min="0.01" max={refundTarget.amount} step="0.01" required value={refundForm.amount} onChange={(event) => setRefundForm((current) => ({ ...current, amount: event.target.value }))} /></label>
            <label>Reason<textarea required maxLength="2000" rows="3" value={refundForm.reason} onChange={(event) => setRefundForm((current) => ({ ...current, reason: event.target.value }))} /></label>
            <div className="fee-modal-actions"><button type="button" className="secondary-button" onClick={() => setRefundTarget(null)} disabled={savingPayment}>Cancel</button><button type="submit" className="danger-button" disabled={savingPayment}>{savingPayment ? "Recording…" : "Record refund"}</button></div>
          </form>
        </div>
      )}

      {adjustmentTarget && (
        <div className="fee-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingPayment) setAdjustmentTarget(null); }}>
          <form className="fee-modal fee-refund-modal" onSubmit={submitAdjustment}>
            <h2>Adjust student fee</h2>
            <p>{adjustmentTarget.student_name} · {adjustmentTarget.admission_number} · Remaining {money(adjustmentTarget.balance)}</p>
            <label>Adjustment type<select value={adjustmentForm.adjustmentType} onChange={(event) => setAdjustmentForm((current) => ({ ...current, adjustmentType: event.target.value }))}><option value="DISCOUNT">Discount</option><option value="SCHOLARSHIP">Scholarship</option></select></label>
            <label>Amount<input type="number" min="0.01" max={adjustmentTarget.balance} step="0.01" required value={adjustmentForm.amount} onChange={(event) => setAdjustmentForm((current) => ({ ...current, amount: event.target.value }))} /></label>
            <label>Reason<textarea required maxLength="500" rows="3" value={adjustmentForm.reason} onChange={(event) => setAdjustmentForm((current) => ({ ...current, reason: event.target.value }))} /></label>
            <div className="fee-modal-actions"><button type="button" className="secondary-button" onClick={() => setAdjustmentTarget(null)} disabled={savingPayment}>Cancel</button><button type="submit" disabled={savingPayment}>{savingPayment ? "Saving…" : "Apply adjustment"}</button></div>
          </form>
        </div>
      )}

      {selectedStructure && (
        <div className="fee-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingPayment) setSelectedStructure(null); }}>
          <form className="fee-modal" onSubmit={submitAssignment}>
            <h2>Assign fee structure</h2>
            <p>{selectedStructure.title} · {money(selectedStructure.amount)} total · {selectedStructure.fee_frequency.replaceAll("_", " ")}</p>
            <label>Students<select multiple size="8" required value={selectedStudentIds} onChange={(event) => setSelectedStudentIds(Array.from(event.target.selectedOptions, (option) => option.value))}>{students.map((student) => <option key={student.id} value={student.id}>{student.name || student.student_name} · {student.admission_number}</option>)}</select></label>
            <div className="fee-modal-grid fee-assignment-fields">
              <label>First installment date<input type="date" required value={assignmentForm.startDate} onChange={(event) => setAssignmentForm((current) => ({ ...current, startDate: event.target.value }))} /></label>
              <label>Discount per student<input type="number" min="0" step="0.01" value={assignmentForm.discountAmount} onChange={(event) => setAssignmentForm((current) => ({ ...current, discountAmount: event.target.value }))} /></label>
              <label>Scholarship per student<input type="number" min="0" step="0.01" value={assignmentForm.scholarshipAmount} onChange={(event) => setAssignmentForm((current) => ({ ...current, scholarshipAmount: event.target.value }))} /></label>
            </div>
            <div className="fee-modal-actions"><button type="button" className="secondary-button" onClick={() => setSelectedStructure(null)} disabled={savingPayment}>Cancel</button><button type="submit" disabled={savingPayment || !selectedStudentIds.length}>{savingPayment ? "Assigning…" : `Assign to ${selectedStudentIds.length} students`}</button></div>
          </form>
        </div>
      )}

      {(paymentDetails || loadingDetails) && (
        <div className="fee-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPaymentDetails(null); }}>
          <section className="fee-modal">
            <h2>Payment details</h2>
            {loadingDetails ? <div className="page-loading">Loading payment details…</div> : paymentDetails && (
              <>
                <p className="fee-receipt-number">{paymentDetails.receipt_number}</p>
                <dl className="fee-detail-list">
                  <dt>Student</dt><dd>{paymentDetails.student_name} · {paymentDetails.admission_number}</dd>
                  <dt>Payment date</dt><dd>{dateOnly(paymentDetails.payment_date)}</dd>
                  <dt>Fee item</dt><dd>{paymentDetails.fee_title_snapshot || "—"}</dd>
                  <dt>Amount</dt><dd>{paymentDetails.payment_type === "REFUND" ? "Refund " : ""}{money(paymentDetails.amount)}</dd>
                  <dt>Balance after payment</dt><dd>{paymentDetails.balance_after == null ? "—" : money(paymentDetails.balance_after)}</dd>
                  <dt>Payment mode</dt><dd>{paymentDetails.payment_method.replaceAll("_", " ")}</dd>
                  <dt>Reference</dt><dd>{paymentDetails.transaction_id || "—"}</dd>
                  <dt>Recorded by</dt><dd>{paymentDetails.recorded_by || "—"}</dd>
                  <dt>Remarks</dt><dd>{paymentDetails.remarks || "—"}</dd>
                </dl>
                <div className="fee-modal-actions">
                  <button type="button" className="secondary-button" onClick={() => setPaymentDetails(null)}>Close</button>
                  <button type="button" onClick={() => printReceipt(paymentDetails)}>Print / Save PDF</button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
      <span className="visually-hidden">{courses.length} courses loaded for fee management.</span>
    </div>
  );
}
