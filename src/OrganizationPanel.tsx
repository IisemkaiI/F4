import { useEffect, useRef, useState } from "react";
import {
  Building2,
  UserPlus,
  RefreshCw,
  Send,
  UsersRound,
  Download,
  CalendarClock,
  CircleCheck,
  AlertTriangle,
  BookOpen,
  ArrowUpRight,
} from "lucide-react";

type Course = { id: number; title: string };
type Organization = { id: number; name: string; member_count: number };
type Member = {
  user_id: number;
  email: string;
  full_name: string;
  department: string;
  department_id: number | null;
};
type Department = {
  id: number;
  organization_id: number;
  name: string;
  member_count: number;
};
type ReportRow = {
  assignment_id: number;
  user_id: number;
  full_name: string;
  email: string;
  department: string;
  course_id: number;
  course_title: string;
  progress: number;
  completed: boolean;
  assigned_at: string;
  due_at: string | null;
  overdue: boolean;
};
type ReportSummary = {
  employees: number;
  assignments: number;
  completed: number;
  in_progress: number;
  overdue: number;
  completion_rate: number;
  departments: {
    department: string;
    employees: number;
    assignments: number;
    completed: number;
    overdue: number;
    average_progress: number;
  }[];
};

const API =
  import.meta.env.VITE_API_URL ||
  (window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1"
    ? `${window.location.protocol}//${window.location.hostname}:8000/api/v1`
    : `${window.location.origin}/api/v1`);

