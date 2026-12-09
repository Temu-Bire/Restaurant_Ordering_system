import { useEffect, useState } from "react";
import { listEmployees, listShifts, listAttendance } from "../api/workforceApi";

export default function WorkforcePage() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  useEffect(() => {
    listEmployees().then(setEmployees).catch(() => {});
    listShifts().then(setShifts).catch(() => {});
    listAttendance().then(setAttendance).catch(() => {});
  }, []);
  return (
    <div className="p-6 space-y-4">
      <h1 className="text-xl font-bold">Workforce</h1>
      <h2 className="font-semibold">Employees</h2>
      <ul>{employees.map((e) => <li key={e.id}>{e.name}</li>)}</ul>
      <h2 className="font-semibold">Shifts</h2>
      <ul>{shifts.map((s) => <li key={s.id}>{s.id}</li>)}</ul>
      <h2 className="font-semibold">Attendance</h2>
      <ul>{attendance.map((a) => <li key={a.id}>{a.id}</li>)}</ul>
    </div>
  );
}
