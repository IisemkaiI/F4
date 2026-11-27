"""Keep searchable execution and failure records for background tasks."""
from alembic import op
import sqlalchemy as sa

revision = "0015_task_logs"
down_revision = "0014_dept_autograde"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "background_task_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("task_id", sa.String(length=80), nullable=True),
        sa.Column("task_name", sa.String(length=160), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("message", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_background_task_logs_task_id", "background_task_logs", ["task_id"])
    op.create_index("ix_background_task_logs_task_name", "background_task_logs", ["task_name"])
    op.create_index("ix_background_task_logs_status", "background_task_logs", ["status"])
    op.create_index("ix_background_task_logs_created_at", "background_task_logs", ["created_at"])


def downgrade():
    op.drop_index("ix_background_task_logs_created_at", table_name="background_task_logs")
    op.drop_index("ix_background_task_logs_status", table_name="background_task_logs")
    op.drop_index("ix_background_task_logs_task_name", table_name="background_task_logs")
    op.drop_index("ix_background_task_logs_task_id", table_name="background_task_logs")
    op.drop_table("background_task_logs")
