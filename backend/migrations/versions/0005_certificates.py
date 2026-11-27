"""Add completion certificates and public verification identifiers."""
from alembic import op
import sqlalchemy as sa

revision = "0005_certificates"
down_revision = "0004_quizzes"
branch_labels = None
depends_on = None


def upgrade():
    if "certificates" not in sa.inspect(op.get_bind()).get_table_names():
        op.create_table(
            "certificates",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("course_id", sa.Integer(), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
            sa.Column("enrollment_id", sa.Integer(), sa.ForeignKey("enrollments.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("certificate_number", sa.String(100), nullable=False, unique=True),
            sa.Column("verification_code", sa.String(36), nullable=False, unique=True),
            sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_certificates_user_id", "certificates", ["user_id"])
        op.create_index("ix_certificates_course_id", "certificates", ["course_id"])
        op.create_index("ix_certificates_verification_code", "certificates", ["verification_code"], unique=True)


def downgrade():
    op.drop_table("certificates")
