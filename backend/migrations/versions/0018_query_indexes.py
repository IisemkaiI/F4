"""Add composite indexes for tenant reports, catalogs, and review queues."""
from alembic import op

revision = "0018_query_indexes"
down_revision = "0017_course_reviewers"
branch_labels = None
depends_on = None


def upgrade():
    op.create_index("ix_course_assignments_org_assigned", "course_assignments", ["organization_id", "assigned_at"])
    op.create_index("ix_course_assignments_org_course", "course_assignments", ["organization_id", "course_id", "user_id"])
    op.create_index("ix_notifications_user_created", "notifications", ["user_id", "created_at"])
    op.create_index("ix_courses_catalog_filter", "courses", ["visibility", "published", "status", "id"])
    op.create_index("ix_practice_submissions_status_time", "practice_submissions", ["status", "submitted_at", "id"])
    op.create_index("ix_practice_submissions_assignment_user_time", "practice_submissions", ["assignment_id", "user_id", "submitted_at", "id"])


def downgrade():
    op.drop_index("ix_practice_submissions_assignment_user_time", table_name="practice_submissions")
    op.drop_index("ix_practice_submissions_status_time", table_name="practice_submissions")
    op.drop_index("ix_courses_catalog_filter", table_name="courses")
    op.drop_index("ix_notifications_user_created", table_name="notifications")
    op.drop_index("ix_course_assignments_org_course", table_name="course_assignments")
    op.drop_index("ix_course_assignments_org_assigned", table_name="course_assignments")
