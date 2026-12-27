import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Check,
  Clock3,
  Layers,
  MapPin,
} from "lucide-react";
import { createBatch, getCourses } from "../../api/institute.api";

const initialForm = {
  name: "", courseId: "", startDate: "", endDate: "",
  startTime: "", endTime: "", roomNumber: "",
};

export default function CreateBatch() {
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [courses, setCourses] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getCourses().then((result) => setCourses(result?.data || [])).catch((error) => {
      alert(error?.response?.data?.message || "Failed to load courses");
    });
  }, []);

  function handleChange(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!form.name.trim()) return;
    try {
      setSaving(true);
      await createBatch({
        name: form.name,
        courseId: form.courseId || null,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        startTime: form.startTime || null,
        endTime: form.endTime || null,
        roomNumber: form.roomNumber || null,
      });
      alert("Batch created successfully");
      navigate("/institute/batches");
    } catch (error) {
      alert(error?.response?.data?.message || "Failed to create batch");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page batch-entry-page">
      <header className="batch-entry-header">
        <div>
          <span className="batch-entry-eyebrow">CLASS MANAGEMENT</span>
          <h1>Create a batch</h1>
          <p>Set up a class group, assign its course, and add a schedule.</p>
        </div>
        <Link className="batch-entry-back" to="/institute/batches">
          <ArrowLeft size={16} />
          All batches
        </Link>
      </header>

      {courses.length === 0 && (
        <div className="batch-entry-notice" role="status">
          <BookOpen size={17} />
          No courses found. Create a course first, then return to set up a batch.
        </div>
      )}

      <form onSubmit={handleSubmit} className="batch-entry-form">
        <section className="batch-entry-section">
          <div className="batch-entry-section-heading">
            <span className="batch-entry-icon"><Layers size={19} /></span>
            <div>
              <h2>Batch information</h2>
              <p>Choose a name and connect this group to a course.</p>
            </div>
            <span className="batch-entry-step">01</span>
          </div>
          <div className="batch-entry-fields">
            <label className="batch-entry-field">
              <span className="batch-entry-label">
                Batch name <span>Required</span>
              </span>
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="e.g. NEET Morning Batch"
                required
              />
            </label>
            <label className="batch-entry-field">
              <span className="batch-entry-label">
                Course <span className="optional">Optional</span>
              </span>
              <select
                name="courseId"
                value={form.courseId}
                onChange={handleChange}
              >
                <option value="">Select a course</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>{course.name}</option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="batch-entry-section">
          <div className="batch-entry-section-heading">
            <span className="batch-entry-icon schedule"><CalendarDays size={18} /></span>
            <div>
              <h2>Dates &amp; schedule</h2>
              <p>Set the planned dates and daily class timings.</p>
            </div>
            <span className="batch-entry-step">02</span>
          </div>
          <div className="batch-entry-fields">
            <label className="batch-entry-field">
              Start date
              <input type="date" name="startDate" value={form.startDate} onChange={handleChange} />
            </label>
            <label className="batch-entry-field">
              End date
              <input type="date" name="endDate" value={form.endDate} onChange={handleChange} />
            </label>
            <label className="batch-entry-field">
              <span className="batch-entry-label-icon"><Clock3 size={13} /> Start time</span>
              <input type="time" name="startTime" value={form.startTime} onChange={handleChange} />
            </label>
            <label className="batch-entry-field">
              <span className="batch-entry-label-icon"><Clock3 size={13} /> End time</span>
              <input type="time" name="endTime" value={form.endTime} onChange={handleChange} />
            </label>
          </div>
        </section>

        <section className="batch-entry-section">
          <div className="batch-entry-section-heading">
            <span className="batch-entry-icon room"><MapPin size={18} /></span>
            <div>
              <h2>Classroom</h2>
              <p>Add a room or location for this batch.</p>
            </div>
            <span className="batch-entry-step">03</span>
          </div>
          <div className="batch-entry-fields">
            <label className="batch-entry-field batch-entry-field-wide">
              Room number
              <input
                name="roomNumber"
                value={form.roomNumber}
                onChange={handleChange}
                placeholder="e.g. Room 204"
              />
            </label>
          </div>
        </section>

        <footer className="batch-entry-footer">
          <p>Required fields are labeled above.</p>
          <div>
            <Link to="/institute/batches">Cancel</Link>
            <button type="submit" disabled={saving}>
              <Check size={17} />
              {saving ? "Creating batch…" : "Create batch"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
