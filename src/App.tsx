import { useEffect, useMemo, useState } from "react";
import OrganizationPanel from "./OrganizationPanel";
import {
  BookOpen,
  Search,
  Bell,
  ChevronDown,
  ArrowUpRight,
  ArrowDownToLine,
  Clock3,
  Play,
  Check,
  Menu,
  X,
  LayoutDashboard,
  Compass,
  Bookmark,
  Award,
  Settings,
  ArrowRight,
  CircleCheck,
  LockKeyhole,
  FilePlus2,
  Pencil,
  Send,
  Copy,
  ChevronUp,
  ChevronDown as ChevronDownIcon,
  ShieldCheck,
  UsersRound,
  ClipboardCheck,
  Building2,
} from "lucide-react";

type Course = {
  id: number;
  title: string;
  category: string;
  author: string;
  lessons: number;
  hours: string;
  level: string;
  color: string;
  art: string;
  description: string;
  progress?: number;
  featured?: boolean;
  status?: string;
  created_by?: number | null;
  visibility?: "public" | "link";
  share_code?: string | null;
};
type AccountData = {
  id?: number;
  full_name: string;
  email: string;
  role?: string;
  roles?: string[];
};
function readStoredJson<T>(
  key: string,
  fallback: T,
  isValid: (value: unknown) => value is T,
): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "null");
    return isValid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function isCourseIdList(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((id) => Number.isSafeInteger(id) && id > 0)
  );
}

function isAccountData(value: unknown): value is AccountData | null {
  if (value === null) return true;
  if (!value || typeof value !== "object") return false;
  const account = value as Partial<AccountData>;
  return (
    typeof account.email === "string" &&
    typeof account.full_name === "string" &&
    (account.roles === undefined ||
      (Array.isArray(account.roles) &&
        account.roles.every((role) => typeof role === "string")))
  );
}
const roleNames: Record<string, string> = {
  user: "Участник",
  learner: "Участник",
  author: "Автор курсов",
  instructor: "Преподаватель",
  organization_manager: "Руководитель организации",
  admin: "Администратор",
};
type LessonMaterialData = {
  id: number;
  lesson_id: number;
  filename: string;
  size: number;
  download_url: string;
};
type LessonData = {
  id: number;
  title: string;
  content: string | null;
  video_url: string | null;
  materials: LessonMaterialData[];
  duration_minutes: number;
  position: number;
  is_preview: boolean;
  completed: boolean;
  test_id: number | null;
  practice_assignment: PracticeAssignmentData | null;
  practice_submission: PracticeSubmissionData | null;
};
type SectionData = {
  id: number;
  title: string;
  position: number;
  lessons: LessonData[];
};
type CourseDetail = Course & { sections: SectionData[]; has_access: boolean };
type QuizOption = { id: number; text: string; position: number };
type QuizQuestion = {
  id: number;
  prompt: string;
  question_type: "single" | "multiple" | "boolean" | "text";
  points: number;
  position: number;
  options: QuizOption[];
};
type QuizSession = {
  attempt_id: number;
  attempt_number: number;
  attempts_remaining: number;
  test: {
    id: number;
    lesson_id: number;
    title: string;
    pass_score: number;
    max_attempts: number;
    time_limit_minutes: number | null;
    questions: QuizQuestion[];
  };
};
type QuizAnswer = { selected_option_ids: number[]; text_answer: string };
type QuizResult = {
  score: number;
  passed: boolean;
  pass_score: number;
  results: {
    question_id: number;
    points_awarded: number;
    is_correct: boolean;
    correct_option_ids: number[];
  }[];
};
type CertificateData = {
  id: number;
  course_id: number;
  course_title: string;
  certificate_number: string;
  verification_code: string;
  issued_at: string;
  revoked: boolean;
};
type NotificationItem = {
  id: number;
  title: string;
  message: string;
  created_at: string;
  read: boolean;
};
type CertificateVerification = {
  valid: boolean;
  revoked: boolean;
  certificate_number: string;
  verification_code: string;
  recipient_name: string;
  course_title: string;
  issued_at: string;
};
type QuizDraftUI = {
  title: string;
  pass_score: number;
  max_attempts: number;
  time_limit_minutes: number | null;
  questions: {
    prompt: string;
    question_type: "single" | "multiple" | "boolean" | "text";
    points: number;
    options: { text: string; is_correct: boolean }[];
  }[];
};
type PracticeAssignmentData = {
  id: number;
  lesson_id: number;
  title: string;
  instructions: string;
  max_score: number;
  grading_mode: "manual" | "exact_text";
  accepted_answers: string[];
};
type PracticeAttachment = {
  id: string;
  filename: string;
  size: number;
  download_url: string;
};
type PracticeSubmissionData = {
  id: number;
  assignment_id: number;
  answer_text: string;
  attachments: PracticeAttachment[];
  status: "submitted" | "accepted" | "needs_revision";
  score: number | null;
  feedback: string | null;
  submitted_at: string;
  reviewed_at: string | null;
};
type PracticeDraftUI = {
  title: string;
  instructions: string;
  max_score: number;
  grading_mode: "manual" | "exact_text";
  accepted_answers: string[];
};
type LessonDraftUI = {
  id?: number;
  title: string;
  content: string;
  video_url: string;
  duration_minutes: number;
  position: number;
  is_preview: boolean;
  quiz: QuizDraftUI | null;
  assignment: PracticeDraftUI | null;
  materials: LessonMaterialData[];
  pendingMaterials: File[];
  deletedMaterialIds: number[];
};
type SectionDraftUI = {
  id?: number;
  title: string;
  position?: number;
  lessons: LessonDraftUI[];
};
const courses: Course[] = [
  {
    id: 1,
    title: "Основы продуктового мышления",
    category: "Продукт",
    author: "Анастасия Лебедева",
    lessons: 12,
    hours: "4 ч 20 мин",
    level: "Для начинающих",
    color: "lavender",
    art: "◉",
    description:
      "Научитесь видеть потребности пользователей, формулировать гипотезы и проверять решения на практике.",
    progress: 64,
    featured: true,
  },
  {
    id: 2,
    title: "Визуальный язык данных",
    category: "Дизайн",
    author: "Илья Чернов",
    lessons: 9,
    hours: "3 ч 10 мин",
    level: "Для начинающих",
    color: "peach",
    art: "▥",
    description:
      "Превращайте сложные данные в понятные графики, истории и решения.",
    progress: 28,
  },
  {
    id: 3,
    title: "Python для реальных задач",
    category: "Разработка",
    author: "Мария Соколова",
    lessons: 18,
    hours: "6 ч 45 мин",
    level: "Базовый",
    color: "mint",
    art: "{ }",
    description: "Автоматизируйте рутину и создавайте полезные скрипты с нуля.",
    progress: 0,
  },
  {
    id: 4,
    title: "Письмо, которое убеждает",
    category: "Коммуникации",
    author: "Денис Орлов",
    lessons: 7,
    hours: "2 ч 30 мин",
    level: "Любой уровень",
    color: "blue",
    art: "Aa",
    description:
      "Структурируйте мысли и находите точные слова для любой аудитории.",
    progress: 0,
  },
  {
    id: 5,
    title: "Исследование пользователей",
    category: "Продукт",
    author: "Софья Громова",
    lessons: 11,
    hours: "5 ч",
    level: "Средний",
    color: "yellow",
    art: "⌕",
    description:
      "Проводите интервью, замечайте закономерности и принимайте решения на основе наблюдений.",
    progress: 0,
  },
  {
    id: 6,
    title: "Системный дизайн интерфейсов",
    category: "Дизайн",
    author: "Тимур Алиев",
    lessons: 14,
    hours: "7 ч 15 мин",
    level: "Средний",
    color: "pink",
    art: "▤",
    description:
      "Постройте масштабируемую дизайн-систему и договоритесь о едином языке команды.",
    progress: 0,
  },
];
const courseWord = (count: number) => {
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return "курсов";
  if (last === 1) return "курс";
  if (last >= 2 && last <= 4) return "курса";
  return "курсов";
};
const categories = [
  "Все направления",
  "Продукт",
  "Дизайн",
  "Разработка",
  "Коммуникации",
];
const API =
  import.meta.env.VITE_API_URL ||
  (window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1"
    ? `${window.location.protocol}//${window.location.hostname}:8000/api/v1`
    : `${window.location.origin}/api/v1`);
