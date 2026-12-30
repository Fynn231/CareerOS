import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { CareerShell } from "./CareerShell";
import { renderToStaticMarkup } from "react-dom/server";
import RootLayout, { metadata } from "../app/layout";

const route = vi.hoisted(() => ({ pathname: "/quest" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));

it("offers Today as the sole active private-account destination", () => {
  route.pathname = "/workspace/today";
  render(<CareerShell><main>Today fixture</main></CareerShell>);
  expect(screen.getByRole("link", { name: "Today" })).toHaveAttribute("href", "/workspace/today");
  expect(screen.getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByLabelText("Current data mode")).toHaveTextContent("Private account");
  expect(screen.getAllByRole("link").filter(link => link.hasAttribute("aria-current"))).toHaveLength(1);
  route.pathname = "/quest";
});

it.each([
  ['/workspace/resume-library','Resumes'], ['/workspace/prepare','Application prep'],
])('activates only the actual private workflow destination %s',(pathname,label)=>{
 route.pathname=pathname;render(<CareerShell><main>Private workflow fixture</main></CareerShell>);
 expect(screen.getByRole('link',{name:label})).toHaveAttribute('aria-current','page');
 expect(screen.getAllByRole('link').filter(link=>link.hasAttribute('aria-current'))).toHaveLength(1);
 route.pathname='/quest';
});
it("frames the existing page with real navigation and an honest fictional-demo mode", () => {
  render(<CareerShell><main><h1>Existing page fixture</h1></main></CareerShell>);
  const nav = screen.getByRole("navigation", { name: "Primary CareerOS navigation" });
  expect(within(nav).getByRole("link", { name: /Quest Board/i })).toHaveAttribute("href", "/quest");
  expect(screen.getByLabelText("Current data mode")).toHaveTextContent("Fictional demo");
  expect(screen.getByRole("heading", { name: "Existing page fixture" })).toBeInTheDocument();
});

it("provides the real workflow routes with one most-specific active destination", () => {
  route.pathname = "/workspace/contacts";
  render(<CareerShell><main>Contacts fixture</main></CareerShell>);
  const nav = screen.getByRole("navigation", { name: "Primary CareerOS navigation" });
  for (const [label, href] of [
    ["Quest Board", "/quest"], ["Application prep", "/workspace/prepare"],
    ["Classic tracker", "/tracker"], ["Private workspace", "/workspace"],
    ["Recruiter contacts", "/workspace/contacts"], ["Resumes", "/workspace/resume-library"],
    ["Account access", "/login"],
  ]) expect(within(nav).getByRole("link", { name: label })).toHaveAttribute("href", href);
  const active = within(nav).getAllByRole("link").filter(link => link.getAttribute("aria-current") === "page");
  expect(active).toHaveLength(1);
  expect(active[0]).toHaveTextContent("Recruiter contacts");
});

it.each([
  ["/", "Fictional demo"], ["/quest", "Fictional demo"], ["/quest/", "Fictional demo"], ["/tracker/", "Fictional demo"], ["/tracker", "Fictional demo"],
  ["/prepare", "Local preparation"], ["/login", "Account access"],
  ["/workspace", "Private account"], ["/workspace/contacts", "Private account"],
  ["/workspace/resume-library", "Private account"], ["/workspace/prepare", "Private account"],
  ["/workspace/resumes", "Private account"], ["/workspace/resumes/detail", "CareerOS"],
  ["/workspace-other", "CareerOS"], ["/unknown", "CareerOS"],
])("labels %s with the route's data boundary, not an authentication assertion", (pathname, mode) => {
  route.pathname = pathname;
  render(<CareerShell><main>Page fixture</main></CareerShell>);
  expect(screen.getByLabelText("Current data mode")).toHaveTextContent(mode);
});

it("skips navigation to a focusable content target without adding a nested main", async () => {
  const user = userEvent.setup();
  render(<CareerShell><main><h1>Preserved page</h1></main></CareerShell>);
  const skip = screen.getByRole("link", { name: "Skip to content" });
  const id = skip.getAttribute("href")!.slice(1);
  const target = document.getElementById(id);
  expect(target).toContainElement(screen.getByRole("heading", { name: "Preserved page" }));
  expect(screen.getAllByRole("main")).toHaveLength(1);
  await user.click(skip);
  expect(target).toHaveFocus();
});

it("opens and closes the inline navigation disclosure", async () => {
  const user = userEvent.setup();
  render(<CareerShell><main>Page fixture</main></CareerShell>);
  const toggle = screen.getByRole("button", { name: "Menu" });
  const nav = screen.getByRole("navigation", { name: "Primary CareerOS navigation" });
  expect(toggle).toHaveAttribute("aria-controls", nav.id);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  await user.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  await user.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
});

it("closes the menu on Escape and restores focus to its trigger", async () => {
  const user = userEvent.setup();
  render(<CareerShell><main>Page fixture</main></CareerShell>);
  const toggle = screen.getByRole("button", { name: "Menu" });
  await user.click(toggle);
  screen.getByRole("link", { name: "Recruiter contacts" }).focus();
  await user.keyboard("{Escape}");
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(toggle).toHaveFocus();
});

it("closes the disclosure on pathname change without stealing page focus", async () => {
  const user = userEvent.setup();
  route.pathname = "/quest";
  const page = <CareerShell><main><button>Page action</button></main></CareerShell>;
  const { rerender } = render(page);
  const toggle = screen.getByRole("button", { name: "Menu" });
  await user.click(toggle);
  screen.getByRole("button", { name: "Page action" }).focus();
  route.pathname = "/prepare";
  rerender(<CareerShell><main><button>Page action</button></main></CareerShell>);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByRole("button", { name: "Page action" })).toHaveFocus();
  route.pathname = "/quest";
  rerender(page);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
});

