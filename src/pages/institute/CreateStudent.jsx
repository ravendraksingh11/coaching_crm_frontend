import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  GraduationCap,
  Info,
  UserPlus,
} from "lucide-react";
import {
  createStudent,
  getBatches,
  getNextAdmissionNumber,
  getStudents,
  updateStudent,
} from "../../api/institute.api";

const emptyForm = {
  name: "",
  email: "",
  phone: "",
  password: "",
  admissionNumber: "",
  fatherName: "",
  motherName: "",
  dateOfBirth: "",
  batchId: "",
  feePaying: false,
  feeFrequency: "ONE_TIME",
  feeAmount: "",
};

export default function CreateStudent() {
  const navigate = useNavigate();
  const { studentId } = useParams();
  const isEditing = Boolean(studentId);
  const [form, setForm] = useState(emptyForm);
  const [batches, setBatches] = useState([]);
  const [admissionNumberError, setAdmissionNumberError] = useState("");
  const [loadingAdmissionNumber, setLoadingAdmissionNumber] = useState(true);

  useEffect(() => {
    getBatches()
      .then((result) => setBatches(result.data || []))
      .catch((error) => {
        alert(error.response?.data?.message || "Could not load batches");
      });
    const loadStudentForm = isEditing
      ? getStudents().then((result) => {
        const student = (result.data || []).find(
          (record) => record.id === studentId,
        );
        if (!student) throw new Error("Student not found");
        setForm((current) => ({
          ...current,
          name: student.name || "",
          email: student.email || "",
          phone: student.phone || "",
          admissionNumber: student.admission_number || "",
          fatherName: student.father_name || "",
          motherName: student.mother_name || "",
          dateOfBirth: student.date_of_birth
            ? String(student.date_of_birth).slice(0, 10)
            : "",
        }));
      })
      : getNextAdmissionNumber().then((result) => {
        setForm((current) => ({
          ...current,
          admissionNumber: result.data.admissionNumber,
        }));
      });
    loadStudentForm
      .catch((error) => {
        setAdmissionNumberError(
          error.response?.data?.message ||
          error.message ||
          "Could not load student form",
        );
      })
      .finally(() => setLoadingAdmissionNumber(false));
  }, [isEditing, studentId]);

  function handleChange(event) {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      if (isEditing) {
        await updateStudent(studentId, {
          name: form.name,
          phone: form.phone || null,
          admissionNumber: form.admissionNumber,
          fatherName: form.fatherName || null,
          motherName: form.motherName || null,
          dateOfBirth: form.dateOfBirth || null,
        });
        alert("Student updated successfully");
      } else {
        await createStudent({ ...form, batchId: form.batchId || null });
        alert("Student created successfully");
      }
      navigate("/institute/students");
    } catch (error) {
      if (
        !isEditing &&
        error.response?.status === 409 &&
        error.response?.data?.message?.includes("Admission number")
      ) {
        setLoadingAdmissionNumber(true);
        getNextAdmissionNumber()
          .then((result) => {
            setForm((current) => ({
              ...current,
              admissionNumber: result.data.admissionNumber,
            }));
            setAdmissionNumberError(
              "The suggested number was just used. A new number has been filled in; submit again.",
            );
          })
          .catch((nextError) => {
            setAdmissionNumberError(
              nextError.response?.data?.message ||
              "Could not generate an admission number",
            );
          })
          .finally(() => setLoadingAdmissionNumber(false));
      } else {
        alert(
          error.response?.data?.message ||
          (isEditing
            ? "Failed to update student"
            : "Failed to create student"),
        );
      }
    }
  }

  return (
    <div className="page student-entry-page">
      <header className="student-entry-header">
        <div className="student-entry-title">
          <span className="student-entry-eyebrow">STUDENT MANAGEMENT</span>
          <h1>{isEditing ? "Update student profile" : "Add a new student"}</h1>
          <p>
            {isEditing
              ? "Keep student and family details accurate and up to date."
              : "Create a student profile and get them started at your institute."}
          </p>
        </div>
        <Link className="student-entry-back" to="/institute/students">
          <ArrowLeft size={16} />
          All students
        </Link>
      </header>

      {admissionNumberError && (
        <div className="student-entry-error" role="alert">
          <Info size={17} />
          {admissionNumberError}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="student-entry-form"
        autoComplete="off"
      >
        <section className="student-entry-card">
          <div className="student-entry-section-heading">
            <span className="student-entry-section-icon">
              <GraduationCap size={19} />
            </span>
            <div>
              <h2>Student details</h2>
              <p>Basic information and account access.</p>
            </div>
            <span className="student-entry-section-step">01</span>
          </div>
          <div className="student-entry-fields">
            <label className="student-entry-field student-entry-field-wide">
              Student name <span className="student-entry-required">Required</span>
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Enter full name"
                autoComplete="name"
                required
              />
            </label>
            {!isEditing && (
              <label className="student-entry-field">
                Email address <span className="student-entry-required">Required</span>
                <input
                  name="email"
                  type="email"
                  autoComplete="off"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="student@example.com"
                  required
                />
              </label>
            )}
            <label className="student-entry-field">
              Phone number
              <input
                name="phone"
                type="tel"
                value={form.phone}
                onChange={handleChange}
                placeholder="Enter phone number"
                autoComplete="tel"
              />
            </label>
            {!isEditing && (
              <label className="student-entry-field">
                Temporary password <span className="student-entry-required">Required</span>
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Create a sign-in password"
                  required
                />
              </label>
            )}
            <label className="student-entry-field">
              Date of birth
              <input
                name="dateOfBirth"
                type="date"
                value={form.dateOfBirth}
                onChange={handleChange}
                autoComplete="bday"
              />
            </label>
          </div>
        </section>

        <section className="student-entry-card">
          <div className="student-entry-section-heading">
            <span className="student-entry-section-icon guardians">
              <UserPlus size={18} />
            </span>
            <div>
              <h2>Parent &amp; guardian</h2>
              <p>Add family contacts for the student record.</p>
            </div>
            <span className="student-entry-section-step">02</span>
          </div>
          <div className="student-entry-fields">
            <label className="student-entry-field">
              Father’s name
              <input
                name="fatherName"
                value={form.fatherName}
                onChange={handleChange}
                placeholder="Enter father’s name"
                autoComplete="off"
              />
            </label>
            <label className="student-entry-field">
              Mother’s name
              <input
                name="motherName"
                value={form.motherName}
                onChange={handleChange}
                placeholder="Enter mother’s name"
                autoComplete="off"
              />
            </label>
          </div>
        </section>

        <section className="student-entry-card">
          <div className="student-entry-section-heading">
            <span className="student-entry-section-icon enrollment">
              <Check size={18} />
            </span>
            <div>
              <h2>Enrollment &amp; fees</h2>
              <p>Assign an admission number, batch, and fee plan.</p>
            </div>
            <span className="student-entry-section-step">03</span>
          </div>
          <div className="student-entry-fields">
            <label className="student-entry-field">
              Admission number
              <input
                name="admissionNumber"
                value={form.admissionNumber}
                placeholder={
                  loadingAdmissionNumber ? "Generating number…" : "Admission number"
                }
                readOnly
                required
              />
              <small>Assigned automatically by your institute.</small>
            </label>
            {!isEditing && (
              <label className="student-entry-field">
                Batch
                <select
                  name="batchId"
                  value={form.batchId}
                  required={form.feePaying && form.feeFrequency === "MONTHLY"}
                  onChange={handleChange}
                >
                  <option value="">Select a batch</option>
                  {batches.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.name}
                      {batch.end_date
                        ? ` · ends ${String(batch.end_date).slice(0, 10)}`
                        : " · no end date"}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {!isEditing && (
            <div className="student-entry-fee-area">
              <label className="student-entry-fee-toggle">
                <input
                  type="checkbox"
                  name="feePaying"
                  checked={form.feePaying}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      feePaying: event.target.checked,
                    }))
                  }
                />
                <span className="student-entry-fee-toggle-copy">
                  <strong>Set up student fees now</strong>
                  <small>Enable this if the student will be paying fees.</small>
                </span>
              </label>

              {form.feePaying && (
                <div className="student-entry-fields student-entry-fee-fields">
                  <label className="student-entry-field">
                    Fee amount <span className="student-entry-required">Required</span>
                    <input
                      name="feeAmount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={form.feeAmount}
                      onChange={handleChange}
                      placeholder="Enter amount"
                    />
                  </label>
                  <label className="student-entry-field">
                    Payment schedule <span className="student-entry-required">Required</span>
                    <select
                      name="feeFrequency"
                      required
                      value={form.feeFrequency}
                      onChange={handleChange}
                    >
                      <option value="ONE_TIME">One-time payment</option>
                      <option value="MONTHLY">Monthly</option>
                    </select>
                  </label>
                  {form.feeFrequency === "MONTHLY" && (
                    <p className="student-entry-fee-note">
                      Monthly fees are due on the registration day of each
                      month and stop at the selected batch end date.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        <footer className="student-entry-footer">
          <p>Required fields are labeled above.</p>
          <div>
            <Link to="/institute/students">Cancel</Link>
            <button
              className="student-entry-submit"
              type="submit"
              disabled={loadingAdmissionNumber || !form.admissionNumber}
            >
              <Check size={17} />
              {isEditing ? "Save changes" : "Create student"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
