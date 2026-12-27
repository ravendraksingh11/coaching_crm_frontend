import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, BookOpen, Check } from "lucide-react";
import { createCourse } from "../../api/institute.api";

export default function CreateCourse() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!name.trim()) return;
    try {
      setLoading(true);
      await createCourse({ name, description });
      navigate("/institute/courses");
    } catch (error) {
      alert(error.response?.data?.message || "Failed to create course");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page course-entry-page">
      <header className="course-entry-header">
        <div>
          <span className="course-entry-eyebrow">ACADEMIC PROGRAMS</span>
          <h1>Create a course</h1>
          <p>Set up a learning program for your students and batches.</p>
        </div>
        <Link className="course-entry-back" to="/institute/courses">
          <ArrowLeft size={16} />
          All courses
        </Link>
      </header>

      <form onSubmit={handleSubmit} className="course-entry-form">
        <div className="course-entry-section-heading">
          <span className="course-entry-icon"><BookOpen size={19} /></span>
          <div>
            <h2>Course information</h2>
            <p>Add the essential details for this learning program.</p>
          </div>
          <span className="course-entry-step">01</span>
        </div>

        <label className="course-entry-field">
          <span className="course-entry-label">
            Course name <span>Required</span>
          </span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Mathematics — Grade 10"
            required
          />
        </label>

        <label className="course-entry-field">
          <span className="course-entry-label">
            Description <span className="optional">Optional</span>
          </span>
          <textarea
            rows={5}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Briefly describe the course, level, or learning goals."
          />
          <small>A helpful description makes it easier to distinguish courses.</small>
        </label>

        <footer className="course-entry-footer">
          <p>Required fields are labeled above.</p>
          <div>
            <Link to="/institute/courses">Cancel</Link>
            <button type="submit" disabled={loading || !name.trim()}>
              <Check size={17} />
              {loading ? "Creating course…" : "Create course"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
