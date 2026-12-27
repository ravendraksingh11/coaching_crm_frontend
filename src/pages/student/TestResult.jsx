import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  CircleHelp,
  ClipboardCheck,
  XCircle,
} from "lucide-react";
import { getAssignedTestResult } from "../../api/institute.api";
import QuestionContent from "../../components/QuestionContent";

const optionLabel = (question, option) => {
  if (!option) return "Not answered";
  const text = question[`option_${option.toLowerCase()}`];
  return text ? `${option}. ${text}` : option;
};

export default function TestResult() {
  const { id } = useParams();
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    getAssignedTestResult(id).then((response) => setResult(response.data)).catch((e) => setError(e.response?.data?.message || "Could not load test result"));
  }, [id]);

  if (error) {
    return (
      <div className="page student-result-page">
        <div className="student-portal-alert" role="alert">{error}</div>
        <Link className="student-result-back" to="/student/tests">
          <ArrowLeft size={16} /> Back to tests
        </Link>
      </div>
    );
  }
  if (!result) {
    return (
      <div className="student-result-page student-portal-loading" role="status">
        Loading your result…
      </div>
    );
  }
  const percent = Number(result.percentage || 0);
  const progress = Math.min(100, Math.max(0, percent));
  const correctCount = result.questions.filter((question) => question.is_correct).length;
  const unansweredCount = result.questions.filter((question) => !question.selected_option).length;

  return (
    <div className="page student-result-page student-portal-page">
      <header className="student-result-header">
        <div>
          <span className="student-portal-eyebrow">ASSESSMENT REVIEW</span>
          <h1>{result.title}</h1>
          <p>Review your answers and see how you did on each question.</p>
        </div>
        <Link className="student-result-back" to="/student/tests">
          <ArrowLeft size={16} /> Back to tests
        </Link>
      </header>

      <section className="student-result-summary" aria-label="Test result summary">
        <div
          className="student-result-score-ring"
          role="img"
          aria-label={`Score ${percent.toFixed(1)} percent`}
          style={{ "--result-progress": `${progress}%` }}
        >
          <div>
            <strong>{percent.toFixed(1)}%</strong>
            <span>score</span>
          </div>
        </div>
        <div className="student-result-score-copy">
          <span className="student-result-score-eyebrow"><Award size={16} /> YOUR RESULT</span>
          <h2>{result.marks_obtained} <span>/ {result.total_marks} marks</span></h2>
          <p>
            {result.submitted_at
              ? `Submitted ${new Date(result.submitted_at).toLocaleString()}`
              : "Submission recorded"}
          </p>
        </div>
        <div className="student-result-summary-stats">
          <div><CheckCircle2 size={17} /><span><strong>{correctCount}</strong><small>Correct</small></span></div>
          <div><CircleHelp size={17} /><span><strong>{unansweredCount}</strong><small>Unanswered</small></span></div>
          <div><ClipboardCheck size={17} /><span><strong>{result.questions.length}</strong><small>Questions</small></span></div>
        </div>
      </section>

      <div className="student-result-section-heading">
        <div>
          <span className="student-portal-eyebrow">QUESTION-BY-QUESTION</span>
          <h2>Answer review</h2>
        </div>
      </div>

      <div className="student-result-questions">
        {result.questions.map((question, index) => {
          const unanswered = !question.selected_option;
          const correct = Boolean(question.is_correct);
          const state = unanswered ? "unanswered" : correct ? "correct" : "incorrect";
          return (
            <article className={`student-result-question ${state}`} key={question.id}>
              <header>
                <span className="student-result-question-number">
                  Question {index + 1}
                </span>
                <span className={`student-result-question-status ${state}`}>
                  {unanswered ? <CircleHelp size={15} /> : correct ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                  {unanswered ? "Not answered" : correct ? "Correct" : "Incorrect"}
                </span>
              </header>
              <div className="student-result-question-content">
                <QuestionContent content={question.question} />
              </div>
              <div className="student-result-answers">
                <div className={`student-result-answer ${correct ? "is-correct" : ""}`}>
                  <span>Your answer</span>
                  <strong>{optionLabel(question, question.selected_option)}</strong>
                </div>
                <div className="student-result-answer is-correct">
                  <span>Correct answer</span>
                  <strong>{optionLabel(question, question.correct_option)}</strong>
                </div>
              </div>
              <footer>
                <span>Marks earned</span>
                <strong>{question.marks_earned} / {question.marks}</strong>
              </footer>
            </article>
          );
        })}
      </div>
    </div>
  );
}
