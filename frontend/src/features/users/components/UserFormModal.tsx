import { useState, type FormEvent } from "react";

import Button from "../../../shared/components/ui/Button";
import Input from "../../../shared/components/ui/Input";
import Modal from "../../../shared/components/ui/Modal";
import Select from "../../../shared/components/ui/Select";
import { roleOptions, Role, type Role as RoleType, type User } from "../../../shared/types/user";

export interface UserFormData {
  name: string;
  email: string;
  role: Role;
  active: boolean;
  password?: string; // only when adding a new user
}

interface UserFormModalProps {
  user: User | null; // null = adding a new user
  takenEmails: string[]; // lowercase emails of the other users
  onClose: () => void;
  onSave: (data: UserFormData) => void | Promise<void>;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function UserFormModal({
  user,
  takenEmails,
  onClose,
  onSave,
}: UserFormModalProps) {
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [role, setRole] = useState<RoleType>(user?.role ?? Role.CASHIER);
  const [status, setStatus] = useState(
    user && !user.active ? "disabled" : "active"
  );
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});

  const locked = user?.role === Role.SUPER_ADMIN || user?.role === Role.HQ_MANAGER;

  async function submit(e: FormEvent) {
    e.preventDefault();

    const next: typeof errors = {};
    if (!name.trim()) next.name = "Full name is required";

    if (!EMAIL_PATTERN.test(email.trim())) {
      next.email = "Enter a valid email address";
    } else if (takenEmails.includes(email.trim().toLowerCase())) {
      next.email = "This email is already used by another user";
    }

    if (!user && password.length < 8) {
      next.password = "Password must be at least 8 characters";
    }

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        email: email.trim(),
        role,
        active: status === "active",
        password: user ? undefined : password,
      });
      onClose();
    } catch (error) {
      setErrors({
        email: error instanceof Error ? error.message : "Could not save this user",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={user ? "Edit User" : "Add User"}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input
          id="user-name"
          label="Full Name *"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />
        <Input
          id="user-email"
          label="Email *"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            id="user-role"
            label="Role"
            value={role}
            options={roleOptions}
            disabled={locked}
            onChange={(e) => setRole(e.target.value as Role)}
          />
          <Select
            id="user-status"
            label="Status"
            value={status}
            disabled={locked}
            options={[
              { value: "active", label: "Active" },
              { value: "disabled", label: "Disabled" },
            ]}
            onChange={(e) => setStatus(e.target.value)}
          />
        </div>

        {locked && (
          <p className="text-xs text-muted">
            Administrator access can't be changed here.
          </p>
        )}

        {!user && (
          <Input
            id="user-password"
            label="Temporary Password *"
            type="password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save User"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}