const API_ORIGIN = API.replace(/\/api\/v1\/?$/, "");
const blankQuiz = (): QuizDraftUI => ({
  title: "Проверка знаний",
  pass_score: 70,
  max_attempts: 3,
  time_limit_minutes: null,
  questions: [
    {
      prompt: "Новый вопрос",
      question_type: "single",
      points: 1,
      options: [
        { text: "Правильный ответ", is_correct: true },
        { text: "Другой вариант", is_correct: false },
      ],
    },
  ],
});
const blankLesson = (position: number, isPreview: boolean): LessonDraftUI => ({
  title: "Новый урок",
  content: "",
  video_url: "",
  duration_minutes: 10,
  position,
  is_preview: isPreview,
  quiz: null,
  assignment: null,
  materials: [],
  pendingMaterials: [],
  deletedMaterialIds: [],
});
const blankSection = (position: number): SectionDraftUI => ({
  title: "Новый раздел",
  position,
  lessons: [blankLesson(0, position === 0)],
});
function PracticeEditor({
  assignment,
  onChange,
  onRemove,
}: {
  assignment: PracticeDraftUI;
  onChange: (assignment: PracticeDraftUI) => void;
  onRemove: () => void;
}) {
  return (
    <div className="practice-draft">
      <div className="quiz-draft-head">
        <strong>
          <ClipboardCheck size={14} />
          Практическое задание
        </strong>
        <button
          type="button"
          className="remove-item"
          onClick={onRemove}
          title="Удалить задание"
        >
          <X size={14} />
        </button>
      </div>
      <label>
        Название задания
        <input
          value={assignment.title}
          onChange={(event) =>
            onChange({ ...assignment, title: event.target.value })
          }
          maxLength={255}
        />
      </label>
      <label>
        Инструкция
        <textarea
          rows={4}
          value={assignment.instructions}
          onChange={(event) =>
            onChange({ ...assignment, instructions: event.target.value })
          }
          maxLength={20000}
          placeholder="Опишите ожидаемый результат, критерии и формат ответа"
        />
      </label>
      <label>
        Проверка ответа
        <select
          value={assignment.grading_mode}
          onChange={(event) =>
            onChange({
              ...assignment,
              grading_mode: event.target.value as "manual" | "exact_text",
            })
          }
        >
          <option value="manual">Вручную преподавателем</option>
          <option value="exact_text">Автоматически — точное совпадение</option>
        </select>
      </label>
      {assignment.grading_mode === "exact_text" && (
        <label>
          Допустимые ответы
          <textarea
            rows={3}
            value={assignment.accepted_answers.join("\n")}
            onChange={(event) =>
              onChange({
                ...assignment,
                accepted_answers: event.target.value.split("\n"),
              })
            }
            placeholder="По одному варианту на строку"
          />
          <small>
            Регистр и лишние пробелы не учитываются. Автоматическая проверка
            применяется к текстовым ответам.
          </small>
        </label>
      )}
      <label>
        Максимальная оценка
        <input
          type="number"
          min={1}
          max={1000}
          value={assignment.max_score}
          onChange={(event) =>
            onChange({ ...assignment, max_score: Number(event.target.value) })
          }
        />
      </label>
      <small>
        {assignment.grading_mode === "manual"
          ? "Ответы учеников будут доступны преподавателю в разделе «Практические»."
          : "Верные ответы принимаются автоматически; остальные можно отправить повторно."}
      </small>
    </div>
  );
}
function CourseReviewerManager({ courseId }: { courseId: number }) {
  const [options, setOptions] = useState<
    { id: number; email: string; full_name: string }[]
  >([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = async () => {
    const response = await fetch(`${API}/courses/${courseId}/reviewers`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
      },
    });
    const data = await response.json();
    if (!response.ok)
      throw new Error(data.detail || "Не удалось загрузить проверяющих");
    setOptions(data.available);
    setSelected(data.assigned_ids);
  };
  useEffect(() => {
    load().catch((reason) =>
      setError(reason instanceof Error ? reason.message : "Ошибка загрузки"),
    );
  }, [courseId]);
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${API}/courses/${courseId}/reviewers`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ user_ids: selected }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Не удалось сохранить список");
      setSelected(data.assigned_ids);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Не удалось сохранить список",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="practice-draft course-reviewer-manager">
      <div className="quiz-draft-head">
        <strong>
          <UsersRound size={14} />
          Проверяющие этого курса
        </strong>
        <small>доступ к ответам учеников</small>
      </div>
      <p>
        Автор курса и администратор видят работы автоматически. Добавьте
        преподавателей, которым нужно проверять этот курс.
      </p>
      {options.length ? (
        options.map((person) => (
          <label className="preview-toggle" key={person.id}>
            <input
              type="checkbox"
              checked={selected.includes(person.id)}
              onChange={(event) =>
                setSelected((current) =>
                  event.target.checked
                    ? [...new Set([...current, person.id])]
                    : current.filter((id) => id !== person.id),
                )
              }
            />
            {person.full_name} · {person.email}
          </label>
        ))
      ) : (
        <small>
          Нет активных пользователей с ролью проверяющего. Сначала назначьте
          такую роль в панели администратора.
        </small>
      )}
      <button type="button" className="card-cta" disabled={busy} onClick={save}>
        {busy ? "Сохраняем…" : "Сохранить проверяющих"}
      </button>
      {error && <div className="form-error">{error}</div>}
    </section>
  );
}
function LessonMaterialsEditor({
  lesson,
  onFiles,
  onRemove,
}: {
  lesson: LessonDraftUI;
  onFiles: (files: File[]) => void;
  onRemove: (material: LessonMaterialData) => void;
}) {
  const [error, setError] = useState("");
  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    const total =
      lesson.materials.length +
      lesson.pendingMaterials.length +
      selected.length;
    if (total > 5) {
      setError("К уроку можно прикрепить не более 5 файлов");
      event.target.value = "";
      return;
    }
    const oversized = selected.find((file) => file.size > 10 * 1024 * 1024);
    if (oversized) {
      setError(`${oversized.name}: размер больше 10 МБ`);
      event.target.value = "";
      return;
    }
    setError("");
    onFiles([...lesson.pendingMaterials, ...selected]);
    event.target.value = "";
  };
  return (
    <div className="lesson-material-editor">
      <div className="quiz-draft-head">
        <strong>
          <FilePlus2 size={14} />
          Материалы урока
        </strong>
        <small>
          {lesson.materials.length + lesson.pendingMaterials.length}/5
        </small>
      </div>
      {lesson.materials.map((material) => (
        <div className="lesson-material-row" key={material.id}>
          <span>
            {material.filename} · {(material.size / 1024 / 1024).toFixed(1)} МБ
          </span>
          <button
            type="button"
            className="remove-item"
            title="Убрать материал"
            onClick={() => onRemove(material)}
          >
            <X size={13} />
          </button>
        </div>
      ))}
      {lesson.pendingMaterials.map((file, index) => (
        <div
          className="lesson-material-row pending"
          key={`${file.name}-${file.size}-${index}`}
        >
          <span>{file.name} · ожидает загрузки</span>
          <button
            type="button"
            className="remove-item"
            title="Убрать файл"
            onClick={() =>
              onFiles(lesson.pendingMaterials.filter((_, i) => i !== index))
            }
          >
            <X size={13} />
          </button>
        </div>
      ))}
      <label className="lesson-material-picker">
        <input
          type="file"
          multiple
          accept=".pdf,.png,.jpg,.jpeg,.txt,.md"
          onChange={pick}
          disabled={
            lesson.materials.length + lesson.pendingMaterials.length >= 5
          }
        />
        <small>PDF, PNG, JPG, TXT или MD · до 10 МБ · максимум 5 файлов</small>
      </label>
      {error && <div className="form-error">{error}</div>}
    </div>
  );
}
function QuizDraftEditor({
  quiz,
  onChange,
  onRemove,
}: {
  quiz: QuizDraftUI;
  onChange: (quiz: QuizDraftUI) => void;
  onRemove: () => void;
}) {
  const updateQuestion = (
    index: number,
    patch: Partial<QuizDraftUI["questions"][number]>,
  ) =>
    onChange({
      ...quiz,
      questions: quiz.questions.map((q, i) =>
        i === index ? { ...q, ...patch } : q,
      ),
    });
  const updateOption = (
    questionIndex: number,
    optionIndex: number,
    patch: Partial<QuizDraftUI["questions"][number]["options"][number]>,
  ) =>
    onChange({
      ...quiz,
      questions: quiz.questions.map((q, i) =>
        i === questionIndex
          ? {
              ...q,
              options: q.options.map((option, j) =>
                j === optionIndex ? { ...option, ...patch } : option,
              ),
            }
          : q,
      ),
    });
  return (
    <div className="quiz-draft">
      <div className="quiz-draft-head">
        <strong>
          <ClipboardCheck size={14} />
          Тест после урока
        </strong>
        <button
          type="button"
          className="remove-item"
          onClick={onRemove}
          title="Удалить тест"
        >
          <X size={14} />
        </button>
      </div>
      <div className="builder-row">
        <label>
          Название теста
          <input
            value={quiz.title}
            onChange={(e) => onChange({ ...quiz, title: e.target.value })}
          />
        </label>
        <label>
          Проходной балл %
          <input
            type="number"
            min={1}
            max={100}
            value={quiz.pass_score}
            onChange={(e) =>
              onChange({ ...quiz, pass_score: Number(e.target.value) })
            }
          />
        </label>
      </div>
      <div className="builder-row">
        <label>
          Попытки
          <input
            type="number"
            min={1}
            max={20}
            value={quiz.max_attempts}
            onChange={(e) =>
              onChange({ ...quiz, max_attempts: Number(e.target.value) })
            }
          />
        </label>
        <label>
          Лимит времени, мин
          <input
            type="number"
            min={1}
            max={300}
            value={quiz.time_limit_minutes || ""}
            onChange={(e) =>
              onChange({
                ...quiz,
                time_limit_minutes: e.target.value
                  ? Number(e.target.value)
                  : null,
              })
            }
            placeholder="Без ограничения"
          />
        </label>
      </div>
      {quiz.questions.map((question, index) => (
        <div className="quiz-draft-question" key={index}>
          <div className="builder-row">
            <label>
              Вопрос {index + 1}
              <input
                value={question.prompt}
                onChange={(e) =>
                  updateQuestion(index, { prompt: e.target.value })
                }
              />
            </label>
            <label>
              Тип
              <select
                value={question.question_type}
                onChange={(e) => {
                  const type = e.target
                    .value as QuizDraftUI["questions"][number]["question_type"];
                  const options =
                    type === "boolean"
                      ? [
                          { text: "Верно", is_correct: true },
                          { text: "Неверно", is_correct: false },
                        ]
                      : question.options;
                  updateQuestion(index, { question_type: type, options });
                }}
              >
                <option value="single">Один вариант</option>
                <option value="multiple">Несколько вариантов</option>
                <option value="boolean">Верно / неверно</option>
                <option value="text">Текстовый ответ</option>
              </select>
            </label>
          </div>
          {question.question_type === "text" && (
            <small className="accepted-answer-hint">
              Отметьте допустимые варианты галочкой «Верно». Совпадение не
              зависит от регистра и лишних пробелов.
            </small>
          )}
          {question.options.map((option, optionIndex) => (
            <div className="quiz-draft-option" key={optionIndex}>
              <input
                value={option.text}
                onChange={(e) =>
                  updateOption(index, optionIndex, { text: e.target.value })
                }
                placeholder={
                  question.question_type === "text"
                    ? "Допустимый ответ"
                    : "Вариант ответа"
                }
              />
              <label>
                <input
                  type="checkbox"
                  checked={option.is_correct}
                  onChange={(e) => {
                    const options = question.options.map((item, i) => ({
                      ...item,
                      is_correct:
                        question.question_type === "single" ||
                        question.question_type === "boolean"
                          ? i === optionIndex
                            ? e.target.checked
                            : false
                          : i === optionIndex
                            ? e.target.checked
                            : item.is_correct,
                    }));
                    updateQuestion(index, { options });
                  }}
                />
                {question.question_type === "text" ? "Допустимый" : "Верно"}
              </label>
              <button
                type="button"
                className="remove-item"
                disabled={
                  question.options.length <= 2 ||
                  question.question_type === "boolean"
                }
                onClick={() =>
                  updateQuestion(index, {
                    options: question.options.filter(
                      (_, i) => i !== optionIndex,
                    ),
                  })
                }
              >
                <X size={13} />
              </button>
            </div>
          ))}
          {question.question_type !== "boolean" && (
            <button
              type="button"
              className="add-lesson"
              onClick={() =>
                updateQuestion(index, {
                  options: [
                    ...question.options,
                    { text: "Новый вариант", is_correct: false },
                  ],
                })
              }
            >
              ＋{" "}
              {question.question_type === "text"
                ? "Добавить допустимый ответ"
                : "Добавить вариант"}
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        className="add-lesson"
        onClick={() =>
          onChange({
            ...quiz,
            questions: [
              ...quiz.questions,
              {
                prompt: "Новый вопрос",
                question_type: "single",
                points: 1,
                options: [
                  { text: "Правильный ответ", is_correct: true },
                  { text: "Другой вариант", is_correct: false },
                ],
              },
            ],
          })
        }
      >
        ＋ Добавить вопрос
      </button>
    </div>
  );
}
function CurriculumEditor({
  sections,
  setSections,
}: {
  sections: SectionDraftUI[];
  setSections: React.Dispatch<React.SetStateAction<SectionDraftUI[]>>;
}) {
  const editSection = (index: number, patch: Partial<SectionDraftUI>) =>
    setSections((current) =>
      current.map((section, i) =>
        i === index ? { ...section, ...patch } : section,
      ),
    );
  const editLesson = (
    sectionIndex: number,
    lessonIndex: number,
    patch: Partial<SectionDraftUI["lessons"][number]>,
  ) =>
    setSections((current) =>
      current.map((section, i) =>
        i === sectionIndex
          ? {
              ...section,
              lessons: section.lessons.map((lesson, j) =>
                j === lessonIndex ? { ...lesson, ...patch } : lesson,
              ),
            }
          : section,
      ),
    );
  const moveSection = (index: number, direction: number) =>
    setSections((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  const moveLesson = (sectionIndex: number, index: number, direction: number) =>
    setSections((current) =>
      current.map((section, i) => {
        if (i !== sectionIndex) return section;
        const target = index + direction;
        if (target < 0 || target >= section.lessons.length) return section;
        const lessons = [...section.lessons];
        [lessons[index], lessons[target]] = [lessons[target], lessons[index]];
        return { ...section, lessons };
      }),
    );
  return (
    <div className="curriculum-editor">
      <div className="curriculum-heading">
        <div>
          <strong>Программа курса</strong>
          <span>
            {sections.reduce((n, s) => n + s.lessons.length, 0)} уроков
          </span>
        </div>
        <button
          type="button"
          className="add-section"
          onClick={() =>
            setSections((current) => [...current, blankSection(current.length)])
          }
        >
          <FilePlus2 size={14} />
          Раздел
        </button>
      </div>
      {sections.map((section, sectionIndex) => (
        <div
          className="curriculum-section"
          key={section.id ?? `section-${sectionIndex}`}
        >
          <div className="curriculum-section-head">
            <span className="curriculum-index">
              {String(sectionIndex + 1).padStart(2, "0")}
            </span>
            <input
              aria-label="Название раздела"
              value={section.title}
              onChange={(e) =>
                editSection(sectionIndex, { title: e.target.value })
              }
            />
            <button
              type="button"
              className="move-item"
              disabled={sectionIndex === 0}
              title="Переместить вверх"
              onClick={() => moveSection(sectionIndex, -1)}
            >
              <ChevronUp size={14} />
            </button>
            <button
              type="button"
              className="move-item"
              disabled={sectionIndex === sections.length - 1}
              title="Переместить вниз"
              onClick={() => moveSection(sectionIndex, 1)}
            >
              <ChevronDownIcon size={14} />
            </button>
            <button
              type="button"
              className="remove-item"
              title="Удалить раздел"
              onClick={() =>
                setSections((current) =>
                  current.filter((_, i) => i !== sectionIndex),
                )
              }
            >
              <X size={15} />
            </button>
          </div>
          {section.lessons.map((lesson, lessonIndex) => (
            <div
              className="curriculum-lesson"
              key={lesson.id ?? `lesson-${sectionIndex}-${lessonIndex}`}
            >
              <div className="curriculum-lesson-title">
                <span>
                  <BookOpen size={13} />
                </span>
                <input
                  aria-label="Название урока"
                  value={lesson.title}
                  onChange={(e) =>
                    editLesson(sectionIndex, lessonIndex, {
                      title: e.target.value,
                    })
                  }
                />
                <button
                  type="button"
                  className="move-item"
                  disabled={lessonIndex === 0}
                  title="Переместить вверх"
                  onClick={() => moveLesson(sectionIndex, lessonIndex, -1)}
                >
                  <ChevronUp size={13} />
                </button>
                <button
                  type="button"
                  className="move-item"
                  disabled={lessonIndex === section.lessons.length - 1}
                  title="Переместить вниз"
                  onClick={() => moveLesson(sectionIndex, lessonIndex, 1)}
                >
                  <ChevronDownIcon size={13} />
                </button>
                <button
                  type="button"
                  className="remove-item"
                  title="Удалить урок"
                  onClick={() =>
                    editSection(sectionIndex, {
                      lessons: section.lessons.filter(
                        (_, i) => i !== lessonIndex,
                      ),
                    })
                  }
                >
                  <X size={14} />
                </button>
              </div>
              <textarea
                rows={3}
                aria-label="Содержание урока"
                value={lesson.content}
                onChange={(e) =>
                  editLesson(sectionIndex, lessonIndex, {
                    content: e.target.value,
                  })
                }
                placeholder="Текст урока. Можно добавить заголовки и ссылки."
              />
              <div className="lesson-edit-row">
                <input
                  type="url"
                  aria-label="Ссылка на видео"
                  value={lesson.video_url}
                  onChange={(e) =>
                    editLesson(sectionIndex, lessonIndex, {
                      video_url: e.target.value,
                    })
                  }
                  placeholder="Ссылка на видео (необязательно)"
                />
                <label>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={lesson.duration_minutes}
                    onChange={(e) =>
                      editLesson(sectionIndex, lessonIndex, {
                        duration_minutes: Number(e.target.value),
                      })
                    }
                  />
                  мин
                </label>
              </div>
              <label className="preview-toggle">
                <input
                  type="checkbox"
                  checked={lesson.is_preview}
                  onChange={(e) =>
                    editLesson(sectionIndex, lessonIndex, {
                      is_preview: e.target.checked,
                    })
                  }
                />
                Открытый ознакомительный урок
              </label>
              <LessonMaterialsEditor
                lesson={lesson}
                onFiles={(pendingMaterials) =>
                  editLesson(sectionIndex, lessonIndex, { pendingMaterials })
                }
                onRemove={(material) =>
                  editLesson(sectionIndex, lessonIndex, {
                    materials: lesson.materials.filter(
                      (item) => item.id !== material.id,
                    ),
                    deletedMaterialIds: [
                      ...lesson.deletedMaterialIds,
                      material.id,
                    ],
                  })
                }
              />
              {lesson.assignment ? (
                <PracticeEditor
                  assignment={lesson.assignment}
                  onChange={(assignment) =>
                    editLesson(sectionIndex, lessonIndex, { assignment })
                  }
                  onRemove={() =>
                    editLesson(sectionIndex, lessonIndex, { assignment: null })
                  }
                />
              ) : (
                <button
                  type="button"
                  className="add-lesson"
                  onClick={() =>
                    editLesson(sectionIndex, lessonIndex, {
                      assignment: {
                        title: "Практическое задание",
                        instructions:
                          "Опишите ожидаемый результат и критерии проверки.",
                        max_score: 100,
                        grading_mode: "manual",
                        accepted_answers: [],
                      },
                    })
                  }
                >
                  <ClipboardCheck size={13} />
                  Добавить практическое задание
                </button>
              )}
              {lesson.quiz ? (
                <QuizDraftEditor
                  quiz={lesson.quiz}
                  onChange={(quiz) =>
                    editLesson(sectionIndex, lessonIndex, { quiz })
                  }
                  onRemove={() =>
                    editLesson(sectionIndex, lessonIndex, { quiz: null })
                  }
                />
              ) : (
                <button
                  type="button"
                  className="add-lesson"
                  onClick={() =>
                    editLesson(sectionIndex, lessonIndex, { quiz: blankQuiz() })
                  }
                >
                  <ClipboardCheck size={13} />
                  Добавить тест после урока
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            className="add-lesson"
            onClick={() =>
              editSection(sectionIndex, {
                lessons: [
                  ...section.lessons,
                  blankLesson(section.lessons.length, false),
                ],
              })
            }
          >
            <span>＋</span>Добавить урок
          </button>
        </div>
      ))}
    </div>
  );
}
function CourseCurriculum({
  detail,
  loading,
  onComplete,
  onStartTest,
}: {
  detail: CourseDetail | null;
  loading: boolean;
  onComplete: (id: number) => void;
  onStartTest: (lessonId: number) => void;
}) {
  if (loading)
    return <div className="curriculum-loading">Загружаем программу курса…</div>;
  if (!detail || detail.sections.length === 0)
    return (
      <div className="curriculum-loading">
        Автор пока готовит программу курса.
      </div>
    );
  return (
    <div className="lesson-preview course-curriculum">
      <strong>Программа курса</strong>
      {detail.sections.map((section) => (
        <div className="learning-section" key={section.id}>
          <b>{section.title}</b>
          {section.lessons.map((lesson) => (
            <div className="learning-lesson" key={lesson.id}>
              <span
                className={`lesson-number ${lesson.completed ? "lesson-done" : ""}`}
              >
                {lesson.completed ? (
                  <Check size={12} />
                ) : (
                  String(lesson.position + 1).padStart(2, "0")
                )}
              </span>
              <div className="learning-lesson-main">
                <span>{lesson.title}</span>
                <small>
                  {lesson.duration_minutes} мин
                  {lesson.is_preview && !detail.has_access
                    ? " · открытый урок"
                    : ""}
                </small>
                {lesson.content && <p>{lesson.content}</p>}
                {lesson.video_url && (
                  <a href={lesson.video_url} target="_blank" rel="noreferrer">
                    Открыть видео ↗
                  </a>
                )}
                <LessonMaterialLinks materials={lesson.materials || []} />
                {detail.has_access && lesson.test_id && (
                  <button
                    className="lesson-test-button"
                    onClick={() => onStartTest(lesson.id)}
                  >
                    <ClipboardCheck size={13} />
                    Пройти тест
                  </button>
                )}
                {detail.has_access && lesson.practice_assignment && (
                  <PracticeSubmissionPanel
                    assignment={lesson.practice_assignment}
                    initialSubmission={lesson.practice_submission}
                  />
                )}
              </div>
              {detail.has_access ? (
                lesson.completed ? (
                  <CircleCheck size={15} className="lesson-complete-icon" />
                ) : (
                  <button
                    className="lesson-complete-button"
                    onClick={() => onComplete(lesson.id)}
                  >
                    Завершить
                  </button>
                )
              ) : lesson.is_preview ? (
                <Check size={14} />
              ) : (
                <LockKeyhole size={13} />
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
function CourseLearningView({
  course,
  detail,
  loading,
  onClose,
  onComplete,
  onStartTest,
}: {
  course: Course;
  detail: CourseDetail | null;
  loading: boolean;
  onClose: () => void;
  onComplete: (id: number) => void;
  onStartTest: (lessonId: number) => void;
}) {
  const lessons =
    detail?.sections.flatMap((section) =>
      section.lessons.map((lesson) => ({
        ...lesson,
        sectionTitle: section.title,
      })),
    ) || [];
  const [activeId, setActiveId] = useState<number | null>(null);
  useEffect(() => {
    if (lessons.length && !lessons.some((lesson) => lesson.id === activeId)) {
      setActiveId(
        lessons.find((lesson) => !lesson.completed)?.id ?? lessons[0].id,
      );
    }
  }, [detail?.id, lessons.length, activeId]);
  const active = lessons.find((lesson) => lesson.id === activeId);
  const index = lessons.findIndex((lesson) => lesson.id === activeId);
  const completed = lessons.filter((lesson) => lesson.completed).length;
  const go = (next: number) => {
    if (next >= 0 && next < lessons.length) {
      setActiveId(lessons[next].id);
      document
        .querySelector(".learning-reader")
        ?.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  return (
    <div className="learning-screen">
      <header className="learning-top">
        <button className="learning-back" onClick={onClose}>
          ← <span>Вернуться к курсу</span>
        </button>
        <div>
          <b>{course.title}</b>
          <small>
            {completed} из {lessons.length} уроков завершено
          </small>
        </div>
        <div className="learning-top-progress">
          <span>
            {lessons.length
              ? Math.round((completed * 100) / lessons.length)
              : 0}
            %
          </span>
          <div className="progress-track">
            <span
              style={{
                width: `${lessons.length ? (completed * 100) / lessons.length : 0}%`,
              }}
            />
          </div>
        </div>
      </header>
      {loading || !detail ? (
        <div className="learning-empty">Загружаем курс и уроки…</div>
      ) : (
        <div className="learning-layout">
          <aside className="learning-menu">
            <div className="learning-menu-heading">
              <span className="eyebrow">ПРОГРАММА КУРСА</span>
              <strong>{lessons.length} уроков</strong>
            </div>
            {detail.sections.map((section, sectionIndex) => (
              <div className="learning-menu-section" key={section.id}>
                <h3>
                  <span>{String(sectionIndex + 1).padStart(2, "0")}</span>
                  {section.title}
                </h3>
                {section.lessons.map((lesson) => (
                  <button
                    key={lesson.id}
                    className={`learning-menu-lesson ${lesson.id === activeId ? "active" : ""}`}
                    onClick={() => setActiveId(lesson.id)}
                  >
                    <span
                      className={`learning-menu-check ${lesson.completed ? "done" : ""}`}
                    >
                      {lesson.completed ? (
                        <Check size={13} />
                      ) : (
                        <Play size={11} />
                      )}
                    </span>
                    <span>
                      {lesson.title}
                      <small>
                        <Clock3 size={11} />
                        {lesson.duration_minutes} мин
                      </small>
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </aside>
          <article className="learning-reader">
            {active ? (
              <>
                <div className="learning-crumb">
                  {active.sectionTitle} <span>/</span> Урок {index + 1} из{" "}
                  {lessons.length}
                </div>
                <h1>{active.title}</h1>
                <div className="learning-duration">
                  <Clock3 size={15} />
                  {active.duration_minutes} минут
                </div>
                {active.video_url && (
                  <a
                    className="learning-video"
                    href={active.video_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Play size={20} fill="currentColor" />
                    Открыть видео урока <ArrowUpRight size={16} />
                  </a>
                )}
                <div className="learning-content">
                  {active.content?.trim() ? (
                    active.content
                      .split(/\n{2,}/)
                      .map((paragraph, i) => <p key={i}>{paragraph}</p>)
                  ) : (
                    <p className="learning-placeholder">
                      Материал урока пока не добавлен. Можно перейти к
                      следующему уроку программы.
                    </p>
                  )}
                </div>
                <LessonMaterialLinks materials={active.materials || []} />
                {active.practice_assignment && (
                  <PracticeSubmissionPanel
                    key={active.practice_assignment.id}
                    assignment={active.practice_assignment}
                    initialSubmission={active.practice_submission}
                  />
                )}
                {active.test_id && (
                  <button
                    className="lesson-test-button learning-test"
                    onClick={() => onStartTest(active.id)}
                  >
                    <ClipboardCheck size={16} />
                    Пройти тест после урока
                  </button>
                )}
                <div className="learning-actions">
                  <button
                    className="learning-prev"
                    disabled={index <= 0}
                    onClick={() => go(index - 1)}
                  >
                    ← Предыдущий урок
                  </button>
                  {active.completed ? (
                    <span className="learning-completed">
                      <CircleCheck size={16} /> Урок завершён
                    </span>
                  ) : (
                    <button
                      className="primary"
                      onClick={() => onComplete(active.id)}
                    >
                      <Check size={16} />
                      Отметить как завершённый
                    </button>
                  )}
                  <button
                    className="primary"
                    onClick={() => go(index + 1)}
                    disabled={index === lessons.length - 1}
                  >
                    Следующий урок <ArrowRight size={16} />
                  </button>
                </div>
              </>
            ) : (
              <div className="learning-empty">
                В этом курсе пока нет уроков.
              </div>
            )}
          </article>
        </div>
      )}
    </div>
  );
}
function AccessCodeFinder({
  onFind,
}: {
  onFind: (value: string) => Promise<void>;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="access-code-finder"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        try {
          await onFind(value.trim());
        } catch (reason) {
          setError(
            reason instanceof Error ? reason.message : "Не удалось найти курс",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label htmlFor="access-course-code">Есть код или ссылка?</label>
      <div>
        <input
          id="access-course-code"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Вставьте код или ссылку"
        />
        <button className="primary" disabled={busy || !value.trim()}>
          {busy ? "Ищем…" : "Открыть курс"}
        </button>
      </div>
      {error && <small className="form-error">{error}</small>}
    </form>
  );
}
function LessonMaterialLinks({
  materials,
}: {
  materials: LessonMaterialData[];
}) {
  const [error, setError] = useState("");
  const download = async (material: LessonMaterialData) => {
    try {
      const token = localStorage.getItem("accessToken");
      const response = await fetch(`${API_ORIGIN}${material.download_url}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error("Не удалось скачать материал");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = material.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Не удалось скачать материал",
      );
    }
  };
  if (!materials.length) return null;
  return (
    <div className="lesson-material-links">
      <strong>Материалы урока</strong>
      {materials.map((material) => (
        <button
          type="button"
          key={material.id}
          onClick={() => download(material)}
        >
          <ArrowDownToLine size={13} />
          {material.filename}
          <small>{(material.size / 1024 / 1024).toFixed(1)} МБ</small>
        </button>
      ))}
      {error && <span className="form-error">{error}</span>}
    </div>
  );
}
function PracticeSubmissionPanel({
  assignment,
  initialSubmission,
}: {
  assignment: PracticeAssignmentData;
  initialSubmission: PracticeSubmissionData | null;
}) {
  const [submission, setSubmission] = useState(initialSubmission);
  const [answer, setAnswer] = useState(
    initialSubmission?.status === "needs_revision"
      ? initialSubmission.answer_text
      : "",
  );
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setSubmission(initialSubmission);
    setAnswer(
      initialSubmission?.status === "needs_revision"
        ? initialSubmission.answer_text
        : "",
    );
    setError("");
  }, [initialSubmission?.id, initialSubmission?.status]);
  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!answer.trim() && !files.length) return;
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("answer_text", answer.trim());
      files.forEach((file) => body.append("files", file));
      const response = await fetch(
        `${API}/lessons/${assignment.lesson_id}/assignment/submissions`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          },
          body,
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Не удалось отправить работу");
      setSubmission(data);
      setAnswer(data.answer_text);
      setFiles([]);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Не удалось отправить работу",
      );
    } finally {
      setBusy(false);
    }
  };
  const labels = {
    submitted: "Отправлено на проверку",
    accepted: "Работа принята",
    needs_revision: "Нужна доработка",
  };
  return (
    <div className="practice-task">
      <div className="practice-task-title">
        <ClipboardCheck size={14} />
        <strong>{assignment.title}</strong>
        <span>до {assignment.max_score} баллов</span>
      </div>
      <p>{assignment.instructions}</p>
      {submission && (
        <div className={`practice-result ${submission.status}`}>
          <b>
            {labels[submission.status]}
            {submission.score !== null
              ? ` · ${submission.score}/${assignment.max_score}`
              : ""}
          </b>
          {submission.feedback && <span>{submission.feedback}</span>}
        </div>
      )}
      {submission && submission.attachments.length > 0 && (
        <PracticeAttachmentList attachments={submission.attachments} />
      )}
      {submission?.status === "submitted" ||
      submission?.status === "accepted" ? null : (
        <form onSubmit={send}>
          <label>
            Ваш ответ
            <textarea
              rows={4}
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              maxLength={30000}
              placeholder="Опишите решение или результат работы"
            />
          </label>
          <label className="practice-file-picker">
            Файлы к ответу
            <input
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.txt,.md"
              onChange={(event) => {
                const selected = Array.from(event.target.files || []);
                if (selected.length > 5) {
                  setError("Можно выбрать не более 5 файлов");
                  return;
                }
                const oversized = selected.find(
                  (file) => file.size > 10 * 1024 * 1024,
                );
                if (oversized) {
                  setError(`${oversized.name}: размер файла больше 10 МБ`);
                  return;
                }
                setError("");
                setFiles(selected);
              }}
            />
            <small>PDF, PNG, JPG, TXT или MD · до 5 файлов по 10 МБ</small>
          </label>
          {files.length > 0 && (
            <div className="practice-selected-files">
              {files.map((file) => (
                <span key={`${file.name}-${file.size}`}>
                  {file.name} · {(file.size / 1024 / 1024).toFixed(1)} МБ
                </span>
              ))}
              <button type="button" onClick={() => setFiles([])}>
                Очистить
              </button>
            </div>
          )}
          {error && <div className="form-error">{error}</div>}
          <button
            className="card-cta"
            disabled={busy || (!answer.trim() && !files.length)}
          >
            {busy
              ? "Отправляем…"
              : submission?.status === "needs_revision"
                ? "Отправить исправленную работу"
                : "Отправить на проверку"}{" "}
            <ArrowRight size={14} />
          </button>
        </form>
      )}
    </div>
  );
}
function PracticeAttachmentList({
  attachments,
}: {
  attachments: PracticeAttachment[];
}) {
  const [error, setError] = useState("");
  const download = async (file: PracticeAttachment) => {
    try {
      const response = await fetch(`${API_ORIGIN}${file.download_url}`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
        },
      });
      if (!response.ok) throw new Error("Не удалось скачать файл");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = file.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Не удалось скачать файл",
      );
    }
  };
  return (
    <div className="practice-attachments">
      {attachments.map((file) => (
        <button type="button" key={file.id} onClick={() => download(file)}>
          <ArrowDownToLine size={13} />
          {file.filename}
          <small>{(file.size / 1024 / 1024).toFixed(1)} МБ</small>
        </button>
      ))}
      {error && <span className="form-error">{error}</span>}
    </div>
  );
}
function SettingsPanel({
  account,
  onAccountChange,
  onLogout,
  onLogin,
  theme,
  onThemeChange,
}: {
  account: AccountData | null;
  onAccountChange: (account: AccountData) => void;
  onLogout: () => void;
  onLogin: () => void;
  theme: "light" | "dark";
  onThemeChange: (theme: "light" | "dark") => void;
}) {
  const [name, setName] = useState(account?.full_name || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    setName(account?.full_name || "");
  }, [account?.full_name]);
  const saveName = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API}/auth/profile`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ full_name: name.trim() }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Не удалось сохранить профиль");
      onAccountChange(data);
      setMessage("Имя профиля обновлено");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Не удалось сохранить профиль",
      );
    } finally {
      setBusy(false);
    }
  };
  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API}/auth/password`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Не удалось изменить пароль");
      localStorage.setItem("accessToken", data.access_token);
      localStorage.setItem("account", JSON.stringify(data.user));
      onAccountChange(data.user);
      setCurrentPassword("");
      setNewPassword("");
      setMessage("Пароль изменён. Остальные активные входы завершены.");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Не удалось изменить пароль",
      );
    } finally {
      setBusy(false);
    }
  };
  const revokeSessions = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API}/auth/sessions/revoke`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
        },
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Не удалось завершить другие сеансы");
      localStorage.setItem("accessToken", data.access_token);
      localStorage.setItem("account", JSON.stringify(data.user));
      onAccountChange(data.user);
      setMessage("Другие сеансы завершены. Это устройство остаётся в системе.");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Не удалось завершить сеансы",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="page management-page settings-page">
      <div className="section-heading">
        <div>
          <div className="eyebrow">АККАУНТ</div>
          <h1>Настройки профиля</h1>
          <p>Персональные данные, внешний вид и безопасность входа.</p>
        </div>
      </div>
      <div className="settings-theme">
        <div>
          <h2>Внешний вид</h2>
          <p>Тема сохраняется на этом устройстве.</p>
        </div>
        <label className="theme-switch">
          <input
            type="checkbox"
            checked={theme === "dark"}
            onChange={(event) =>
              onThemeChange(event.target.checked ? "dark" : "light")
            }
          />
          <span>{theme === "dark" ? "Тёмная тема" : "Светлая тема"}</span>
        </label>
      </div>
      {!account ? (
        <div className="settings-card">
          <p>Войдите, чтобы изменить персональные данные.</p>
          <button className="primary" onClick={onLogin}>
            Войти
          </button>
        </div>
      ) : (
        <>
          <div className="settings-grid">
            <form className="settings-card" onSubmit={saveName}>
              <h2>Персональные данные</h2>
              <label>
                Электронная почта
                <input value={account.email} readOnly />
              </label>
              <label>
                Имя
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  minLength={2}
                  maxLength={160}
                  required
                />
              </label>
              <button
                className="primary"
                disabled={busy || name.trim() === account.full_name}
              >
                Сохранить имя
              </button>
            </form>
            <form className="settings-card" onSubmit={changePassword}>
              <h2>Изменить пароль</h2>
              <label>
                Текущий пароль
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
              </label>
              <label>
                Новый пароль
                <input
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  minLength={10}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
                <small>
                  Не менее 10 символов. После смены остальные входы будут
                  завершены.
                </small>
              </label>
              <button
                className="primary"
                disabled={busy || newPassword.length < 10 || !currentPassword}
              >
                Изменить пароль
              </button>
            </form>
          </div>
          <div className="settings-card settings-session">
            <div>
              <h2>Активные сеансы</h2>
              <p>Завершите входы в аккаунт на других устройствах.</p>
            </div>
            <button
              className="text-link"
              disabled={busy}
              onClick={revokeSessions}
            >
              {busy ? "Обновляем…" : "Завершить другие сеансы"}
            </button>
          </div>
          <div className="settings-card settings-session">
            <div>
              <h2>Текущее устройство</h2>
              <p>Выйдите из аккаунта на этом устройстве.</p>
            </div>
            <button className="text-link" onClick={onLogout}>
              Выйти из аккаунта
            </button>
          </div>
        </>
      )}
      {error && <div className="form-error settings-message">{error}</div>}
      {message && (
        <div className="settings-success settings-message">{message}</div>
      )}
    </section>
  );
}
function QuizModal({
  session,
  answers,
  result,
  busy,
  onAnswer,
  onSubmit,
  onClose,
}: {
  session: QuizSession;
  answers: Record<number, QuizAnswer>;
  result: QuizResult | null;
  busy: boolean;
  onAnswer: (questionId: number, answer: QuizAnswer) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop quiz-backdrop" onClick={onClose}>
      <section className="quiz-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          <X size={19} />
        </button>
        <div className="eyebrow">
          ПОПЫТКА {session.attempt_number} · ОСТАЛОСЬ{" "}
          {session.attempts_remaining}
        </div>
        <h2>{session.test.title}</h2>
        <p className="quiz-meta">
          Проходной балл {session.test.pass_score}%
          {session.test.time_limit_minutes
            ? ` · ${session.test.time_limit_minutes} минут`
            : ""}
        </p>
        {result ? (
          <div className="quiz-result">
            <div
              className={`quiz-result-mark ${result.passed ? "passed" : "failed"}`}
            >
              {result.passed ? <Check size={28} /> : <X size={27} />}
            </div>
            <h3>{result.passed ? "Тест пройден" : "Попытка завершена"}</h3>
            <strong>{result.score}%</strong>
            <p>
              {result.passed
                ? "Результат сохранён, урок отмечен завершённым."
                : `Для зачёта нужно набрать ${result.pass_score}%.`}
            </p>
            <div className="quiz-review">
              {result.results.map((item) => (
                <div key={item.question_id}>
                  <span>
                    {
                      session.test.questions.find(
                        (q) => q.id === item.question_id,
                      )?.prompt
                    }
                  </span>
                  <b className={item.is_correct ? "correct" : "incorrect"}>
                    {item.is_correct ? "Верно" : "Неверно"}
                  </b>
                </div>
              ))}
            </div>
            <button className="primary full" onClick={onClose}>
              Готово
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSubmit();
            }}
            className="quiz-form"
          >
            {session.test.questions.map((question, index) => (
              <fieldset className="quiz-question" key={question.id}>
                <legend>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  {question.prompt}
                  <small>{question.points} б.</small>
                </legend>
                {question.question_type === "text" ? (
                  <input
                    value={answers[question.id]?.text_answer || ""}
                    onChange={(e) =>
                      onAnswer(question.id, {
                        selected_option_ids: [],
                        text_answer: e.target.value,
                      })
                    }
                    placeholder="Ваш ответ"
                  />
                ) : (
                  question.options.map((option) => (
                    <label className="quiz-option" key={option.id}>
                      <input
                        type={
                          question.question_type === "multiple"
                            ? "checkbox"
                            : "radio"
                        }
                        name={`q-${question.id}`}
                        checked={
                          answers[question.id]?.selected_option_ids.includes(
                            option.id,
                          ) || false
                        }
                        onChange={(e) => {
                          const selected =
                            answers[question.id]?.selected_option_ids || [];
                          const next =
                            question.question_type === "multiple"
                              ? e.target.checked
                                ? [...selected, option.id]
                                : selected.filter((id) => id !== option.id)
                              : [option.id];
                          onAnswer(question.id, {
                            selected_option_ids: next,
                            text_answer: "",
                          });
                        }}
                      />
                      <span>{option.text}</span>
                    </label>
                  ))
                )}
              </fieldset>
            ))}
            <button className="primary full" disabled={busy}>
              {busy ? "Проверяем…" : "Завершить попытку"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
function CertificateVerificationPage({ code }: { code: string }) {
  const [data, setData] = useState<CertificateVerification | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch(`${API}/certificates/verify/${encodeURIComponent(code)}`)
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok)
          throw new Error(payload.detail || "Не удалось проверить сертификат");
        setData(payload);
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Ошибка проверки"),
      )
      .finally(() => setLoading(false));
  }, [code]);
  return (
    <div className="verification-page">
      <div className="verification-card">
        <div className="brand-icon">
          <BookOpen size={19} />
        </div>
        <div className="eyebrow">OFFICIAL VATRUSHKA · ПРОВЕРКА СЕРТИФИКАТА</div>
        {loading ? (
          <h1>Проверяем подлинность…</h1>
        ) : error ? (
          <>
            <h1>Сертификат не найден</h1>
            <p>{error}</p>
          </>
        ) : data ? (
          <>
            <div
              className={`verification-status ${data.valid ? "valid" : "revoked"}`}
            >
              {data.valid ? <Check size={18} /> : <X size={18} />}
              {data.valid
                ? "Подлинность подтверждена"
                : "Сертификат аннулирован"}
            </div>
            <h1>{data.recipient_name}</h1>
            <p>
              Успешно завершил(а) курс <strong>{data.course_title}</strong>.
            </p>
            <dl>
              <div>
                <dt>Номер</dt>
                <dd>{data.certificate_number}</dd>
              </div>
              <div>
                <dt>Выдан</dt>
                <dd>{new Date(data.issued_at).toLocaleDateString("ru-RU")}</dd>
              </div>
            </dl>
          </>
        ) : null}
        <a href="/">Перейти на Official Vatrushka ↗</a>
      </div>
    </div>
  );
}
function CertificatePanel({
  certificates,
  busy,
  account,
  onDownload,
  onLogin,
}: {
  certificates: CertificateData[];
  busy: boolean;
  account: boolean;
  onDownload: (certificate: CertificateData) => void;
  onLogin: () => void;
}) {
  return (
    <section className="page certificate-page">
      <div className="section-heading">
        <div>
          <div className="eyebrow">ВАШИ ДОСТИЖЕНИЯ</div>
          <h1>Сертификаты</h1>
          <p>Подтверждения курсов, которые вы завершили.</p>
        </div>
      </div>
      {busy ? (
        <div className="empty-filter">Загружаем сертификаты…</div>
      ) : certificates.length ? (
        <div className="course-grid">
          {certificates.map((certificate) => (
            <article
              className="course-card certificate-card"
              key={certificate.id}
            >
              <div className="certificate-art">
                <Award size={30} />
                <span>OFFICIAL VATRUSHKA</span>
              </div>
              <div className="course-body">
                <div className="eyebrow">КУРС ЗАВЕРШЁН</div>
                <h2>{certificate.course_title}</h2>
                <p>
                  Сертификат № {certificate.certificate_number}
                  <br />
                  Выдан{" "}
                  {new Date(certificate.issued_at).toLocaleDateString("ru-RU")}
                </p>
                <div className="certificate-actions">
                  <button
                    className="card-cta"
                    onClick={() => onDownload(certificate)}
                  >
                    <ArrowDownToLine size={15} /> Скачать PDF
                  </button>
                  <a
                    className="text-link"
                    href={`/?verify=${encodeURIComponent(certificate.verification_code)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Проверить <ArrowUpRight size={14} />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-filter certificate-empty">
          <Award size={26} />
          <strong>
            {account
              ? "Пока нет сертификатов"
              : "Войдите в аккаунт, чтобы увидеть сертификаты"}
          </strong>
          <span>
            {account
              ? "Завершите курс, чтобы получить подтверждение обучения."
              : "Сертификаты сохраняются в вашем личном кабинете."}
          </span>
          {!account && (
            <button className="card-cta" onClick={onLogin}>
              Войти в аккаунт <ArrowRight size={15} />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
function AuthorCoursesPanel({
  courses,
  onCreate,
  onEdit,
  onSubmit,
  onCopyLink,
}: {
  courses: Course[];
  onCreate: () => void;
  onEdit: (course: Course) => void;
  onSubmit: (course: Course) => void;
  onCopyLink: (course: Course) => void;
}) {
  const statusLabels: Record<string, string> = {
    draft: "Черновик",
    review: "На проверке",
    published: "Опубликован",
  };
  return (
    <section className="page management-page">
      <div className="section-heading">
        <div>
          <div className="eyebrow">АВТОРСКАЯ СТУДИЯ</div>
          <h1>Мои курсы</h1>
          <p>Создавайте программы и следите за публикацией своих курсов.</p>
        </div>
        <button className="primary" onClick={onCreate}>
          <FilePlus2 size={15} />
          Создать курс
        </button>
      </div>
      {courses.length ? (
        <div className="management-list">
          {courses.map((course) => (
            <article className="management-course" key={course.id}>
              <div className={`management-art ${course.color}`}>
                {course.art}
              </div>
              <div className="management-course-info">
                <div className="eyebrow">
                  {course.category} ·{" "}
                  {statusLabels[course.status || "draft"] || course.status} ·{" "}
                  {course.visibility === "link"
                    ? "ПО ПРИГЛАСИТЕЛЬНОЙ ССЫЛКЕ"
                    : "ОТКРЫТЫЙ"}
                </div>
                <h2>{course.title}</h2>
                <p>{course.description}</p>
                <small>
                  {course.lessons} уроков · {course.hours}
                </small>
                {course.visibility === "link" &&
                  course.share_code &&
                  (course.status === "published" ? (
                    <div className="course-share-link">
                      <span>Ссылка для сотрудников:</span>
                      <code>
                        {window.location.origin}/?course={course.share_code}
                      </code>
                      <button
                        className="text-link"
                        onClick={() => onCopyLink(course)}
                      >
                        <Copy size={13} />
                        Копировать ссылку
                      </button>
                    </div>
                  ) : (
                    <div className="course-share-link">
                      <span>
                        Пригласительная ссылка станет доступна после модерации.
                      </span>
                    </div>
                  ))}
              </div>
              <div className="management-actions">
                <button className="card-cta" onClick={() => onEdit(course)}>
                  <Pencil size={14} />
                  Изменить
                </button>
                {course.status === "draft" && (
                  <button
                    className="text-link"
                    onClick={() => onSubmit(course)}
                  >
                    <Send size={14} />
                    На модерацию
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-filter management-empty">
          <FilePlus2 size={25} />
          <strong>Пока нет авторских курсов</strong>
          <span>
            Создайте курс, добавьте разделы и уроки, затем отправьте его на
            модерацию.
          </span>
          <button className="primary" onClick={onCreate}>
            Создать первый курс
          </button>
        </div>
      )}
    </section>
  );
}
function ModerationPanel({
  courses,
  onPublish,
}: {
  courses: Course[];
  onPublish: (course: Course) => void;
}) {
  return (
    <section className="page management-page">
      <div className="section-heading">
        <div>
          <div className="eyebrow">АДМИНИСТРИРОВАНИЕ</div>
          <h1>Модерация курсов</h1>
          <p>Проверяйте новые курсы перед публикацией.</p>
        </div>
      </div>
      {courses.length ? (
        <div className="management-list">
          {courses.map((course) => (
            <article className="management-course" key={course.id}>
              <div className={`management-art ${course.color}`}>
                {course.art}
              </div>
              <div className="management-course-info">
                <div className="eyebrow">
                  {course.category} · {course.author}
                </div>
                <h2>{course.title}</h2>
                <p>{course.description}</p>
                <small>
                  {course.lessons} уроков · {course.hours} · {course.level}
                </small>
              </div>
              <button className="primary" onClick={() => onPublish(course)}>
                <Check size={15} />
                Опубликовать
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-filter management-empty">
          <ShieldCheck size={25} />
          <strong>Очередь модерации пуста</strong>
          <span>Отправленные авторами курсы появятся здесь.</span>
        </div>
      )}
    </section>
  );
}
type ManagedUser = {
  id: number;
  email: string;
  full_name: string;
  role: string;
  roles: string[];
  is_active: boolean;
};
function AdminUsersPanel({
  users,
  roles,
  drafts,
  busy,
  onDraftChange,
  onSave,
  onToggle,
}: {
  users: ManagedUser[];
  roles: { id: number; key: string; name: string; description: string }[];
  drafts: Record<number, string[]>;
  busy: boolean;
  onDraftChange: (userId: number, roleKey: string, checked: boolean) => void;
  onSave: (userId: number) => void;
  onToggle: (user: ManagedUser) => void;
}) {
  const [stats, setStats] = useState<{
    users: number;
    active_users: number;
    blocked_users: number;
    organizations: number;
    courses: number;
    enrollments: number;
    pending_practice: number;
  } | null>(null);
  const [logs, setLogs] = useState<
    {
      id: number;
      task_name: string;
      status: string;
      message: string;
      created_at: string;
    }[]
  >([]);
  useEffect(() => {
    const headers = {
      Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
    };
    Promise.all([
      fetch(`${API}/admin/stats`, { headers }),
      fetch(`${API}/admin/background-tasks/logs?limit=30`, { headers }),
    ])
      .then(async ([a, b]) => {
        const [summary, records] = await Promise.all([a.json(), b.json()]);
        if (a.ok) setStats(summary);
        if (b.ok) setLogs(records);
      })
      .catch(() => {});
  }, []);
  return (
    <section className="page management-page">
      <div className="section-heading">
        <div>
          <div className="eyebrow">АДМИНИСТРИРОВАНИЕ</div>
          <h1>Панель администратора</h1>
          <p>
            Управляйте аккаунтами, контролируйте ключевые показатели и
            проверяйте фоновые ошибки.
          </p>
          <small>
            Все пользователи могут создавать курсы. Администраторские права
            остаются отдельными.
          </small>
        </div>
        <span className="admin-total">
          {users.length} участников ·{" "}
          {users.filter((user) => user.is_active).length} активны
        </span>
      </div>
      {stats && (
        <div className="organization-report-summary org-kpis">
          <article>
            <span>Аккаунты</span>
            <strong>{stats.users}</strong>
            <small>
              {stats.active_users} активны · {stats.blocked_users} заблокированы
            </small>
          </article>
          <article>
            <span>Организации</span>
            <strong>{stats.organizations}</strong>
            <small>корпоративных кабинетов</small>
          </article>
          <article>
            <span>Курсы и записи</span>
            <strong>
              {stats.courses} / {stats.enrollments}
            </strong>
            <small>всего курсов / учебных записей</small>
          </article>
          <article>
            <span>Практические</span>
            <strong>{stats.pending_practice}</strong>
            <small>ожидают ручной проверки</small>
          </article>
        </div>
      )}
      {users.length ? (
        <div className="admin-user-list">
          {users.map((user) => (
            <article
              className={`admin-user ${user.is_active ? "" : "blocked-user"}`}
              key={user.id}
            >
              <div className="avatar">
                {user.full_name
                  .split(" ")
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join("")}
              </div>
              <div className="admin-user-info">
                <strong>
                  {user.full_name}
                  {!user.is_active && " · заблокирован"}
                </strong>
                <span>{user.email}</span>
              </div>
              <div className="admin-role-options">
                {roles.map((role) => (
                  <label key={role.key} title={role.description}>
                    <input
                      type="checkbox"
                      checked={(drafts[user.id] || []).includes(role.key)}
                      disabled={role.key === "author"}
                      onChange={(event) =>
                        onDraftChange(user.id, role.key, event.target.checked)
                      }
                    />
                    {role.name}
                  </label>
                ))}
              </div>
              <button
                className="primary"
                disabled={busy}
                onClick={() => onSave(user.id)}
              >
                {busy ? "Сохраняем…" : "Сохранить роли"}
              </button>
              <button
                className="text-link"
                disabled={busy}
                onClick={() => onToggle(user)}
              >
                {user.is_active ? "Заблокировать" : "Разблокировать"}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-filter management-empty">
          <UsersRound size={25} />
          <strong>Пользователи не найдены</strong>
        </div>
      )}
      <AdminCategoryManager />
      <section className="organization-card" style={{ marginTop: 20 }}>
        <h2>Журнал фоновых задач</h2>
        <p>Последние результаты и ошибки фоновых задач.</p>
        {logs.length ? (
          <div className="organization-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Задача</th>
                  <th>Результат</th>
                  <th>Сообщение</th>
                  <th>Время</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td>{log.task_name}</td>
                    <td>{log.status === "error" ? "Ошибка" : "Успешно"}</td>
                    <td>{log.message}</td>
                    <td>{new Date(log.created_at).toLocaleString("ru-RU")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <small>
            Записей пока нет. Они появятся после первого запуска планировщика.
          </small>
        )}
      </section>
    </section>
  );
}
function AdminCategoryManager() {
  const [items, setItems] = useState<{ id: number; name: string }[]>([]);
  const [name, setName] = useState("");
  const [editId, setEditId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState("");
  const headers = {
    Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
  };
  const load = () =>
    fetch(`${API}/admin/categories`, { headers })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.detail || "Не удалось загрузить направления");
        setItems(data);
      })
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : "Ошибка загрузки"),
      );
  useEffect(() => {
    load();
  }, []);
  const save = async (id?: number) => {
    const response = await fetch(
      `${API}/admin/categories${id ? `/${id}` : ""}`,
      {
        method: id ? "PUT" : "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ name: id ? editName : name }),
      },
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data.detail || "Не удалось сохранить направление");
      return;
    }
    setError("");
    if (id) {
      setItems((current) =>
        current.map((item) => (item.id === id ? data : item)),
      );
      setEditId(null);
    } else {
      setItems((current) => [...current, data]);
      setName("");
    }
  };
  const remove = async (id: number) => {
    if (!window.confirm("Удалить пустое направление?")) return;
    const response = await fetch(`${API}/admin/categories/${id}`, {
      method: "DELETE",
      headers,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setError(data.detail || "Не удалось удалить направление");
      return;
    }
    setItems((current) => current.filter((item) => item.id !== id));
  };
  return (
    <section className="organization-card" style={{ marginTop: 20 }}>
      <h2>Направления курсов</h2>
      <p>
        Переименование обновляет и карточки курсов. Удалить можно только пустое
        направление.
      </p>
      <form
        className="organization-form-row"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          minLength={2}
          maxLength={80}
          required
          placeholder="Новое направление"
        />
        <button className="primary">Добавить</button>
      </form>
      {items.map((item) => (
        <div className="lesson-material-row" key={item.id}>
          {editId === item.id ? (
            <>
              <input
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
              />
              <button className="text-link" onClick={() => save(item.id)}>
                Сохранить
              </button>
              <button className="text-link" onClick={() => setEditId(null)}>
                Отмена
              </button>
            </>
          ) : (
            <>
              <b>{item.name}</b>
              <button
                className="text-link"
                onClick={() => {
                  setEditId(item.id);
                  setEditName(item.name);
                }}
              >
                Переименовать
              </button>
              <button className="text-link" onClick={() => remove(item.id)}>
                Удалить
              </button>
            </>
          )}
        </div>
      ))}
      {error && <div className="form-error">{error}</div>}
    </section>
  );
}
type PracticeReviewItem = PracticeSubmissionData & {
  assignment_title: string;
  max_score: number;
  lesson_id: number;
  lesson_title: string;
  course_id: number;
  course_title: string;
  user_id: number;
  full_name: string;
  email: string;
};
function PracticeReviewPanel({
  items,
  busy,
  onReview,
}: {
  items: PracticeReviewItem[];
  busy: boolean;
  onReview: (
    id: number,
    status: "accepted" | "needs_revision",
    score: number | null,
    feedback: string,
  ) => void;
}) {
  return (
    <section className="page management-page">
      <div className="section-heading">
        <div>
          <div className="eyebrow">ПРЕПОДАВАНИЕ</div>
          <h1>Практические работы</h1>
          <p>Проверьте ответ, выставьте оценку и оставьте комментарий.</p>
        </div>
        <span className="admin-total">{items.length} ожидают проверки</span>
      </div>
      {items.length ? (
        <div className="practice-review-list">
          {items.map((item) => (
            <PracticeReviewCard
              key={item.id}
              item={item}
              busy={busy}
              onReview={onReview}
            />
          ))}
        </div>
      ) : (
        <div className="empty-filter management-empty">
          <ClipboardCheck size={25} />
          <strong>Работ на проверку пока нет</strong>
          <span>Новые ответы учеников появятся в этом списке.</span>
        </div>
      )}
    </section>
  );
}
function PracticeReviewCard({
  item,
  busy,
  onReview,
}: {
  item: PracticeReviewItem;
  busy: boolean;
  onReview: (
    id: number,
    status: "accepted" | "needs_revision",
    score: number | null,
    feedback: string,
  ) => void;
}) {
  const [score, setScore] = useState(String(item.max_score));
  const [feedback, setFeedback] = useState("");
  return (
    <article className="practice-review-card">
      <div className="practice-review-heading">
        <div>
          <div className="eyebrow">
            {item.course_title} · {item.lesson_title}
          </div>
          <h2>{item.assignment_title}</h2>
          <span>
            {item.full_name} · {item.email} · отправлено{" "}
            {new Date(item.submitted_at).toLocaleString("ru-RU")}
          </span>
        </div>
      </div>
      <div className="practice-review-answer">
        {item.answer_text || "Ответ отправлен во вложении."}
      </div>
      {item.attachments?.length > 0 && (
        <PracticeAttachmentList attachments={item.attachments} />
      )}
      <div className="practice-review-controls">
        <label>
          Оценка
          <input
            type="number"
            min={0}
            max={item.max_score}
            step="0.5"
            value={score}
            onChange={(event) => setScore(event.target.value)}
          />{" "}
          / {item.max_score}
        </label>
        <label>
          Комментарий
          <textarea
            rows={3}
            value={feedback}
            onChange={(event) => setFeedback(event.target.value)}
            placeholder="Коротко опишите, что получилось и что поправить"
          />
        </label>
      </div>
      <div className="practice-review-actions">
        <button
          className="text-link"
          disabled={busy}
          onClick={() =>
            onReview(
              item.id,
              "needs_revision",
              score === "" ? null : Number(score),
              feedback,
            )
          }
        >
          Нужна доработка
        </button>
        <button
          className="primary"
          disabled={busy || score === "" || Number(score) > item.max_score}
          onClick={() => onReview(item.id, "accepted", Number(score), feedback)}
        >
          <Check size={15} />
          {busy ? "Сохраняем…" : "Принять работу"}
        </button>
      </div>
    </article>
  );
}
function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    localStorage.getItem("theme") === "dark" ? "dark" : "light",
  );
  const [tab, setTab] = useState("Обзор");
  const [category, setCategory] = useState("Все направления");
  const [categoryOptions, setCategoryOptions] = useState<string[]>(
    categories.slice(1),
  );
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Course | null>(null);
  const [learningCourse, setLearningCourse] = useState<Course | null>(null);
  const [mobile, setMobile] = useState(false);
  const [catalog, setCatalog] = useState<Course[]>(courses);
  const [enrolled, setEnrolled] = useState<number[]>(() =>
    readStoredJson("enrolled", [], isCourseIdList),
  );
  const [done, setDone] = useState<number[]>(() =>
    readStoredJson("done", [], isCourseIdList),
  );
  const [toast, setToast] = useState("");
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountMode, setAccountMode] = useState<"login" | "register">("login");
  const [accountError, setAccountError] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [account, setAccount] = useState<AccountData | null>(() =>
    readStoredJson<AccountData | null>("account", null, isAccountData),
  );
  const [invitationToken, setInvitationToken] = useState(
    () => new URLSearchParams(window.location.search).get("invite") || "",
  );
  const [myCourses, setMyCourses] = useState<Course[]>([]);
  const [courseFormOpen, setCourseFormOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [courseFormBusy, setCourseFormBusy] = useState(false);
  const [courseFormError, setCourseFormError] = useState("");
  const [courseDetail, setCourseDetail] = useState<CourseDetail | null>(null);
  const [courseDetailLoading, setCourseDetailLoading] = useState(false);
  const [selectedShareCode, setSelectedShareCode] = useState("");
  const [curriculumSections, setCurriculumSections] = useState<
    SectionDraftUI[]
  >([]);
  const [curriculumBusy, setCurriculumBusy] = useState(false);
  const [reviewCourses, setReviewCourses] = useState<Course[]>([]);
  const [adminUsers, setAdminUsers] = useState<ManagedUser[]>([]);
  const [roleOptions, setRoleOptions] = useState<
    { id: number; key: string; name: string; description: string }[]
  >([]);
  const [roleDrafts, setRoleDrafts] = useState<Record<number, string[]>>({});
  const [adminBusy, setAdminBusy] = useState(false);
  const [practiceQueue, setPracticeQueue] = useState<PracticeReviewItem[]>([]);
  const [practiceReviewBusy, setPracticeReviewBusy] = useState(false);
  const [quizSession, setQuizSession] = useState<QuizSession | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, QuizAnswer>>(
    {},
  );
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);
  const [quizBusy, setQuizBusy] = useState(false);
  const [certificates, setCertificates] = useState<CertificateData[]>([]);
  const [certificatesBusy, setCertificatesBusy] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);
  useEffect(() => {
    let active = true;
    fetch(`${API}/categories`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: string[]) => {
        if (active && rows.length) setCategoryOptions(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    if (!token) return;
    fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((user) => {
        if (user) {
          setAccount(user);
          localStorage.setItem("account", JSON.stringify(user));
        } else {
          localStorage.removeItem("accessToken");
          localStorage.removeItem("account");
          setAccount(null);
        }
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (invitationToken) {
      setAccountMode("register");
      setAccountOpen(true);
    }
  }, [invitationToken]);
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("course");
    if (!code) return;
    setSelectedShareCode(code);
    fetch(`${API}/courses/by-code/${encodeURIComponent(code)}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.detail || "Приватный курс не найден");
        setSelected(data);
        setTab("Каталог курсов");
      })
      .catch((error) =>
        notify(
          error instanceof Error ? error.message : "Не удалось открыть курс",
        ),
      );
  }, []);
  useEffect(() => {
    if (!notificationOpen || !account) return;
    let active = true;
    fetch(`${API}/notifications`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
      },
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.detail || "Не удалось загрузить уведомления");
        if (active) setNotifications(data);
      })
      .catch((error) =>
        notify(
          error instanceof Error
            ? error.message
            : "Не удалось загрузить уведомления",
        ),
      );
    return () => {
      active = false;
    };
  }, [notificationOpen, account]);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch(`${API}/courses`);
        if (!response.ok) throw new Error("Сайт временно недоступен");
        const remoteCourses: Course[] = await response.json();
        if (active) setCatalog(remoteCourses);
        const token = localStorage.getItem("accessToken");
        if (!token) return;
        const enrollmentResponse = await fetch(`${API}/enrollments`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!enrollmentResponse.ok)
          throw new Error("Не удалось загрузить прогресс");
        const remoteEnrollments: {
          course_id: number;
          completed: boolean;
          progress: number;
        }[] = await enrollmentResponse.json();
        if (active) {
          const ids = remoteEnrollments.map((e) => e.course_id);
          const completed = remoteEnrollments
            .filter((e) => e.completed)
            .map((e) => e.course_id);
          setCatalog((current) =>
            current.map((course) => ({
              ...course,
              progress:
                remoteEnrollments.find((e) => e.course_id === course.id)
                  ?.progress ?? course.progress,
            })),
          );
          setEnrolled(ids);
          setDone(completed);
          localStorage.setItem("enrolled", JSON.stringify(ids));
          localStorage.setItem("done", JSON.stringify(completed));
        }
      } catch {
        /* Keep bundled preview when API is stopped. */
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    const target = selected || learningCourse;
    setCourseDetail(null);
    if (!target) return;
    setCourseDetailLoading(true);
    const token = localStorage.getItem("accessToken");
    const code = selectedShareCode
      ? `?code=${encodeURIComponent(selectedShareCode)}`
      : "";
    fetch(`${API}/courses/${target.id}${code}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok)
          throw new Error(data.detail || "Не удалось загрузить программу");
        if (active) setCourseDetail(data as CourseDetail);
      })
      .catch((error) => {
        if (active)
          notify(
            error instanceof Error ? error.message : "Не удалось открыть курс",
          );
      })
      .finally(() => {
        if (active) setCourseDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selected?.id, learningCourse?.id, selectedShareCode]);
  useEffect(() => {
    if (
      tab !== "Мои курсы" ||
      !account?.roles?.some((r) => ["author", "admin"].includes(r))
    )
      return;
    let active = true;
    const token = localStorage.getItem("accessToken");
    fetch(`${API}/courses/mine`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.detail || "Не удалось загрузить курсы");
        if (active) setMyCourses(data);
      })
      .catch((e) =>
        notify(e instanceof Error ? e.message : "Не удалось загрузить курсы"),
      );
    return () => {
      active = false;
    };
  }, [tab, account]);
  useEffect(() => {
    if (tab !== "Модерация" || account?.role !== "admin") return;
    let active = true;
    fetch(`${API}/admin/courses/review`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
      },
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok)
          throw new Error(data.detail || "Не удалось загрузить очередь");
        if (active) setReviewCourses(data);
      })
      .catch((e) =>
        notify(e instanceof Error ? e.message : "Не удалось загрузить очередь"),
      );
    return () => {
      active = false;
    };
  }, [tab, account]);
  useEffect(() => {
    if (tab !== "Пользователи" || account?.role !== "admin") return;
    let active = true;
    const headers = {
      Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
    };
    Promise.all([
      fetch(`${API}/admin/users`, { headers }),
      fetch(`${API}/admin/roles`, { headers }),
    ])
      .then(async ([usersResponse, rolesResponse]) => {
        const [usersData, rolesData] = await Promise.all([
          usersResponse.json(),
          rolesResponse.json(),
        ]);
        if (!usersResponse.ok)
          throw new Error(
            usersData.detail || "Не удалось загрузить пользователей",
          );
        if (!rolesResponse.ok)
          throw new Error(rolesData.detail || "Не удалось загрузить роли");
        if (active) {
          setAdminUsers(usersData);
          setRoleOptions(rolesData);
          setRoleDrafts(
            Object.fromEntries(
              usersData.map((u: { id: number; roles: string[] }) => [
                u.id,
                u.roles,
              ]),
            ),
          );
        }
      })
      .catch((e) =>
        notify(e instanceof Error ? e.message : "Не удалось загрузить данные"),
      );
    return () => {
      active = false;
    };
  }, [tab, account]);
  useEffect(() => {
    if (
      tab !== "Практические" ||
      !account?.roles?.some((role) => ["instructor", "admin"].includes(role))
    )
      return;
    let active = true;
    fetch(`${API}/practice/submissions/review`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
      },
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.detail || "Не удалось загрузить работы");
        if (active) setPracticeQueue(data);
      })
      .catch((error) =>
        notify(
          error instanceof Error
            ? error.message
            : "Не удалось загрузить работы",
        ),
      );
    return () => {
      active = false;
    };
  }, [tab, account]);
  useEffect(() => {
    if (tab !== "Сертификаты" || !account) return;
    let active = true;
    setCertificatesBusy(true);
    fetch(`${API}/certificates`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
      },
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.detail || "Не удалось загрузить сертификаты");
        if (active) setCertificates(data);
      })
      .catch((e) =>
        notify(
          e instanceof Error ? e.message : "Не удалось загрузить сертификаты",
        ),
      )
      .finally(() => {
        if (active) setCertificatesBusy(false);
      });
    return () => {
      active = false;
    };
  }, [tab, account]);
  const filtered = useMemo(
    () =>
      catalog.filter(
        (c) =>
          (category === "Все направления" || c.category === category) &&
          `${c.title} ${c.description} ${c.author}`
            .toLowerCase()
            .includes(query.toLowerCase()) &&
          (tab !== "Моё обучение" || enrolled.includes(c.id)),
      ),
    [catalog, category, query, tab, enrolled],
  );
  const featuredCourse = catalog.find((c) => c.id === 1);
  const notify = (s: string) => {
    setToast(s);
    setTimeout(() => setToast(""), 2400);
  };
  const copyCourseLink = async (course: Course) => {
    if (!course.share_code) return;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/?course=${course.share_code}`,
      );
      notify("Ссылка скопирована");
    } catch {
      notify("Не удалось скопировать ссылку");
    }
  };
  const openCourse = (course: Course, code = "") => {
    setSelectedShareCode(code);
    setSelected(course);
  };
  const findCourseByCode = async (input: string) => {
    const match = input.match(/[?&]course=([^&#]+)/);
    const code = decodeURIComponent(match?.[1] || input).trim();
    if (!code) throw new Error("Введите код приглашения или ссылку");
    const response = await fetch(
      `${API}/courses/by-code/${encodeURIComponent(code)}`,
    );
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Курс не найден");
    openCourse(data, code);
  };
  const enroll = async (c: Course) => {
    const token = localStorage.getItem("accessToken");
    if (!token) {
      setSelected(null);
      setAccountMode("register");
      setAccountOpen(true);
      notify("Создайте аккаунт, чтобы сохранить обучение");
      return;
    }
    try {
      const code = selectedShareCode
        ? `?code=${encodeURIComponent(selectedShareCode)}`
        : "";
      const response = await fetch(`${API}/enrollments/${c.id}${code}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Не удалось записаться на курс");
      }
      const next = [...new Set([...enrolled, c.id])];
      setEnrolled(next);
      localStorage.setItem("enrolled", JSON.stringify(next));
      const details = await fetch(`${API}/courses/${c.id}${code}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (details.ok) setCourseDetail(await details.json());
      notify("Курс добавлен в ваше обучение");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Сервер недоступен");
    }
  };
  const completeLesson = async (lessonId: number) => {
    const token = localStorage.getItem("accessToken");
    if (!token) {
      setAccountMode("login");
      setAccountOpen(true);
      notify("Войдите, чтобы сохранить прогресс");
      return;
    }
    try {
      const response = await fetch(`${API}/lessons/${lessonId}/complete`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.detail || "Не удалось сохранить прогресс");
      setCourseDetail((current) =>
        current
          ? {
              ...current,
              sections: current.sections.map((section) => ({
                ...section,
                lessons: section.lessons.map((lesson) =>
                  lesson.id === lessonId
                    ? { ...lesson, completed: true }
                    : lesson,
                ),
              })),
            }
          : current,
      );
      setCatalog((current) =>
        current.map((item) =>
          item.id === (courseDetail?.id || -1)
            ? { ...item, progress: result.progress }
            : item,
        ),
      );
      if (result.completed) {
        const next = [...new Set([...done, result.course_id])];
        setDone(next);
        localStorage.setItem("done", JSON.stringify(next));
      }
      notify(
        result.completed ? "Курс завершён!" : "Урок отмечен как завершённый",
      );
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Не удалось сохранить прогресс",
      );
    }
  };
  const startTest = async (lessonId: number) => {
    const token = localStorage.getItem("accessToken");
    if (!token) {
      setAccountMode("login");
      setAccountOpen(true);
      notify("Войдите, чтобы пройти тест");
      return;
    }
    try {
      const response = await fetch(`${API}/lessons/${lessonId}/test/attempts`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Не удалось начать тест");
      setQuizSession(data);
      setQuizAnswers({});
      setQuizResult(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Не удалось начать тест");
    }
  };
  const submitTest = async () => {
    if (!quizSession) return;
    setQuizBusy(true);
    try {
      const answers = quizSession.test.questions.map((question) => ({
        question_id: question.id,
        selected_option_ids:
          quizAnswers[question.id]?.selected_option_ids || [],
        text_answer: quizAnswers[question.id]?.text_answer || null,
      }));
      const response = await fetch(
        `${API}/tests/attempts/${quizSession.attempt_id}/submit`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ answers }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.detail || "Не удалось проверить ответы");
      setQuizResult(result);
      if (result.passed && courseDetail) {
        const sections = courseDetail.sections.map((section) => ({
          ...section,
          lessons: section.lessons.map((lesson) =>
            lesson.id === quizSession.test.lesson_id
              ? { ...lesson, completed: true }
              : lesson,
          ),
        }));
        setCourseDetail({ ...courseDetail, sections });
        const completedCount = sections.reduce(
          (n, s) => n + s.lessons.filter((l) => l.completed).length,
          0,
        );
        const progress = Math.floor(
          (completedCount * 100) /
            sections.reduce((n, s) => n + s.lessons.length, 0),
        );
        setCatalog((current) =>
          current.map((course) =>
            course.id === courseDetail.id ? { ...course, progress } : course,
          ),
        );
        if (progress === 100) {
          const next = [...new Set([...done, courseDetail.id])];
          setDone(next);
          localStorage.setItem("done", JSON.stringify(next));
        }
      }
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Не удалось отправить ответы",
      );
    } finally {
      setQuizBusy(false);
    }
  };
  const markNotificationRead = async (item: NotificationItem) => {
    if (item.read) return;
    try {
      await fetch(`${API}/notifications/${item.id}/read`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
        },
      });
      setNotifications((current) =>
        current.map((notification) =>
          notification.id === item.id
            ? { ...notification, read: true }
            : notification,
        ),
      );
    } catch {
      notify("Не удалось отметить уведомление прочитанным");
    }
  };
  const submitAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAccountBusy(true);
    setAccountError("");
    const form = new FormData(event.currentTarget);
    const payload =
      accountMode === "register"
        ? {
            email: String(form.get("email")),
            full_name: String(form.get("name")),
            password: String(form.get("password")),
            invitation_token: invitationToken || undefined,
          }
        : {
            email: String(form.get("email")),
            password: String(form.get("password")),
          };
    try {
      const response = await fetch(
        `${API}/auth/${accountMode === "register" ? "register" : "login"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Не удалось войти");
      localStorage.setItem("accessToken", data.access_token);
      localStorage.setItem("account", JSON.stringify(data.user));
      setAccount(data.user);
      try {
        const er = await fetch(`${API}/enrollments`, {
          headers: { Authorization: `Bearer ${data.access_token}` },
        });
        if (er.ok) {
          const records: {
            course_id: number;
            progress: number;
            completed: boolean;
          }[] = await er.json();
          const ids = records.map((x) => x.course_id);
          const completed = records
            .filter((x) => x.completed)
            .map((x) => x.course_id);
          setEnrolled(ids);
          setDone(completed);
          setCatalog((current) =>
            current.map((course) => ({
              ...course,
              progress:
                records.find((x) => x.course_id === course.id)?.progress ??
                course.progress,
            })),
          );
          localStorage.setItem("enrolled", JSON.stringify(ids));
          localStorage.setItem("done", JSON.stringify(completed));
        }
      } catch {}
      setAccountOpen(false);
      if (invitationToken) {
        setInvitationToken("");
        window.history.replaceState({}, "", window.location.pathname);
        setTab("Обзор");
      }
      notify(
        accountMode === "register" ? "Аккаунт создан" : "Вы вошли в аккаунт",
      );
    } catch (error) {
      setAccountError(
        error instanceof Error
          ? error.message
          : "Не удалось связаться с сервером",
      );
    } finally {
      setAccountBusy(false);
    }
  };
  const signOut = () => {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("account");
    setAccount(null);
    setAccountOpen(false);
    setTab("Обзор");
    notify("Вы вышли из аккаунта");
  };
  const canAuthor = !!account?.roles?.some((r) =>
    ["author", "admin"].includes(r),
  );
  const canManageOrganization =
    !!account?.roles?.some((r) =>
      ["organization_manager", "admin"].includes(r),
    ) || account?.role === "admin";
  const refreshMyCourses = async () => {
    const response = await fetch(`${API}/courses/mine`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
      },
    });
    const data = await response.json();
    if (!response.ok)
      throw new Error(data.detail || "Не удалось загрузить курсы");
    setMyCourses(data);
  };
  const openCourseBuilder = async (course?: Course) => {
    setCourseFormError("");
    setEditingCourse(course || null);
    if (!course) {
      setCurriculumSections([blankSection(0)]);
      setCourseFormOpen(true);
      return;
    }
    setCurriculumBusy(true);
    try {
      const response = await fetch(`${API}/courses/${course.id}`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
        },
      });
      const detail = await response.json();
      if (!response.ok)
        throw new Error(detail.detail || "Не удалось загрузить программу");
      const sections: SectionDraftUI[] = await Promise.all(
        detail.sections.map(async (section: SectionData) => {
          const lessons = await Promise.all(
            section.lessons.map(async (lesson: LessonData) => {
              let quiz: QuizDraftUI | null = null;
              if (lesson.test_id) {
                const testResponse = await fetch(
                  `${API}/lessons/${lesson.id}/test/author`,
                  {
                    headers: {
                      Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
                    },
                  },
                );
                if (testResponse.ok) {
                  const test = await testResponse.json();
                  quiz = {
                    title: test.title,
                    pass_score: test.pass_score,
                    max_attempts: test.max_attempts,
                    time_limit_minutes: test.time_limit_minutes,
                    questions: test.questions.map((q: QuizQuestion) => ({
                      prompt: q.prompt,
                      question_type: q.question_type,
                      points: q.points,
                      options: q.options.map(
                        (option: QuizOption & { is_correct?: boolean }) => ({
                          text: option.text,
                          is_correct: !!option.is_correct,
                        }),
                      ),
                    })),
                  };
                }
              }
              return {
                id: lesson.id,
                title: lesson.title,
                content: lesson.content || "",
                video_url: lesson.video_url || "",
                duration_minutes: lesson.duration_minutes,
                position: lesson.position,
                is_preview: lesson.is_preview,
                quiz,
                materials: lesson.materials || [],
                pendingMaterials: [],
                deletedMaterialIds: [],
                assignment: lesson.practice_assignment
                  ? {
                      title: lesson.practice_assignment.title,
                      instructions: lesson.practice_assignment.instructions,
                      max_score: lesson.practice_assignment.max_score,
                      grading_mode:
                        lesson.practice_assignment.grading_mode || "manual",
                      accepted_answers:
                        lesson.practice_assignment.accepted_answers || [],
                    }
                  : null,
              };
            }),
          );
          return {
            id: section.id,
            title: section.title,
            position: section.position,
            lessons,
          };
        }),
      );
      setCurriculumSections(sections);
      setCourseFormOpen(true);
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Не удалось загрузить программу",
      );
    } finally {
      setCurriculumBusy(false);
    }
  };
  const saveCourse = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCourseFormBusy(true);
    setCourseFormError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      title: String(form.get("title")),
      category: String(form.get("category")),
      description: String(form.get("description")),
      lessons: curriculumSections.reduce((n, s) => n + s.lessons.length, 0),
      hours: String(form.get("hours")),
      level: String(form.get("level")),
      color: String(form.get("color")),
      art: String(form.get("art")),
      visibility: String(form.get("visibility")),
    };
    try {
      const token = localStorage.getItem("accessToken");
      const response = await fetch(
        `${API}/courses${editingCourse ? `/${editingCourse.id}` : ""}`,
        {
          method: editingCourse ? "PUT" : "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Проверьте заполнение формы",
        );
      const courseId = data.id;
      setEditingCourse(data);
      const curriculumResponse = await fetch(
        `${API}/courses/${courseId}/curriculum`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sections: curriculumSections.map((section, position) => ({
              ...section,
              position,
              lessons: section.lessons.map((lesson, lessonPosition) => ({
                id: lesson.id,
                title: lesson.title,
                content: lesson.content,
                video_url: lesson.video_url || null,
                duration_minutes: lesson.duration_minutes,
                position: lessonPosition,
                is_preview: lesson.is_preview,
              })),
            })),
          }),
        },
      );
      const curriculumResult = await curriculumResponse.json();
      if (!curriculumResponse.ok)
        throw new Error(
          curriculumResult.detail || "Не удалось сохранить программу",
        );
      for (let si = 0; si < curriculumSections.length; si++) {
        for (let li = 0; li < curriculumSections[si].lessons.length; li++) {
          const lessonId = curriculumResult.sections[si].lessons[li].id;
          const lessonDraft = curriculumSections[si].lessons[li];
          for (const materialId of lessonDraft.deletedMaterialIds) {
            const deletion = await fetch(`${API}/materials/${materialId}`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${token}` },
            });
            if (!deletion.ok) {
              const errorData = await deletion.json();
              throw new Error(
                errorData.detail || "Не удалось удалить материал урока",
              );
            }
          }
          for (const file of lessonDraft.pendingMaterials) {
            const materialForm = new FormData();
            materialForm.append("file", file);
            const upload = await fetch(`${API}/lessons/${lessonId}/materials`, {
              method: "POST",
              headers: { Authorization: `Bearer ${token}` },
              body: materialForm,
            });
            if (!upload.ok) {
              const errorData = await upload.json();
              throw new Error(
                errorData.detail || `Не удалось загрузить файл ${file.name}`,
              );
            }
          }
          const assignment = curriculumSections[si].lessons[li].assignment;
          const assignmentUrl = `${API}/lessons/${lessonId}/assignment`;
          const assignmentResponse = assignment
            ? await fetch(assignmentUrl, {
                method: "PUT",
                headers: {
                  Authorization: `Bearer ${token}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify(assignment),
              })
            : await fetch(assignmentUrl, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
              });
          if (!assignmentResponse.ok) {
            const errorData = await assignmentResponse.json();
            throw new Error(
              errorData.detail || "Не удалось сохранить практическое задание",
            );
          }
          const quiz = curriculumSections[si].lessons[li].quiz;
          const quizUrl = `${API}/lessons/${lessonId}/test`;
          const quizResponse = quiz
            ? await fetch(quizUrl, {
                method: "PUT",
                headers: {
                  Authorization: `Bearer ${token}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  ...quiz,
                  questions: quiz.questions.map((question, qi) => ({
                    ...question,
                    position: qi,
                    options: question.options.map((option, oi) => ({
                      ...option,
                      position: oi,
                    })),
                  })),
                }),
              })
            : await fetch(quizUrl, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
              });
          if (!quizResponse.ok) {
            const errorData = await quizResponse.json();
            throw new Error(errorData.detail || "Не удалось сохранить тест");
          }
        }
      }
      await refreshMyCourses();
      setCourseFormOpen(false);
      setEditingCourse(null);
      notify("Курс, программа и тесты сохранены");
    } catch (error) {
      setCourseFormError(
        error instanceof Error ? error.message : "Не удалось сохранить курс",
      );
    } finally {
      setCourseFormBusy(false);
    }
  };
  const submitForReview = async (course: Course) => {
    try {
      const response = await fetch(`${API}/courses/${course.id}/submit`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
        },
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Не удалось отправить курс");
      await refreshMyCourses();
      notify("Курс отправлен на модерацию");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Не удалось отправить курс",
      );
    }
  };
  const publishReviewed = async (course: Course) => {
    try {
      const response = await fetch(
        `${API}/admin/courses/${course.id}/publish`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          },
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Не удалось опубликовать курс");
      setReviewCourses((current) =>
        current.filter((item) => item.id !== course.id),
      );
      setCatalog((current) => [
        ...current.filter((item) => item.id !== course.id),
        data,
      ]);
      notify("Курс опубликован");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Не удалось опубликовать курс",
      );
    }
  };
  const saveUserRoles = async (userId: number) => {
    setAdminBusy(true);
    try {
      const response = await fetch(`${API}/admin/users/${userId}/roles`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ role_keys: roleDrafts[userId] || [] }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Не удалось сохранить роли");
      setAdminUsers((current) =>
        current.map((user) => (user.id === userId ? data : user)),
      );
      setRoleDrafts((current) => ({ ...current, [userId]: data.roles }));
      notify("Роли пользователя обновлены");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Не удалось сохранить роли",
      );
    } finally {
      setAdminBusy(false);
    }
  };
  const toggleUserStatus = async (user: ManagedUser) => {
    setAdminBusy(true);
    try {
      const response = await fetch(`${API}/admin/users/${user.id}/status`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ is_active: !user.is_active }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Не удалось изменить статус");
      setAdminUsers((current) =>
        current.map((item) => (item.id === user.id ? data : item)),
      );
      notify(
        data.is_active
          ? "Аккаунт разблокирован"
          : "Аккаунт заблокирован; его сеансы отозваны",
      );
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Не удалось изменить статус",
      );
    } finally {
      setAdminBusy(false);
    }
  };
  const reviewPracticeSubmission = async (
    id: number,
    status: "accepted" | "needs_revision",
    score: number | null,
    feedback: string,
  ) => {
    setPracticeReviewBusy(true);
    try {
      const response = await fetch(`${API}/practice/submissions/${id}/review`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status, score, feedback }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Не удалось сохранить проверку");
      setPracticeQueue((current) => current.filter((item) => item.id !== id));
      notify(
        status === "accepted"
          ? "Работа принята"
          : "Работа возвращена на доработку",
      );
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Не удалось сохранить проверку",
      );
    } finally {
      setPracticeReviewBusy(false);
    }
  };
  const downloadCertificate = async (certificate: CertificateData) => {
    try {
      const response = await fetch(
        `${API}/certificates/${certificate.id}/pdf`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          },
        },
      );
      if (!response.ok) throw new Error("Не удалось скачать сертификат");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${certificate.certificate_number}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Не удалось скачать сертификат",
      );
    }
  };
  const verificationCode = new URLSearchParams(window.location.search).get(
    "verify",
  );
  if (verificationCode)
    return <CertificateVerificationPage code={verificationCode} />;
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-icon">
            <BookOpen size={19} />
          </div>
          <span>Official Vatrushka</span>
          <button className="mobile-close" onClick={() => setMobile(false)}>
            <X size={18} />
          </button>
        </div>
        <div className="workspace-label">МОЁ ПРОСТРАНСТВО</div>
        <nav>
          {[
            { name: "Обзор", icon: LayoutDashboard },
            { name: "Каталог курсов", icon: Compass },
            { name: "Моё обучение", icon: Bookmark },
            ...(canAuthor ? [{ name: "Мои курсы", icon: FilePlus2 }] : []),
            ...(account?.roles?.some((role) =>
              ["instructor", "admin"].includes(role),
            )
              ? [{ name: "Практические", icon: ClipboardCheck }]
              : []),
            ...(account?.role === "admin"
              ? [
                  { name: "Модерация", icon: ShieldCheck },
                  { name: "Пользователи", icon: UsersRound },
                ]
              : []),
            ...(canManageOrganization
              ? [{ name: "Организации", icon: Building2 }]
              : []),
            { name: "Сертификаты", icon: Award },
          ].map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={`nav-item ${tab === name ? "active" : ""}`}
              onClick={() => {
                setTab(name);
                setMobile(false);
              }}
            >
              <Icon size={18} />
              {name}
              {name === "Моё обучение" && (
                <span className="nav-count">{enrolled.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className={`nav-item settings ${tab === "Настройки" ? "active" : ""}`}
            onClick={() => {
              setTab("Настройки");
              setMobile(false);
            }}
          >
            <Settings size={18} />
            Настройки
          </button>
          <button
            className="profile-mini profile-button"
            onClick={() => {
              setAccountError("");
              setAccountMode("login");
              setAccountOpen(true);
            }}
          >
            <div className="avatar">
              {account?.full_name
                ?.split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("") || "АК"}
            </div>
            <div>
              <strong>{account?.full_name || "Гость"}</strong>
              <span>{account?.email || "Войти или создать аккаунт"}</span>
            </div>
            <ChevronDown size={16} />
          </button>
        </div>
      </aside>
      {mobile && <div className="scrim" onClick={() => setMobile(false)} />}
      <main className="main">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setMobile(true)}>
            <Menu />
          </button>
          <div className="breadcrumb">
            Моё пространство <span>/</span> <b>{tab}</b>
          </div>
          <div className="top-actions">
            <button
              className="icon-button notification"
              onClick={() => {
                if (!account) {
                  notify("Войдите, чтобы посмотреть уведомления");
                  setAccountMode("login");
                  setAccountOpen(true);
                } else setNotificationOpen((value) => !value);
              }}
            >
              <Bell size={18} />
              <i />
            </button>
            <button
              className="avatar small avatar-button"
              onClick={() => {
                setAccountError("");
                setAccountMode("login");
                setAccountOpen(true);
              }}
            >
              {account?.full_name
                ?.split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("") || "АК"}
            </button>
          </div>
        </header>{" "}
        {notificationOpen && (
          <div className="notification-panel">
            <div className="notification-panel-head">
              <strong>Уведомления</strong>
              <button
                type="button"
                className="icon-button"
                onClick={() => setNotificationOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            {notifications.length ? (
              notifications.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`notification-item ${item.read ? "read" : ""}`}
                  onClick={() => markNotificationRead(item)}
                >
                  <b>{item.title}</b>
                  <span>{item.message}</span>
                  <small>
                    {new Date(item.created_at).toLocaleString("ru-RU")}
                  </small>
                </button>
              ))
            ) : (
              <p>Новых уведомлений нет.</p>
            )}
          </div>
        )}
        {tab === "Настройки" ? (
          <SettingsPanel
            account={account}
            onAccountChange={(next) => {
              setAccount(next);
              localStorage.setItem("account", JSON.stringify(next));
            }}
            onLogout={signOut}
            onLogin={() => {
              setAccountMode("login");
              setAccountOpen(true);
            }}
            theme={theme}
            onThemeChange={setTheme}
          />
        ) : tab === "Организации" ? (
          <OrganizationPanel
            courses={catalog}
            adminMode={account?.role === "admin"}
          />
        ) : tab === "Сертификаты" ? (
          <CertificatePanel
            certificates={certificates}
            busy={certificatesBusy}
            account={!!account}
            onDownload={downloadCertificate}
            onLogin={() => {
              setAccountMode("login");
              setAccountOpen(true);
            }}
          />
        ) : tab === "Мои курсы" ? (
          <AuthorCoursesPanel
            courses={myCourses}
            onCreate={() => openCourseBuilder()}
            onEdit={(course) => openCourseBuilder(course)}
            onSubmit={submitForReview}
            onCopyLink={copyCourseLink}
          />
        ) : tab === "Модерация" ? (
          <ModerationPanel
            courses={reviewCourses}
            onPublish={publishReviewed}
          />
        ) : tab === "Пользователи" ? (
          <AdminUsersPanel
            users={adminUsers}
            roles={roleOptions}
            drafts={roleDrafts}
            busy={adminBusy}
            onDraftChange={(userId, roleKey, checked) =>
              setRoleDrafts((current) => ({
                ...current,
                [userId]: checked
                  ? [...(current[userId] || []), roleKey]
                  : (current[userId] || []).filter((key) => key !== roleKey),
              }))
            }
            onSave={saveUserRoles}
            onToggle={toggleUserStatus}
          />
        ) : tab === "Практические" ? (
          <PracticeReviewPanel
            items={practiceQueue}
            busy={practiceReviewBusy}
            onReview={reviewPracticeSubmission}
          />
        ) : (
          <section className="page">
            <div className="home-hero-layout">
              <div className="hero">
                <div className="hero-copy">
                  <div className="eyebrow light">ОБУЧЕНИЕ</div>
                  <h1>
                    {tab === "Моё обучение"
                      ? "Моё обучение"
                      : tab === "Каталог курсов"
                        ? "Каталог курсов"
                        : "Курсы и прогресс"}
                  </h1>
                  <p>
                    Выбирайте курс, проходите уроки и возвращайтесь к ним в любое время.
                  </p>
                  <button
                    className="hero-button"
                    onClick={() => {
                      setTab("Каталог курсов");
                      document
                        .getElementById("catalog")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    Перейти к курсам <ArrowUpRight size={16} />
                  </button>
                </div>
                <div className="hero-graphic" aria-hidden="true">
                  <div className="hero-poster">
                    <span>OFFICIAL<br />VATRUSHKA</span>
                    <strong>{String(courses.length).padStart(2, "0")}</strong>
                    <small>КУРСОВ<br />ОТ ПРАКТИКОВ</small>
                    <i />
                  </div>
                </div>
              </div>
              <aside className="hero-side">
                <span className="eyebrow">ВАШИ КУРСЫ</span>
                {enrolled.length === 0 ? (
                  <div className="hero-side-empty">
                    <strong>Пока нет курсов</strong>
                    <span>Самое время начать!</span>
                  </div>
                ) : (
                  <>
                    <strong>{enrolled.length}</strong>
                    <span>{courseWord(enrolled.length)} в обучении</span>
                    <div className="hero-side-rule" />
                    <span>{done.length} завершено</span>
                  </>
                )}
                {enrolled.length === 0 && (
                  <span className="hero-empty-zero" aria-hidden="true">
                    0
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setTab(enrolled.length === 0 ? "Каталог курсов" : "Моё обучение");
                    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  {enrolled.length === 0 ? "Выбрать курс" : "Открыть обучение"} <ArrowRight size={14} />
                </button>
              </aside>
            </div>
            <div className="welcome-row">
              <div>
                <div className="eyebrow">
                  {tab === "Моё обучение" ? "МОЁ ОБУЧЕНИЕ" : "ОБУЧЕНИЕ"}
                </div>
                <h2>
                  {tab === "Моё обучение"
                    ? "Моё обучение"
                    : "Ваше обучение"}{" "}
                </h2>
                <p>
                  {tab === "Моё обучение"
                    ? `Завершено курсов: ${done.length}.`
                    : "Ваши курсы и прогресс собраны здесь."}
                </p>
              </div>
            </div>
            {tab === "Обзор" &&
              featuredCourse &&
              enrolled.includes(featuredCourse.id) && (
                <div className="continue-card">
                  <div className="continue-art">
                    <img src="/images/study-desk.png" alt="" />
                    <span>{featuredCourse.category.toUpperCase()}</span>
                  </div>
                  <div className="continue-info">
                    <div className="eyebrow">ПРОДОЛЖИТЬ ОБУЧЕНИЕ</div>
                    <h3>{featuredCourse.title}</h3>
                    <div className="progress-meta">
                      <span>
                        {done.includes(featuredCourse.id)
                          ? "Курс завершён"
                          : `${Math.ceil(((featuredCourse.progress || 0) / 100) * featuredCourse.lessons)} из ${featuredCourse.lessons} уроков завершено`}
                      </span>
                      <b>{featuredCourse.progress || 0}%</b>
                    </div>
                    <div className="progress-track">
                      <span
                        style={{ width: `${featuredCourse.progress || 0}%` }}
                      />
                    </div>
                  </div>
                  <button
                    className="round-play"
                    onClick={() => openCourse(featuredCourse)}
                  >
                    <Play size={18} fill="currentColor" />
                  </button>
                </div>
              )}
            <div id="catalog" className="catalog-head">
              <div>
                <div className="eyebrow">КУРСЫ</div>
                <h2>
                  {tab === "Моё обучение" ? "Ваши курсы" : "Каталог курсов"}
                </h2>
              </div>
              <div className="catalog-tools">
                <label className="search">
                  <Search size={17} />
                  <input
                    placeholder="Найти курс..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <kbd>⌘ K</kbd>
                </label>
                <button
                  className="text-link"
                  onClick={() => setTab("Каталог курсов")}
                >
                  Все курсы <ArrowRight size={15} />
                </button>
              </div>
            </div>
            <AccessCodeFinder onFind={findCourseByCode} />
            <div className="filters">
              {["Все направления", ...categoryOptions].map((c) => (
                <button
                  key={c}
                  className={category === c ? "selected" : ""}
                  onClick={() => setCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="course-grid">
              {filtered.map((c, i) => (
                <article
                  key={c.id}
                  className={`course-card ${i === 0 && c.featured ? "featured" : ""}`}
                >
                  <button
                    className={`course-cover ${c.color}`}
                    onClick={() => openCourse(c)}
                  >
                    <span className="cover-index" aria-hidden="true">
                      {String(c.id).padStart(2, "0")}
                    </span>
                    <span className="cover-title">{c.title}</span>
                    <span className="cover-category">{c.category}</span>
                    <span className="cover-lessons">
                      <BookOpen size={13} />
                      {c.lessons} уроков
                    </span>
                  </button>
                  <div className="course-body">
                    <div className="course-author">
                      <div className="author-pic">
                        {c.author
                          .split(" ")
                          .map((x) => x[0])
                          .slice(0, 2)
                          .join("")}
                      </div>
                      <span>{c.author}</span>
                      <span className="course-level">{c.level}</span>
                    </div>
                    <button
                      className="course-title"
                      onClick={() => openCourse(c)}
                    >
                      {c.title}
                    </button>
                    <p>{c.description}</p>
                    {enrolled.includes(c.id) ? (
                      <>
                        <div className="card-progress">
                          <div className="progress-track">
                            <span
                              style={{
                                width: `${done.includes(c.id) ? 100 : c.progress || 0}%`,
                                backgroundColor: ["#e5233d", "#74d5d2", "#e8f044"][(c.id - 1) % 3],
                              }}
                            />
                          </div>
                          <span>
                            {done.includes(c.id)
                              ? "Завершён"
                              : `${c.progress || 0}%`}
                          </span>
                        </div>
                        <button
                          className="card-cta enrolled"
                          onClick={() => openCourse(c)}
                        >
                          {done.includes(c.id)
                            ? "Повторить курс"
                            : "Продолжить"}{" "}
                          <ArrowRight size={15} />
                        </button>
                      </>
                    ) : (
                      <button
                        className="card-cta"
                        onClick={() => openCourse(c)}
                      >
                        Подробнее <ArrowRight size={15} />
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
            {filtered.length === 0 && (
              <div className="empty-filter">
                Курсы не найдены. Измените запрос или категорию.
              </div>
            )}
            <footer>
              <span>© 2026 Official Vatrushka</span>
              <span>
                Курсы, обучение и сертификаты{" "}
                <span className="footer-star">✳</span>
              </span>
              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                Наверх ↑
              </a>
            </footer>
          </section>
        )}
      </main>
      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <section
            className="course-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button className="modal-close" onClick={() => setSelected(null)}>
              <X size={19} />
            </button>
            <div className={`modal-cover ${selected.color}`}>
              <span>{selected.category}</span>
              <b>{selected.art}</b>
            </div>
            <div className="modal-content">
              <div className="eyebrow">
                КУРС · {selected.level.toUpperCase()}
              </div>
              <h2>{selected.title}</h2>
              <p>{selected.description}</p>
              <div className="modal-meta">
                <span>
                  <BookOpen size={16} />
                  {selected.lessons} уроков
                </span>
                <span>
                  <Clock3 size={16} />
                  {selected.hours}
                </span>
              </div>
              <CourseCurriculum
                detail={courseDetail}
                loading={courseDetailLoading}
                onComplete={completeLesson}
                onStartTest={startTest}
              />
              {enrolled.includes(selected.id) ? (
                <>
                  <div className="enrollment-status">
                    <CircleCheck size={16} />
                    Вы записаны · прогресс{" "}
                    {courseDetail && enrolled.includes(selected.id)
                      ? courseDetail.sections.reduce(
                          (n, s) =>
                            n + s.lessons.filter((l) => l.completed).length,
                          0,
                        )
                      : 0}{" "}
                    из {selected.lessons} уроков
                  </div>
                  <button
                    className="primary full"
                    disabled={courseDetailLoading || !courseDetail}
                    onClick={() => {
                      setLearningCourse(selected);
                      setSelected(null);
                    }}
                  >
                    <Play size={16} fill="currentColor" />
                    Открыть обучение
                  </button>
                </>
              ) : (
                <button
                  className="primary full"
                  onClick={() => enroll(selected)}
                >
                  Записаться на курс <ArrowRight size={16} />
                </button>
              )}
              <div className="free-note">
                <Check size={14} /> Бесплатный курс, без ограничений по времени
              </div>
            </div>
          </section>
        </div>
      )}
      {learningCourse && (
        <CourseLearningView
          key={learningCourse.id}
          course={learningCourse}
          detail={courseDetail?.id === learningCourse.id ? courseDetail : null}
          loading={
            courseDetailLoading || courseDetail?.id !== learningCourse.id
          }
          onClose={() => setLearningCourse(null)}
          onComplete={completeLesson}
          onStartTest={startTest}
        />
      )}
      {quizSession && (
        <QuizModal
          session={quizSession}
          answers={quizAnswers}
          result={quizResult}
          busy={quizBusy}
          onAnswer={(id, answer) =>
            setQuizAnswers((current) => ({ ...current, [id]: answer }))
          }
          onSubmit={submitTest}
          onClose={() => {
            setQuizSession(null);
            setQuizResult(null);
            setQuizAnswers({});
          }}
        />
      )}
      {courseFormOpen && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setCourseFormOpen(false);
            setEditingCourse(null);
          }}
        >
          <section
            className="course-builder-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => {
                setCourseFormOpen(false);
                setEditingCourse(null);
              }}
            >
              <X size={19} />
            </button>
            <div className="eyebrow">АВТОРСКАЯ СТУДИЯ</div>
            <h2>{editingCourse ? "Редактировать курс" : "Новый курс"}</h2>
            <p className="builder-intro">
              Создайте карточку, затем соберите программу из разделов и уроков.
            </p>
            <form onSubmit={saveCourse}>
              <label>
                Название
                <input
                  name="title"
                  required
                  minLength={3}
                  maxLength={255}
                  defaultValue={editingCourse?.title || ""}
                  placeholder="Например, Введение в аналитику"
                />
              </label>
              <div className="builder-row">
                <label>
                  Направление
                  <select
                    name="category"
                    defaultValue={editingCourse?.category || "Продукт"}
                  >
                    {categoryOptions.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Уровень
                  <select
                    name="level"
                    defaultValue={editingCourse?.level || "Для начинающих"}
                  >
                    <option>Для начинающих</option>
                    <option>Базовый</option>
                    <option>Средний</option>
                    <option>Продвинутый</option>
                    <option>Любой уровень</option>
                  </select>
                </label>
              </div>
              <label>
                Описание
                <textarea
                  name="description"
                  required
                  minLength={10}
                  maxLength={10000}
                  rows={3}
                  defaultValue={editingCourse?.description || ""}
                  placeholder="Чему научится участник?"
                />
              </label>
              <div className="builder-row">
                <label>
                  Продолжительность
                  <input
                    name="hours"
                    required
                    minLength={2}
                    maxLength={40}
                    defaultValue={editingCourse?.hours || "3 ч"}
                  />
                </label>
                <label>
                  Уроков в программе
                  <input
                    readOnly
                    value={curriculumSections.reduce(
                      (n, s) => n + s.lessons.length,
                      0,
                    )}
                  />
                </label>
              </div>
              <div className="builder-row">
                <label>
                  Цвет обложки
                  <select
                    name="color"
                    defaultValue={editingCourse?.color || "mint"}
                  >
                    <option value="mint">Мятный</option>
                    <option value="lavender">Лавандовый</option>
                    <option value="peach">Персиковый</option>
                    <option value="blue">Голубой</option>
                    <option value="yellow">Жёлтый</option>
                    <option value="pink">Розовый</option>
                  </select>
                </label>
                <label>
                  Знак обложки
                  <input
                    name="art"
                    required
                    maxLength={40}
                    defaultValue={editingCourse?.art || "✦"}
                  />
                </label>
              </div>
              <label>
                Доступ к курсу
                <select
                  name="visibility"
                  defaultValue={editingCourse?.visibility || "public"}
                >
                  <option value="public">
                    Открытый — виден в общем каталоге
                  </option>
                  <option value="link">
                    По пригласительному коду или ссылке
                  </option>
                </select>
                <small>
                  Закрытый курс не показывается в каталоге. Поделитесь ссылкой с
                  сотрудниками.
                </small>
              </label>
              <CurriculumEditor
                sections={curriculumSections}
                setSections={setCurriculumSections}
              />
              {editingCourse && (
                <CourseReviewerManager courseId={editingCourse.id} />
              )}
              {courseFormError && (
                <div className="form-error">{courseFormError}</div>
              )}
              <button
                className="primary full"
                disabled={
                  courseFormBusy ||
                  curriculumSections.length === 0 ||
                  curriculumSections.some((s) => s.lessons.length === 0)
                }
              >
                {courseFormBusy ? "Сохраняем…" : "Сохранить курс и программу"}
              </button>
            </form>
          </section>
        </div>
      )}
      {accountOpen && (
        <div className="modal-backdrop" onClick={() => setAccountOpen(false)}>
          <section
            className="account-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setAccountOpen(false)}
            >
              <X size={19} />
            </button>
            <div className="account-mark">
              <BookOpen size={22} />
            </div>
            <div className="eyebrow">ЛИЧНЫЙ КАБИНЕТ</div>
            <h2>
              {account
                ? `Здравствуйте, ${account.full_name.split(" ")[0]}`
                : accountMode === "login"
                  ? "С возвращением"
                  : "Создайте аккаунт"}
            </h2>
            <p>
              {account
                ? account.email
                : "Прогресс и записи на курсы будут сохранены в аккаунте."}
            </p>
            {account ? (
              <>
                <div className="account-role">
                  Роль в системе{" "}
                  <b>{roleNames[account.role || "user"] || "Участник"}</b>
                </div>
                <button className="primary full" onClick={signOut}>
                  Выйти из аккаунта
                </button>
              </>
            ) : (
              <form onSubmit={submitAccount}>
                {accountMode === "register" && (
                  <label>
                    Имя и фамилия
                    <input
                      name="name"
                      autoComplete="name"
                      minLength={2}
                      maxLength={160}
                      required
                      placeholder="Например, Анна Иванова"
                    />
                  </label>
                )}
                <label>
                  Электронная почта
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="Ваша почта"
                  />
                </label>
                <label>
                  Пароль
                  <input
                    name="password"
                    type="password"
                    autoComplete={
                      accountMode === "register"
                        ? "new-password"
                        : "current-password"
                    }
                    minLength={accountMode === "register" ? 10 : 1}
                    maxLength={128}
                    required
                    placeholder={
                      accountMode === "register"
                        ? "Не менее 10 символов"
                        : "Ваш пароль"
                    }
                  />
                </label>
                {accountError && (
                  <div className="form-error">{accountError}</div>
                )}
                <button className="primary full" disabled={accountBusy}>
                  {accountBusy
                    ? "Подождите…"
                    : accountMode === "register"
                      ? "Создать аккаунт"
                      : "Войти"}
                </button>
                <button
                  type="button"
                  className="mode-switch"
                  onClick={() => {
                    setAccountError("");
                    setAccountMode(
                      accountMode === "login" ? "register" : "login",
                    );
                  }}
                >
                  {accountMode === "login"
                    ? "Нет аккаунта? Зарегистрироваться"
                    : "Уже есть аккаунт? Войти"}
                </button>
              </form>
            )}
          </section>
        </div>
      )}
      {toast && (
        <div className="toast">
          <Check size={16} />
          {toast}
        </div>
      )}
    </div>
  );
}
export default App;
