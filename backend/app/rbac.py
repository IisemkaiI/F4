from sqlalchemy import select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from .models import Permission, Role, User

DEFAULT_ROLES = [
    ("learner", "Участник", "Проходит обучение и отслеживает прогресс"),
    ("author", "Автор", "Создаёт и редактирует собственные курсы"),
    ("instructor", "Преподаватель", "Проверяет практические задания"),
    ("organization_manager", "Руководитель организации", "Управляет корпоративным обучением"),
    ("admin", "Администратор", "Управляет платформой и правами доступа"),
]
DEFAULT_PERMISSIONS = [
    ("course:enroll", "Запись на опубликованные курсы"),
    ("course:create", "Создание и изменение собственных курсов"),
    ("course:publish", "Публикация курсов"),
    ("submission:review", "Проверка практических заданий"),
    ("organization:manage", "Управление организацией и назначениями"),
    ("admin:users", "Управление аккаунтами пользователей"),
    ("admin:roles", "Управление системными ролями"),
    ("course:moderate", "Модерация и публикация курсов"),
    ("admin:certificates", "Выпуск и аннулирование сертификатов"),
]
ROLE_PERMISSIONS = {
    "learner": {"course:enroll"},
    "author": {"course:enroll", "course:create"},
    "instructor": {"course:enroll", "submission:review"},
    "organization_manager": {"course:enroll", "organization:manage"},
    "admin": {key for key, _ in DEFAULT_PERMISSIONS},
}


async def seed_rbac(session: AsyncSession, admin_email: str = "") -> None:
    roles = {item.key: item for item in (await session.scalars(select(Role).options(selectinload(Role.permissions)))).all()}
    for key, name, description in DEFAULT_ROLES:
        if key not in roles:
            role = Role(key=key, name=name, description=description, permissions=[])
            session.add(role)
            roles[key] = role
    permissions = {item.key: item for item in (await session.scalars(select(Permission))).all()}
    for key, description in DEFAULT_PERMISSIONS:
        if key not in permissions:
            permission = Permission(key=key, description=description)
            session.add(permission)
            permissions[key] = permission
    await session.flush()
    for role_key, permission_keys in ROLE_PERMISSIONS.items():
        role = roles[role_key]
        existing_permissions = {permission.key: permission for permission in role.permissions}
        role.permissions = list({**existing_permissions, **{key: permissions[key] for key in permission_keys}}.values())
    users = (await session.scalars(select(User).options(selectinload(User.roles)))).all()
    for user in users:
        if user.role != "admin":
            user.role = "author"
        if not any(role.key == "learner" for role in user.roles):
            user.roles.append(roles["learner"])
        if not any(role.key == "author" for role in user.roles):
            user.roles.append(roles["author"])
    if admin_email:
        user = await session.scalar(select(User).where(User.email == admin_email.strip().lower()))
        if user and roles["admin"] not in user.roles:
            user.roles.append(roles["admin"])
            user.role = "admin"
    await session.commit()
