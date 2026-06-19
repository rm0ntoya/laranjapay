import { c as createDiditClient } from "./client-Be6LcfOk.mjs";
import "node:crypto";
const didit = createDiditClient({
  baseUrl: process.env.DIDIT_BASE_URL,
  apiKey: process.env.DIDIT_API_KEY,
  workflowId: process.env.DIDIT_WORKFLOW_ID
});
export {
  didit
};
