import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  Bell,
  ChevronDown,
  ClipboardCheck,
  Download,
  FileCheck2,
  HeartPulse,
  LayoutDashboard,
  Menu,
  MoreHorizontal,
  QrCode,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "MediCard - Employee Health Card" },
      {
        name: "description",
        content: "Static demo for Employee Health Card administration",
      },
    ],
  }),
  component: Index,
});

type View = "dashboard" | "employees" | "family" | "card" | "import" | "audit";

const employees = [
  {
    id: "EMP-1001",
    name: "Aarav Sharma",
    role: "Product Designer",
    department: "Design",
    status: "Active",
    card: "Issued",
    initials: "AS",
  },
  {
    id: "EMP-1002",
    name: "Meera Iyer",
    role: "Frontend Engineer",
    department: "Engineering",
    status: "Active",
    card: "Issued",
    initials: "MI",
  },
  {
    id: "EMP-1003",
    name: "Kabir Nair",
    role: "Finance Analyst",
    department: "Finance",
    status: "Active",
    card: "Pending",
    initials: "KN",
  },
  {
    id: "EMP-1004",
    name: "Tara Patel",
    role: "People Partner",
    department: "People",
    status: "On leave",
    card: "Issued",
    initials: "TP",
  },
];

const familyMembers = [
  { name: "Ananya Sharma", relation: "Spouse", age: 31, status: "Verified", card: "Linked" },
  { name: "Vihaan Sharma", relation: "Son", age: 8, status: "Verified", card: "Linked" },
  { name: "Neha Iyer", relation: "Sister", age: 29, status: "Pending", card: "Not issued" },
];

const auditRows = [
  {
    time: "Today, 10:42",
    actor: "Riya Kapoor",
    action: "Health card issued",
    target: "EMP-1001",
    type: "Card",
  },
  {
    time: "Today, 09:18",
    actor: "Riya Kapoor",
    action: "Employee details updated",
    target: "EMP-1002",
    type: "Employee",
  },
  {
    time: "Yesterday, 16:05",
    actor: "System",
    action: "Import validated",
    target: "12 records",
    type: "Import",
  },
  {
    time: "Yesterday, 14:31",
    actor: "Arjun Mehta",
    action: "Family member added",
    target: "EMP-1001",
    type: "Family",
  },
];

function DemoBanner() {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <ShieldCheck className="h-4 w-4 shrink-0" />
      <span className="font-medium">Demo mode</span>
      <span className="hidden text-amber-700 sm:inline">
        Fictional data only. Actions do not save or send to a server.
      </span>
    </div>
  );
}

function StatCard({
  title,
  value,
  change,
  icon,
  tone,
}: {
  title: string;
  value: string;
  change: string;
  icon: ReactNode;
  tone: "green" | "blue" | "amber" | "violet";
}) {
  const tones = {
    green: "bg-emerald-50 text-emerald-700",
    blue: "bg-sky-50 text-sky-700",
    amber: "bg-amber-50 text-amber-700",
    violet: "bg-violet-50 text-violet-700",
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{value}</p>
        </div>
        <div className={`grid h-10 w-10 place-items-center rounded-lg ${tones[tone]}`}>{icon}</div>
      </div>
      <p className="mt-3 text-xs font-medium text-emerald-700">{change}</p>
    </div>
  );
}

