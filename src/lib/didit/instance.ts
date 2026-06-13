import { createDiditClient } from './client';

export const didit = createDiditClient({
  baseUrl: process.env.DIDIT_BASE_URL!,
  apiKey: process.env.DIDIT_API_KEY!,
  workflowId: process.env.DIDIT_WORKFLOW_ID!,
});
