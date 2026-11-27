"""Add expiring organization invitations."""
from alembic import op
import sqlalchemy as sa


revision = "0007_organization_invitations"
down_revision = "0006_organizations"
branch_labels = None
depends_on = None


def upgrade():
    tables = set(sa.inspect(op.get_bind()).get_table_names())
    if "organization_invitations" not in tables:
        op.create_table(
            "organization_invitations",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("organization_id", sa.Integer(), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
            sa.Column("invited_email", sa.String(320), nullable=False),
            sa.Column("department", sa.String(120), nullable=False, server_default=""),
            sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
            sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_organization_invitations_organization_id", "organization_invitations", ["organization_id"])
        op.create_index("ix_organization_invitations_invited_email", "organization_invitations", ["invited_email"])


def downgrade():
    op.drop_table("organization_invitations")
