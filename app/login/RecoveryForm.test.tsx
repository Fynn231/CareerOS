import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import LoginPage from "./page";
import { appOrigin, sandboxOrigin } from "@/lib/supabase/sandbox.mjs";

vi.mock("./recovery", () => ({
  requestReset: vi.fn(async () => ({ message: "Open the local viewer" })),
  finishReset: vi.fn(async () => ({ error: "Request another link" })),
}));

afterEach(() => vi.unstubAllEnvs());

it("offers recovery only in the configured sandbox and separates requesting from editing", async () => {
  const user = userEvent.setup();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", sandboxOrigin);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "fixture");
  vi.stubEnv("APP_ORIGIN", appOrigin);
  vi.stubEnv("NEXT_PUBLIC_CAREEROS_SANDBOX", undefined);
  const finish = { searchParams: Promise.resolve({ recovery: "finish" }) };
  const page = render(await LoginPage(finish));
  expect(screen.queryByText("Forgot password?")).toBeNull();
  expect(screen.queryByText("Save password")).toBeNull();
  vi.stubEnv("NEXT_PUBLIC_CAREEROS_SANDBOX", "1");
  page.rerender(await LoginPage({}));
  await user.click(screen.getByText("Forgot password?"));
  await user.type(screen.getByLabelText("Fictional account email"), "river@example.test");
  await user.click(screen.getByText("Request local link"));
  expect(await screen.findByText("Open the local viewer")).toBeVisible();
  page.rerender(await LoginPage(finish));
  expect(screen.queryByRole("form", { name: "Sign in" })).toBeNull();
  await user.type(screen.getByLabelText("New password"), "fictional");
  await user.type(screen.getByLabelText("Confirm new password"), "fictional");
  await user.click(screen.getByText("Save password"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Request another link");
});
