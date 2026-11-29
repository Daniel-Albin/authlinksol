import { randomBytes } from "node:crypto";
import { defineConfig } from "vitest/config";
import { TEST_DATABASE_URL } from "./test/global-setup.ts";

const path = (p: string) => new URL(p, import.meta.url).pathname;

export default defineConfig({
  resolve: {
    alias: { "@": path("./src"), "server-only": path("./test/server-only-stub.ts") },
  },
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    globalSetup: ["./test/global-setup.ts"],
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      BETTER_AUTH_SECRET: randomBytes(32).toString("base64url"),
      AUTHLINK_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
      AUTHLINK_IP_SALT: randomBytes(16).toString("base64url"),
      APP_URL: "https://authlink.test",
    },
  },
});
