const cron = require("node-cron");
const { runEnrollmentWorkflow } = require("./enrollmentWorkflow");

console.log("Enrollment workflow scheduler started. Runs every 10 minutes.");

async function runWorkflowOnce() {
  console.log("Starting scheduled enrollment workflow run...");
  try {
    await runEnrollmentWorkflow();
    console.log("Enrollment workflow run complete.");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Enrollment workflow run failed:", message);
  }
}

runWorkflowOnce();

cron.schedule("*/10 * * * *", runWorkflowOnce);
