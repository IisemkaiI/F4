"""Add practical assignments and learner submissions."""
from alembic import op
import sqlalchemy as sa


revision = "0009_practice_submissions"
down_revision = "0008_notifications"
branch_labels = None
depends_on = None


def upgrade():
    tables = set(sa.inspect(op.get_bind()).get_table_names())
    if "practice_assignments" not in tables:
        op.create_table(
            "practice_assignments",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("lesson_id", sa.Integer(), sa.ForeignKey("lessons.id", ondelete="CASCADE"), nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("instructions", sa.Text(), nullable=False),
            sa.Column("max_score", sa.Float(), nullable=False, server_default="100"),
            sa.UniqueConstraint("lesson_id", name="uq_practice_assignment_lesson"),
        )
        op.create_index("ix_practice_assignments_lesson_id", "practice_assignments", ["lesson_id"])
    if "practice_submissions" not in tables:
        op.create_table(
            "practice_submissions",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("assignment_id", sa.Integer(), sa.ForeignKey("practice_assignments.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("answer_text", sa.Text(), nullable=False),
            sa.Column("status", sa.String(30), nullable=False, server_default="submitted"),
            sa.Column("score", sa.Float(), nullable=True),
            sa.Column("feedback", sa.Text(), nullable=True),
            sa.Column("reviewer_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_practice_submissions_assignment_id", "practice_submissions", ["assignment_id"])
        op.create_index("ix_practice_submissions_user_id", "practice_submissions", ["user_id"])
        op.create_index("ix_practice_submissions_status", "practice_submissions", ["status"])


def downgrade():
    op.drop_table("practice_submissions")
    op.drop_table("practice_assignments")