it("frames server-rendered root children with mixed-mode product metadata", () => {
  route.pathname = "/quest";
  const html = renderToStaticMarkup(<RootLayout><main><h1>Server page fixture</h1></main></RootLayout>);
  const document = new DOMParser().parseFromString(html, "text/html");
  expect(document.querySelector('nav[aria-label="Primary CareerOS navigation"]')).not.toBeNull();
  expect(document.querySelector('#careeros-content h1')?.textContent).toBe("Server page fixture");
  expect(metadata.description).toMatch(/fictional/i);
  expect(metadata.description).toMatch(/local/i);
  expect(metadata.description).toMatch(/private/i);
});

it.each(["/workspace/not-a-route", "/workspace/resumes/detail", "/prepare/not-a-route", "/unknown"])(
  "keeps unknown destination %s neutral with no misleading active link", pathname => {
    route.pathname = pathname;
    render(<CareerShell><main>Unknown page fixture</main></CareerShell>);
    expect(screen.getByLabelText("Current data mode")).toHaveTextContent("CareerOS");
    const nav = screen.getByRole("navigation", { name: "Primary CareerOS navigation" });
    expect(within(nav).getAllByRole("link").filter(link => link.hasAttribute("aria-current"))).toHaveLength(0);
  },
);

it("has no redundant tagline after the navigation simplification", () => {
  route.pathname = "/quest";
  render(<CareerShell><main>Quest fixture</main></CareerShell>);
  expect(screen.queryByText("Career operations / Quest log")).not.toBeInTheDocument();
  const header = screen.getByRole("banner");
  expect(header.querySelector("p.caption")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#careeros-content");
  expect(screen.getByLabelText("Current data mode")).toHaveTextContent("Fictional demo");
  expect(screen.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-controls", "careeros-navigation");
});

it("frames the page with all nine original destinations and one active destination", () => {
  route.pathname = "/workspace/today";
  render(<CareerShell><main>Today fixture</main></CareerShell>);
  const nav = screen.getByRole("navigation", { name: "Primary CareerOS navigation" });
  for (const [label, href] of [
    ["Quest Board", "/quest"],
    ["Discover jobs", "/workspace/discover"],
    ["Application prep", "/workspace/prepare"],
    ["Classic tracker", "/tracker"],
    ["Today", "/workspace/today"],
    ["Private workspace", "/workspace"],
    ["Recruiter contacts", "/workspace/contacts"],
    ["Resumes", "/workspace/resume-library"],
    ["Account access", "/login"],
  ]) {
    expect(within(nav).getByRole("link", { name: label })).toHaveAttribute("href", href);
  }
  expect(screen.getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");
  expect(
    screen.getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page"),
  ).toHaveLength(1);
});

it.each([["/workspace/help", "Help"], ["/workspace/prepare/tutorial", "Quick start"]])("keeps permanent utility navigation on %s without replacing primary routes", (pathname, label) => {
  route.pathname = pathname;
  render(<CareerShell><main>Guide fixture</main></CareerShell>);
  const primary = screen.getByRole("navigation", { name: "Primary CareerOS navigation" });
  expect(within(primary).getAllByRole("link")).toHaveLength(11);
  const utility = screen.getByRole("group", { name: "Help and learning" });
  expect(screen.getByRole("navigation")).toBe(primary);
  expect(within(utility).getByRole("link", { name: "Help" })).toHaveAttribute("href", "/workspace/help");
  expect(within(utility).getByRole("link", { name: "Quick start" })).toHaveAttribute("href", "/workspace/prepare/tutorial");
  expect(within(utility).getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
  expect(screen.getByLabelText("Current data mode")).toHaveTextContent("CareerOS");
});

it("offers an optional private-route first-use hint and remembers dismissal only across this shell's route changes", async () => {
  const user = userEvent.setup();
  const storage = vi.spyOn(Storage.prototype, "setItem");
  route.pathname = "/workspace/today";
  const { rerender } = render(<CareerShell><main><button>Underlying action</button></main></CareerShell>);
  expect(screen.getByRole("complementary", { name: "New to the workflow?" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Underlying action" }));
  expect(screen.getByRole("button", { name: "Underlying action" })).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Not now, dismiss quick start hint" }));
  expect(screen.queryByRole("complementary", { name: "New to the workflow?" })).not.toBeInTheDocument();
  expect(document.getElementById("careeros-content")).toHaveFocus();
  route.pathname = "/workspace/discover";
  rerender(<CareerShell><main>Discover fixture</main></CareerShell>);
  expect(screen.queryByRole("complementary", { name: "New to the workflow?" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Quick start" })).toBeInTheDocument();
  expect(storage).not.toHaveBeenCalled(); storage.mockRestore();
});

it.each(["/quest", "/login", "/workspace/help", "/workspace/prepare/tutorial", "/unknown"])("does not interrupt %s with a first-use hint", pathname => {
  route.pathname = pathname;
  render(<CareerShell><main>Page fixture</main></CareerShell>);
  expect(screen.queryByRole("complementary", { name: "New to the workflow?" })).not.toBeInTheDocument();
});

it("provides bounded responsive guide surfaces, visible focus, reduced-motion rules and 44px controls", () => {
  for (const relative of ["app/workspace/help/help.module.css", "app/workspace/prepare/tutorial/tutorial.module.css"]) {
    const css = readFileSync(relative, "utf8");
    expect(css).toMatch(/max-inline-size:\s*[^;]+/);
    expect(css).toMatch(/min-block-size:\s*44px/);
    expect(css).toMatch(/:focus-visible/);
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce/);
    expect(css).toMatch(/flex-wrap:\s*wrap/);
  }
  const shell = readFileSync("components/CareerShell.module.css", "utf8");
  expect(shell).toMatch(/\.utilities/);
  expect(shell).toMatch(/\.hint/);
});

it("offers only the public demo pages in the static Pages build", async () => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_CAREEROS_STATIC_DEMO", "1");
  const { CareerShell: StaticShell } = await import("./CareerShell");
  route.pathname = "/quest";
  render(<StaticShell><main>Static fixture</main></StaticShell>);
  const nav = screen.getByRole("navigation", { name: "Primary CareerOS navigation" });
  expect(within(nav).getAllByRole("link").map(link => link.getAttribute("href"))).toEqual(["/quest", "/tracker"]);
  expect(screen.queryByRole("link", { name: "Help" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Find a page" })).toBeNull();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("links to Operations and Import preview and marks the active one", () => {
  route.pathname = "/workspace/operations";
  render(<CareerShell><main>Ops fixture</main></CareerShell>);
  expect(screen.getByRole("link", { name: "Operations" })).toHaveAttribute("href", "/workspace/operations");
  expect(screen.getByRole("link", { name: "Operations" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "Import preview" })).toHaveAttribute("href", "/workspace/import");
  route.pathname = "/quest";
});

it('toggles professional styling without losing a draft, the mode badge or route state', async()=>{
  const user=userEvent.setup();
  route.pathname='/workspace/prepare';
  const {rerender}=render(<CareerShell><input aria-label="Draft"/></CareerShell>);
  const input=screen.getByLabelText('Draft');
  await user.type(input,'A fictional draft');
  const toggle=screen.getByRole('button',{name:'Professional mode'});
  await user.click(toggle);
  expect(toggle).toHaveAttribute('aria-pressed','true');
  expect(input).toHaveValue('A fictional draft');
  expect(input.closest('[data-style]')).toHaveAttribute('data-style','professional');
  route.pathname='/workspace/operations/11111111-1111-4111-8111-111111111111';
  rerender(<CareerShell><main>History</main></CareerShell>);
  expect(screen.getByRole('link',{name:'Operations'})).toHaveAttribute('aria-current','page');
  expect(screen.getByLabelText('Current data mode')).toHaveTextContent('Private account');
  expect(toggle).toHaveAttribute('aria-pressed','true');
  route.pathname='/quest';
});

it('finds the real résumé library with an unaccented query and restores focus on Escape',async()=>{
  route.pathname='/workspace';
  const user=userEvent.setup();
  render(<CareerShell><main>Fixture</main></CareerShell>);
  const button=screen.getByRole('button',{name:'Find a page'});
  await user.keyboard('{Control>}k{/Control}');
  const search=screen.getByRole('searchbox');
  expect(search).toHaveFocus();
  await user.type(search,'resume');
  expect(screen.getByRole('status')).toHaveTextContent('One match');
  await user.keyboard('{ArrowDown}');
  expect(document.activeElement).toHaveAttribute('href','/workspace/resume-library');
  await user.keyboard('{Escape}');
  expect(button).toHaveFocus();
  expect(button).toHaveAttribute('aria-expanded','false');
  await user.click(button);
  expect(screen.getByRole('searchbox')).toHaveValue('');
  await user.type(screen.getByRole('searchbox'),'résumé');
  expect(screen.getByRole('status')).toHaveTextContent('One match');
  route.pathname='/quest';
});

it('leaves shortcuts in drafts alone, preserves draft text and resets the query across routes',async()=>{
  route.pathname='/workspace/prepare';
  const user=userEvent.setup();
  const page=<CareerShell><textarea aria-label="Letter"/></CareerShell>;
  const {rerender}=render(page);
  const letter=screen.getByLabelText('Letter');
  await user.type(letter,'Proof before claims');
  const shortcut=new KeyboardEvent('keydown',{key:'k',metaKey:true,bubbles:true,cancelable:true});
  expect(letter.dispatchEvent(shortcut)).toBe(true);
  expect(letter).toHaveFocus();
  expect(screen.queryByRole('searchbox')).toBeNull();
  await user.click(screen.getByRole('button',{name:'Find a page'}));
  const search=screen.getByRole('searchbox');
  await user.type(search,'zzz unknown');
  expect(screen.getByRole('status')).toHaveTextContent('No matching pages');
  await user.clear(search);
  await user.type(search,'gates');
  expect(screen.getByRole('link',{name:'Practice a review'})).toHaveAttribute('href','/workspace/help#review-practice');
  expect(letter).toHaveValue('Proof before claims');
  route.pathname='/workspace/help';
  rerender(<CareerShell><main>Help</main></CareerShell>);
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect(screen.getByLabelText('Current data mode')).toHaveTextContent('Guide');
  route.pathname='/quest';
});

it('only follows a single search match on Enter without contacting an external site',async()=>{
  route.pathname='/workspace/capture';
  const user=userEvent.setup();
  render(<CareerShell><main>Fixture</main></CareerShell>);
  expect(screen.getByLabelText('Current data mode')).toHaveTextContent('Local sandbox');
  await user.click(screen.getByRole('button',{name:'Find a page'}));
  const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
  try {
    await user.keyboard('{Enter}');
    expect(click).not.toHaveBeenCalled();
    await user.keyboard('outcomes{Enter}');
    expect(click).toHaveBeenCalledTimes(1);
    expect(click.mock.instances[0]).toHaveAttribute('href','/workspace/operations');
  } finally { click.mockRestore(); }
  route.pathname='/quest';
});
