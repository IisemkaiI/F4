"""Add managed departments and exact text practice grading."""
from alembic import op
import sqlalchemy as sa

revision = "0014_dept_autograde"
down_revision = "0013_course_visibility"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "organization_departments",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("organization_id", sa.Integer(), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("organization_id", "name", name="uq_org_department_name"),
    )
    op.create_index("ix_organization_departments_organization_id", "organization_departments", ["organization_id"])
    op.add_column("organization_members", sa.Column("department_id", sa.Integer(), nullable=True))
    op.create_foreign_key("fk_organization_members_department_id", "organization_members", "organization_departments", ["department_id"], ["id"], ondelete="SET NULL")
    op.create_index("ix_organization_members_department_id", "organization_members", ["department_id"])
    connection = op.get_bind()
    rows = connection.execute(sa.text("SELECT DISTINCT organization_id, department FROM organization_members WHERE TRIM(department) <> ''")).all()
    for organization_id, name in rows:
        department_id = connection.execute(
            sa.text("INSERT INTO organization_departments (organization_id, name, created_at) VALUES (:org, :name, CURRENT_TIMESTAMP) RETURNING id"),
            {"org": organization_id, "name": name},
        ).scalar_one()
        connection.execute(sa.text("UPDATE organization_members SET department_id = :department_id WHERE organization_id = :org AND department = :name"), {"department_id": department_id, "org": organization_id, "name": name})
    op.add_column("practice_assignments", sa.Column("grading_mode", sa.String(length=20), nullable=False, server_default="manual"))
    op.add_column("practice_assignments", sa.Column("accepted_answers", sa.JSON(), nullable=False, server_default="[]"))


def downgrade():
    op.drop_column("practice_assignments", "accepted_answers")
    op.drop_column("practice_assignments", "grading_mode")
    op.drop_index("ix_organization_members_department_id", table_name="organization_members")
    op.drop_constraint("fk_organization_members_department_id", "organization_members", type_="foreignkey")
    op.drop_column("organization_members", "department_id")
    op.drop_index("ix_organization_departments_organization_id", table_name="organization_departments")
    op.drop_table("organization_departments")
