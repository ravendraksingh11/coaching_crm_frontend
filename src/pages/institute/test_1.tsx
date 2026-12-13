import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import JoditEditor from "jodit-react";
import {
  CirclePlus,
  FileUp,
  Library,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  createTest,
  getBatches,
  getCourses,
  getInstituteTest,
  getInstituteQuestionBank,
  getStudents,
  saveInstituteTestDraft,
  updateInstituteTest,
} from "../../api/institute.api";
import QuestionImportWizard from "../../components/QuestionImportWizard";

const makeQuestion = () => ({
  key: `question-${Date.now()}-${Math.random()}`,
  question: "",
  optionA: "",
  optionB: "",
  optionC: "",
  optionD: "",
  correctOption: "A",
  marks: 1,
});

const initialForm = {
  title: "",
  description: "",
  totalMarks: "",
  durationMinutes: "",
  testDate: "",
  dueDate: "",
  resultDeclarationDate: "",
  screenRecording: false,
  autoSubmitOnLeave: false,
  courseId: "",
  batchId: "",
  studentId: "",
};

function hasQuestionContent(content) {
  const document = new DOMParser().parseFromString(String(content || ""), "text/html");
  return Boolean(document.body.textContent.trim() || document.body.querySelector("img[src]"));
}

function questionPreview(content) {
  const document = new DOMParser().parseFromString(String(content || ""), "text/html");
  return document.body.textContent.replace(/\s+/g, " ").trim();
}

