import { describe, expect, it } from "vitest";
import { statusOptionsForRole } from "./index";
import { Role, hasRole } from "../../../shared/types/user";

describe("statusOptionsForRole", () => {
  it("chefs can only move orders to preparing/ready", () => {
    expect(statusOptionsForRole("CHEF").map((o) => o.value)).toEqual(["preparing", "ready"]);
  });

  it("waiters confirm/serve/handover/complete/cancel but never prepare", () => {
    const values = statusOptionsForRole("WAITER").map((o) => o.value);
    expect(values).toContain("confirmed");
    expect(values).toContain("served");
    expect(values).toContain("out_for_delivery");
    expect(values).toContain("completed");
    expect(values).toContain("cancelled");
    expect(values).not.toContain("preparing");
    expect(values).not.toContain("ready");
    expect(values).not.toContain("pending");
  });

  it("admins get no status actions (read-only oversight)", () => {
    expect(statusOptionsForRole("ADMIN")).toEqual([]);
  });
});

describe("hasRole (exact role routing)", () => {
  it("requires an exact match — no hierarchy inheritance", () => {
    expect(hasRole(Role.WAITER, Role.WAITER)).toBe(true);
    expect(hasRole(Role.ADMIN, Role.WAITER)).toBe(false);
    expect(hasRole(Role.ADMIN, Role.CHEF)).toBe(false);
    expect(hasRole(Role.ADMIN, Role.ADMIN)).toBe(true);
    expect(hasRole(Role.WAITER, Role.CHEF)).toBe(false);
    expect(hasRole(Role.WAITER, Role.CUSTOMER)).toBe(false);
    expect(hasRole(Role.CHEF, Role.WAITER)).toBe(false);
  });
});
