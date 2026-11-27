"""Create platform core and role-based access control."""
from alembic import op
import sqlalchemy as sa

revision = "0001_platform_core"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "users" not in tables:
        op.create_table(
            "users",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("email", sa.String(length=320), nullable=False),
            sa.Column("full_name", sa.String(length=160), nullable=False),
            sa.Column("password_hash", sa.String(length=255), nullable=False),
            sa.Column("role", sa.String(length=30), nullable=False, server_default="learner"),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_users_email", "users", ["email"], unique=True)

    if "roles" not in tables:
        op.create_table("roles", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("key", sa.String(60), nullable=False, unique=True), sa.Column("name", sa.String(100), nullable=False), sa.Column("description", sa.String(255), nullable=False, server_default=""))
    if "permissions" not in tables:
        op.create_table("permissions", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("key", sa.String(100), nullable=False, unique=True), sa.Column("description", sa.String(255), nullable=False, server_default=""))
    if "user_roles" not in tables:
        op.create_table("user_roles", sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True), sa.Column("role_id", sa.Integer(), sa.ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True))
    if "role_permissions" not in tables:
        op.create_table("role_permissions", sa.Column("role_id", sa.Integer(), sa.ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True), sa.Column("permission_id", sa.Integer(), sa.ForeignKey("permissions.id", ondelete="CASCADE"), primary_key=True))

    if "courses" not in tables:
        op.create_table(
            "courses",
            sa.Column("id", sa.Integer(), primary_key=True), sa.Column("title", sa.String(255), nullable=False),
            sa.Column("category", sa.String(80), nullable=False), sa.Column("author", sa.String(160), nullable=False),
            sa.Column("lessons", sa.Integer(), nullable=False, server_default="1"), sa.Column("hours", sa.String(40), nullable=False),
            sa.Column("level", sa.String(80), nullable=False), sa.Column("color", sa.String(40), nullable=False),
            sa.Column("art", sa.String(40), nullable=False), sa.Column("description", sa.Text(), nullable=False),
            sa.Column("published", sa.Boolean(), nullable=False, server_default=sa.true()),
        )
        op.create_index("ix_courses_category", "courses", ["category"])
        op.create_index("ix_courses_published", "courses", ["published"])

    if "enrollments" not in tables:
        op.create_table(
            "enrollments",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
            sa.Column("course_id", sa.Integer(), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
            sa.Column("progress", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("completed", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.UniqueConstraint("user_id", "course_id", name="uq_enrollment_user_course"),
        )
    else:
        enrollment_columns = {column["name"] for column in sa.inspect(bind).get_columns("enrollments")}
        constraints = {item.get("name") for item in sa.inspect(bind).get_unique_constraints("enrollments")}
        if bind.dialect.name == "sqlite":
            with op.batch_alter_table("enrollments", recreate="always") as batch:
                if "user_id" not in enrollment_columns:
                    batch.add_column(sa.Column("user_id", sa.Integer(), nullable=True))
                    batch.create_foreign_key("fk_enrollments_user_id_users", "users", ["user_id"], ["id"], ondelete="CASCADE")
                if "learner_key" in enrollment_columns:
                    batch.alter_column("learner_key", existing_type=sa.String(length=36), existing_nullable=False, server_default="")
                if "uq_enrollment_user_course" not in constraints:
                    batch.create_unique_constraint("uq_enrollment_user_course", ["user_id", "course_id"])
        else:
            if "user_id" not in enrollment_columns:
                op.add_column("enrollments", sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True))
            if "learner_key" in enrollment_columns:
                op.alter_column("enrollments", "learner_key", existing_type=sa.String(length=36), existing_nullable=False, server_default=sa.text("''"))
            if "uq_enrollment_user_course" not in constraints:
                op.create_unique_constraint("uq_enrollment_user_course", "enrollments", ["user_id", "course_id"])
    op.create_index("ix_enrollments_user_id", "enrollments", ["user_id"], if_not_exists=True)


def downgrade():
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    for table in ("enrollments", "courses", "role_permissions", "user_roles", "permissions", "roles", "users"):
        if table in tables:
            op.drop_table(table)
