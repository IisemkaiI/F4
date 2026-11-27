"""Add public and invite-link course visibility."""
from alembic import op
import sqlalchemy as sa

revision = "0013_course_visibility"
down_revision = "0012_lesson_materials"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("courses", sa.Column("visibility", sa.String(length=20), nullable=False, server_default="public"))
    op.add_column("courses", sa.Column("share_code", sa.String(length=40), nullable=True))
    op.create_index("ix_courses_visibility", "courses", ["visibility"])
    op.create_index("ix_courses_share_code", "courses", ["share_code"], unique=True)


def downgrade():
    op.drop_index("ix_courses_share_code", table_name="courses")
    op.drop_index("ix_courses_visibility", table_name="courses")
    op.drop_column("courses", "share_code")
    op.drop_column("courses", "visibility")
