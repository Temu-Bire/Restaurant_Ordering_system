import { useState, type FormEvent } from "react";
import { AlertCircle } from "lucide-react";

import Button from "../../../shared/components/ui/Button";
import Input from "../../../shared/components/ui/Input";
import Modal from "../../../shared/components/ui/Modal";
import Select from "../../../shared/components/ui/Select";
import type { Branch } from "../types";

export interface BranchFormData {
  name: string;
  address: string;
  phone: string;
  isActive?: boolean;
}

interface BranchFormModalProps {
  branch: Branch | null;
  onClose: () => void;
  onSave: (data: BranchFormData) => Promise<void>;
}

export default function BranchFormModal({
  branch,
  onClose,
  onSave,
}: BranchFormModalProps) {
  const [name, setName] = useState(branch?.name ?? "");
  const [address, setAddress] = useState(branch?.address ?? "");
  const [phone, setPhone] = useState(branch?.phone ?? "");
  const [status, setStatus] = useState(
    branch && !branch.isActive ? "inactive" : "active"
  );
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [errors, setErrors] = useState<{
    name?: string;
    address?: string;
    phone?: string;
  }>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitError("");

    const next: typeof errors = {};
    if (!name.trim()) next.name = "Branch name is required";
    if (!address.trim()) next.address = "Branch address is required";
    if (!phone.trim()) next.phone = "Branch phone is required";

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        address: address.trim(),
        phone: phone.trim(),
        ...(branch ? { isActive: status === "active" } : {}),
      });
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to save branch"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={branch ? `Edit Branch: ${branch.name}` : "Create New Branch"}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {submitError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs font-semibold text-danger">
            <AlertCircle className="size-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        <Input
          id="branch-name"
          label="Branch Name *"
          placeholder="e.g. Bole Main Branch"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />

        <Input
          id="branch-address"
          label="Address *"
          placeholder="e.g. Bole Road, Addis Ababa"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          error={errors.address}
        />

        <Input
          id="branch-phone"
          label="Phone *"
          type="tel"
          placeholder="e.g. +251 11 555 0100"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          error={errors.phone}
        />

        {branch && (
          <Select
            id="branch-status"
            label="Status"
            value={status}
            options={[
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ]}
            onChange={(e) => setStatus(e.target.value)}
          />
        )}

        <div className="flex justify-end gap-3 border-t border-border pt-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : branch ? "Save Changes" : "Create Branch"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
