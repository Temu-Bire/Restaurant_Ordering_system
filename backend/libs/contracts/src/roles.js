export var LegacyRole;
(function (LegacyRole) {
    LegacyRole["CUSTOMER"] = "CUSTOMER";
    LegacyRole["STAFF"] = "STAFF";
    LegacyRole["ADMIN"] = "ADMIN";
})(LegacyRole || (LegacyRole = {}));
export var Role;
(function (Role) {
    Role["SUPER_ADMIN"] = "SUPER_ADMIN";
    Role["HQ_MANAGER"] = "HQ_MANAGER";
    Role["BRANCH_MANAGER"] = "BRANCH_MANAGER";
    Role["CASHIER"] = "CASHIER";
    Role["WAITER"] = "WAITER";
    Role["CHEF"] = "CHEF";
    Role["INVENTORY_CLERK"] = "INVENTORY_CLERK";
    Role["CUSTOMER"] = "CUSTOMER";
})(Role || (Role = {}));
export const LEGACY_TO_NEW_ROLE = {
    [LegacyRole.ADMIN]: Role.SUPER_ADMIN,
    [LegacyRole.STAFF]: Role.CASHIER,
    [LegacyRole.CUSTOMER]: Role.CUSTOMER,
};
export const DEFAULT_BRANCH_ID = 'default';
//# sourceMappingURL=roles.js.map