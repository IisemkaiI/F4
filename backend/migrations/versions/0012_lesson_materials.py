"""Add downloadable files to lessons."""
from alembic import op
import sqlalchemy as sa

revision = "0012_lesson_materials"
down_revision = "0011_user_token_version"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "lesson_materials",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("lesson_id", sa.Integer(), sa.ForeignKey("lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("filename", sa.String(length=180), nullable=False),
        sa.Column("storage_key", sa.String(length=80), nullable=False, unique=True),
        sa.Column("content_type", sa.String(length=100), nullable=False),
        sa.Column("size", sa.Integer(), nullable=False),
        sa.Column("uploaded_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_lesson_materials_lesson_id", "lesson_materials", ["lesson_id"])


def downgrade():
    op.drop_index("ix_lesson_materials_lesson_id", table_name="lesson_materials")
    op.drop_table("lesson_materials")
