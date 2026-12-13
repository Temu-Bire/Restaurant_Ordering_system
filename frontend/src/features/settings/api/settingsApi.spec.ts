import { describe, it, expect, vi, beforeEach } from "vitest";
import { api } from "../../../lib/apiClient";
import { getSettings, updateSettings } from "./settingsApi";

vi.mock("../../../lib/apiClient", () => ({
  api: {
    catalog: {
      get: vi.fn(),
      patch: vi.fn(),
    },
  },
}));

describe("settingsApi (catalog-service)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches and updates global settings", async () => {
    vi.mocked(api.catalog.get).mockResolvedValueOnce({ name: "Arif Food" });
    vi.mocked(api.catalog.patch).mockResolvedValueOnce({ name: "Arif Kitchen" });

    await getSettings();
    expect(api.catalog.get).toHaveBeenCalledWith("/settings", { auth: false });

    await updateSettings({ name: "Arif Kitchen", taxRate: 15 });
    expect(api.catalog.patch).toHaveBeenCalledWith("/settings", {
      name: "Arif Kitchen",
      taxRate: 15,
    });
  });
});
