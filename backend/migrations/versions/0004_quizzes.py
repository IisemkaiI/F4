"""Add quizzes, questions, answer options, and attempt history."""
from alembic import op
import sqlalchemy as sa

revision = "0004_quizzes"
down_revision = "0003_course_curriculum"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    if "tests" not in tables:
        op.create_table(
            "tests",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("lesson_id", sa.Integer(), sa.ForeignKey("lessons.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("pass_score", sa.Integer(), nullable=False, server_default="70"),
            sa.Column("max_attempts", sa.Integer(), nullable=False, server_default="3"),
            sa.Column("time_limit_minutes", sa.Integer(), nullable=True),
        )
        op.create_index("ix_tests_lesson_id", "tests", ["lesson_id"], unique=True)
    if "questions" not in tables:
        op.create_table(
            "questions",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("test_id", sa.Integer(), sa.ForeignKey("tests.id", ondelete="CASCADE"), nullable=False),
            sa.Column("prompt", sa.Text(), nullable=False),
            sa.Column("question_type", sa.String(20), nullable=False),
            sa.Column("points", sa.Float(), nullable=False, server_default="1"),
            sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        )
        op.create_index("ix_questions_test_id", "questions", ["test_id"])
    if "answer_options" not in tables:
        op.create_table(
            "answer_options",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("question_id", sa.Integer(), sa.ForeignKey("questions.id", ondelete="CASCADE"), nullable=False),
            sa.Column("text", sa.Text(), nullable=False),
            sa.Column("is_correct", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        )
        op.create_index("ix_answer_options_question_id", "answer_options", ["question_id"])
    if "test_attempts" not in tables:
        op.create_table(
            "test_attempts",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("test_id", sa.Integer(), sa.ForeignKey("tests.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("score", sa.Float(), nullable=True),
            sa.Column("passed", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
        op.create_index("ix_test_attempts_test_id", "test_attempts", ["test_id"])
        op.create_index("ix_test_attempts_user_id", "test_attempts", ["user_id"])
    if "attempt_answers" not in tables:
        op.create_table(
            "attempt_answers",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("attempt_id", sa.Integer(), sa.ForeignKey("test_attempts.id", ondelete="CASCADE"), nullable=False),
            sa.Column("question_id", sa.Integer(), sa.ForeignKey("questions.id", ondelete="CASCADE"), nullable=False),
            sa.Column("selected_options", sa.JSON(), nullable=False),
            sa.Column("text_answer", sa.Text(), nullable=True),
            sa.Column("points_awarded", sa.Float(), nullable=False, server_default="0"),
            sa.UniqueConstraint("attempt_id", "question_id", name="uq_attempt_question"),
        )
        op.create_index("ix_attempt_answers_attempt_id", "attempt_answers", ["attempt_id"])


def downgrade():
    for table in ("attempt_answers", "test_attempts", "answer_options", "questions", "tests"):
        op.drop_table(table)
