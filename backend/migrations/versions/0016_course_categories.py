"""Manage the course category list centrally."""
from alembic import op
import sqlalchemy as sa

revision = "0016_categories"
down_revision = "0015_task_logs"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "course_categories",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=80), nullable=False, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    connection = op.get_bind()
    categories = connection.execute(sa.text("SELECT DISTINCT category FROM courses WHERE TRIM(category) <> ''")).scalars().all()
    for name in categories:
        connection.execute(sa.text("INSERT INTO course_categories (name, created_at) VALUES (:name, CURRENT_TIMESTAMP)"), {"name": name})


def downgrade():
    op.drop_table("course_categories")
