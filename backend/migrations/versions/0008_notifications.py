"""Add in-app notifications for assignment deadline jobs."""
from alembic import op
import sqlalchemy as sa


revision = "0008_notifications"
down_revision = "0007_organization_invitations"
branch_labels = None
depends_on = None


def upgrade():
    if "notifications" not in set(sa.inspect(op.get_bind()).get_table_names()):
        op.create_table(
            "notifications",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("assignment_id", sa.Integer(), sa.ForeignKey("course_assignments.id", ondelete="CASCADE"), nullable=True),
            sa.Column("kind", sa.String(40), nullable=False),
            sa.Column("title", sa.String(200), nullable=False),
            sa.Column("message", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
            sa.UniqueConstraint("assignment_id", "kind", name="uq_notification_assignment_kind"),
        )
        op.create_index("ix_notifications_user_id", "notifications", ["user_id"])


def downgrade():
    op.drop_table("notifications")
