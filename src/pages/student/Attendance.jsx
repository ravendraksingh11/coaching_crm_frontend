import { useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  XCircle,
} from "lucide-react";
import DataTable from "../../components/DataTable";
import { getMyAttendance } from "../../api/institute.api";

export default function Attendance() {
  const [attendance, setAttendance] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { getMyAttendance().then((result) => setAttendance(result.data)).catch((e) => setError(e.response?.data?.message || "Could not load attendance")); }, []);
  const columns = [
    {
      key: "date",
      header: "Date",
      value: (row) =>
        new Date(`${row.session_date}T00:00:00`).toLocaleDateString(),
      render: (row) => (
        <span className="student-attendance-date">
          <CalendarDays size={15} />
          {new Date(`${row.session_date}T00:00:00`).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: "batch",
      header: "Batch",
      value: (row) => row.batch_name,
    },
    {
      key: "status",
      header: "Status",
      value: (row) => row.status,
      render: (row) => {
        const status = String(row.status || "").toLowerCase();
        return (
          <span className={`student-attendance-status ${status}`}>
            <span />
            {String(row.status || "—").replaceAll("_", " ")}
          </span>
        );
      },
    },
    {
      key: "note",
      header: "Note",
      value: (row) => row.remarks || "—",
    },
  ];
  if (error) return <div className="page"><div className="error">{error}</div></div>;
  if (!attendance) {
    return <div className="student-portal-loading" role="status">Loading your attendance…</div>;
  }

  const recentSessions = attendance.recent || [];
  const attendanceStats = [
    { label: "Attendance rate", value: `${Number(attendance.percentage || 0)}%`, icon: Activity, color: "blue" },
    { label: "Present", value: attendance.present || 0, icon: CheckCircle2, color: "green" },
    { label: "Absent", value: attendance.absent || 0, icon: XCircle, color: "rose" },
    { label: "Late", value: attendance.late || 0, icon: Clock3, color: "amber" },
    { label: "Excused leave", value: attendance.leave || 0, icon: CalendarCheck, color: "violet" },
  ];

  return (
    <div className="page student-portal-page student-attendance-page">
      <header className="student-portal-hero">
        <div>
          <span className="student-portal-eyebrow">YOUR CLASS JOURNEY</span>
          <h1>My attendance</h1>
          <p>See your attendance progress and recent class sessions.</p>
        </div>
      </header>

      <section className="student-portal-stats student-attendance-stats" aria-label="Attendance summary">
        {attendanceStats.map(({ label, value, icon: Icon, color }) => (
          <article className="student-portal-stat" key={label}>
            <span className={`student-portal-stat-icon ${color}`}><Icon size={19} /></span>
            <span><small>{label}</small><strong>{value}</strong></span>
            <ArrowUpRight size={16} className="student-portal-stat-arrow" />
          </article>
        ))}
      </section>

      <section className="student-portal-panel">
        <div className="student-portal-panel-heading">
          <div>
            <h2>Recent sessions</h2>
            <p>Your attendance across completed class sessions.</p>
          </div>
          <span>{recentSessions.length.toLocaleString("en-IN")} sessions</span>
        </div>
        {recentSessions.length ? (
          <DataTable
            columns={columns}
            rows={recentSessions}
            rowKey={(row, index) => `${row.batch_name}-${row.session_date}-${index}`}
            searchPlaceholder="Search sessions..."
            className="student-portal-table-wrap"
            cardClassName="student-portal-table-card"
            tableClassName="student-attendance-table"
          />
        ) : (
          <div className="student-portal-empty compact">
            <span className="student-portal-empty-icon"><CalendarCheck size={21} /></span>
            <h2>No attendance recorded yet</h2>
            <p>Your completed class sessions will appear here.</p>
          </div>
        )}
      </section>
    </div>
  );
}
