import { describe, expect, it } from "vitest";
import { canAssignRole, canBoard, canRemoveMember, canWorkspace, resolveBoardRole } from "./roles.js";

describe("workspace permissions", () => {
  it("lets viewers see but not invite", () => {
    expect(canWorkspace("VIEWER", "workspace.view")).toBe(true);
    expect(canWorkspace("VIEWER", "members.invite")).toBe(false);
    expect(canWorkspace("VIEWER", "boards.create")).toBe(false);
  });

  it("lets editors create boards but not manage members", () => {
    expect(canWorkspace("EDITOR", "boards.create")).toBe(true);
    expect(canWorkspace("EDITOR", "members.invite")).toBe(false);
  });

  it("reserves deletion for owners", () => {
    expect(canWorkspace("ADMIN", "workspace.delete")).toBe(false);
    expect(canWorkspace("OWNER", "workspace.delete")).toBe(true);
  });

  it("denies everything to non-members", () => {
    expect(canWorkspace(null, "workspace.view")).toBe(false);
  });
});

describe("role assignment", () => {
  it("prevents admins from creating or demoting owners", () => {
    expect(canAssignRole("ADMIN", "EDITOR", "OWNER")).toBe(false);
    expect(canAssignRole("ADMIN", "OWNER", "EDITOR")).toBe(false);
    expect(canAssignRole("ADMIN", "VIEWER", "EDITOR")).toBe(true);
  });

  it("lets owners assign any role", () => {
    expect(canAssignRole("OWNER", "ADMIN", "OWNER")).toBe(true);
  });

  it("prevents editors from changing roles", () => {
    expect(canAssignRole("EDITOR", "VIEWER", "EDITOR")).toBe(false);
  });
});

describe("member removal", () => {
  it("lets members leave but not owners", () => {
    expect(canRemoveMember("VIEWER", "VIEWER", true)).toBe(true);
    expect(canRemoveMember("OWNER", "OWNER", true)).toBe(false);
  });

  it("prevents admins from removing owners", () => {
    expect(canRemoveMember("ADMIN", "OWNER", false)).toBe(false);
    expect(canRemoveMember("ADMIN", "EDITOR", false)).toBe(true);
    expect(canRemoveMember("EDITOR", "VIEWER", false)).toBe(false);
  });
});

describe("board access resolution", () => {
  const base = { visibility: "WORKSPACE" as const, isCreator: false, explicitRole: null };

  it("denies non-members even for workspace boards", () => {
    expect(resolveBoardRole({ ...base, workspaceRole: null })).toBeNull();
  });

  it("maps workspace roles on workspace boards", () => {
    expect(resolveBoardRole({ ...base, workspaceRole: "EDITOR" })).toBe("EDITOR");
    expect(resolveBoardRole({ ...base, workspaceRole: "VIEWER" })).toBe("VIEWER");
    expect(resolveBoardRole({ ...base, workspaceRole: "ADMIN" })).toBe("EDITOR");
  });

  it("lets explicit permissions restrict an editor", () => {
    expect(resolveBoardRole({ ...base, workspaceRole: "EDITOR", explicitRole: "VIEWER" })).toBe("VIEWER");
  });

  it("hides private boards from uninvited members", () => {
    expect(resolveBoardRole({ ...base, visibility: "PRIVATE", workspaceRole: "EDITOR" })).toBeNull();
    expect(resolveBoardRole({ ...base, visibility: "PRIVATE", workspaceRole: "EDITOR", isCreator: true })).toBe("EDITOR");
    expect(resolveBoardRole({ ...base, visibility: "PRIVATE", workspaceRole: "VIEWER", explicitRole: "VIEWER" })).toBe("VIEWER");
    expect(resolveBoardRole({ ...base, visibility: "PRIVATE", workspaceRole: "ADMIN" })).toBe("EDITOR");
  });

  it("gates board actions by role", () => {
    expect(canBoard("VIEWER", "board.view")).toBe(true);
    expect(canBoard("VIEWER", "board.comment")).toBe(true);
    expect(canBoard("VIEWER", "board.edit")).toBe(false);
    expect(canBoard("VIEWER", "board.restore")).toBe(false);
    expect(canBoard("EDITOR", "board.restore")).toBe(true);
    expect(canBoard("EDITOR", "board.manage", "VIEWER")).toBe(false);
    expect(canBoard("EDITOR", "board.manage", "EDITOR")).toBe(true);
    expect(canBoard(null, "board.view")).toBe(false);
  });
});
