import assert from "node:assert/strict";
import test from "node:test";
import {
  hasMalformedDevanagariText,
  inferSpreadsheetMapping,
  isPlausibleOcrReplacement,
  mapSpreadsheetRows,
  normalizeImportedQuestion,
  parseQuestionPages,
  validateImportCandidate,
} from "./questionImport.js";

test("flags garbled Devanagari text for OCR retry and preserves clean Marathi prompts", () => {
  assert.equal(
    hasMalformedDevanagariText("कोल्हापू रातील राज्य राखीि पोलीस बल (आयआरबी) चा गट िमाांक काय?"),
    true,
  );
  assert.equal(hasMalformedDevanagariText("राज्य राखीव पोलीस बल"), false);

  const [question] = parseQuestionPages([
    {
      page: 1,
      text: "1. कोल्हापूरातील राज्य राखीव पोलीस बलाचा गट क्रमांक काय? (1 अंक)",
    },
  ]);
  assert.equal(question.question, "कोल्हापूरातील राज्य राखीव पोलीस बलाचा गट क्रमांक काय?");
});

test("rejects OCR replacements that create implausibly many question starts", () => {
  const source = Array.from({ length: 100 }, (_, index) => `${index + 1}. Question ${index + 1}?`).join("\n");
  const accurateOcr = Array.from({ length: 98 }, (_, index) => `${index + 1}. Question ${index + 1}?`).join("\n");
  const noisyOcr = Array.from({ length: 318 }, (_, index) => `${index + 1}. Question ${index + 1}?`).join("\n");

  assert.equal(isPlausibleOcrReplacement(source, accurateOcr), true);
  assert.equal(isPlausibleOcrReplacement(source, noisyOcr), false);
});

test("extracts a numbered Hindi/English MCQ, options, answer, marks, and page", () => {
  const [question] = parseQuestionPages([
    {
      page: 3,
      text: [
        "Section A",
        "1. पानी का रासायनिक सूत्र क्या है? (2 marks)",
        "A) H2O",
        "B) CO2",
        "C) NaCl",
        "D) O2",
        "Answer: A",
      ].join("\n"),
    },
  ]);

  assert.equal(question.question, "पानी का रासायनिक सूत्र क्या है?");
  assert.equal(question.optionA, "H2O");
  assert.equal(question.correctAnswer, "A");
  assert.equal(question.marks, "2");
  assert.equal(question.sourcePage, 3);
  assert.deepEqual(validateImportCandidate(question, "current"), []);
});

test("keeps internal choices attached to one question and flags unsupported current-test grading", () => {
  const [question] = parseQuestionPages([
    {
      page: 1,
      text: [
        "1. Solve 2 + 2. [5]",
        "A. 3",
        "B. 4",
        "C. 5",
        "D. 6",
        "Answer: B",
        "OR",
        "Find the value of 4 - 0.",
      ].join("\n"),
    },
  ]);

  assert.equal(question.marks, "5");
  assert.equal(question.internalChoices.length, 1);
  assert.match(question.internalChoices[0], /4 - 0/);
  assert.ok(validateImportCandidate(question, "current").some((issue) => issue.includes("internal choices")));
  assert.deepEqual(validateImportCandidate(question, "bank"), []);
});

test("maps spreadsheet columns without inventing missing marks or answers", () => {
  const headers = ["Question", "A", "B", "C", "D", "Correct Answer", "Marks"];
  const mapping = inferSpreadsheetMapping(headers);
  const [question] = mapSpreadsheetRows(
    [{ rowNumber: 8, cells: ["Capital of India?", "Delhi", "Mumbai", "Pune", "Agra", "", ""] }],
    mapping,
    "Questions",
  );

  assert.equal(question.question, "Capital of India?");
  assert.equal(question.sourceLocation, "Questions, row 8");
  assert.equal(question.marks, "");
  assert.equal(question.correctAnswer, "");
  assert.ok(validateImportCandidate(question, "bank").length > 0);

  question.marks = "1";
  assert.deepEqual(validateImportCandidate(question, "bank"), []);
  assert.ok(validateImportCandidate(question, "current").some((issue) => issue.includes("correct answer")));
});

test("normalizes whitespace and markup for duplicate detection", () => {
  assert.equal(
    normalizeImportedQuestion("<p>  What&nbsp;is <b>2 + 2?</b> </p>"),
    "what is 2 + 2?",
  );
});