function Sidebar({
  view,
  setView,
  open,
  setOpen,
}: {
  view: View;
  setView: (view: View) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const items: { id: View; label: string; icon: ReactNode }[] = [
    { id: "dashboard", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: "employees", label: "Employees", icon: <Users className="h-4 w-4" /> },
    { id: "family", label: "Family members", icon: <Users className="h-4 w-4" /> },
    { id: "card", label: "Health cards", icon: <QrCode className="h-4 w-4" /> },
    { id: "import", label: "Import data", icon: <Download className="h-4 w-4" /> },
    { id: "audit", label: "Audit log", icon: <ClipboardCheck className="h-4 w-4" /> },
  ];
  return (
    <>
      {open && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-teal-700 text-white shadow-sm">
            <HeartPulse className="h-5 w-5" />
          </div>
          <div>
            <p className="font-bold tracking-tight text-slate-950">MediCard</p>
            <p className="text-[11px] text-slate-500">Employee health records</p>
          </div>
          <button
            className="ml-auto lg:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-5">
          {items.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setView(item.id);
                setOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                view === item.id
                  ? "bg-teal-50 text-teal-800"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>
        <div className="m-3 rounded-xl border border-slate-200 p-3">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-slate-900 text-xs font-bold text-white">
              RK
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">Riya Kapoor</p>
              <p className="text-xs text-slate-500">Super Admin</p>
            </div>
            <ChevronDown className="ml-auto h-4 w-4 text-slate-400" />
          </div>
        </div>
      </aside>
    </>
  );
}

function Header({ setOpen, title }: { setOpen: (open: boolean) => void; title: string }) {
  return (
    <header className="flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
      <button className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
        <Menu className="h-5 w-5" />
      </button>
      <h1 className="text-lg font-bold tracking-tight text-slate-950">{title}</h1>
      <div className="ml-auto flex items-center gap-2">
        <button className="relative grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600">
          <Bell className="h-4 w-4" />
          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-rose-500" />
        </button>
        <Badge className="hidden rounded-full bg-teal-50 text-teal-800 sm:flex" variant="outline">
          Demo workspace
        </Badge>
      </div>
    </header>
  );
}

function Dashboard({ setView }: { setView: (view: View) => void }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-slate-500">Tuesday, 29 November</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">
            Good morning, Riya
          </h2>
        </div>
        <Button onClick={() => setView("employees")} className="bg-teal-700 hover:bg-teal-800">
          <UserPlus className="h-4 w-4" /> Add employee
        </Button>
      </div>
      <DemoBanner />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total employees"
          value="248"
          change="+12 this month"
          tone="blue"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          title="Active cards"
          value="231"
          change="93.1% coverage"
          tone="green"
          icon={<QrCode className="h-5 w-5" />}
        />
        <StatCard
          title="Family members"
          value="186"
          change="+8 this month"
          tone="violet"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          title="Pending review"
          value="17"
          change="Needs attention"
          tone="amber"
          icon={<ClipboardCheck className="h-5 w-5" />}
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="font-bold text-slate-950">Recent employees</h3>
              <p className="mt-0.5 text-xs text-slate-500">Latest directory activity</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setView("employees")}>
              View all
            </Button>
          </div>
          <EmployeeTable compact />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-950">Card status</h3>
              <p className="mt-0.5 text-xs text-slate-500">Current health card coverage</p>
            </div>
            <MoreHorizontal className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-6 flex items-center gap-6">
            <div className="relative grid h-32 w-32 shrink-0 place-items-center rounded-full bg-[conic-gradient(#0f766e_0_93%,#e2e8f0_93%_100%)]">
              <div className="grid h-24 w-24 place-items-center rounded-full bg-white text-center">
                <div>
                  <p className="text-2xl font-bold text-slate-950">93%</p>
                  <p className="text-[10px] text-slate-500">issued</p>
                </div>
              </div>
            </div>
            <div className="space-y-3 text-sm">
              <p className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-teal-700" />{" "}
                <span className="text-slate-500">Issued</span>
                <strong className="ml-auto text-slate-950">231</strong>
              </p>
              <p className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />{" "}
                <span className="text-slate-500">Pending</span>
                <strong className="ml-auto text-slate-950">17</strong>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function EmployeeTable({ compact = false }: { compact?: boolean }) {
  const rows = compact ? employees.slice(0, 4) : employees;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-100 text-xs text-slate-500">
            <th className="px-5 py-3 font-medium">Employee</th>
            <th className="px-4 py-3 font-medium">Department</th>
            {!compact && <th className="px-4 py-3 font-medium">Status</th>}
            <th className="px-4 py-3 font-medium">Card</th>
            <th className="w-12 px-3 py-3" />
          </tr>
        </thead>
        <tbody>
          {rows.map((employee) => (
            <tr key={employee.id} className="border-b border-slate-100 last:border-0">
              <td className="px-5 py-3">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-50 text-xs font-bold text-teal-800">
                    {employee.initials}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-950">{employee.name}</p>
                    <p className="text-xs text-slate-500">
                      {employee.id} · {employee.role}
                    </p>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3 text-slate-600">{employee.department}</td>
              {!compact && (
                <td className="px-4 py-3">
                  <Badge
                    variant="outline"
                    className={
                      employee.status === "Active"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-amber-200 bg-amber-50 text-amber-700"
                    }
                  >
                    {employee.status}
                  </Badge>
                </td>
              )}
              <td className="px-4 py-3">
                <Badge
                  variant="outline"
                  className={
                    employee.card === "Issued"
                      ? "border-teal-200 text-teal-800"
                      : "border-slate-200 text-slate-600"
                  }
                >
                  {employee.card}
                </Badge>
              </td>
              <td className="px-3 py-3">
                <MoreHorizontal className="h-4 w-4 text-slate-400" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EmployeesView() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<(typeof employees)[number] | null>(null);
  const filtered = useMemo(
    () =>
      employees.filter((employee) =>
        `${employee.name} ${employee.id} ${employee.department}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [query],
  );
  return (
    <div className="space-y-5">
      <DemoBanner />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
            placeholder="Search name, ID or department"
          />
        </div>
        <Button
          className="bg-teal-700 hover:bg-teal-800"
          onClick={() => setSelected(employees[0] ?? null)}
        >
          <UserPlus className="h-4 w-4" /> Demo add employee
        </Button>
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <EmployeeTable />
          {filtered.length !== employees.length && (
            <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              {filtered.length} matching fictional employees
            </div>
          )}
        </div>
        {selected ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="grid h-12 w-12 place-items-center rounded-full bg-teal-50 font-bold text-teal-800">
                  {selected.initials}
                </div>
                <div>
                  <p className="font-bold text-slate-950">{selected.name}</p>
                  <p className="text-xs text-slate-500">{selected.id}</p>
                </div>
              </div>
              <button onClick={() => setSelected(null)} aria-label="Close employee details">
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Department</p>
                <p className="mt-1 font-semibold">{selected.department}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Card</p>
                <p className="mt-1 font-semibold">{selected.card}</p>
              </div>
            </div>
            <div className="mt-4 space-y-2">
              <Button variant="outline" className="w-full">
                Edit demo profile
              </Button>
              <Button className="w-full bg-teal-700 hover:bg-teal-800">Preview health card</Button>
            </div>
          </div>
        ) : (
          <div className="grid min-h-52 place-items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <div>
              <Users className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-700">Select an employee</p>
              <p className="mt-1 text-xs text-slate-500">
                View the fictional employee details here.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function FamilyView() {
  return (
    <div className="space-y-5">
      <DemoBanner />
      <div className="flex justify-end">
        <Button className="bg-teal-700 hover:bg-teal-800">
          <Users className="h-4 w-4" /> Add family member
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {familyMembers.map((member) => (
          <div
            key={member.name}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between">
              <div className="grid h-11 w-11 place-items-center rounded-full bg-violet-50 text-sm font-bold text-violet-700">
                {member.name
                  .split(" ")
                  .map((part) => part[0])
                  .join("")}
              </div>
              <Badge
                variant="outline"
                className={
                  member.status === "Verified"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-700"
                }
              >
                {member.status}
              </Badge>
            </div>
            <h3 className="mt-4 font-bold text-slate-950">{member.name}</h3>
            <p className="mt-1 text-sm text-slate-500">
              {member.relation} · {member.age} years
            </p>
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">Health card</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">{member.card}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CardView() {
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-5">
      <DemoBanner />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#0f766e,#134e4a)] p-6 text-white shadow-xl sm:p-8">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-100">
                MediCard
              </p>
              <h2 className="mt-2 text-2xl font-bold">Employee Health Card</h2>
              <p className="mt-1 text-sm text-teal-100">Fictional preview · Demo only</p>
            </div>
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-white/15">
              <HeartPulse className="h-6 w-6" />
            </div>
          </div>
          <div className="mt-8 grid gap-6 sm:grid-cols-[1fr_150px]">
            <div>
              <p className="text-sm text-teal-100">Employee</p>
              <p className="mt-1 text-xl font-bold">Aarav Sharma</p>
              <p className="mt-1 text-sm text-teal-100">EMP-1001 · Design</p>
              <div className="mt-7 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-teal-100">Blood group</p>
                  <p className="mt-1 font-bold">O+ (demo)</p>
                </div>
                <div>
                  <p className="text-xs text-teal-100">Emergency</p>
                  <p className="mt-1 font-bold">Contact on file</p>
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-white/15 bg-white p-3 text-slate-950">
              <div className="grid aspect-square place-items-center rounded-lg bg-[linear-gradient(45deg,#e2e8f0_25%,transparent_25%,transparent_75%,#e2e8f0_75%),linear-gradient(45deg,#e2e8f0_25%,transparent_25%,transparent_75%,#e2e8f0_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px]">
                <QrCode className="h-20 w-20 text-slate-900" />
              </div>
              <p className="mt-2 text-center text-[10px] font-semibold text-slate-500">
                NON-SENSITIVE DEMO QR
              </p>
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="font-bold text-slate-950">Card details</h3>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <Badge className="bg-emerald-50 text-emerald-700">Issued</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Issued on</span>
                <strong>18 Nov 2026</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Valid until</span>
                <strong>18 Nov 2027</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Linked family</span>
                <strong>2 members</strong>
              </div>
            </div>
          </div>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => setVisible((value) => !value)}
          >
            {visible ? "Hide demo fields" : "Preview visible fields"}
          </Button>
          {visible && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
              Demo fields: blood group, emergency contact, allergies marked “sample”.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ImportView() {
  const [validated, setValidated] = useState(false);
  return (
    <div className="space-y-5">
      <DemoBanner />
      <div className="grid gap-6 xl:grid-cols-[320px_1fr]">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-bold text-slate-950">Import employees</h3>
          <p className="mt-1 text-sm text-slate-500">
            Upload a CSV in demo mode. No file leaves this browser.
          </p>
          <div className="mt-5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
            <Download className="mx-auto h-7 w-7 text-slate-400" />
            <p className="mt-3 text-sm font-semibold text-slate-700">Drop CSV here</p>
            <p className="mt-1 text-xs text-slate-500">or choose a demo file</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={() => setValidated(true)}>
              Choose sample.csv
            </Button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="font-bold text-slate-950">Validation preview</h3>
              <p className="mt-1 text-xs text-slate-500">
                {validated ? "Sample file checked locally" : "Select a demo file to begin"}
              </p>
            </div>
            {validated && <Badge className="bg-amber-50 text-amber-800">2 issues found</Badge>}
          </div>
          {validated ? (
            <div className="divide-y divide-slate-100">
              {[
                ["EMP-1008", "Email format", "invalid-email", "Fix email", "error"],
                ["EMP-1012", "Department", "Unknown", "Use a valid department", "warning"],
                ["EMP-1014", "Employee ID", "EMP-1014", "Ready", "success"],
              ].map(([id, field, value, result, kind]) => (
                <div
                  key={id}
                  className="grid grid-cols-[90px_100px_1fr_140px] gap-3 px-5 py-4 text-sm max-sm:grid-cols-2"
                >
                  <strong className="text-slate-900">{id}</strong>
                  <span className="text-slate-500">{field}</span>
                  <span
                    className={
                      kind === "error"
                        ? "text-rose-700"
                        : kind === "warning"
                          ? "text-amber-700"
                          : "text-slate-700"
                    }
                  >
                    {value}
                  </span>
                  <span className="text-xs font-medium text-slate-600">{result}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid min-h-64 place-items-center text-center">
              <div>
                <FileCheck2 className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 text-sm text-slate-500">No demo file selected</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AuditView() {
  const [filter, setFilter] = useState("All");
  const filtered = auditRows.filter((row) => filter === "All" || row.type === filter);
  return (
    <div className="space-y-5">
      <DemoBanner />
      <div className="flex flex-wrap gap-2">
        {["All", "Card", "Employee", "Import", "Family"].map((item) => (
          <Button
            key={item}
            size="sm"
            variant={filter === item ? "default" : "outline"}
            className={filter === item ? "bg-teal-700" : ""}
            onClick={() => setFilter(item)}
          >
            {item}
          </Button>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="font-bold text-slate-950">Activity history</h3>
          <p className="mt-1 text-xs text-slate-500">Fictional demo events</p>
        </div>
        <div className="divide-y divide-slate-100">
          {filtered.map((row) => (
            <div
              key={`${row.time}-${row.action}`}
              className="grid gap-3 px-5 py-4 sm:grid-cols-[150px_160px_1fr_120px] sm:items-center"
            >
              <span className="text-xs text-slate-500">{row.time}</span>
              <span className="text-sm font-semibold text-slate-800">{row.actor}</span>
              <div>
                <p className="text-sm font-medium text-slate-900">{row.action}</p>
                <p className="mt-0.5 text-xs text-slate-500">{row.target}</p>
              </div>
              <Badge variant="outline" className="w-fit">
                {row.type}
              </Badge>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Index() {
  const [view, setView] = useState<View>("dashboard");
  const [menuOpen, setMenuOpen] = useState(false);
  const titles: Record<View, string> = {
    dashboard: "Overview",
    employees: "Employees",
    family: "Family members",
    card: "Health cards",
    import: "Import data",
    audit: "Audit log",
  };
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950 lg:flex">
      <Sidebar view={view} setView={setView} open={menuOpen} setOpen={setMenuOpen} />
      <div className="min-w-0 flex-1">
        <Header setOpen={setMenuOpen} title={titles[view]} />
        <main className="mx-auto max-w-[1440px] p-4 sm:p-6">
          {view === "dashboard" && <Dashboard setView={setView} />}
          {view === "employees" && <EmployeesView />}
          {view === "family" && <FamilyView />}
          {view === "card" && <CardView />}
          {view === "import" && <ImportView />}
          {view === "audit" && <AuditView />}
        </main>
      </div>
    </div>
  );
}
