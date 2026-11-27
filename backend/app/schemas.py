from datetime import datetime
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator
from typing import Literal


class RegisterIn(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=160)
    password: str = Field(min_length=10, max_length=128)
    invitation_token: str | None = Field(default=None, min_length=20, max_length=200)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ProfileUpdateIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)


class PasswordChangeIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: str
    roles: list[str] = Field(default_factory=list)
    is_active: bool = True


class UserStatusIn(BaseModel):
    is_active: bool


class OrganizationRenameIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)


class CourseCategoryIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)


class CourseReviewersUpdate(BaseModel):
    user_ids: list[int] = Field(default_factory=list, max_length=1000)


class CourseReviewerUserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str


class RoleOut(BaseModel):
    id: int
    key: str
    name: str
    description: str


class RoleAssignmentIn(BaseModel):
    role_keys: list[str] = Field(min_length=1)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class CourseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    category: str
    author: str
    lessons: int
    hours: str
    level: str
    color: str
    art: str
    description: str
    visibility: str = "public"
    share_code: str | None = None
    status: str = "published"
    created_by: int | None = None


class CourseCreate(BaseModel):
    title: str = Field(min_length=3, max_length=255)
    category: str = Field(min_length=2, max_length=80)
    description: str = Field(min_length=10, max_length=10000)
    lessons: int = Field(default=1, ge=1, le=500)
    hours: str = Field(default="1 ч", min_length=2, max_length=40)
    level: str = Field(default="Для начинающих", min_length=2, max_length=80)
    color: str = Field(default="mint", pattern="^(lavender|peach|mint|blue|yellow|pink)$")
    art: str = Field(default="✦", min_length=1, max_length=40)
    visibility: str = Field(default="public", pattern="^(public|link)$")


class CourseUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=255)
    category: str | None = Field(default=None, min_length=2, max_length=80)
    description: str | None = Field(default=None, min_length=10, max_length=10000)
    lessons: int | None = Field(default=None, ge=1, le=500)
    hours: str | None = Field(default=None, min_length=2, max_length=40)
    level: str | None = Field(default=None, min_length=2, max_length=80)
    color: str | None = Field(default=None, pattern="^(lavender|peach|mint|blue|yellow|pink)$")
    art: str | None = Field(default=None, min_length=1, max_length=40)
    visibility: str | None = Field(default=None, pattern="^(public|link)$")


class LessonDraft(BaseModel):
    id: int | None = None
    title: str = Field(min_length=2, max_length=255)
    content: str = Field(default="", max_length=30000)
    video_url: str | None = Field(default=None, max_length=1000)
    duration_minutes: int = Field(default=10, ge=1, le=1440)
    position: int = Field(ge=0)
    is_preview: bool = False

    @field_validator("video_url")
    @classmethod
    def validate_video_url(cls, value: str | None) -> str | None:
        if value and not value.startswith(("https://", "http://")):
            raise ValueError("Ссылка на видео должна начинаться с http:// или https://")
        return value


class SectionDraft(BaseModel):
    id: int | None = None
    title: str = Field(min_length=2, max_length=255)
    position: int = Field(ge=0)
    lessons: list[LessonDraft] = Field(min_length=1, max_length=100)


class CurriculumUpdate(BaseModel):
    sections: list[SectionDraft] = Field(min_length=1, max_length=100)


class PracticeAssignmentDraft(BaseModel):
    title: str = Field(min_length=3, max_length=255)
    instructions: str = Field(min_length=10, max_length=20000)
    max_score: float = Field(default=100, gt=0, le=1000)
    grading_mode: str = Field(default="manual", pattern="^(manual|exact_text)$")
    accepted_answers: list[str] = Field(default_factory=list, max_length=30)

    @field_validator("accepted_answers")
    @classmethod
    def normalize_accepted_answers(cls, answers: list[str]) -> list[str]:
        cleaned = list(dict.fromkeys(answer.strip() for answer in answers if answer.strip()))
        return cleaned

    @model_validator(mode="after")
    def check_grading_settings(self):
        if self.grading_mode == "exact_text" and not self.accepted_answers:
            raise ValueError("Для автоматической проверки задайте хотя бы один верный ответ")
        if self.grading_mode == "manual":
            self.accepted_answers = []
        return self


class PracticeAssignmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    lesson_id: int
    title: str
    instructions: str
    max_score: float
    grading_mode: str = "manual"
    accepted_answers: list[str] = Field(default_factory=list)


class PracticeAttachmentOut(BaseModel):
    id: str
    filename: str
    size: int
    download_url: str


class PracticeSubmissionOut(BaseModel):
    id: int
    assignment_id: int
    answer_text: str
    attachments: list[PracticeAttachmentOut] = Field(default_factory=list)
    status: str
    score: float | None = None
    feedback: str | None = None
    submitted_at: str
    reviewed_at: str | None = None


class LessonMaterialOut(BaseModel):
    id: int
    lesson_id: int
    filename: str
    size: int
    download_url: str


class LessonOut(BaseModel):
    id: int
    title: str
    content: str | None = None
    video_url: str | None = None
    duration_minutes: int
    position: int
    is_preview: bool
    materials: list[LessonMaterialOut] = Field(default_factory=list)
    completed: bool = False
    test_id: int | None = None
    practice_assignment: PracticeAssignmentOut | None = None
    practice_submission: PracticeSubmissionOut | None = None


class SectionOut(BaseModel):
    id: int
    title: str
    position: int
    lessons: list[LessonOut]


class CourseDetailOut(CourseOut):
    sections: list[SectionOut]
    has_access: bool = False


class AnswerOptionDraft(BaseModel):
    id: int | None = None
    text: str = Field(min_length=1, max_length=1000)
    is_correct: bool = False
    position: int = Field(ge=0)


class QuestionDraft(BaseModel):
    id: int | None = None
    prompt: str = Field(min_length=3, max_length=5000)
    question_type: Literal["single", "multiple", "boolean", "text"]
    points: float = Field(default=1, gt=0, le=100)
    position: int = Field(ge=0)
    options: list[AnswerOptionDraft] = Field(min_length=1, max_length=30)

    @model_validator(mode="after")
    def validate_options(self):
        correct = sum(option.is_correct for option in self.options)
        if self.question_type != "text" and len(self.options) < 2:
            raise ValueError("Добавьте не менее двух вариантов ответа")
        option_positions = [option.position for option in self.options]
        if len(option_positions) != len(set(option_positions)):
            raise ValueError("Позиции вариантов ответа должны быть уникальными")
        if correct < 1:
            raise ValueError("Укажите правильный ответ")
        if self.question_type in ("single", "boolean") and correct != 1:
            raise ValueError("Для этого типа вопроса нужен один правильный ответ")
        if self.question_type == "boolean" and (len(self.options) != 2 or {o.text.strip().casefold() for o in self.options} != {"верно", "неверно"}):
            raise ValueError("Для вопроса «Верно/неверно» добавьте варианты «Верно» и «Неверно»")
        return self


class TestDraft(BaseModel):
    title: str = Field(min_length=3, max_length=255)
    pass_score: int = Field(default=70, ge=1, le=100)
    max_attempts: int = Field(default=3, ge=1, le=20)
    time_limit_minutes: int | None = Field(default=None, ge=1, le=300)
    questions: list[QuestionDraft] = Field(min_length=1, max_length=100)


class AnswerOptionOut(BaseModel):
    id: int
    text: str
    position: int
    is_correct: bool | None = None


class QuestionOut(BaseModel):
    id: int
    prompt: str
    question_type: str
    points: float
    position: int
    options: list[AnswerOptionOut]


