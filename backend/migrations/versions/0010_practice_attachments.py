"""Persist safe attachment metadata on practical submissions."""
from alembic import op
import sqlalchemy as sa


revision = "0010_practice_attachments"
down_revision = "0009_practice_submissions"
branch_labels = None
depends_on = None


def upgrade():
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("practice_submissions")}
    if "attachments" not in columns:
        op.add_column("practice_submissions", sa.Column("attachments", sa.JSON(), nullable=False, server_default="[]"))


def downgrade():
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("practice_submissions")}
    if "attachments" in columns:
        op.drop_column("practice_submissions", "attachments")
