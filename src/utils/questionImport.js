const questionTypes = new Set([
  "MCQ",
  "SHORT_ANSWER",
  "LONG_ANSWER",
  "TRUE_FALSE",
  "OTHER",
]);

const optionLabels = {
  A: "A",
  B: "B",
  C: "C",
  D: "D",
  "क": "A",
  "ख": "B",
  "ग": "C",
  "घ": "D",
};

function normalizeDigits(value) {
  return String(value || "").replace(/[०-९]/g, (digit) =>
    String("०१२३४५६७८९".indexOf(digit)),
  );
}

export function hasMalformedDevanagariText(value) {
  const text = String(value || "");
  return /(?:^|\s)[\u093E-\u094C]|[\u093E-\u094C]{2,}/u.test(text);
}

export function normalizeImportedQuestion(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function stripTrailingMarks(line) {
  const match = line.match(
    /\s*(?:\(\s*(\d+(?:\.\d+)?)\s*(?:marks?|mks?|अंक)\s*\)|\[\s*(\d+(?:\.\d+)?)\s*\]\s*(?:marks?|अंक)?|\(\s*(\d+(?:\.\d+)?)\s*\)|\b(\d+(?:\.\d+)?)\s*(?:marks?|mks?|अंक))\s*$/i,
  );
  if (!match) return { text: line, marks: null };
  const marks = Number(match[1] || match[2] || match[3] || match[4]);
  return {
    text: line.slice(0, match.index).trim(),
    marks: Number.isFinite(marks) && marks > 0 ? marks : null,
  };
}

function isSectionHeading(line) {
  return /^(?:(?:section|part)\s*[-:]?\s*[a-z0-9ivx]+|(?:खंड|भाग)\s*[-: ]?\s*[\p{L}\d०-९]+)/iu.test(line);
}

function readQuestionStart(line) {
  const numbered = normalizeDigits(line).match(
    /^\s*(?:(?:question|q\.?|प्रश्न)\s*)?(\d{1,3})\s*[).:-]\s+(.+)$/iu,
  );
  if (numbered) return { number: Number(numbered[1]), text: numbered[2].trim() };
  const named = line.match(/^\s*(?:question|q\.?|प्रश्न)\s*[-:]\s*(.+)$/iu);
  return named ? { number: null, text: named[1].trim() } : null;
}

export function isPlausibleOcrReplacement(sourceText, ocrText) {
  const countQuestionStarts = (text) =>
    String(text || "")
      .split(/\r?\n/)
      .filter((line) => readQuestionStart(line.normalize("NFC").trim())).length;
  const sourceCount = countQuestionStarts(sourceText);
  const ocrCount = countQuestionStarts(ocrText);
  if (sourceCount === 0) return ocrCount <= 1;
  return (
    ocrCount >= Math.max(1, Math.floor(sourceCount * 0.5)) &&
    ocrCount <= Math.max(sourceCount + 1, Math.ceil(sourceCount * 1.5))
  );
}

function readOption(line) {
  const match = line.match(/^\s*(?:\(([A-Dकखगघ])\)|([A-Dकखगघ])[.)])\s*(.+)$/iu);
  if (!match) return null;
  const label = (match[1] || match[2]).toLocaleUpperCase();
  return { label: optionLabels[label] || label, text: match[3].trim() };
}

function readAnswer(line) {
  const match = line.match(
    /(?:correct\s*(?:answer|option)|answer|ans\.?|उत्तर)\s*[-:]\s*([A-Dकखगघ])(?=\s|[.)]|$)/iu,
  );
  if (!match) return null;
  const label = match[1].toLocaleUpperCase();
  return optionLabels[label] || label;
}