export default function TestCreateOne() {
  const navigate = useNavigate();
  const location = useLocation();
  const editorSectionRef = useRef(null);
  const [form, setForm] = useState(initialForm);
  const [questions, setQuestions] = useState([]);
  const [questionEditorOpen, setQuestionEditorOpen] = useState(false);
  const [batches, setBatches] = useState([]);
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draftId, setDraftId] = useState(null);
  const [editingTestId, setEditingTestId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [questionBankOpen, setQuestionBankOpen] = useState(false);
  const [questionBankSearch, setQuestionBankSearch] = useState("");
  const [questionBankCourseId, setQuestionBankCourseId] = useState("");
  const [questionBankResults, setQuestionBankResults] = useState([]);
  const [questionBankLoading, setQuestionBankLoading] = useState(false);
  const [questionBankError, setQuestionBankError] = useState("");
  const [questionImportOpen, setQuestionImportOpen] = useState(false);

  const editorConfig = useMemo(
    () => ({
      readonly: false,
      height: 220,
      placeholder: "Write your question here...",
      toolbarAdaptive: false,
      buttons: [
        "bold",
        "italic",
        "underline",
        "|",
        "ul",
        "ol",
        "|",
        "link",
        "|",
        "undo",
        "redo",
      ],
    }),
    [],
  );

  useEffect(() => {
    let active = true;
    Promise.all([getBatches(), getStudents(), getCourses()])
      .then(([batchResponse, studentResponse, courseResponse]) => {
        if (!active) return;
        setBatches(batchResponse.data || []);
        setStudents(studentResponse.data || []);
        setCourses(courseResponse.data || []);
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || "Could not load assignment options.");
        }
      })
      .finally(() => {
        if (active) setLoadingOptions(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const testId = location.state?.editTestId;
    if (!testId) return undefined;
    let active = true;
    getInstituteTest(testId)
      .then(({ data: test }) => {
        if (!active) return;
        const assignment = test.assignments?.[0] || {};
        const loadedQuestions = (test.questions || []).map((question) => ({
          id: question.id,
          key: `question-${question.id}`,
          question: question.question || "",
          optionA: question.option_a || "",
          optionB: question.option_b || "",
          optionC: question.option_c || "",
          optionD: question.option_d || "",
          correctOption: question.correct_option || "A",
          marks: question.marks ?? 1,
          metadata: question.metadata || {},
        }));
        setForm({
          title: test.title || "",
          description: test.description || "",
          totalMarks: String(test.total_marks ?? ""),
          durationMinutes: test.duration_minutes ? String(test.duration_minutes) : "",
          testDate: test.test_date ? String(test.test_date).slice(0, 10) : "",
          dueDate: assignment.dueDate ? String(assignment.dueDate).slice(0, 10) : "",
          resultDeclarationDate: test.result_declaration_date
            ? String(test.result_declaration_date).slice(0, 10)
            : "",
          screenRecording: false,
          autoSubmitOnLeave: Boolean(test.auto_submit_on_leave),
          courseId: test.course_id || "",
          batchId: assignment.batchId || "",
          studentId: assignment.studentId || "",
        });
        setQuestions(loadedQuestions);
        setQuestionEditorOpen(loadedQuestions.length > 0);
        setDraftId(test.status === "DRAFT" ? test.id : null);
        setEditingTestId(test.status === "DRAFT" ? null : test.id);
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || "Could not load test for editing.");
        }
      })
      .finally(() => {
        if (active) navigate(location.pathname, { replace: true, state: null });
      });
    return () => {
      active = false;
    };
  }, [location.pathname, location.state?.editTestId, navigate]);

  useEffect(() => {
    if (questionEditorOpen) {
      editorSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [questionEditorOpen]);

  useEffect(() => {
    if (!questionBankOpen) return undefined;
    let active = true;
    const timeout = window.setTimeout(async () => {
      try {
        const result = await getInstituteQuestionBank({
          search: questionBankSearch.trim(),
          courseId: questionBankCourseId,
        });
        if (active) setQuestionBankResults(result.data || []);
      } catch (requestError) {
        if (active) {
          setQuestionBankError(
            requestError.response?.data?.message || "Could not load institute questions.",
          );
        }
      } finally {
        if (active) setQuestionBankLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [questionBankOpen, questionBankSearch, questionBankCourseId]);

  function openQuestionEditor() {
    setNotice("");
    setQuestionEditorOpen(true);
    setQuestions((current) => (current.length ? current : [makeQuestion()]));
  }

  function openQuestionBank() {
    setNotice("");
    setQuestionBankSearch("");
    setQuestionBankCourseId(form.courseId);
    setQuestionBankResults([]);
    setQuestionBankError("");
    setQuestionBankLoading(true);
    setQuestionBankOpen(true);
  }

  function openQuestionImport() {
    setNotice("");
    setError("");
    setQuestionImportOpen(true);
  }

  function addImportedQuestions(importedQuestions) {
    const newQuestions = importedQuestions.map((question) => ({
      ...makeQuestion(),
      ...question,
    }));
    setQuestions((current) => [...current, ...newQuestions]);
    setForm((current) => ({
      ...current,
      totalMarks: String(
        questions.reduce((total, question) => total + Number(question.marks || 0), 0) +
          newQuestions.reduce((total, question) => total + Number(question.marks || 0), 0),
      ),
    }));
    setQuestionEditorOpen(true);
    setNotice(`${importedQuestions.length} approved question${importedQuestions.length === 1 ? "" : "s"} added. Review the questions before saving.`);
  }

  function addBankQuestion(bankQuestion) {
    const question = makeQuestion();
    question.question = bankQuestion.question || "";
    question.optionA = bankQuestion.option_a || "";
    question.optionB = bankQuestion.option_b || "";
    question.optionC = bankQuestion.option_c || "";
    question.optionD = bankQuestion.option_d || "";
    question.correctOption = bankQuestion.correct_option || "A";
    question.marks = Number(bankQuestion.marks) || 1;
    question.metadata = {
      ...(bankQuestion.metadata || {}),
      sectionTitle: bankQuestion.section_title || bankQuestion.metadata?.sectionTitle || "",
      sourcePage: bankQuestion.source_page ?? bankQuestion.metadata?.sourcePage ?? null,
      sourceType: bankQuestion.source_type || "",
      boardName: bankQuestion.board_name || "",
      classLevel: bankQuestion.class_level || "",
      subjectName: bankQuestion.subject_name || "",
    };
    setQuestions((current) => [...current, question]);
    setQuestionEditorOpen(true);
    setQuestionBankOpen(false);
    setQuestionBankError("");
  }

  async function saveDraft() {
    if (saving || !canSaveDraft) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const totalMarks = Number(form.totalMarks);
      const durationMinutes = Number(form.durationMinutes);
      const result = await saveInstituteTestDraft(draftId, {
        ...form,
        title: form.title.trim() || "Untitled draft",
        totalMarks: Number.isInteger(totalMarks) && totalMarks >= 0 ? totalMarks : 0,
        durationMinutes:
          Number.isInteger(durationMinutes) && durationMinutes > 0
            ? durationMinutes
            : null,
        courseId: form.courseId || null,
        batchId: form.batchId || null,
        studentId: form.studentId || null,
        screenRecording: false,
        questions: questions.map((question) => ({
          ...question,
          contentType: "QUESTION",
        })),
      });
      setDraftId(result.data.id);
      setNotice("Draft saved to the database.");
    } catch (saveError) {
      setError(
        saveError.response?.data?.message || saveError.message || "Could not save this draft.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!form.batchId && !form.studentId) {
      setError("Assign the test to a batch or an individual student.");
      return;
    }
    if (
      !questions.length ||
      questions.some(
        (question) =>
          !hasQuestionContent(question.question) ||
          !question.optionA.trim() ||
          !question.optionB.trim() ||
          !question.optionC.trim() ||
          !question.optionD.trim(),
      )
    ) {
      setError("Add at least one question and complete its content and all four options.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        totalMarks: Number(form.totalMarks),
        durationMinutes: form.durationMinutes ? Number(form.durationMinutes) : null,
        screenRecording: false,
        courseId: form.courseId,
        batchId: form.batchId || null,
        studentId: form.studentId || null,
        questions: questions.map((question) => ({
          id: question.id,
          contentType: "QUESTION",
          question: question.question,
          optionA: question.optionA,
          optionB: question.optionB,
          optionC: question.optionC,
          optionD: question.optionD,
          correctOption: question.correctOption,
          marks: Number(question.marks),
          metadata: question.metadata || {},
        })),
      };
      if (draftId || editingTestId) {
        await updateInstituteTest(draftId || editingTestId, payload);
      } else {
        await createTest(payload);
      }
      window.alert("Test created and assigned.");
      navigate("/institute/tests");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not create test.");
    } finally {
      setSaving(false);
    }
  }

  const totalQuestionMarks = questions.reduce(
    (total, question) => total + Number(question.marks || 0),
    0,
  );
  const canSaveDraft =
    Boolean(form.title.trim() && form.courseId) &&
    Number.isInteger(Number(form.totalMarks)) &&
    Number(form.totalMarks) >= 1 &&
    Number.isInteger(Number(form.durationMinutes)) &&
    Number(form.durationMinutes) >= 1;

  return (
    <div className="page test-create-one">
      <header className="page-header">
        <div>
          <h1>{draftId || editingTestId ? "Edit test" : "Create test"}</h1>
          <p>Set up your test, add questions, and assign it to students.</p>
        </div>
        <Link className="button-link secondary-link" to="/institute/tests">
          Back to tests
        </Link>
      </header>

      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="test-create-notice" role="status">{notice}</div>}

      {questionBankOpen && (
        <div
          className="question-bank-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setQuestionBankOpen(false);
          }}
        >
          <section
            className="question-bank-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="question-bank-title"
          >
            <header className="question-bank-header">
              <div>
                <h2 id="question-bank-title">Question Bank</h2>
                <p>Search previous tests and imported institute questions.</p>
              </div>
              <button
                type="button"
                className="question-bank-close"
                aria-label="Close question bank"
                onClick={() => setQuestionBankOpen(false)}
              >
                <X size={20} />
              </button>
            </header>
            <div className="question-bank-filters">
              <label>
                Search questions
                <span className="question-bank-search-field">
                  <Search size={18} aria-hidden="true" />
                  <input
                    autoFocus
                    type="search"
                    placeholder="Type a question or test name..."
                    value={questionBankSearch}
                    onChange={(event) => {
                      setQuestionBankSearch(event.target.value);
                      setQuestionBankLoading(true);
                      setQuestionBankError("");
                    }}
                  />
                </span>
              </label>
              <label>
                Filter by course
                <select
                  value={questionBankCourseId}
                  onChange={(event) => {
                    setQuestionBankCourseId(event.target.value);
                    setQuestionBankLoading(true);
                    setQuestionBankError("");
                  }}
                >
                  <option value="">All courses</option>
                  {courses.map((course) => (
                    <option value={course.id} key={course.id}>{course.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="question-bank-results" aria-live="polite">
              {questionBankLoading && (
                <p className="question-bank-empty" role="status">Finding matching questions…</p>
              )}
              {questionBankError && <p className="error" role="alert">{questionBankError}</p>}
              {!questionBankLoading && !questionBankError && questionBankResults.length === 0 && (
                <p className="question-bank-empty">
                  {questionBankSearch.trim()
                    ? "No questions match your search."
                    : "No questions found for this course yet."}
                </p>
              )}
              {!questionBankLoading && !questionBankError && questionBankResults.map((item) => {
                const isReusable =
                  item.question_type === "MCQ" &&
                  ["A", "B", "C", "D"].includes(item.correct_option) &&
                  [item.option_a, item.option_b, item.option_c, item.option_d].every(
                    (option) => typeof option === "string" && option.trim(),
                  ) &&
                  !(item.internal_choices || []).length;
                return (
                  <button
                    type="button"
                    className="question-bank-result"
                    key={item.id}
                    onClick={() => addBankQuestion(item)}
                    disabled={!isReusable}
                    title={!isReusable ? "This saved item does not meet the current test editor's MCQ requirements." : undefined}
                  >
                    <strong>{questionPreview(item.question) || "Question with attached content"}</strong>
                    {item.option_a && item.option_b && (
                      <span className="question-bank-options">
                        A. {item.option_a} <span>·</span> B. {item.option_b}
                      </span>
                    )}
                    <span className="question-bank-source">
                      {item.course_name || "No course"} · {item.source_test_title} · {item.marks} {Number(item.marks) === 1 ? "mark" : "marks"}
                    </span>
                    {(item.board_name || item.class_level || item.subject_name) && (
                      <span className="question-bank-source">
                        {[item.board_name, item.class_level, item.subject_name].filter(Boolean).join(" · ")}
                      </span>
                    )}
                    {item.section_title && <span className="question-bank-source">{item.section_title}</span>}
                    <span className="question-bank-add">
                      {isReusable ? "Add question" : `${item.question_type} · not ready for the current MCQ editor`}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {questionImportOpen && (
        <QuestionImportWizard
          courseId={form.courseId}
          courses={courses}
          currentQuestions={questions}
          onClose={() => setQuestionImportOpen(false)}
          onImportCurrent={addImportedQuestions}
          onBankImported={(result) => {
            setNotice(`${result.importedCount} approved question${result.importedCount === 1 ? "" : "s"} saved to the Question Bank.`);
          }}
        />
      )}

      <form onSubmit={submit} className="test-create-one-form">
        <section className="dashboard-card test-create-one-details">
          <div className="test-create-one-heading">
            <span className="test-create-one-step">Part 1</span>
            <h2>Test details</h2>
            <p>Add the test name, schedule, and scoring details.</p>
          </div>
          <div className="form-grid">
            <label>
              Test title
              <input
                required
                value={form.title}
                placeholder="e.g. Mathematics — Unit 1"
                onChange={(event) => setForm({ ...form, title: event.target.value })}
              />
            </label>
            <label>
              Description
              <input
                value={form.description}
                placeholder="Add a short description"
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </label>
            <label>
              Course
              <select
                required
                value={form.courseId}
                disabled={loadingOptions}
                onChange={(event) => setForm({ ...form, courseId: event.target.value })}
              >
                <option value="">Select a course</option>
                {courses.map((course) => (
                  <option value={course.id} key={course.id}>{course.name}</option>
                ))}
              </select>
            </label>
            <label>
              Total marks
              <input
                required
                type="number"
                min="1"
                value={form.totalMarks}
                placeholder="e.g. 50"
                onChange={(event) => setForm({ ...form, totalMarks: event.target.value })}
              />
            </label>
            <label>
              Duration (minutes)
              <input
                required
                type="number"
                min="1"
                value={form.durationMinutes}
                placeholder="e.g. 60"
                onChange={(event) =>
                  setForm({ ...form, durationMinutes: event.target.value })
                }
              />
            </label>
            <label>
              Test date
              <input
                type="date"
                value={form.testDate}
                onChange={(event) => setForm({ ...form, testDate: event.target.value })}
              />
            </label>
            <label>
              Due date
              <input
                type="date"
                value={form.dueDate}
                onChange={(event) => setForm({ ...form, dueDate: event.target.value })}
              />
            </label>
            <label>
              Result declaration date
              <input
                type="date"
                value={form.resultDeclarationDate}
                onChange={(event) =>
                  setForm({ ...form, resultDeclarationDate: event.target.value })
                }
              />
            </label>
          </div>
        </section>

        <section className="dashboard-card test-create-one-details">
          <div className="test-create-one-heading">
            <span className="test-create-one-step">Part 2</span>
            <h2>Assign test</h2>
            <p>Choose a batch or assign the test to one student.</p>
          </div>
          <div className="form-grid">
            <label>
              Assign batch
              <select
                value={form.batchId}
                disabled={loadingOptions}
                onChange={(event) => setForm({ ...form, batchId: event.target.value })}
              >
                <option value="">Select a batch</option>
                {batches.map((batch) => (
                  <option value={batch.id} key={batch.id}>{batch.name}</option>
                ))}
              </select>
            </label>
            <label>
              Or individual student
              <select
                value={form.studentId}
                disabled={loadingOptions}
                onChange={(event) => setForm({ ...form, studentId: event.target.value })}
              >
                <option value="">Select a student</option>
                {students.map((student) => (
                  <option value={student.id} key={student.id}>
                    {student.name} ({student.admission_number})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="test-create-one-settings">
            <label>
              <input
                type="checkbox"
                checked={form.screenRecording}
                disabled
              />
              <span><strong>Require screen recording</strong><small>Currently unavailable.</small></span>
            </label>
            <label>
              <input
                type="checkbox"
                checked={form.autoSubmitOnLeave}
                onChange={(event) =>
                  setForm({ ...form, autoSubmitOnLeave: event.target.checked })
                }
              />
              <span><strong>Auto-submit on leave</strong><small>Submit if the student leaves the test tab.</small></span>
            </label>
          </div>
        </section>

        {questionEditorOpen && (
          <div className="test-create-one-editor" ref={editorSectionRef}>
            {questions.map((question, index) => (
              <section className="test-create-one-question-card" key={question.key}>
                <div className="test-create-one-question-title">
                  <div>
                    <span>Question {index + 1}</span>
                    <h3>Question content</h3>
                  </div>
                  <button
                    type="button"
                    className="danger-button"
                    aria-label={`Delete question ${index + 1}`}
                    onClick={() =>
                      setQuestions((current) =>
                        current.filter((item) => item.key !== question.key),
                      )
                    }
                  >
                    <Trash2 size={16} /> Delete
                  </button>
                </div>
                <JoditEditor
                  value={question.question}
                  config={editorConfig}
                  onBlur={(content) =>
                    setQuestions((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, question: content } : item,
                      ),
                    )
                  }
                />
                <div className="form-grid">
                  {["optionA", "optionB", "optionC", "optionD"].map((key, optionIndex) => (
                    <label key={key}>
                      Option {String.fromCharCode(65 + optionIndex)}
                      <input
                        required
                        placeholder={`Enter option ${String.fromCharCode(65 + optionIndex)}`}
                        value={question[key]}
                        onChange={(event) =>
                          setQuestions((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, [key]: event.target.value }
                                : item,
                            ),
                          )
                        }
                      />
                    </label>
                  ))}
                  <label>
                    Correct answer
                    <select
                      value={question.correctOption}
                      onChange={(event) =>
                        setQuestions((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, correctOption: event.target.value }
                              : item,
                          ),
                        )
                      }
                    >
                      {["A", "B", "C", "D"].map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Marks
                    <input
                      type="number"
                      min="1"
                      value={question.marks}
                      onChange={(event) =>
                        setQuestions((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, marks: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </label>
                </div>
              </section>
            ))}
            <button
              type="button"
              className="test-create-one-add-question"
              onClick={() => setQuestions((current) => [...current, makeQuestion()])}
            >
              <Plus size={18} /> Add another question
            </button>
          </div>
        )}

        <section className="test-create-one-question-section">
          <h2>Add Questions</h2>
          <div className="test-create-one-options">
            <button type="button" className="test-create-one-option" onClick={openQuestionEditor}>
              <CirclePlus aria-hidden="true" size={34} strokeWidth={1.8} />
              <strong>Create Question</strong>
              <span>Write manually</span>
            </button>
            <button
              type="button"
              className="test-create-one-option"
              onClick={openQuestionBank}
            >
              <Library aria-hidden="true" size={34} strokeWidth={1.8} />
              <strong>Question Bank</strong>
              <span>Reuse questions</span>
            </button>
            <button
              type="button"
              className="test-create-one-option"
              onClick={openQuestionImport}
            >
              <FileUp aria-hidden="true" size={34} strokeWidth={1.8} />
              <strong>Import Questions</strong>
              <span>PDF / Word / Excel</span>
            </button>
            <button
              type="button"
              className="test-create-one-option"
              onClick={() => setNotice("AI question generation will be available soon.")}
            >
              <Sparkles aria-hidden="true" size={34} strokeWidth={1.8} />
              <strong>AI Generate</strong>
              <span>Generate questions</span>
            </button>
          </div>

        </section>

        <footer className="test-create-one-footer">
          <div className="test-create-one-summary">
            <span>{questions.length} {questions.length === 1 ? "Question" : "Questions"} · {totalQuestionMarks} Marks</span>
            {questions.length > 0 && <strong className="is-complete">Ready</strong>}
          </div>
          {!canSaveDraft && (
            <p className="test-create-one-draft-hint">
              Complete the required Part 1 fields to save this draft.
            </p>
          )}
          <div className="test-create-one-actions">
            <button
              type="button"
              className="test-create-one-draft"
              onClick={saveDraft}
              disabled={saving || !canSaveDraft}
            >
              Save as Draft
            </button>
            <button type="submit" disabled={saving}>
              {saving ? "Creating…" : "Create and assign test"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
