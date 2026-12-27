import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  BookOpen,
  Layers,
  Plus,
  Users,
} from "lucide-react";
import DataTable from "../../components/DataTable";
import { deleteBatch, getBatches, updateBatch } from "../../api/institute.api";

export default function Batches() {
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);

  async function loadBatches() {
    try {
      const result = await getBatches();
      setBatches(result?.data || []);
    } catch (error) {
      console.error("Failed to load batches:", error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    getBatches()
      .then((result) => {
        if (active) setBatches(result?.data || []);
      })
      .catch((error) => {
        if (active) console.error("Failed to load batches:", error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleDelete(id) {
    if (!window.confirm("Are you sure you want to delete this batch?")) return;
    try {
      await deleteBatch(id);
      await loadBatches();
    } catch (error) {
      alert(error?.response?.data?.message || "Failed to delete batch");
    }
  }

  const columns = [
    {
      key: "name",
      header: "Batch",
      value: (batch) => batch.name,
      render: (batch) => (
        <span className="batch-directory-name">
          <span className="batch-directory-icon"><Layers size={16} /></span>
          <strong>{batch.name}</strong>
        </span>
      ),
    },
    {
      key: "course",
      header: "Course",
      value: (batch) => batch.course_name || "No Course",
    },
    {
      key: "schedule",
      header: "Schedule",
      value: (batch) =>
        [batch.start_time, batch.end_time].filter(Boolean).join(" – ") || "-",
    },
    {
      key: "room",
      header: "Room",
      value: (batch) => batch.room_number || "-",
    },
    {
      key: "students",
      header: "Students",
      value: (batch) => batch.student_count || 0,
      render: (batch) => (
        <span className="batch-student-count">
          <Users size={13} />
          {Number(batch.student_count || 0).toLocaleString("en-IN")}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      value: (batch) => batch.status || "Active",
      render: (batch) => (
        <span className={`batch-status-pill ${String(batch.status || "active").toLowerCase()}`}>
          <span />
          {String(batch.status || "Active").replaceAll("_", " ")}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Action",
      sortable: false,
      searchable: false,
      render: (batch) => (
        <div className="batch-directory-actions">
          <button
            type="button"
            className="batch-directory-action edit"
            onClick={async () => {
              const name = window.prompt("Batch name", batch.name);
              if (name === null) return;
              try {
                await updateBatch(batch.id, { name });
                await loadBatches();
              } catch (error) {
                alert(error?.response?.data?.message || "Could not update batch");
              }
            }}
          >
            Edit
          </button>
          <button
            type="button"
            className="batch-directory-action delete"
            onClick={() => handleDelete(batch.id)}
            aria-label={`Delete ${batch.name}`}
          >
            Delete
          </button>
        </div>
      ),
    },
  ];

  const studentCount = batches.reduce(
    (total, batch) => total + Number(batch.student_count || 0),
    0,
  );
  const courseCount = new Set(
    batches.map((batch) => batch.course_name).filter(Boolean),
  ).size;

  if (loading) {
    return (
      <div className="page batch-directory-page">
        <div className="batch-loading" role="status">Loading your batches…</div>
      </div>
    );
  }

  return (
    <div className="page institute-directory-page batch-directory-page">
      <header className="directory-hero batch-directory-hero">
        <div>
          <span className="directory-eyebrow">CLASS MANAGEMENT</span>
          <h1>Batches</h1>
          <p>Manage class schedules and batch enrollment.</p>
        </div>
        <Link className="directory-primary-action" to="/institute/batches/create">
          <Plus size={17} />
          Create batch
        </Link>
      </header>

      <section className="directory-stat-grid" aria-label="Batch summary">
        <article className="directory-stat-card">
          <span className="directory-stat-icon blue"><Layers size={19} /></span>
          <span><small>Total batches</small><strong>{batches.length.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="directory-stat-arrow" />
        </article>
        <article className="directory-stat-card">
          <span className="directory-stat-icon green"><Users size={19} /></span>
          <span><small>Students enrolled</small><strong>{studentCount.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="directory-stat-arrow" />
        </article>
        <article className="directory-stat-card">
          <span className="directory-stat-icon violet"><BookOpen size={19} /></span>
          <span><small>Courses represented</small><strong>{courseCount.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="directory-stat-arrow" />
        </article>
      </section>

      <section className="directory-table-panel">
        <div className="directory-table-heading">
          <div>
            <h2>Class batches</h2>
            <p>Review enrollment, schedules, and course assignments.</p>
          </div>
          <span className="directory-record-count">{batches.length.toLocaleString("en-IN")} batches</span>
        </div>
        <DataTable
          columns={columns}
          rows={batches}
          rowKey={(batch) => batch.id}
          emptyMessage="No batches found. Create your first batch to get started."
          searchPlaceholder="Search batches..."
          className="directory-data-table"
          cardClassName="directory-table-card"
          tableClassName="batch-directory-table"
        />
      </section>
    </div>
  );
}
