import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CreditCard,
  Layers,
  Plus,
  Users,
} from "lucide-react";
import { deleteStudent, getStudents } from "../../api/institute.api";
import DataTable from "../../components/DataTable";

export default function Students() {
  const [students, setStudents] = useState([]);

  const columns = [
    {
      key: "name",
      header: "Student",
      value: (student) => student.name,
      render: (student) => (
        <span className="student-directory-person">
          <span className="student-directory-avatar">
            {(student.name || "?")
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0])
              .join("")
              .toUpperCase()}
          </span>
          <strong>{student.name}</strong>
        </span>
      ),
    },
    {
      key: "admission_number",
      header: "Admission No.",
      value: (student) => student.admission_number,
    },
    { key: "email", header: "Email", value: (student) => student.email },
    {
      key: "phone",
      header: "Phone",
      value: (student) => student.phone || "-",
    },
    {
      key: "course",
      header: "Course",
      value: (student) => student.course_name || "-",
    },
    {
      key: "batch",
      header: "Batch",
      value: (student) => student.batch_name || "-",
    },
    {
      key: "fee_plan",
      header: "Fee plan",
      value: (student) =>
        student.fee_applicable
          ? `${student.fee_frequency === "MONTHLY" ? "Monthly" : "One-time"} · ₹${Number(student.fee_amount).toLocaleString("en-IN")}`
          : "Not paying",
    },
    {
      key: "actions",
      header: "Actions",
      sortable: false,
      searchable: false,
      render: (student) => (
        <div className="student-directory-actions">
          <Link
            className="student-directory-action view"
            to={`/institute/students/${student.id}/record`}
          >
            View
          </Link>
          <Link
            className="student-directory-action edit"
            to={`/institute/students/${student.id}/edit`}
          >
            Edit
          </Link>
          <button
            type="button"
            className="student-directory-action delete"
            onClick={async () => {
              if (!window.confirm(`Delete ${student.name}?`)) return;
              try {
                await deleteStudent(student.id);
                await loadData();
              } catch (error) {
                alert(
                  error.response?.data?.message || "Could not delete student",
                );
              }
            }}
            aria-label={`Delete ${student.name}`}
          >
            Delete
          </button>
        </div>
      ),
    },
  ];

  async function loadData() {
    try {
      const result = await getStudents();
      if (result.success) setStudents(result.data);
    } catch (error) {
      console.error(error);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const feePayingCount = students.filter(
    (student) => student.fee_applicable,
  ).length;
  const batchCount = new Set(
    students.map((student) => student.batch_name).filter(Boolean),
  ).size;

  return (
    <div className="page institute-directory-page student-directory-page">
      <header className="directory-hero">
        <div>
          <span className="directory-eyebrow">LEARNER MANAGEMENT</span>
          <h1>Students</h1>
          <p>Keep student profiles, enrollment, and fee plans in one place.</p>
        </div>
        <Link className="directory-primary-action" to="/institute/students/create">
          <Plus size={17} />
          Add student
        </Link>
      </header>

      <section className="directory-stat-grid" aria-label="Student summary">
        <article className="directory-stat-card">
          <span className="directory-stat-icon blue"><Users size={19} /></span>
          <span><small>Total students</small><strong>{students.length.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="directory-stat-arrow" />
        </article>
        <article className="directory-stat-card">
          <span className="directory-stat-icon green"><CreditCard size={19} /></span>
          <span><small>Fee plans</small><strong>{feePayingCount.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="directory-stat-arrow" />
        </article>
        <article className="directory-stat-card">
          <span className="directory-stat-icon violet"><Layers size={19} /></span>
          <span><small>Batches represented</small><strong>{batchCount.toLocaleString("en-IN")}</strong></span>
          <ArrowUpRight size={16} className="directory-stat-arrow" />
        </article>
      </section>

      <section className="directory-table-panel">
        <div className="directory-table-heading">
          <div>
            <h2>All students</h2>
            <p>Search and manage your institute’s student records.</p>
          </div>
          <span className="directory-record-count">
            {students.length.toLocaleString("en-IN")} records
          </span>
        </div>
        <DataTable
          columns={columns}
          rows={students}
          rowKey={(student) => student.id}
          emptyMessage="No students found. Add your first student to get started."
          searchPlaceholder="Search by name, admission number, or email..."
          className="directory-data-table"
          cardClassName="directory-table-card"
          tableClassName="student-directory-table"
        />
      </section>
    </div>
  );
}