function makeCandidate({
  question,
  options,
  answer,
  marks,
  section,
  internalChoices,
  sourcePage,
  number,
  sourceLocation,
  confidenceFactor = 1,
}) {
  const cleanQuestion = question.normalize("NFC").trim();
  const optionCount = Object.values(options).filter(Boolean).length;
  const questionType = optionCount === 4 ? "MCQ" : "SHORT_ANSWER";
  const warnings = [];
  if (!cleanQuestion) warnings.push("Question text is missing.");
  if (marks == null) warnings.push("Marks were not found; enter the correct value.");
  if (questionType === "MCQ" && !answer) {
    warnings.push("Correct answer was not found; verify it before approving.");
  }
  if (questionType !== "MCQ") {
    warnings.push("Four MCQ options were not detected; confirm the question type.");
  }
  if (internalChoices.length) {
    warnings.push("An internal choice was detected; its marks are counted once.");
  }
  const structureScore =
    0.42 +
    (number != null ? 0.12 : 0) +
    (questionType === "MCQ" ? 0.2 : 0) +
    (marks != null ? 0.12 : 0) +
    (answer ? 0.1 : 0);

  return {
    id: `import-${sourcePage ?? "row"}-${number ?? Math.random().toString(36).slice(2, 8)}-${Math.random().toString(36).slice(2, 7)}`,
    question: cleanQuestion,
    optionA: (options.A || "").normalize("NFC"),
    optionB: (options.B || "").normalize("NFC"),
    optionC: (options.C || "").normalize("NFC"),
    optionD: (options.D || "").normalize("NFC"),
    correctAnswer: answer || "",
    marks: marks == null ? "" : String(marks),
    questionType,
    section: (section || "").normalize("NFC"),
    internalChoices: internalChoices.map((choice) => choice.normalize("NFC")),
    sourcePage: sourcePage ?? null,
    sourceLocation: sourceLocation || (sourcePage ? `Page ${sourcePage}` : "Page not available"),
    sourceQuestionNumber: number,
    confidence: Math.max(0, Math.min(0.99, structureScore * confidenceFactor)),
    warnings,
    duplicate: false,
    approved: false,
  };
}

export function parseQuestionPages(pages) {
  const results = [];
  let section = "";
  let current = null;
  let inInternalChoice = false;

  const finish = () => {
    if (!current) return;
    const candidate = makeCandidate({
      ...current,
      section: current.section || section,
    });
    if (candidate.question || candidate.internalChoices.length) results.push(candidate);
    current = null;
    inInternalChoice = false;
  };

  for (const page of pages) {
    const pageNumber = Number(page.page) || null;
    const pageConfidence =
      page.ocrConfidence == null
        ? 1
        : Math.max(0.35, Math.min(1, Number(page.ocrConfidence) / 100));

    for (const rawLine of String(page.text || "").split(/\r?\n/)) {
      const line = rawLine.normalize("NFC").trim();
      if (!line) continue;

      if (isSectionHeading(line)) {
        finish();
        section = line;
        continue;
      }

      const start = readQuestionStart(line);
      if (start && !inInternalChoice) {
        finish();
        const marked = stripTrailingMarks(start.text);
        current = {
          question: marked.text,
          options: {},
          answer: "",
          marks: marked.marks,
          section,
          internalChoices: [],
          sourcePage: pageNumber,
          number: start.number,
          confidenceFactor: pageConfidence,
        };
        continue;
      }

      if (!current) continue;
      if (/^(?:or|either|अथवा|या)$/iu.test(line)) {
        inInternalChoice = true;
        current.internalChoices.push("");
        continue;
      }

      const option = readOption(line);
      if (option) {
        if (inInternalChoice) {
          const lastChoice = current.internalChoices.length - 1;
          current.internalChoices[lastChoice] = [
            current.internalChoices[lastChoice],
            `${option.label}. ${option.text}`,
          ]
            .filter(Boolean)
            .join("\n");
        } else {
          current.options[option.label] = option.text;
        }
        continue;
      }

      const answer = readAnswer(line);
      if (answer) {
        if (!inInternalChoice) current.answer = answer;
        continue;
      }

      const marked = stripTrailingMarks(line);
      if (marked.marks != null && !inInternalChoice) current.marks = marked.marks;
      const text = marked.text.trim();
      if (!text) continue;

      if (inInternalChoice) {
        const lastChoice = current.internalChoices.length - 1;
        current.internalChoices[lastChoice] = [
          current.internalChoices[lastChoice],
          text,
        ]
          .filter(Boolean)
          .join("\n");
      } else {
        current.question = [current.question, text].filter(Boolean).join("\n");
      }
    }
    finish();
  }

  const seen = new Set();
  return results.map((item) => {
    const normalized = normalizeImportedQuestion(item.question);
    const duplicate = Boolean(normalized && seen.has(normalized));
    if (normalized) seen.add(normalized);
    return duplicate ? { ...item, duplicate: true } : item;
  });
}

