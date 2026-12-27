import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Clock3,
  Layers,
  NotebookPen,
  UserRound,
} from "lucide-react";
import {
  createAttendanceSession,
  getBatches,
  getTeachers,
} from "../../api/institute.api";

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

export default function CreateAttendanceSession() {
  const navigate = useNavigate();
  const isTeacher = JSON.parse(localStorage.getItem("user") || "{}").role === "TEACHER";
  const attendancePath = isTeacher ? "/teacher/attendance" : "/institute/attendance";
  const [batches, setBatches] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ batchId: "", sessionDate: today(), startTime: "", endTime: "", teacherId: "", remarks: "" });

  useEffect(() => {
    Promise.all([getBatches(), isTeacher ? Promise.resolve({ data: [] }) : getTeachers()])
      .then(([batchResult, teacherResult]) => {
        setBatches(batchResult.data || []);
        setTeachers(teacherResult.data || []);
      })
      .catch((err) => setError(err.response?.data?.message || "Could not load batches and teachers"));
  }, [isTeacher]);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await createAttendanceSession({
        ...form,
        startTime: form.startTime || null,
        endTime: form.endTime || null,
        teacherId: form.teacherId || null,
      });
      navigate(attendancePath);
    } catch (err) {
      setError(err.response?.data?.message || "Could not create attendance session");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page attendance-entry-page">
      <header className="attendance-entry-header">
        <div>
          <span className="attendance-overview-eyebrow">DAILY OPERATIONS</span>
          <h1>Schedule a class session</h1>
          <p>Choose a batch and set the date and timing for attendance.</p>
        </div>
        <Link className="attendance-entry-back" to={attendancePath}>
          <ArrowLeft size={16} />
          Attendance
        </Link>
      </header>

      {error && <div className="attendance-entry-error" role="alert">{error}</div>}

      <form className="attendance-entry-form" onSubmit={submit}>
        <section className="attendance-entry-section">
          <div className="attendance-entry-section-heading">
            <span className="attendance-entry-icon"><Layers size={19} /></span>
            <div>
              <h2>Session details</h2>
              <p>Select the class group and when it will meet.</p>
            </div>
            <span className="attendance-entry-step">01</span>
          </div>
          <div className="attendance-entry-fields">
            <label className="attendance-entry-field">
              <span className="attendance-entry-label">
                Batch <span>Required</span>
              </span>
              <select required name="batchId" value={form.batchId} onChange={updateField}>
                <option value="">Select a batch</option>
                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>{batch.name}</option>
                ))}
              </select>
            </label>
            <label className="attendance-entry-field">
              <span className="attendance-entry-label">
                Date <span>Required</span>
              </span>
              <input required type="date" name="sessionDate" value={form.sessionDate} onChange={updateField} />
            </label>
            <label className="attendance-entry-field">
              <span className="attendance-entry-label-icon"><Clock3 size={13} /> Start time</span>
              <input type="time" name="startTime" value={form.startTime} onChange={updateField} />
            </label>
            <label className="attendance-entry-field">
              <span className="attendance-entry-label-icon"><Clock3 size={13} /> End time</span>
              <input type="time" name="endTime" value={form.endTime} onChange={updateField} />
            </label>
          </div>
        </section>

        <section className="attendance-entry-section">
          <div className="attendance-entry-section-heading">
            <span className="attendance-entry-icon teacher"><UserRound size={18} /></span>
            <div>
              <h2>Teacher &amp; notes</h2>
              <p>Assign a teacher and add any useful notes.</p>
            </div>
            <span className="attendance-entry-step">02</span>
          </div>
          <div className="attendance-entry-fields">
            {!isTeacher && (
              <label className="attendance-entry-field">
                Teacher
                <select name="teacherId" value={form.teacherId} onChange={updateField}>
                  <option value="">Unassigned</option>
                  {teachers.map((teacher) => (
                    <option key={teacher.user_id} value={teacher.user_id}>{teacher.name}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="attendance-entry-field attendance-entry-field-wide">
              <span className="attendance-entry-label-icon"><NotebookPen size={13} /> Notes</span>
              <textarea
                rows={3}
                name="remarks"
                value={form.remarks}
                onChange={updateField}
                placeholder="Add any notes for this class session"
              />
            </label>
          </div>
        </section>

        <footer className="attendance-entry-footer">
          <p>Required fields are labeled above.</p>
          <div>
            <Link to={attendancePath}>Cancel</Link>
            <button type="submit" disabled={saving}>
              <Check size={17} />
              {saving ? "Creating session…" : "Create session"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
