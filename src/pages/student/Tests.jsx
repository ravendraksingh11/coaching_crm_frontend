import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock3,
  RefreshCw,
} from "lucide-react";
import DataTable from "../../components/DataTable";
import { getMyTests } from "../../api/institute.api";

export default function Tests() {
  const [tests, setTests] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  async function load() {
    try {
      const result = await getMyTests();
      setTests(result.data || []);
      setError("");
    } catch (e) {
      setError(e.response?.data?.message || "Could not load your tests");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    let active = true;
    getMyTests()
      .then((result) => {
        if (!active) return;
        setTests(result.data || []);
        setError("");
      })
      .catch((e) => {
        if (active) setError(e.response?.data?.message || "Could not load your tests");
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

  const columns = [
    {
      key: "title",
      header: "Test",
      value: (test) => test.title,
      render: (test) => (
        <>
          <strong>{test.title}</strong>
          <small>{test.description || ""}</small>
        </>
      ),
    },
    {
      key: "due",
      header: "Due",
      value: (test) =>
        test.due_date ? new Date(test.due_date).toLocaleDateString() : "—",
    },
    {
      key: "duration",
      header: "Duration",
      value: (test) =>
        test.duration_minutes ? `${test.duration_minutes} min` : "—",
    },
    {
      key: "result",
      header: "Result",
      value: (test) =>
        test.result_available
          ? `${test.marks_obtained} / ${test.total_marks} (${Number(test.percentage).toFixed(1)}%)`
          : test.submitted_at && test.result_declaration_date
            ? `Available on ${new Date(`${String(test.result_declaration_date).slice(0, 10)}T00:00:00`).toLocaleDateString()}`
            : test.submitted_at
              ? "Awaiting result"
              : "—",
    },
    {
      key: "status",
      header: "Status",
      value: (test) => test.submitted_at ? "Submitted" : "Not submitted",
      render: (test) => (
        <span className={`student-test-status ${test.submitted_at ? "submitted" : "upcoming"}`}>
          <span />
          {test.submitted_at ? "Submitted" : "Not submitted"}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      sortable: false,
      searchable: false,
      value: () => "",
      render: (test) =>
        test.submitted_at && test.result_available ? (
          <Link to={`/student/tests/${test.id}/result`} className="button-link">
            View
          </Link>
        ) : test.submitted_at ? (
          <span>Result not declared</span>
        ) : (
          <Link to={`/student/tests/${test.id}`} className="button-link">
            Start test
          </Link>
        ),
    },
  ];

  const submittedCount = tests.filter((test) => test.submitted_at).length;
  const availableCount = tests.filter((test) => !test.submitted_at).length;
  const resultCount = tests.filter((test) => test.result_available).length;

  return (
    <div className="page student-portal-page student-tests-page">
      <header className="student-portal-hero">
        <div>
          <span className="student-portal-eyebrow">YOUR LEARNING SPACE</span>
          <h1>My tests</h1>
          <p>Keep track of upcoming assessments and revisit your results.</p>
        </div>
        <button className="student-portal-refresh" type="button" onClick={refresh} disabled={loading}>
          <RefreshCw size={16} className={loading ? "student-refresh-spinning" : ""} />
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </header>

      <section className="student-portal-stats" aria-label="Test summary">
        <article className="student-portal-stat">
          <span className="student-portal-stat-icon blue"><ClipboardList size={19} /></span>
          <span><small>Assigned tests</small><strong>{tests.length.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="student-portal-stat-arrow" />
        </article>
        <article className="student-portal-stat">
          <span className="student-portal-stat-icon amber"><CalendarClock size={19} /></span>
          <span><small>To complete</small><strong>{availableCount.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="student-portal-stat-arrow" />
        </article>
        <article className="student-portal-stat">
          <span className="student-portal-stat-icon green"><CheckCircle2 size={19} /></span>
          <span><small>Submitted</small><strong>{submittedCount.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="student-portal-stat-arrow" />
        </article>
        <article className="student-portal-stat">
          <span className="student-portal-stat-icon violet"><Clock3 size={19} /></span>
          <span><small>Results ready</small><strong>{resultCount.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="student-portal-stat-arrow" />
        </article>
      </section>

      {error && (
        <div className="student-portal-alert" role="alert">
          <span>{error}</span>
          <button type="button" onClick={refresh}>Try again</button>
        </div>
      )}
      {loading ? (
        <div className="student-portal-loading" role="status">Loading your tests…</div>
      ) : tests.length === 0 ? (
        <div className="student-portal-empty">
          <span className="student-portal-empty-icon"><ClipboardList size={23} /></span>
          <h2>You’re all caught up</h2>
          <p>No tests have been assigned yet. New assessments will show up here.</p>
        </div>
      ) : (
        <section className="student-portal-panel">
          <div className="student-portal-panel-heading">
            <div>
              <h2>Assessment list</h2>
              <p>View due dates, submission status, and results.</p>
            </div>
            <span>{tests.length.toLocaleString("en-IN")} {tests.length === 1 ? "test" : "tests"}</span>
          </div>
          <DataTable
            columns={columns}
            rows={tests}
            rowKey={(test) => test.id}
            searchPlaceholder="Search tests..."
            className="student-portal-table-wrap"
            cardClassName="student-portal-table-card"
            tableClassName="student-tests-table"
          />
        </section>
      )}
    </div>
  );
}
