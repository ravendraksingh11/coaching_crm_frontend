import { useEffect, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { ArrowDown, ArrowUp, FileUp, LoaderCircle, Trash2, X } from "lucide-react";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  checkQuestionImportDuplicates,
  extractLegacyDocText,
  importApprovedQuestionBankItems,
} from "../api/institute.api";
import {
  hasMalformedDevanagariText,
  inferSpreadsheetMapping,
  isPlausibleOcrReplacement,
  mapSpreadsheetRows,
  normalizeImportedQuestion,
  parseQuestionPages,
  validateImportCandidate,
} from "../utils/questionImport";

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PDF_PAGES = 50;
const MAX_QUESTIONS = 200;
const OCR_PAGE_TIMEOUT_MS = 60_000;
const IMPORT_FIELDS = [
  ["question", "Question text"],
  ["optionA", "Option A"],
  ["optionB", "Option B"],
  ["optionC", "Option C"],
  ["optionD", "Option D"],
  ["answer", "Correct answer"],
  ["marks", "Marks"],
  ["section", "Section"],
  ["internalChoice", "Internal choice"],
];

function cellText(value) {
  if (value == null) return "";
  if (typeof value === "object") {
    if (Array.isArray(value.richText)) {
      return value.richText.map((item) => item.text || "").join("");
    }
    if (value.text != null) return String(value.text);
    if (value.result != null) return String(value.result);
  }
  return String(value).trim();
}

function pdfPageText(items) {
  let text = "";
  let previousY = null;
  for (const item of items) {
    if (!item.str) continue;
    const y = item.transform?.[5];
    if (previousY != null && typeof y === "number" && Math.abs(y - previousY) > 3) {
      text += "\n";
    } else if (text && !text.endsWith("\n")) {
      text += " ";
    }
    text += item.str;
    if (item.hasEOL) text += "\n";
    previousY = y;
  }
  return text.trim();
}

