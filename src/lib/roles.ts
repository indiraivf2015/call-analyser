export const ROLES = {
  admin: { label: "Admin", can: "Everything, including users and costs" },
  auditor: { label: "Auditor", can: "Upload, analyse and review calls" },
  viewer: { label: "Viewer", can: "Read calls and scores only" },
} as const;

export type Role = keyof typeof ROLES;

const RANK: Record<Role, number> = { viewer: 0, auditor: 1, admin: 2 };

export const hasRole = (role: Role, needed: Role) => RANK[role] >= RANK[needed];
