import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Calendar,
  Clock,
  UserPlus,
  Plus,
  Pencil,
  Trash2,
  AlertCircle,
  Sun,
  Moon,
  RotateCcw,
} from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import DataTable, { type Column } from "../../../shared/components/ui/DataTable";
import FilterTabs from "../../../shared/components/ui/FilterTabs";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import ConfirmDialog from "../../../shared/components/ui/ConfirmDialog";

type ShiftTemplate = {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  daysOfWeek: number[];
  branchId: string;
};

type ShiftAssignment = {
  id: string;
  employeeId: string;
  employeeName: string;
  shiftTemplateId: string;
  shiftName: string;
  date: string;
  status: "scheduled" | "confirmed" | "completed" | "cancelled";
};

type Filter = "all" | "this_week" | "next_week" | "this_month";

export default function BranchManagerShiftsPage() {
  const { t } = useTranslation();
  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
  const [filter, setFilter] = useState<Filter>("this_week");
  const [loadError, setLoadError] = useState("");

  // Mock data for now - replace with actual API calls
  useEffect(() => {
    // TODO: Replace with actual API calls to workforce service
    // const loadData = async () => {
    //   try {
    //     const [templatesRes, assignmentsRes] = await Promise.all([
    //       api.workforce.get<ShiftTemplate[]>("/shifts/templates"),
    //       api.workforce.get<ShiftAssignment[]>("/shifts/assignments"),
    //     ]);
    //     setTemplates(templatesRes);
    //     setAssignments(assignmentsRes);
    //   } catch (err) {
    //     setLoadError(err instanceof Error ? err.message : "Failed to load shifts");
    //   }
    // };
    // void loadData();
    
    // Mock data
    setTemplates([
      { id: "1", name: "Morning Shift", startTime: "06:00", endTime: "14:00", daysOfWeek: [1,2,3,4,5], branchId: "1" },
      { id: "2", name: "Evening Shift", startTime: "14:00", endTime: "22:00", daysOfWeek: [1,2,3,4,5,6], branchId: "1" },
      { id: "3", name: "Night Shift", startTime: "22:00", endTime: "06:00", daysOfWeek: [1,2,3,4,5,6,0], branchId: "1" },
      { id: "4", name: "Weekend Brunch", startTime: "08:00", endTime: "16:00", daysOfWeek: [0,6], branchId: "1" },
    ]);
    
    setAssignments([
      { id: "1", employeeId: "1", employeeName: "John Doe", shiftTemplateId: "1", shiftName: "Morning Shift", date: "2026-12-09", status: "scheduled" },
      { id: "2", employeeId: "2", employeeName: "Jane Smith", shiftTemplateId: "2", shiftName: "Evening Shift", date: "2026-12-09", status: "scheduled" },
      { id: "3", employeeId: "3", employeeName: "Mike Johnson", shiftTemplateId: "3", shiftName: "Night Shift", date: "2026-12-09", status: "scheduled" },
      { id: "4", employeeId: "1", employeeName: "John Doe", shiftTemplateId: "1", shiftName: "Morning Shift", date: "2026-12-10", status: "scheduled" },
      { id: "5", employeeId: "4", employeeName: "Sarah Wilson", shiftTemplateId: "4", shiftName: "Weekend Brunch", date: "2026-12-13", status: "scheduled" },
    ]);
  }, []);

  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const getDayLabels = (days: number[]) => days.map(d => dayLabels[d]).join(", ");

  const templateColumns: Column<ShiftTemplate>[] = [
    { header: "Name", cell: (s) => <span className="font-medium">{s.name}</span> },
    { header: "Time", cell: (s) => `${s.startTime} - ${s.endTime}` },
    { header: "Days", cell: (s) => getDayLabels(s.daysOfWeek) },
    {
      header: "Actions",
      cell: (s) => (
        <div className="flex gap-4 text-muted">
          <button className="hover:text-foreground transition-colors" aria-label={`Edit ${s.name}`}>
            <Pencil className="size-4" />
          </button>
          <button className="hover:text-danger transition-colors" aria-label={`Delete ${s.name}`}>
            <Trash2 className="size-4" />
          </button>
        </div>
      ),
    },
  ];

  const assignmentColumns: Column<ShiftAssignment>[] = [
    { header: "Date", cell: (a) => new Date(a.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) },
    { header: "Employee", cell: (a) => <span className="font-medium">{a.employeeName}</span> },
    { header: "Shift", cell: (a) => a.shiftName },
    { header: "Time", cell: (a) => {
      const template = templates.find(t => t.id === a.shiftTemplateId);
      return template ? `${template.startTime} - ${template.endTime}` : "—";
    }},
    {
      header: "Status",
      cell: (a) => {
        const statusMap: Record<string, import("../../../shared/components/ui/Badge").BadgeVariant> = {
          scheduled: "neutral",
          confirmed: "info",
          completed: "ok",
          cancelled: "failed",
        };
        return <Badge variant={statusMap[a.status] ?? "neutral"}>{a.status}</Badge>;
      },
    },
    {
      header: "Actions",
      cell: (a) => (
        <div className="flex gap-4 text-muted">
          {a.status === "scheduled" && (
            <button className="hover:text-primary transition-colors" aria-label={`Confirm ${a.employeeName}'s shift`}>
              <RotateCcw className="size-4" />
            </button>
          )}
          <button className="hover:text-foreground transition-colors" aria-label={`Edit assignment`}>
            <Pencil className="size-4" />
          </button>
          {a.status !== "completed" && (
            <button className="hover:text-danger transition-colors" aria-label={`Cancel assignment`}>
              <Trash2 className="size-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const filteredAssignments = assignments.filter((a) => {
    const date = new Date(a.date);
    const now = new Date();
    const weekStart = new Date(now.setDate(now.getDate() - now.getDay()));
    const weekEnd = new Date(now.setDate(now.getDate() - now.getDay() + 6));
    const nextWeekStart = new Date(weekStart.getTime() + 7 * 86400000);
    const nextWeekEnd = new Date(weekEnd.getTime() + 7 * 86400000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    switch (filter) {
      case "this_week":
        return date >= weekStart && date <= weekEnd;
      case "next_week":
        return date >= nextWeekStart && date <= nextWeekEnd;
      case "this_month":
        return date >= monthStart && date <= monthEnd;
      default:
        return true;
    }
  });

  const todayAssignments = assignments.filter((a) => {
    const today = new Date().toISOString().split("T")[0];
    return a.date === today;
  });

  const upcomingAssignments = assignments.filter((a) => {
    const date = new Date(a.date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date > today;
  }).slice(0, 5);

  return (
    <>
      <PageHeader
        title="Shift Management"
        description="Manage shift templates, assignments, and weekly schedules"
      />

      {loadError && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-xs font-semibold text-danger" role="alert">
          <AlertCircle className="size-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Today's Shifts Summary */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-xl border-l-4 border-primary p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Today's Shifts</p>
              <p className="text-2xl font-bold text-foreground">{todayAssignments.length}</p>
            </div>
            <div className="size-12 rounded-lg bg-primary/10 flex items-center justify-center">
              <Calendar className="size-6 text-primary" />
            </div>
          </div>
        </Card>
        <Card className="rounded-xl border-l-4 border-emerald-500 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">This Week</p>
              <p className="text-2xl font-bold text-foreground">
                {assignments.filter((a) => {
                  const date = new Date(a.date);
                  const weekStart = new Date();
                  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
                  const weekEnd = new Date();
                  weekEnd.setDate(weekEnd.getDate() - weekEnd.getDay() + 6);
                  return date >= weekStart && date <= weekEnd;
                }).length}
              </p>
            </div>
            <div className="size-12 rounded-lg bg-emerald-500/10 flex items-center justify-center">
              <RotateCcw className="size-6 text-emerald-500" />
            </div>
          </div>
        </Card>
        <Card className="rounded-xl border-l-4 border-amber-500 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Active Templates</p>
              <p className="text-2xl font-bold text-foreground">{templates.length}</p>
            </div>
            <div className="size-12 rounded-lg bg-amber-500/10 flex items-center justify-center">
              <Clock className="size-6 text-amber-500" />
            </div>
          </div>
        </Card>
        <Card className="rounded-xl border-l-4 border-purple-500 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Upcoming (Next 5)</p>
              <p className="text-2xl font-bold text-foreground">{upcomingAssignments.length}</p>
            </div>
            <div className="size-12 rounded-lg bg-purple-500/10 flex items-center justify-center">
              <Calendar className="size-6 text-purple-500" />
            </div>
          </div>
        </Card>
      </div>

      {/* Shift Templates */}
      <section className="mb-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-foreground">Shift Templates</h2>
          <Button className="inline-flex items-center gap-1.5">
            <Plus className="size-4" />
            <span>Create Template</span>
          </Button>
        </div>

        <Card>
          <DataTable
            columns={templateColumns}
            data={templates}
            getRowKey={(s) => s.id}
            emptyMessage="No shift templates defined. Create one to get started."
          />
        </Card>
      </section>

      {/* Shift Assignments */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-foreground">Shift Assignments</h2>
            <div className="w-40">
              <FilterTabs
                value={filter}
                onChange={(val) => setFilter(val as Filter)}
                tabs={[
                  { value: "this_week", label: "This Week" },
                  { value: "next_week", label: "Next Week" },
                  { value: "this_month", label: "This Month" },
                  { value: "all", label: "All" },
                ]}
              />
            </div>
          </div>
          <Button className="inline-flex items-center gap-1.5">
            <UserPlus className="size-4" />
            <span>Assign Shift</span>
          </Button>
        </div>

        <Card>
          <DataTable
            columns={assignmentColumns}
            data={filteredAssignments}
            getRowKey={(a) => a.id}
            emptyMessage="No shift assignments for this period."
          />
        </Card>
      </section>
    </>
  );
}