async function recognizeWithTimeout(worker, source, description) {
  let timeoutId;
  try {
    return await Promise.race([
      worker.recognize(source),
      new Promise((_, reject) => {
        timeoutId = window.setTimeout(
          () => reject(new Error(`OCR timed out on ${description}. Try a clearer scan or split the document into smaller files.`)),
          OCR_PAGE_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function getHtmlTextLines(html) {
  const document = new DOMParser().parseFromString(html, "text/html");
  const lines = [];
  for (const element of Array.from(document.body.children)) {
    if (element.tagName === "TABLE") {
      for (const row of Array.from(element.querySelectorAll("tr"))) {
        lines.push(
          Array.from(row.querySelectorAll("th,td"))
            .map((cell) => cell.textContent.trim())
            .join("\t"),
        );
      }
    } else if (element.tagName === "UL" || element.tagName === "OL") {
      for (const item of Array.from(element.querySelectorAll(":scope > li"))) {
        lines.push(item.textContent.trim());
      }
    } else {
      lines.push(element.textContent.trim());
    }
  }
  return {
    text: lines.filter(Boolean).join("\n"),
    document,
  };
}

export default function QuestionImportWizard({
  courseId,
  courses,
  currentQuestions,
  onClose,
  onImportCurrent,
  onBankImported,
}) {
  const [step, setStep] = useState("select");
  const [destination, setDestination] = useState("current");
  const [selectedCourseId, setSelectedCourseId] = useState(courseId || "");
  const [boardName, setBoardName] = useState("");
  const [classLevel, setClassLevel] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [file, setFile] = useState(null);
  const [processing, setProcessing] = useState(null);
  const [error, setError] = useState("");
  const [reviewQuestions, setReviewQuestions] = useState([]);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [duplicateChecking, setDuplicateChecking] = useState(false);
  const [duplicateCheckError, setDuplicateCheckError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [completeMessage, setCompleteMessage] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewText, setPreviewText] = useState("");
  const [previewKind, setPreviewKind] = useState("");
  const [sheetHeaders, setSheetHeaders] = useState([]);
  const [sheetRows, setSheetRows] = useState([]);
  const [sheetPreview, setSheetPreview] = useState([]);
  const [sheetName, setSheetName] = useState("");
  const [mapping, setMapping] = useState({});
  const [skippedSheetRows, setSkippedSheetRows] = useState(0);
  const fileInputRef = useRef(null);
  const previewUrlRef = useRef("");

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  function setPreviewFileUrl(nextFile) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const nextUrl = nextFile ? URL.createObjectURL(nextFile) : "";
    previewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  }

  function updateProgress(status, progress = 0) {
    setProcessing({ status, progress: Math.max(0, Math.min(100, Math.round(progress))) });
  }

  async function createOcrWorker(onProgress) {
    const { createWorker } = await import("tesseract.js");
    return createWorker("eng+hin+mar", 1, {
      logger: ({ progress, status }) => {
        onProgress(progress, status);
      },
    });
  }

  async function extractPdfQuestions(nextFile) {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await nextFile.arrayBuffer()) });
    const pdf = await loadingTask.promise;
    if (pdf.numPages > MAX_PDF_PAGES) {
      await loadingTask.destroy();
      throw new Error(`This PDF has ${pdf.numPages} pages. Split it into files of ${MAX_PDF_PAGES} pages or fewer.`);
    }

    let worker = null;
    let activeOcrPage = null;
    const pages = [];
    const warnings = [];
    try {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        updateProgress(`Reading PDF page ${pageNumber} of ${pdf.numPages}`, (pageNumber - 1) / pdf.numPages * 100);
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        let text = pdfPageText(content.items);
        let ocrConfidence = null;
        const hasSelectableText = text.replace(/\s/g, "").length >= 35;
        const hasMalformedText = hasMalformedDevanagariText(text);
        if (!hasSelectableText || hasMalformedText) {
          if (!worker) {
            updateProgress("Preparing English, Hindi, and Marathi OCR");
            worker = await createOcrWorker((progress, status) => {
              if (activeOcrPage != null) {
                const pageProgress = typeof progress === "number" ? progress : 0;
                const overallProgress = ((activeOcrPage - 1 + pageProgress) / pdf.numPages) * 100;
                const percentage = typeof progress === "number" ? ` (${Math.round(progress * 100)}%)` : "";
                updateProgress(`Running OCR on PDF page ${activeOcrPage} of ${pdf.numPages}${percentage}`, overallProgress);
              } else if (typeof progress === "number") {
                updateProgress(`Preparing OCR: ${Math.round(progress * 100)}%`, progress * 100);
              } else if (status) {
                updateProgress(status);
              }
            });
          }
          const viewport = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext("2d");
          if (!context) throw new Error(`Could not prepare PDF page ${pageNumber} for OCR.`);
          await page.render({ canvas, canvasContext: context, viewport }).promise;
          activeOcrPage = pageNumber;
          updateProgress(`Running OCR on PDF page ${pageNumber} of ${pdf.numPages}`, (pageNumber - 1) / pdf.numPages * 100);
          const result = await recognizeWithTimeout(worker, canvas, `PDF page ${pageNumber}`);
          activeOcrPage = null;
          const ocrText = result.data.text.trim().normalize("NFC");
          const hasMalformedOcrText = hasMalformedDevanagariText(ocrText);
          const hasPlausibleQuestionCount = isPlausibleOcrReplacement(text, ocrText);
          const hasUnreliableSelectableText =
            hasMalformedText && hasSelectableText && !hasPlausibleQuestionCount;
          const useOcrText =
            !hasSelectableText ||
            (hasMalformedText &&
              hasPlausibleQuestionCount &&
              ocrText &&
              !hasMalformedOcrText &&
              result.data.confidence >= 40);
          const ocrTextAccepted = Boolean(useOcrText && ocrText);
          if (ocrTextAccepted) {
            text = ocrText;
            ocrConfidence = result.data.confidence;
          }
          if (!hasUnreliableSelectableText && ((hasMalformedText && !ocrTextAccepted) || (ocrTextAccepted && hasMalformedOcrText))) {
            warnings.push(`Page ${pageNumber} has garbled Devanagari text; review the extracted wording.`);
          }
          canvas.width = 0;
          canvas.height = 0;
        }
        pages.push({ page: pageNumber, text, ocrConfidence });
        page.cleanup();
        updateProgress(`Finished PDF page ${pageNumber} of ${pdf.numPages}`, pageNumber / pdf.numPages * 100);
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
    } finally {
      activeOcrPage = null;
      if (worker) await worker.terminate();
      await loadingTask.destroy();
    }
    return { pages, warnings };
  }

  async function extractDocxQuestions(nextFile) {
    updateProgress("Reading Word document");
    const mammothModule = await import("mammoth/mammoth.browser");
    const mammoth = mammothModule.default || mammothModule;
    const { value: html, messages } = await mammoth.convertToHtml({
      arrayBuffer: await nextFile.arrayBuffer(),
    });
    const { text, document } = getHtmlTextLines(html);
    setPreviewHtml(DOMPurify.sanitize(html));
    const warnings = ["DOCX conversion does not retain reliable printed page references."];
    if (messages?.length) warnings.push("Some Word formatting could not be represented exactly; check the preview.");

    const images = Array.from(document.querySelectorAll("img[src^='data:image']"));
    let worker = null;
    let activeImage = null;
    const imageText = [];
    try {
      for (let index = 0; index < images.length; index += 1) {
        updateProgress(`Checking embedded image ${index + 1} of ${images.length}`, index / Math.max(images.length, 1) * 100);
        if (!worker) {
          worker = await createOcrWorker((progress, status) => {
            if (activeImage != null) {
              const imageProgress = typeof progress === "number" ? progress : 0;
              const overallProgress = ((activeImage - 1 + imageProgress) / images.length) * 100;
              const percentage = typeof progress === "number" ? ` (${Math.round(progress * 100)}%)` : "";
              updateProgress(`Running OCR on embedded image ${activeImage} of ${images.length}${percentage}`, overallProgress);
            } else if (typeof progress === "number") {
              updateProgress(`Preparing OCR: ${Math.round(progress * 100)}%`, progress * 100);
            } else if (status) {
              updateProgress(status);
            }
          });
        }
        const image = new Image();
        image.src = images[index].src;
        await image.decode();
        const scale = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.ceil(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.ceil(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Could not prepare an embedded Word image for OCR.");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        activeImage = index + 1;
        const result = await recognizeWithTimeout(worker, canvas, `embedded image ${activeImage}`);
        activeImage = null;
        if (result.data.text.trim()) {
          imageText.push({
            page: null,
            text: result.data.text.trim().normalize("NFC"),
            ocrConfidence: result.data.confidence,
          });
        }
        canvas.width = 0;
        canvas.height = 0;
      }
    } finally {
      activeImage = null;
      if (worker) await worker.terminate();
    }
    if (images.length) warnings.push("Embedded images are shown in the preview; OCR may not preserve diagrams or equations.");
    if (!text.trim() && !imageText.length) {
      throw new Error("No readable text was found in the Word document.");
    }
    setPreviewText(text);
    return {
      pages: [{ page: null, text }, ...imageText],
      warnings,
    };
  }

  async function readWorkbook(nextFile) {
    updateProgress("Reading workbook");
    const { default: ExcelJS } = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await nextFile.arrayBuffer());
    const worksheet = workbook.worksheets[0];
    if (!worksheet) throw new Error("The workbook does not contain a worksheet.");
    let headerRow = null;
    let headers = [];
    worksheet.eachRow((row, rowNumber) => {
      if (headerRow) return;
      const values = row.values.slice(1).map(cellText);
      if (values.some(Boolean)) {
        headerRow = rowNumber;
        headers = values;
      }
    });
    if (!headerRow || !headers.length) throw new Error("No column headings were found in the first worksheet.");

    const rows = [];
    const preview = [];
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber <= headerRow) return;
      const cells = row.values.slice(1).map(cellText);
      if (!cells.some(Boolean)) return;
      rows.push({ rowNumber, cells });
      if (preview.length < 8) preview.push(cells);
    });
    setSheetHeaders(headers);
    setSheetRows(rows);
    setSheetPreview(preview);
    setSheetName(worksheet.name);
    setMapping(inferSpreadsheetMapping(headers));
    setPreviewKind("xlsx");
    setPreviewText("");
    setStep("mapping");
  }

  async function checkDuplicates(candidates) {
    setDuplicateChecking(true);
    setDuplicateCheckError("");
    try {
      const response = await checkQuestionImportDuplicates(candidates.map((item) => item.question));
      if (!Array.isArray(response.data) || response.data.length !== candidates.length) {
        throw new Error("The duplicate check returned an unexpected response.");
      }
      const existingQuestions = new Set(
        (currentQuestions || []).map((item) => normalizeImportedQuestion(item.question)).filter(Boolean),
      );
      const seenQuestions = new Set();
      setReviewQuestions(
        candidates.map((item, index) => {
          const normalized = normalizeImportedQuestion(item.question);
          const databaseDuplicate = response.data[index] === true;
          const duplicate =
            item.duplicate ||
            existingQuestions.has(normalized) ||
            seenQuestions.has(normalized) ||
            databaseDuplicate;
          if (normalized) seenQuestions.add(normalized);
          return {
            ...item,
            duplicate,
            databaseDuplicate,
            databaseDuplicateText: normalized,
          };
        }),
      );
      setStep("review");
    } catch (requestError) {
      setDuplicateCheckError(
        requestError.response?.data?.message ||
          requestError.message ||
          "Could not check for duplicate questions.",
      );
      setReviewQuestions(candidates);
      setStep("review");
    } finally {
      setDuplicateChecking(false);
    }
  }

  async function finishExtraction(pages, warnings = []) {
    const candidates = parseQuestionPages(pages);
    if (candidates.length > MAX_QUESTIONS) {
      throw new Error(`Found ${candidates.length} questions. Import at most ${MAX_QUESTIONS} at a time; split the document and try again.`);
    }
    if (!candidates.length) {
      throw new Error("No numbered questions were detected. Check the preview and ensure each question starts with a number.");
    }
    setPreviewKind((current) => current || "text");
    setPreviewText((current) => current || pages.map((page) => page.text).filter(Boolean).join("\n\n"));
    setExtractionWarnings(warnings);
    await checkDuplicates(candidates);
  }

  const [extractionWarnings, setExtractionWarnings] = useState([]);

  async function handleFile(nextFile) {
    setError("");
    setDuplicateCheckError("");
    if (!nextFile) return;
    const extension = nextFile.name.split(".").pop()?.toLowerCase();
    if (!["pdf", "docx", "doc", "xlsx"].includes(extension)) {
      setError("Choose a PDF, DOCX, DOC, or XLSX file.");
      return;
    }
    if (nextFile.size > MAX_FILE_BYTES) {
      setError("The file exceeds the 20 MB import limit.");
      return;
    }
    setFile(nextFile);
    setReviewQuestions([]);
    setPreviewHtml("");
    setPreviewText("");
    setSheetHeaders([]);
    setSheetRows([]);
    setSheetPreview([]);
    setSkippedSheetRows(0);
    setExtractionWarnings([]);
    setPreviewFileUrl(extension === "pdf" ? nextFile : null);
    setProcessing({ status: "Starting extraction", progress: 0 });

    try {
      if (extension === "xlsx") {
        await readWorkbook(nextFile);
        return;
      }
      setPreviewKind(extension);
      let pages = [];
      let warnings = [];
      if (extension === "pdf") {
        ({ pages, warnings } = await extractPdfQuestions(nextFile));
      } else if (extension === "docx") {
        ({ pages, warnings } = await extractDocxQuestions(nextFile));
      } else {
        updateProgress("Extracting legacy Word document");
        const result = await extractLegacyDocText(nextFile);
        pages = [{ page: null, text: result.data.text }];
        setPreviewText(result.data.text);
        warnings = ["Legacy DOC does not retain reliable page references or embedded diagram layout."];
      }
      await finishExtraction(pages, warnings);
    } catch (processingError) {
      setError(processingError.response?.data?.message || processingError.message || "Could not extract questions from this file.");
    } finally {
      setProcessing(null);
    }
  }

  function extractMappedQuestions() {
    setError("");
    const questionColumn = mapping.question;
    if (questionColumn == null || questionColumn === "" || Number(questionColumn) < 0) {
      setError("Map the question text column before continuing.");
      return;
    }
    const candidates = mapSpreadsheetRows(sheetRows, mapping, sheetName);
    if (candidates.length > MAX_QUESTIONS) {
      setError(`Found ${candidates.length} questions. Import at most ${MAX_QUESTIONS} at a time.`);
      return;
    }
    if (!candidates.length) {
      setError("No question text was found in the mapped rows.");
      return;
    }
    const mappedRows = candidates.length;
    setSkippedSheetRows(Math.max(0, sheetRows.length - mappedRows));
    setExtractionWarnings([
      "Spreadsheet data was interpreted using your column mapping; verify every row before approval.",
    ]);
    setPreviewKind("xlsx");
    void checkDuplicates(candidates);
  }

  async function checkCandidateDuplicate(id, question) {
    const normalized = normalizeImportedQuestion(question);
    if (!normalized) return;
    const candidate = reviewQuestions.find((item) => item.id === id);
    if (candidate?.databaseDuplicateText === normalized) return;

    setDuplicateCheckError("");
    try {
      const response = await checkQuestionImportDuplicates([question]);
      if (!Array.isArray(response.data) || response.data.length !== 1) {
        throw new Error("The duplicate check returned an unexpected response.");
      }
      const databaseDuplicate = response.data[0] === true;
      const existingQuestions = new Set(
        (currentQuestions || []).map((item) => normalizeImportedQuestion(item.question)).filter(Boolean),
      );
      setReviewQuestions((current) => {
        const duplicateInImport = current.some(
          (item) => item.id !== id && normalizeImportedQuestion(item.question) === normalized,
        );
        return current.map((item) => {
          if (item.id !== id || normalizeImportedQuestion(item.question) !== normalized) return item;
          const duplicate = existingQuestions.has(normalized) || duplicateInImport || databaseDuplicate;
          return {
            ...item,
            duplicate,
            databaseDuplicate,
            databaseDuplicateText: normalized,
          };
        });
      });
    } catch (requestError) {
      setDuplicateCheckError(
        requestError.response?.data?.message ||
          requestError.message ||
          "Could not check for duplicate questions.",
      );
    }
  }

  function updateCandidate(id, changes) {
    setReviewQuestions((current) => {
      const updated = current.map((item) => (item.id === id ? { ...item, ...changes } : item));
      const existingQuestions = new Set(
        (currentQuestions || []).map((item) => normalizeImportedQuestion(item.question)).filter(Boolean),
      );
      const seenQuestions = new Set();
      return updated.map((item) => {
        const normalized = normalizeImportedQuestion(item.question);
        const duplicate =
          existingQuestions.has(normalized) ||
          seenQuestions.has(normalized) ||
          (item.databaseDuplicate && item.databaseDuplicateText === normalized);
        if (normalized) seenQuestions.add(normalized);
        return { ...item, duplicate };
      });
    });
  }

  function reorderCandidate(index, offset) {
    setReviewQuestions((current) => {
      const destinationIndex = index + offset;
      if (destinationIndex < 0 || destinationIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[destinationIndex]] = [next[destinationIndex], next[index]];
      return next;
    });
  }

  function approveAllValid() {
    setReviewQuestions((current) =>
      current.map((item) => ({
        ...item,
        approved:
          validateImportCandidate(item, destination).length === 0 &&
          !(skipDuplicates && item.duplicate),
      })),
    );
  }

  function setDestinationAndReset(nextDestination) {
    setDestination(nextDestination);
    setReviewQuestions((current) =>
      current.map((item) => ({ ...item, approved: false })),
    );
  }

  async function importQuestions() {
    const approved = reviewQuestions.filter(
      (item) =>
        item.approved &&
        validateImportCandidate(item, destination).length === 0 &&
        !(skipDuplicates && item.duplicate),
    );
    if (!approved.length) return;
    if (destination === "bank" && (!selectedCourseId || !boardName.trim() || !classLevel.trim() || !subjectName.trim())) {
      setError("Select a course and enter the board, class, and subject for Question Bank questions.");
      return;
    }

    setUploading(true);
    setError("");
    try {
      if (destination === "current") {
        onImportCurrent(
          approved.map((item) => ({
            question: item.question,
            optionA: item.optionA,
            optionB: item.optionB,
            optionC: item.optionC,
            optionD: item.optionD,
            correctOption: item.correctAnswer,
            marks: Number(item.marks),
            metadata: {
              sectionTitle: item.section,
              internalChoices: item.internalChoices,
              sourcePage: item.sourcePage,
              sourceLocation: item.sourceLocation,
              extractionConfidence: item.confidence,
              reviewWarnings: item.warnings,
              sourceQuestionNumber: item.sourceQuestionNumber,
            },
          })),
        );
        onClose();
        return;
      }

      const result = await importApprovedQuestionBankItems({
        courseId: selectedCourseId,
        boardName: boardName.trim(),
        classLevel: classLevel.trim(),
        subjectName: subjectName.trim(),
        skipDuplicates,
        questions: approved.map((item) => ({
          approved: true,
          question: item.question,
          questionType: item.questionType,
          optionA: item.optionA,
          optionB: item.optionB,
          optionC: item.optionC,
          optionD: item.optionD,
          correctAnswer: item.correctAnswer,
          marks: Number(item.marks),
          section: item.section,
          internalChoices: item.internalChoices,
          sourcePage: item.sourcePage,
          confidence: item.confidence,
          warnings: item.warnings,
          metadata: {
            sourceLocation: item.sourceLocation,
            sourceQuestionNumber: item.sourceQuestionNumber,
          },
        })),
      });
      setCompleteMessage(
        `${result.data.importedCount} question${result.data.importedCount === 1 ? "" : "s"} saved to the Question Bank; ${result.data.skippedDuplicates} duplicate${result.data.skippedDuplicates === 1 ? "" : "s"} skipped.`,
      );
      setStep("complete");
      setFile(null);
      setPreviewFileUrl(null);
      setPreviewHtml("");
      setPreviewText("");
      onBankImported?.(result.data);
    } catch (importError) {
      setError(importError.response?.data?.message || importError.message || "Could not import approved questions.");
    } finally {
      setUploading(false);
    }
  }

  const approvedCount = reviewQuestions.filter(
    (item) =>
      item.approved &&
      validateImportCandidate(item, destination).length === 0 &&
      !(skipDuplicates && item.duplicate),
  ).length;

  return (
    <div
      className="question-import-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !processing && !uploading) onClose();
      }}
    >
      <section
        className="question-import-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="question-import-title"
      >
        <header className="question-import-header">
          <div>
            <h2 id="question-import-title">Import Questions</h2>
            <p>Extract, review, approve, and import questions. Source files stay in memory.</p>
          </div>
          <button type="button" className="question-import-close" aria-label="Close import wizard" onClick={onClose}>
            <X size={20} />
          </button>
        </header>

        <div className="question-import-steps" aria-label="Import steps">
          {["select", "mapping", "review", "complete"].map((item, index) => (
            <span className={step === item ? "is-active" : ""} key={item}>
              {index + 1}. {["Destination & file", "Column mapping", "Review", "Import"][index]}
            </span>
          ))}
        </div>

        {error && <div className="error" role="alert">{error}</div>}

        {step === "select" && (
          <div className="question-import-select">
            <h3>Choose destination</h3>
            <div className="question-import-destinations">
              <label className={destination === "current" ? "is-selected" : ""}>
                <input
                  type="radio"
                  name="question-import-destination"
                  checked={destination === "current"}
                  onChange={() => setDestinationAndReset("current")}
                />
                <span><strong>Add to current test</strong><small>Questions are added to the open test editor.</small></span>
              </label>
              <label className={destination === "bank" ? "is-selected" : ""}>
                <input
                  type="radio"
                  name="question-import-destination"
                  checked={destination === "bank"}
                  onChange={() => setDestinationAndReset("bank")}
                />
                <span><strong>Save to Question Bank</strong><small>Store approved questions for reuse in this institute.</small></span>
              </label>
            </div>

            {destination === "bank" && (
              <div className="question-import-bank-fields">
                <label>
                  Course
                  <select required value={selectedCourseId} onChange={(event) => setSelectedCourseId(event.target.value)}>
                    <option value="">Select a course</option>
                    {courses.map((course) => <option value={course.id} key={course.id}>{course.name}</option>)}
                  </select>
                </label>
                <label>Board<input required value={boardName} maxLength={255} onChange={(event) => setBoardName(event.target.value)} placeholder="e.g. CBSE" /></label>
                <label>Class<input required value={classLevel} maxLength={120} onChange={(event) => setClassLevel(event.target.value)} placeholder="e.g. Class 10" /></label>
                <label>Subject<input required value={subjectName} maxLength={255} onChange={(event) => setSubjectName(event.target.value)} placeholder="e.g. Mathematics" /></label>
              </div>
            )}

            <div
              className="question-import-dropzone"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                void handleFile(event.dataTransfer.files[0]);
              }}
            >
              <FileUp size={34} aria-hidden="true" />
              <strong>Drop a document here</strong>
              <span>or browse for a file</span>
              <button type="button" onClick={() => fileInputRef.current?.click()} disabled={Boolean(processing)}>
                Browse files
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.doc,.xlsx"
                onChange={(event) => {
                  void handleFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <small>PDF, DOCX, DOC, XLSX · Maximum 20 MB · PDFs up to {MAX_PDF_PAGES} pages</small>
            </div>
            <p className="question-import-ai-note">
              Extraction uses local text parsing and English, Hindi, and Marathi OCR. No AI service is configured, so the system will not generate or fill missing answers or marks.
            </p>
          </div>
        )}

        {processing && (
          <div className="question-import-progress" role="status">
            <LoaderCircle size={18} className="question-import-spinner" />
            <span>{processing.status}</span>
            <progress max="100" value={processing.progress} />
          </div>
        )}

        {step === "mapping" && (
          <div className="question-import-mapping">
            <h3>Map worksheet columns</h3>
            <p>{sheetName} · {sheetRows.length} data rows found. Choose the columns that describe each question.</p>
            <div className="question-import-mapping-grid">
              {IMPORT_FIELDS.map(([field, label]) => (
                <label key={field}>
                  {label}
                  <select
                    value={mapping[field] ?? ""}
                    onChange={(event) => setMapping((current) => ({ ...current, [field]: event.target.value }))}
                  >
                    <option value="">Not included</option>
                    {sheetHeaders.map((header, index) => (
                      <option value={index} key={`${index}-${header}`}>{header || `Column ${index + 1}`}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="question-import-spreadsheet-preview">
              <strong>Worksheet preview</strong>
              <div className="question-import-table-scroll">
                <table>
                  <thead><tr>{sheetHeaders.map((header, index) => <th key={`${index}-${header}`}>{header || `Column ${index + 1}`}</th>)}</tr></thead>
                  <tbody>
                    {sheetPreview.map((row, index) => (
                      <tr key={index}>{sheetHeaders.map((_, column) => <td key={column}>{row[column] || ""}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="question-import-footer">
              <button type="button" className="secondary-button" onClick={() => setStep("select")}>Back</button>
              <button type="button" onClick={extractMappedQuestions} disabled={duplicateChecking}>Extract questions</button>
            </div>
          </div>
        )}

        {step === "review" && (
          <>
            <div className="question-import-review-toolbar">
              <div>
                <strong>{reviewQuestions.length} extracted</strong>
                {skippedSheetRows > 0 && <span> · {skippedSheetRows} blank rows skipped</span>}
                <span> · {approvedCount} approved</span>
              </div>
              <button type="button" onClick={approveAllValid} disabled={duplicateChecking}>
                Approve all valid
              </button>
            </div>
            {duplicateCheckError && (
              <div className="question-import-duplicate-error" role="alert">
                <span>{duplicateCheckError}</span>
                <button type="button" onClick={() => void checkDuplicates(reviewQuestions)} disabled={duplicateChecking}>
                  Retry duplicate check
                </button>
              </div>
            )}
            {duplicateChecking && <p className="question-import-status" role="status">Checking institute questions for duplicates…</p>}
            <label className="question-import-duplicate-toggle">
              <input type="checkbox" checked={skipDuplicates} onChange={(event) => setSkipDuplicates(event.target.checked)} />
              Skip duplicate questions
            </label>
            {extractionWarnings.map((warning) => <p className="question-import-warning" key={warning}>{warning}</p>)}
            <div className="question-import-review-layout">
              <aside className="question-import-preview">
                <h3>Source preview</h3>
                {previewKind === "pdf" && previewUrl ? (
                  <iframe title="Source PDF preview" src={previewUrl} />
                ) : previewKind === "docx" && previewHtml ? (
                  <div className="question-import-docx-preview" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(previewHtml) }} />
                ) : previewKind === "xlsx" ? (
                  <div className="question-import-text-preview">
                    <strong>{sheetName}</strong>
                    <p>{sheetRows.length} spreadsheet rows · previewed in the mapping step</p>
                  </div>
                ) : (
                  <pre>{previewText || "Original document preview is not available."}</pre>
                )}
              </aside>
              <div className="question-import-candidates">
                {reviewQuestions.map((item, index) => {
                  const issues = validateImportCandidate(item, destination);
                  return (
                    <article className="question-import-candidate" key={item.id}>
                      <header>
                        <div>
                          <label className="question-import-approve">
                            <input
                              type="checkbox"
                              checked={item.approved}
                              disabled={issues.length > 0 || (skipDuplicates && item.duplicate) || duplicateChecking || Boolean(duplicateCheckError)}
                              onChange={(event) => updateCandidate(item.id, { approved: event.target.checked })}
                            />
                            <strong>Question {index + 1}</strong>
                          </label>
                          <span className="question-import-confidence">Confidence {Math.round(item.confidence * 100)}%</span>
                          {item.duplicate && <span className="question-import-duplicate-tag">Duplicate</span>}
                        </div>
                        <div className="question-import-order-actions">
                          <button type="button" aria-label={`Move question ${index + 1} up`} disabled={index === 0} onClick={() => reorderCandidate(index, -1)}><ArrowUp size={16} /></button>
                          <button type="button" aria-label={`Move question ${index + 1} down`} disabled={index === reviewQuestions.length - 1} onClick={() => reorderCandidate(index, 1)}><ArrowDown size={16} /></button>
                          <button type="button" aria-label={`Delete question ${index + 1}`} onClick={() => setReviewQuestions((current) => current.filter((question) => question.id !== item.id))}><Trash2 size={16} /></button>
                        </div>
                      </header>
                      <div className="question-import-candidate-fields">
                        <label className="question-import-wide-field">
                          Question text
                          <textarea
                            rows="3"
                            value={item.question}
                            onChange={(event) => updateCandidate(item.id, { question: event.target.value })}
                            onBlur={() => void checkCandidateDuplicate(item.id, item.question)}
                          />
                        </label>
                        <label>
                          Type
                          <select value={item.questionType} onChange={(event) => updateCandidate(item.id, { questionType: event.target.value })}>
                            {["MCQ", "SHORT_ANSWER", "LONG_ANSWER", "TRUE_FALSE", "OTHER"].map((type) => <option key={type}>{type}</option>)}
                          </select>
                        </label>
                        <label>
                          Marks
                          <input type="number" min="0.01" step="0.01" value={item.marks} onChange={(event) => updateCandidate(item.id, { marks: event.target.value })} />
                        </label>
                        <label>
                          Section
                          <input value={item.section} onChange={(event) => updateCandidate(item.id, { section: event.target.value })} placeholder="Add or edit section" />
                        </label>
                        {item.questionType === "MCQ" && ["optionA", "optionB", "optionC", "optionD"].map((field, optionIndex) => (
                          <label key={field}>
                            Option {String.fromCharCode(65 + optionIndex)}
                            <input value={item[field]} onChange={(event) => updateCandidate(item.id, { [field]: event.target.value })} />
                          </label>
                        ))}
                        {item.questionType === "MCQ" ? (
                          <label>
                            Correct answer
                            <select value={item.correctAnswer} onChange={(event) => updateCandidate(item.id, { correctAnswer: event.target.value })}>
                              <option value="">Select answer</option>
                              {["A", "B", "C", "D"].map((answer) => <option key={answer}>{answer}</option>)}
                            </select>
                          </label>
                        ) : (
                          <label>
                            Answer (optional)
                            <input value={item.correctAnswer} onChange={(event) => updateCandidate(item.id, { correctAnswer: event.target.value })} />
                          </label>
                        )}
                        <label className="question-import-wide-field">
                          Internal choices
                          <textarea
                            rows="2"
                            value={item.internalChoices.join("\n")}
                            onChange={(event) => updateCandidate(item.id, { internalChoices: event.target.value.split(/\r?\n/).map((text) => text.trim()).filter(Boolean) })}
                            placeholder="No internal choice detected"
                          />
                        </label>
                      </div>
                      <div className="question-import-candidate-meta">
                        <span>{item.sourceLocation}</span>
                        {item.warnings.map((warning) => <span className="question-import-warning" key={warning}>{warning}</span>)}
                        {issues.map((issue) => <span className="question-import-issue" key={issue}>{issue}</span>)}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
            <div className="question-import-footer">
              <button type="button" className="secondary-button" onClick={() => setStep(file?.name.toLowerCase().endsWith(".xlsx") ? "mapping" : "select")} disabled={uploading}>Back</button>
              <button type="button" onClick={importQuestions} disabled={uploading || duplicateChecking || Boolean(duplicateCheckError) || !approvedCount || (destination === "bank" && (!selectedCourseId || !boardName.trim() || !classLevel.trim() || !subjectName.trim()))}>
                {uploading ? "Importing…" : `Import ${approvedCount} approved`}
              </button>
            </div>
          </>
        )}

        {step === "complete" && (
          <div className="question-import-complete">
            <strong>Import complete</strong>
            <p>{completeMessage}</p>
            <button type="button" onClick={onClose}>Done</button>
          </div>
        )}
      </section>
    </div>
  );
}
