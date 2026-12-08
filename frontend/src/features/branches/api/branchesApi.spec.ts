import { describe, it, expect, vi, beforeEach } from "vitest";
import { api } from "../../../lib/apiClient";
import {
  listBranches,
  createBranch,
  updateBranch,
  activateBranch,
  deactivateBranch,
} from "./branchesApi";

vi.mock("../../../lib/apiClient", () => ({
  api: {
    catalog: {
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn(),
    },
  },
}));

describe("branchesApi (catalog-service)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists branches with query params", async () => {
    vi.mocked(api.catalog.get).mockResolvedValueOnce({
      data: [{ id: "b-1", name: "Bole" }],
      meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });

    const res = await listBranches({ page: 1, limit: 50, isActive: true });
    expect(api.catalog.get).toHaveBeenCalledWith(
      "/branches?page=1&limit=50&isActive=true",
      { auth: false }
    );
    expect(res.data).toHaveLength(1);
  });

  it("creates, updates, activates, and deactivates branches", async () => {
    vi.mocked(api.catalog.post).mockResolvedValueOnce({ id: "b-1" });
    vi.mocked(api.catalog.patch).mockResolvedValue({ id: "b-1" });

    await createBranch({
      name: "Bole",
      address: "Bole Road",
      phone: "+251110000",
    });
    expect(api.catalog.post).toHaveBeenCalledWith("/branches", {
      name: "Bole",
      address: "Bole Road",
      phone: "+251110000",
    });

    await updateBranch("b-1", { name: "Bole HQ" });
    expect(api.catalog.patch).toHaveBeenCalledWith("/branches/b-1", {
      name: "Bole HQ",
    });

    await activateBranch("b-1");
    expect(api.catalog.patch).toHaveBeenCalledWith("/branches/b-1/activate");

    await deactivateBranch("b-1");
    expect(api.catalog.patch).toHaveBeenCalledWith("/branches/b-1/deactivate");
  });
});