function valueAsText(value) {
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

export function mapSpreadsheetRows(rows, mapping, sheetName = "Sheet1") {
  const candidates = [];
  for (const row of rows) {
    const get = (field) => {
      const index = mapping[field];
      return index == null || index === "" ? "" : valueAsText(row.cells[Number(index)]);
    };
    const question = get("question");
    if (!question.trim()) continue;

    const options = {
      A: get("optionA"),
      B: get("optionB"),
      C: get("optionC"),
      D: get("optionD"),
    };
    const answerRaw = get("answer").trim();
    const answerLabel = optionLabels[answerRaw.toLocaleUpperCase()] || answerRaw.toLocaleUpperCase();
    const markValue = Number(get("marks"));
    const marks = Number.isFinite(markValue) && markValue > 0 ? markValue : null;
    const internalChoice = get("internalChoice").trim();
    const candidate = makeCandidate({
      question,
      options,
      answer: answerLabel,
      marks,
      section: get("section"),
      internalChoices: internalChoice ? [internalChoice] : [],
      sourceLocation: `${sheetName}, row ${row.rowNumber}`,
      confidenceFactor: 0.94,
    });
    candidates.push(candidate);
  }

  const seen = new Set();
  return candidates.map((item) => {
    const normalized = normalizeImportedQuestion(item.question);
    const duplicate = Boolean(normalized && seen.has(normalized));
    if (normalized) seen.add(normalized);
    return duplicate ? { ...item, duplicate: true } : item;
  });
}

export function validateImportCandidate(candidate, destination) {
  const issues = [];
  if (!candidate.question.trim()) issues.push("Enter question text.");
  if (!questionTypes.has(candidate.questionType)) issues.push("Select a supported question type.");
  if (!Number.isFinite(Number(candidate.marks)) || Number(candidate.marks) <= 0) {
    issues.push("Enter positive marks.");
  }
  if (destination === "current" && !Number.isInteger(Number(candidate.marks))) {
    issues.push("Current test questions require whole-number marks.");
  }
  if (candidate.questionType === "MCQ") {
    if ([candidate.optionA, candidate.optionB, candidate.optionC, candidate.optionD].some((option) => !option.trim())) {
      issues.push("Complete all four options.");
    }
    if (destination === "current" && !["A", "B", "C", "D"].includes(candidate.correctAnswer)) {
      issues.push("Select the correct answer.");
    }
  }
  if (destination === "current" && candidate.questionType !== "MCQ") {
    issues.push("The current test editor supports MCQs only; save this item to the Question Bank instead.");
  }
  if (destination === "current" && candidate.internalChoices.length) {
    issues.push("The current test editor cannot grade internal choices; save this item to the Question Bank instead.");
  }
  return issues;
}

export function inferSpreadsheetMapping(headers) {
  const normalizedHeaders = headers.map((header) => String(header || "").trim().toLowerCase());
  const aliases = {
    question: ["question", "question text", "prompt", "stem"],
    optionA: ["option a", "option_a", "choice a", "a", "option 1"],
    optionB: ["option b", "option_b", "choice b", "b", "option 2"],
    optionC: ["option c", "option_c", "choice c", "c", "option 3"],
    optionD: ["option d", "option_d", "choice d", "d", "option 4"],
    answer: ["answer", "correct answer", "correct option", "answer key"],
    marks: ["marks", "mark", "points", "score"],
    section: ["section", "part", "topic"],
    internalChoice: ["internal choice", "or question", "alternative"],
  };
  return Object.fromEntries(
    Object.entries(aliases).map(([field, names]) => [
      field,
      normalizedHeaders.findIndex((header) => names.includes(header)),
    ]),
  );
}
