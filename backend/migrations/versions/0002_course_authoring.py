"""Add author ownership and moderation workflow for courses."""
from alembic import op
import sqlalchemy as sa

revision = "0002_course_authoring"
down_revision = "0001_platform_core"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("courses")}
    if "status" not in columns:
        op.add_column("courses", sa.Column("status", sa.String(length=30), nullable=False, server_default="published"))
        op.create_index("ix_courses_status", "courses", ["status"])
    if "created_by" not in columns:
        op.add_column("courses", sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True))
        op.create_index("ix_courses_created_by", "courses", ["created_by"])
    op.execute(sa.text("UPDATE courses SET status = CASE WHEN published THEN 'published' ELSE 'draft' END"))


def downgrade():
    op.drop_index("ix_courses_created_by", table_name="courses")
    op.drop_column("courses", "created_by")
    op.drop_index("ix_courses_status", table_name="courses")
    op.drop_column("courses", "status")
