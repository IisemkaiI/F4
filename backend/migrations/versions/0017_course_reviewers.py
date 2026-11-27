"""Scope practice review access to explicitly assigned courses."""
from alembic import op
import sqlalchemy as sa

revision = "0017_course_reviewers"
down_revision = "0016_categories"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "course_reviewers",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("course_id", sa.Integer(), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("assigned_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("course_id", "user_id", name="uq_course_reviewer"),
    )
    op.create_index("ix_course_reviewers_course_id", "course_reviewers", ["course_id"])
    op.create_index("ix_course_reviewers_user_id", "course_reviewers", ["user_id"])


def downgrade():
    op.drop_index("ix_course_reviewers_user_id", table_name="course_reviewers")
    op.drop_index("ix_course_reviewers_course_id", table_name="course_reviewers")
    op.drop_table("course_reviewers")
