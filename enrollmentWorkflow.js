const fs = require("fs");
const path = require("path");
const csvParser = require("csv-parser");

const INPUT_FILE = path.join(__dirname, "enrollment.csv");
const VALID_OUTPUT = path.join(__dirname, "valid_enrollment.json");
const INVALID_OUTPUT = path.join(__dirname, "invalid_enrollment.json");
const LOG_FILE = path.join(__dirname, "enrollment_workflow.log");

const CSV_HEADERS = [
  "student_id",
  "full_name",
  "program",
  "year_level",
  "email",
  "status"
];

function isValidEmail(email) {
  return email.includes("@") && email.includes(".");
}

function normalizeField(value) {
  return String(value ?? "").trim();
}

function validateRecord(record) {
  const errors = [];
  const studentId = normalizeField(record.student_id);
  const fullName = normalizeField(record.full_name);
  const program = normalizeField(record.program);
  const yearLevel = normalizeField(record.year_level);
  const email = normalizeField(record.email);
  const status = normalizeField(record.status);

  if (!studentId) {
    errors.push("Missing student_id");
  }
  if (!fullName) {
    errors.push("Missing full_name");
  }
  if (!program) {
    errors.push("Missing program");
  }
  if (!yearLevel) {
    errors.push("Missing year_level");
  }
  if (!email) {
    errors.push("Missing email");
  }
  if (!status) {
    errors.push("Missing status");
  }

  const parsedYearLevel = Number(yearLevel);
  if (!Number.isFinite(parsedYearLevel)) {
    errors.push("Invalid year_level");
  }

  if (email && !isValidEmail(email)) {
    errors.push("Invalid email format");
  }

  return {
    isValid: errors.length === 0,
    errors,
    parsedYearLevel,
    normalized: {
      student_id: studentId,
      full_name: fullName,
      program,
      year_level: yearLevel,
      email,
      status
    }
  };
}

function transformRecord(record, parsedYearLevel) {
  return {
    student_id: record.student_id,
    full_name: record.full_name.toUpperCase(),
    program: record.program.toUpperCase(),
    year_level: parsedYearLevel,
    email: record.email,
    status: record.status.toUpperCase()
  };
}

async function appendLog(validCount, invalidCount, errors) {
  const timestamp = new Date().toISOString();
  const errorText = errors.length > 0 ? errors.join(" | ") : "none";
  const entry = `${timestamp} | valid=${validCount} | invalid=${invalidCount} | errors=${errorText}\n`;
  await fs.promises.appendFile(LOG_FILE, entry);
}

async function runEnrollmentWorkflow() {
  const validRecords = [];
  const invalidRecords = [];
  const workflowErrors = [];

  // EXTRACT: read from the CSV file using a stream-based parser.
  if (!fs.existsSync(INPUT_FILE)) {
    workflowErrors.push("Input file missing: enrollment.csv");
    await appendLog(0, 0, workflowErrors);
    return;
  }

  try {
    await new Promise((resolve, reject) => {
      fs.createReadStream(INPUT_FILE)
        .pipe(csvParser({ headers: CSV_HEADERS, skipLines: 0 }))
        .on("data", (row) => {
          // VALIDATE: ensure required fields and simple email rule.
          const validation = validateRecord(row);

          if (validation.isValid) {
            // TRANSFORM: normalize to upper-case fields and parse numeric values.
            const transformed = transformRecord(
              validation.normalized,
              validation.parsedYearLevel
            );
            validRecords.push(transformed);
          } else {
            invalidRecords.push({
              record: validation.normalized,
              errors: validation.errors
            });
          }
        })
        .on("error", (error) => {
          reject(error);
        })
        .on("end", () => {
          resolve();
        });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    workflowErrors.push(`CSV parse error: ${message}`);
  }

  // LOAD: save valid and invalid collections to JSON files.
  try {
    await fs.promises.writeFile(
      VALID_OUTPUT,
      JSON.stringify(validRecords, null, 2)
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    workflowErrors.push(`Failed to write valid_enrollment.json: ${message}`);
  }

  try {
    await fs.promises.writeFile(
      INVALID_OUTPUT,
      JSON.stringify(invalidRecords, null, 2)
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    workflowErrors.push(`Failed to write invalid_enrollment.json: ${message}`);
  }

  try {
    await appendLog(validRecords.length, invalidRecords.length, workflowErrors);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Failed to append workflow log:", message);
  }
}

module.exports = {
  runEnrollmentWorkflow
};

if (require.main === module) {
  runEnrollmentWorkflow().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Enrollment workflow failed:", message);
  });
}