class TestOut(BaseModel):
    id: int
    lesson_id: int
    title: str
    pass_score: int
    max_attempts: int
    time_limit_minutes: int | None
    questions: list[QuestionOut]


class TestStartOut(BaseModel):
    attempt_id: int
    attempt_number: int
    attempts_remaining: int
    test: TestOut


class SubmittedAnswer(BaseModel):
    question_id: int
    selected_option_ids: list[int] = Field(default_factory=list, max_length=30)
    text_answer: str | None = Field(default=None, max_length=5000)


class AttemptSubmitIn(BaseModel):
    answers: list[SubmittedAnswer] = Field(max_length=100)


class QuestionResultOut(BaseModel):
    question_id: int
    points_awarded: float
    is_correct: bool
    correct_option_ids: list[int]


class AttemptResultOut(BaseModel):
    attempt_id: int
    score: float
    passed: bool
    pass_score: int
    completed_at: str
    results: list[QuestionResultOut]


class PracticeSubmissionCreate(BaseModel):
    answer_text: str = Field(min_length=1, max_length=30000)


class PracticeReviewSubmissionOut(PracticeSubmissionOut):
    assignment_title: str
    max_score: float
    lesson_id: int
    lesson_title: str
    course_id: int
    course_title: str
    user_id: int
    full_name: str
    email: str


class PracticeReviewIn(BaseModel):
    status: Literal["accepted", "needs_revision"]
    score: float | None = Field(default=None, ge=0, le=1000)
    feedback: str = Field(default="", max_length=10000)


class EnrollmentOut(BaseModel):
    course_id: int
    progress: int
    completed: bool


class CertificateOut(BaseModel):
    id: int
    course_id: int
    course_title: str
    certificate_number: str
    verification_code: str
    issued_at: str
    revoked: bool


class CertificateVerificationOut(BaseModel):
    valid: bool
    revoked: bool
    certificate_number: str
    verification_code: str
    recipient_name: str
    course_title: str
    issued_at: str


class CertificateIssueIn(BaseModel):
    user_id: int = Field(gt=0)
    course_id: int = Field(gt=0)


class OrganizationCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)


class OrganizationOut(BaseModel):
    id: int
    name: str
    member_count: int


class OrganizationMemberIn(BaseModel):
    email: EmailStr
    department: str = Field(default="", max_length=120)
    department_id: int | None = Field(default=None, gt=0)


class OrganizationInviteIn(BaseModel):
    email: EmailStr
    department: str = Field(default="", max_length=120)


class OrganizationInviteOut(BaseModel):
    invited_email: EmailStr
    department: str
    invite_url: str
    expires_at: str


class OrganizationMemberOut(BaseModel):
    user_id: int
    email: EmailStr
    full_name: str
    department: str
    department_id: int | None = None


class OrganizationDepartmentIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)


class OrganizationDepartmentOut(BaseModel):
    id: int
    organization_id: int
    name: str
    member_count: int


class OrganizationDepartmentMoveIn(BaseModel):
    department_id: int | None = Field(default=None, gt=0)


class CourseAssignmentIn(BaseModel):
    course_id: int = Field(gt=0)
    user_ids: list[int] = Field(min_length=1, max_length=1000)
    due_at: datetime | None = None


class OrganizationReportRow(BaseModel):
    assignment_id: int
    user_id: int
    full_name: str
    email: EmailStr
    department: str
    course_id: int
    course_title: str
    progress: int
    completed: bool
    assigned_at: str
    due_at: str | None
    overdue: bool


class OrganizationDepartmentSummary(BaseModel):
    department: str
    employees: int
    assignments: int
    completed: int
    overdue: int
    average_progress: int


class OrganizationReportSummary(BaseModel):
    employees: int
    assignments: int
    completed: int
    in_progress: int
    overdue: int
    completion_rate: int
    departments: list[OrganizationDepartmentSummary]


class NotificationOut(BaseModel):
    id: int
    title: str
    message: str
    created_at: str
    read: bool


