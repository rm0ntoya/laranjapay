import { a as createMiddleware } from "./server-BxFQHpYz.mjs";
import { requireUserId } from "./session-C59decqQ.mjs";
const authMiddleware = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const userId = await requireUserId();
    return next({ context: { userId } });
  }
);
export {
  authMiddleware as a
};
