import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCheck,
  ClipboardCheck,
  FileBarChart,
  Plus,
  Users,
} from "lucide-react";
import DataTable from "../../components/DataTable";
import { getAttendanceSessions } from "../../api/institute.api";

const today = () => new Date().toISOString().slice(0, 10);
export default function Attendance() {
  const isTeacher =
    JSON.parse(localStorage.getItem("user") || "{}").role === "TEACHER";
  const attendanceBasePath = isTeacher
    ? "/teacher/attendance"
    : "/institute/attendance";
  const [sessions, setSessions] = useState([]);
  const [filterDate, setFilterDate] = useState(today());
  const [error, setError] = useState("");

  const sessionColumns = [
    {
      key: "batch",
      header: "Batch / time",
      value: (item) => item.batch_name,
      render: (item) => (
        <span className="attendance-session-name">
          <strong>{item.batch_name}</strong>
          <small>
            {item.session_date}
            {item.start_time
              ? ` · ${String(item.start_time).slice(0, 5)}`
              : ""}
            {item.end_time ? `–${String(item.end_time).slice(0, 5)}` : ""}
          </small>
        </span>
      ),
    },
    {
      key: "teacher",
      header: "Teacher",
      value: (item) => item.teacher_name || "—",
    },
    {
      key: "roster",
      header: "Roster",
      value: (item) =>
        `${item.present_count} present · ${item.absent_count} absent · ${item.late_count} late · ${item.leave_count} leave`,
      render: (item) => (
        <span className="attendance-roster-summary">
          <span><strong>{Number(item.present_count || 0)}</strong> present</span>
          <span><strong>{Number(item.absent_count || 0)}</strong> absent</span>
          <span><strong>{Number(item.late_count || 0)}</strong> late</span>
          <span><strong>{Number(item.leave_count || 0)}</strong> leave</span>
        </span>
      ),
    },
    {
      key: "status",
      header: "Session",
      value: (item) => item.status || "Scheduled",
      render: (item) => {
        const status = String(item.status || "scheduled").toLowerCase();
        return (
          <span className={`attendance-status-pill ${status}`}>
            <span />
            {String(item.status || "Scheduled").replaceAll("_", " ")}
          </span>
        );
      },
    },
    {
      key: "action",
      header: "Action",
      searchable: false,
      sortable: false,
      render: (item) => (
        <Link
          className="attendance-take-action"
          to={`${attendanceBasePath}/session/${item.id}`}
        >
          Mark roster <ArrowUpRight size={14} />
        </Link>
      ),
    },
  ];

  async function loadSessions(date = filterDate) {
    const result = await getAttendanceSessions(date ? { date } : {});
    setSessions(result.data || []);
    setError("");
  }
  useEffect(() => {
    let active = true;
    getAttendanceSessions({ date: today() })
      .then((result) => {
        if (!active) return;
        setSessions(result.data || []);
        setError("");
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message || "Could not load sessions",
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const presentTotal = sessions.reduce(
    (total, session) => total + Number(session.present_count || 0),
    0,
  );
  const absentTotal = sessions.reduce(
    (total, session) => total + Number(session.absent_count || 0),
    0,
  );
  const finalizedSessions = sessions.filter((session) =>
    ["completed", "closed"].includes(String(session.status || "").toLowerCase()),
  ).length;

  return (
    <div className="page institute-attendance-page">
      <header className="attendance-overview-hero">
        <div>
          <span className="attendance-overview-eyebrow">DAILY OPERATIONS</span>
          <h1>Attendance</h1>
          <p>Schedule class sessions, mark the roster, and keep track of the day.</p>
        </div>
        <div className="attendance-overview-actions">
          <Link className="attendance-report-action" to={`${attendanceBasePath}/report`}>
            <FileBarChart size={16} />
            Batch report
          </Link>
          <Link className="attendance-create-action" to={`${attendanceBasePath}/create`}>
            <Plus size={17} />
            Create session
          </Link>
        </div>
      </header>

      <section className="attendance-stat-grid" aria-label="Attendance summary">
        <article className="attendance-stat-card">
          <span className="attendance-stat-icon blue"><CalendarDays size={19} /></span>
          <span><small>Class sessions</small><strong>{sessions.length.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="attendance-stat-arrow" />
        </article>
        <article className="attendance-stat-card">
          <span className="attendance-stat-icon green"><CheckCheck size={19} /></span>
          <span><small>Marked present</small><strong>{presentTotal.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="attendance-stat-arrow" />
        </article>
        <article className="attendance-stat-card">
          <span className="attendance-stat-icon violet"><ClipboardCheck size={19} /></span>
          <span><small>Completed sessions</small><strong>{finalizedSessions.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="attendance-stat-arrow" />
        </article>
        <article className="attendance-stat-card">
          <span className="attendance-stat-icon amber"><Users size={19} /></span>
          <span><small>Marked absent</small><strong>{absentTotal.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="attendance-stat-arrow" />
        </article>
      </section>

      {error && <div className="attendance-inline-error" role="alert">{error}</div>}

      <section className="attendance-session-panel">
        <div className="attendance-panel-heading">
          <div>
            <h2>Class sessions</h2>
            <p>Sessions for the selected date and their current roster status.</p>
          </div>
          <div className="attendance-filters">
            <label className="attendance-date-filter">
              <CalendarDays size={15} />
              <span className="visually-hidden">Filter by date</span>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => {
                setFilterDate(e.target.value);
                loadSessions(e.target.value).catch((err) =>
                  setError(
                    err.response?.data?.message || "Could not load sessions",
                  ),
                );
              }}
            />
            </label>
            <button
              className="attendance-all-dates"
              type="button"
              onClick={() => {
                setFilterDate("");
                loadSessions("").catch(() => setError("Could not load sessions"));
              }}
            >
              All dates
            </button>
          </div>
        </div>
        <DataTable
          columns={sessionColumns}
          rows={sessions}
          rowKey={(item) => item.id}
          emptyMessage="No sessions for this date."
          searchPlaceholder="Search sessions..."
          className="attendance-data-table"
          cardClassName="attendance-table-card"
          tableClassName="attendance-session-table"
        />
      </section>
    </div>
  );
}