export default function OrganizationPanel({
  courses,
  adminMode = false,
}: {
  courses: Course[];
  adminMode?: boolean;
}) {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState<number | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [departmentName, setDepartmentName] = useState("");
  const [report, setReport] = useState<ReportRow[]>([]);
  const [overviewRows, setOverviewRows] = useState<ReportRow[]>([]);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportOffset, setReportOffset] = useState(0);
  const [reportHasMore, setReportHasMore] = useState(false);
  const [reportSummary, setReportSummary] = useState<ReportSummary>({
    employees: 0,
    assignments: 0,
    completed: 0,
    in_progress: 0,
    overdue: 0,
    completion_rate: 0,
    departments: [],
  });
  const [reportSearch, setReportSearch] = useState("");
  const [reportDepartment, setReportDepartment] = useState("");
  const [reportCourse, setReportCourse] = useState<number | "">("");
  const [reportStatus, setReportStatus] = useState("all");
  const [name, setName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteDepartment, setInviteDepartment] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [department, setDepartment] = useState("");
  const [courseId, setCourseId] = useState<number | "">("");
  const [dueAt, setDueAt] = useState("");
  const [selectedUsers, setSelectedUsers] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const activeOrganization = useRef<number | null>(null);
  const reportRequest = useRef(0);
  const overviewRequest = useRef(0);
  const token = localStorage.getItem("accessToken") || "";
  const request = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${API}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || "Запрос не выполнен");
    return data;
  };
  const loadOrganizations = async () => {
    const rows = (await request("/organizations")) as Organization[];
    setOrganizations(rows);
    if (organizationId && !rows.some((item) => item.id === organizationId))
      setOrganizationId(null);
    if (!organizationId && rows.length) setOrganizationId(rows[0].id);
  };
  const reportQuery = () => {
    const params = new URLSearchParams();
    if (reportDepartment) params.set("department", reportDepartment);
    if (reportCourse) params.set("course_id", String(reportCourse));
    if (reportStatus !== "all") params.set("status", reportStatus);
    if (reportSearch.trim()) params.set("q", reportSearch.trim());
    params.set("limit", "51");
    params.set("offset", String(reportOffset));
    return params.size ? `?${params.toString()}` : "";
  };
  const loadOverview = async (id: number) => {
    const requestId = ++overviewRequest.current;
    const [people, allRows, summary, departmentsList] = await Promise.all([
      request(`/organizations/${id}/members`),
      request(`/organizations/${id}/report?limit=500`),
      request(`/organizations/${id}/report/summary`),
      request(`/organizations/${id}/departments`),
    ]);
    if (
      requestId !== overviewRequest.current ||
      activeOrganization.current !== id
    )
      return;
    setMembers(people);
    setOverviewRows(allRows);
    setReportSummary(summary);
    setDepartments(departmentsList);
    setSelectedUsers((current) =>
      current.filter((userId) =>
        (people as Member[]).some((person) => person.user_id === userId),
      ),
    );
  };
  const loadReport = async (id: number) => {
    const requestId = ++reportRequest.current;
    setReportLoading(true);
    try {
      const rows = (await request(
        `/organizations/${id}/report${reportQuery()}`,
      )) as ReportRow[];
      if (requestId === reportRequest.current) {
        setReport(rows.slice(0, 50));
        setReportHasMore(rows.length > 50);
      }
    } finally {
      if (requestId === reportRequest.current) setReportLoading(false);
    }
  };
  const loadDetails = async (id: number) => {
    await Promise.all([loadOverview(id), loadReport(id)]);
  };
  useEffect(() => {
    setBusy(true);
    loadOrganizations()
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  }, []);
  useEffect(() => {
    if (!organizationId) {
      activeOrganization.current = null;
      reportRequest.current++;
      overviewRequest.current++;
      setMembers([]);
      setReport([]);
      setOverviewRows([]);
      setReportLoading(false);
      setReportSummary({
        employees: 0,
        assignments: 0,
        completed: 0,
        in_progress: 0,
        overdue: 0,
        completion_rate: 0,
        departments: [],
      });
      return;
    }
    const changedOrganization = activeOrganization.current !== organizationId;
    activeOrganization.current = organizationId;
    if (changedOrganization)
      loadOverview(organizationId).catch((e) => setError(e.message));
    loadReport(organizationId).catch((e) => {
      if (organizationId === activeOrganization.current) setError(e.message);
    });
  }, [
    organizationId,
    reportDepartment,
    reportCourse,
    reportStatus,
    reportSearch,
    reportOffset,
  ]);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Не удалось выполнить действие",
      );
    } finally {
      setBusy(false);
    }
  };
  const createOrganization = () =>
    run(async () => {
      const row = (await request("/organizations", {
        method: "POST",
        body: JSON.stringify({ name }),
      })) as Organization;
      setName("");
      await loadOrganizations();
      setOrganizationId(row.id);
    });
  const addMember = () =>
    organizationId &&
    run(async () => {
      const departmentId = departments.find(
        (item) => String(item.id) === department,
      )?.id;
      await request(`/organizations/${organizationId}/members`, {
        method: "POST",
        body: JSON.stringify(
          departmentId
            ? { email, department_id: departmentId }
            : { email, department },
        ),
      });
      setEmail("");
      setDepartment("");
      await loadDetails(organizationId);
      await loadOrganizations();
    });
  const createDepartment = () =>
    organizationId &&
    run(async () => {
      await request(`/organizations/${organizationId}/departments`, {
        method: "POST",
        body: JSON.stringify({ name: departmentName }),
      });
      setDepartmentName("");
      await loadOverview(organizationId);
    });
  const renameOrganization = () =>
    organizationId &&
    run(async () => {
      const row = (await request(`/admin/organizations/${organizationId}`, {
        method: "PUT",
        body: JSON.stringify({ name: organizationName }),
      })) as Organization;
      setOrganizations((current) =>
        current.map((item) => (item.id === row.id ? row : item)),
      );
      setOrganizationName(row.name);
    });
  const moveMember = (userId: number, value: string) =>
    organizationId &&
    run(async () => {
      await request(
        `/organizations/${organizationId}/members/${userId}/department`,
        {
          method: "PUT",
          body: JSON.stringify({ department_id: value ? Number(value) : null }),
        },
      );
      await loadDetails(organizationId);
    });
  const inviteMember = () =>
    organizationId &&
    run(async () => {
      const invitation = (await request(
        `/organizations/${organizationId}/invitations`,
        {
          method: "POST",
          body: JSON.stringify({
            email: inviteEmail,
            department: inviteDepartment,
          }),
        },
      )) as { invite_url: string };
      setInviteUrl(invitation.invite_url);
      setInviteEmail("");
      setInviteDepartment("");
    });
  const assign = () =>
    organizationId &&
    run(async () => {
      if (!courseId || !selectedUsers.length)
        throw new Error("Выберите курс и хотя бы одного сотрудника");
      await request(`/organizations/${organizationId}/assignments`, {
        method: "POST",
        body: JSON.stringify({
          course_id: courseId,
          user_ids: selectedUsers,
          due_at: dueAt ? new Date(dueAt).toISOString() : null,
        }),
      });
      await loadDetails(organizationId);
    });
  const exportReport = () =>
    organizationId &&
    run(async () => {
      const params = new URLSearchParams();
      if (reportDepartment) params.set("department", reportDepartment);
      if (reportCourse) params.set("course_id", String(reportCourse));
      if (reportStatus !== "all") params.set("status", reportStatus);
      if (reportSearch.trim()) params.set("q", reportSearch.trim());
      const response = await fetch(
        `${API}/organizations/${organizationId}/report.csv?${params}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || "Не удалось выгрузить отчёт");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `organization-${organizationId}-learning-report.csv`;
      link.click();
      URL.revokeObjectURL(url);
    });
  const organization = organizations.find((item) => item.id === organizationId);
  useEffect(() => {
    setOrganizationName(organization?.name || "");
  }, [organization?.id, organization?.name]);
  const upcoming = overviewRows
    .filter((row) => !row.completed && row.due_at && !row.overdue)
    .sort(
      (a, b) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime(),
    )
    .slice(0, 4);
  const today = new Date();

  return (
    <section className="page">
      <div className="org-dashboard-heading">
        <div>
          <div className="eyebrow">КОРПОРАТИВНОЕ ОБУЧЕНИЕ</div>
          <h1>{organization?.name || "Организации"}</h1>
          <p>Назначения, сроки и прогресс сотрудников в одном месте.</p>
        </div>
        <div className="organization-toolbar">
          {adminMode && organization && (
            <form
              className="organization-form-row"
              onSubmit={(e) => {
                e.preventDefault();
                renameOrganization();
              }}
            >
              <input
                aria-label="Название организации"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                minLength={2}
                maxLength={200}
              />
              <button
                className="primary"
                disabled={busy || organizationName === organization.name}
              >
                Сохранить название
              </button>
            </form>
          )}
          <select
            aria-label="Организация"
            value={organizationId ?? ""}
            onChange={(e) => setOrganizationId(Number(e.target.value) || null)}
          >
            <option value="">Выберите организацию</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name} · {org.member_count} чел.
              </option>
            ))}
          </select>
          <button
            className="icon-button"
            title="Обновить"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await loadOrganizations();
                if (organizationId) await loadDetails(organizationId);
              })
            }
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>
      {!organizations.length && (
        <form
          className="organization-card"
          onSubmit={(e) => {
            e.preventDefault();
            createOrganization();
          }}
        >
          <h2>
            <Building2 size={18} />
            Создать организацию
          </h2>
          <p>
            Организация появится в списке, вы будете добавлены как её
            руководитель.
          </p>
          <div className="organization-form-row">
            <input
              required
              minLength={2}
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Название организации"
            />
            <button className="primary" disabled={busy}>
              Создать
            </button>
          </div>
        </form>
      )}
      {organizationId && (
        <>
          <div className="organization-report-summary org-kpis">
            <article>
              <span>
                <UsersRound size={14} />
                Сотрудники
              </span>
              <strong>{organization?.member_count ?? members.length}</strong>
              <small>в организации</small>
            </article>
            <article>
              <span>
                <BookOpen size={14} />
                Назначено курсов
              </span>
              <strong>{reportSummary.assignments}</strong>
              <small>активных назначений</small>
            </article>
            <article className="org-kpi-complete">
              <span>
                <CircleCheck size={14} />
                Завершено
              </span>
              <strong>{reportSummary.completion_rate}%</strong>
              <div className="org-kpi-track">
                <i style={{ width: `${reportSummary.completion_rate}%` }} />
              </div>
            </article>
            <article className={reportSummary.overdue ? "has-overdue" : ""}>
              <span>
                <AlertTriangle size={14} />
                Просрочено
              </span>
              <strong>{reportSummary.overdue}</strong>
              <small>
                {reportSummary.overdue
                  ? "назначений требуют внимания"
                  : "нет просроченных назначений"}
              </small>
            </article>
          </div>
          <div className="organization-grid">
            <form
              className="organization-card"
              onSubmit={(e) => {
                e.preventDefault();
                addMember();
              }}
            >
              <h2>
                <UserPlus size={18} />
                Добавить сотрудника
              </h2>
              <p>
                Пользователь должен заранее зарегистрироваться на платформе.
              </p>
              <label>
                Почта
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Почта сотрудника"
                />
              </label>
              {departments.length ? (
                <label>
                  Подразделение
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                  >
                    <option value="">Без подразделения</option>
                    {departments.map((item) => (
                      <option key={item.id} value={String(item.id)}>
                        {" "}
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label>
                  Подразделение
                  <input
                    maxLength={120}
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Создайте подразделение ниже"
                  />
                </label>
              )}
              <button className="primary" disabled={busy}>
                Добавить участника
              </button>
            </form>
            <section className="organization-card">
              <h2>
                <Building2 size={18} />
                Подразделения
              </h2>
              <p>
                Создавайте структуру организации и перемещайте сотрудников между
                командами.
              </p>
              <form
                className="organization-form-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  createDepartment();
                }}
              >
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  placeholder="Например, Продажи"
                />
                <button className="primary" disabled={busy}>
                  Добавить
                </button>
              </form>
              {departments.map((item) => (
                <div className="lesson-material-row" key={item.id}>
                  <b>{item.name}</b>
                  <small>{item.member_count} сотрудников</small>
                </div>
              ))}
            </section>
            <form
              className="organization-card org-invite-card"
              onSubmit={(e) => {
                e.preventDefault();
                inviteMember();
              }}
            >
              <h2>
                <UserPlus size={18} />
                Пригласить нового сотрудника
              </h2>
              <p>
                Создайте персональную ссылку на регистрацию. Она действует 7
                дней и привязана к указанной почте.
              </p>
              <label>
                Почта
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="Почта нового сотрудника"
                />
              </label>
              <label>
                Отдел
                <input
                  maxLength={120}
                  value={inviteDepartment}
                  onChange={(e) => setInviteDepartment(e.target.value)}
                  placeholder="Например, Продажи"
                />
              </label>
              <button className="primary" disabled={busy}>
                Создать приглашение
              </button>
              {inviteUrl && (
                <div className="organization-invite">
                  <input
                    readOnly
                    aria-label="Ссылка-приглашение"
                    value={inviteUrl}
                  />
                  <button
                    type="button"
                    className="card-cta"
                    onClick={() =>
                      navigator.clipboard
                        .writeText(inviteUrl)
                        .then(() => setError("Ссылка скопирована"))
                        .catch(() =>
                          setError(
                            "Не удалось скопировать — скопируйте ссылку вручную",
                          ),
                        )
                    }
                  >
                    Копировать ссылку
                  </button>
                </div>
              )}
            </form>
            <form
              className="organization-card org-assign-card"
              onSubmit={(e) => {
                e.preventDefault();
                assign();
              }}
            >
              <h2>
                <Send size={18} />
                Назначить курс
              </h2>
              <p>Назначение автоматически записывает сотрудников на курс.</p>
              <label>
                Курс
                <select
                  required
                  value={courseId}
                  onChange={(e) => setCourseId(Number(e.target.value) || "")}
                >
                  <option value="">Выберите опубликованный курс</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Срок завершения
                <input
                  type="datetime-local"
                  value={dueAt}
                  onChange={(e) => setDueAt(e.target.value)}
                />
              </label>
              <button
                className="primary"
                disabled={busy || members.length === 0}
              >
                Назначить выбранным ({selectedUsers.length})
              </button>
            </form>
          </div>
          <div className="organization-card member-picker">
            <h2>
              <UsersRound size={18} />
              Сотрудники организации <span>{members.length}</span>
            </h2>
            {members.length ? (
              <div className="member-check-list">
                {members.map((member) => (
                  <label key={member.user_id}>
                    <input
                      type="checkbox"
                      checked={selectedUsers.includes(member.user_id)}
                      onChange={(e) =>
                        setSelectedUsers((current) =>
                          e.target.checked
                            ? [...current, member.user_id]
                            : current.filter((id) => id !== member.user_id),
                        )
                      }
                    />
                    <span>
                      <b>{member.full_name}</b>
                      <small>
                        {member.email} ·{" "}
                        {member.department || "Отдел не указан"}
                      </small>
                    </span>
                    <select
                      aria-label={`Подразделение сотрудника ${member.full_name}`}
                      value={
                        departments.find(
                          (item) => item.name === member.department,
                        )?.id ?? ""
                      }
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        moveMember(member.user_id, e.target.value)
                      }
                    >
                      <option value="">Без подразделения</option>
                      {departments.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            ) : (
              <p>Добавьте первого сотрудника по его почте.</p>
            )}
          </div>
          <div className="org-dashboard-columns">
            <div className="org-dashboard-main">
              {reportSummary.departments.length > 0 && (
                <div className="organization-card organization-report org-departments">
                  <div className="org-section-heading">
                    <div>
                      <h2>По подразделениям</h2>
                      <p>Доля завершённых назначений</p>
                    </div>
                    <ArrowUpRight size={16} />
                  </div>
                  <div className="org-department-grid">
                    {reportSummary.departments.map((row) => (
                      <article key={row.department}>
                        <div>
                          <b>{row.department}</b>
                          <span>{row.average_progress}%</span>
                        </div>
                        <div className="org-kpi-track">
                          <i style={{ width: `${row.average_progress}%` }} />
                        </div>
                        <small>
                          {row.employees} сотрудников · {row.assignments}{" "}
                          назначений · {row.overdue} просрочено
                        </small>
                      </article>
                    ))}
                  </div>
                </div>
              )}
              <div className="organization-card organization-report org-report-card">
                <div className="organization-report-head">
                  <div>
                    <h2>Прогресс сотрудников</h2>
                    <small>
                      {reportLoading
                        ? "Обновляем данные отчёта…"
                        : "Назначения, сроки и статус обучения"}
                    </small>
                  </div>
                  <button
                    className="card-cta"
                    disabled={busy || reportLoading}
                    onClick={exportReport}
                  >
                    <Download size={14} />
                    Скачать отчёт
                  </button>
                </div>
                <div className="organization-report-filters">
                  <input
                    type="search"
                    value={reportSearch}
                    onChange={(e) => {
                      setReportOffset(0);
                      setReportSearch(e.target.value);
                    }}
                    placeholder="Имя, почта или курс"
                    aria-label="Поиск в отчёте"
                  />
                  <select
                    aria-label="Фильтр по подразделению"
                    value={reportDepartment}
                    onChange={(e) => {
                      setReportOffset(0);
                      setReportDepartment(e.target.value);
                    }}
                  >
                    <option value="">Все подразделения</option>
                    <option value="__none__">Без подразделения</option>
                    {Array.from(
                      new Set(
                        members
                          .map((member) => member.department.trim())
                          .filter(Boolean),
                      ),
                    )
                      .sort()
                      .map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                  </select>
                  <select
                    aria-label="Фильтр по курсу"
                    value={reportCourse}
                    onChange={(e) => {
                      setReportOffset(0);
                      setReportCourse(Number(e.target.value) || "");
                    }}
                  >
                    <option value="">Все курсы</option>
                    {courses.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Фильтр по статусу"
                    value={reportStatus}
                    onChange={(e) => {
                      setReportOffset(0);
                      setReportStatus(e.target.value);
                    }}
                  >
                    <option value="all">Все статусы</option>
                    <option value="completed">Завершённые</option>
                    <option value="in_progress">В процессе</option>
                    <option value="overdue">Просроченные</option>
                    <option value="no_due">Без срока</option>
                  </select>
                </div>
                {report.length ? (
                  <div className="organization-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Сотрудник</th>
                          <th>Подразделение</th>
                          <th>Курс</th>
                          <th>Прогресс</th>
                          <th>Назначен</th>
                          <th>Срок</th>
                          <th>Статус</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.map((row) => (
                          <tr key={row.assignment_id}>
                            <td>
                              <b>{row.full_name}</b>
                              <small>{row.email}</small>
                            </td>
                            <td>{row.department || "—"}</td>
                            <td>{row.course_title}</td>
                            <td>{row.completed ? 100 : row.progress}%</td>
                            <td>
                              {new Date(row.assigned_at).toLocaleDateString(
                                "ru-RU",
                              )}
                            </td>
                            <td>
                              {row.due_at
                                ? new Date(row.due_at).toLocaleDateString(
                                    "ru-RU",
                                  )
                                : "Без срока"}
                            </td>
                            <td>
                              <span
                                className={`organization-status ${row.completed ? "complete" : row.overdue ? "late" : ""}`}
                              >
                                {row.completed
                                  ? "Завершён"
                                  : row.overdue
                                    ? "Просрочен"
                                    : "В процессе"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>Для выбранных фильтров назначений нет.</p>
                )}
                <div className="report-pagination">
                  <span>
                    Строки {report.length ? reportOffset + 1 : 0}–
                    {reportOffset + report.length}
                    {reportHasMore
                      ? " · есть следующая страница"
                      : " · конец списка"}
                  </span>
                  <button
                    type="button"
                    disabled={reportLoading || reportOffset === 0}
                    onClick={() =>
                      setReportOffset(Math.max(0, reportOffset - 50))
                    }
                  >
                    Назад
                  </button>
                  <button
                    type="button"
                    disabled={reportLoading || !reportHasMore}
                    onClick={() => setReportOffset(reportOffset + 50)}
                  >
                    Дальше
                  </button>
                </div>
              </div>
            </div>
            <aside className="org-dashboard-side">
              <div className="organization-card org-deadlines">
                <div className="org-section-heading">
                  <div>
                    <h2>Ближайшие сроки</h2>
                    <p>Незавершённые назначения</p>
                  </div>
                  <CalendarClock size={17} />
                </div>
                {upcoming.length ? (
                  upcoming.map((row) => {
                    const due = new Date(row.due_at!);
                    const days = Math.ceil(
                      (due.getTime() - today.getTime()) / 86400000,
                    );
                    return (
                      <article key={row.assignment_id}>
                        <div className="org-date-box">
                          <b>{due.getDate()}</b>
                          <small>
                            {due.toLocaleDateString("ru-RU", {
                              month: "short",
                            })}
                          </small>
                        </div>
                        <div className="org-deadline-copy">
                          <b>{row.course_title}</b>
                          <small>
                            {row.full_name} ·{" "}
                            {row.department || "Без подразделения"}
                          </small>
                        </div>
                        <em>
                          {days === 0
                            ? "сегодня"
                            : days === 1
                              ? "завтра"
                              : `${days} дн.`}
                        </em>
                      </article>
                    );
                  })
                ) : (
                  <p className="org-no-deadlines">
                    Нет незавершённых назначений с ближайшим сроком.
                  </p>
                )}
              </div>
              <div className="organization-card org-quick-actions">
                <div className="org-section-heading">
                  <div>
                    <h2>Быстрые действия</h2>
                    <p>Управление обучением</p>
                  </div>
                </div>
                <button
                  onClick={() =>
                    document
                      .querySelector(".org-assign-card")
                      ?.scrollIntoView({ behavior: "smooth", block: "center" })
                  }
                >
                  <Send size={15} />
                  Назначить курс <ArrowUpRight size={14} />
                </button>
                <button
                  onClick={() =>
                    document
                      .querySelector(".org-invite-card")
                      ?.scrollIntoView({ behavior: "smooth", block: "center" })
                  }
                >
                  <UserPlus size={15} />
                  Пригласить сотрудника <ArrowUpRight size={14} />
                </button>
              </div>
            </aside>
          </div>
        </>
      )}
      {error && <div className="form-error">{error}</div>}
    </section>
  );
}
