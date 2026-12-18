import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GuestSetup } from "./GuestSetup";

vi.mock("./guest-actions", () => ({
  finishGuest: async () => ({message: "Sign-in saved for this local account."}),
}));

it("announces completion across a server refresh and never shows it to a different owner", async () => {
  const user = userEvent.setup();
  const setup = (complete: boolean, id = "river") =>
    <GuestSetup key={id + "-password"} id={id} needsEmail={false} complete={complete} />;
  const { rerender } = render(setup(false));
  await user.type(screen.getByLabelText("New sandbox password"), "fictional");
  await user.type(screen.getByLabelText("Confirm sandbox password"), "fictional");
  await user.click(screen.getByRole("button", { name:"Save sign-in" }));
  await screen.findByRole("status");
  rerender(setup(true));
  expect(screen.getByRole("status")).toHaveTextContent("Sign-in saved");
  expect(screen.queryByRole("heading")).toBeNull();
  rerender(setup(true, "robin"));
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});
