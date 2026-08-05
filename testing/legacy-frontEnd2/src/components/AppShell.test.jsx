import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AppShell from "./AppShell";

afterEach(cleanup);

const baseAccount = {
  id: "account-1",
  fullName: "Islam Gacem",
  email: "islam@example.com",
  role: "user",
};

describe("AppShell account avatar", () => {
  it("shows initials when the account has no avatar", () => {
    const { container } = render(
      <AppShell account={baseAccount} page="home" onNavigate={vi.fn()} onLogout={vi.fn()} health="online">
        <div>Content</div>
      </AppShell>,
    );

    expect(container.querySelector(".nav-avatar").textContent).toContain("IG");
    expect(container.querySelector(".nav-avatar img")).toBeNull();
  });

  it("updates navigation images when refreshAccount supplies a new avatar URL", () => {
    const firstAvatar = "/api/v1/uploads/first-avatar";
    const secondAvatar = "/api/v1/uploads/second-avatar";
    const view = render(
      <AppShell account={{ ...baseAccount, avatarUrl: firstAvatar }} page="profile" onNavigate={vi.fn()} onLogout={vi.fn()} health="online">
        <div>Content</div>
      </AppShell>,
    );

    expect(view.container.querySelector(".nav-avatar img").getAttribute("src")).toBe(firstAvatar);
    expect(view.container.querySelector(".bottom-nav__avatar").getAttribute("src")).toBe(firstAvatar);

    view.rerender(
      <AppShell account={{ ...baseAccount, avatarUrl: secondAvatar }} page="profile" onNavigate={vi.fn()} onLogout={vi.fn()} health="online">
        <div>Content</div>
      </AppShell>,
    );

    expect(view.container.querySelector(".nav-avatar img").getAttribute("src")).toBe(secondAvatar);
    expect(view.container.querySelector(".bottom-nav__avatar").getAttribute("src")).toBe(secondAvatar);
  });
});
