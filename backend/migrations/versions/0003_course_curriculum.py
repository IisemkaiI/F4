"""Add course sections, lessons, and learner completion records."""
from alembic import op
import sqlalchemy as sa

revision = "0003_course_curriculum"
down_revision = "0002_course_authoring"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    if "sections" not in tables:
        op.create_table(
            "sections",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("course_id", sa.Integer(), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
            sa.UniqueConstraint("course_id", "position", name="uq_section_course_position"),
        )
        op.create_index("ix_sections_course_id", "sections", ["course_id"])
    if "lessons" not in tables:
        op.create_table(
            "lessons",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("section_id", sa.Integer(), sa.ForeignKey("sections.id", ondelete="CASCADE"), nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("content", sa.Text(), nullable=False, server_default=""),
            sa.Column("video_url", sa.String(1000), nullable=True),
            sa.Column("duration_minutes", sa.Integer(), nullable=False, server_default="10"),
            sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("is_preview", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.UniqueConstraint("section_id", "position", name="uq_lesson_section_position"),
        )
        op.create_index("ix_lessons_section_id", "lessons", ["section_id"])
    if "lesson_completions" not in tables:
        op.create_table(
            "lesson_completions",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("lesson_id", sa.Integer(), sa.ForeignKey("lessons.id", ondelete="CASCADE"), nullable=False),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.UniqueConstraint("user_id", "lesson_id", name="uq_lesson_completion_user_lesson"),
        )
        op.create_index("ix_lesson_completions_user_id", "lesson_completions", ["user_id"])
        op.create_index("ix_lesson_completions_lesson_id", "lesson_completions", ["lesson_id"])


def downgrade():
    op.drop_table("lesson_completions")
    op.drop_table("lessons")
    op.drop_table("sections")
