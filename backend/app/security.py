from datetime import datetime, timedelta, timezone
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy import select
from .config import settings
from .database import SessionLocal
from .models import Permission, Role, User, role_permissions, user_roles

password_hash = PasswordHash.recommended()
bearer = HTTPBearer(auto_error=False)
ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return password_hash.verify(password, hashed)


def create_access_token(user_id: int, token_version: int = 0) -> str:
    expires = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_minutes)
    return jwt.encode({"sub": str(user_id), "ver": token_version, "exp": expires}, settings.jwt_secret, algorithm=ALGORITHM)


async def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> User:
    unauthorized = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Требуется вход в аккаунт", headers={"WWW-Authenticate": "Bearer"})
    if not credentials:
        raise unauthorized
    try:
        payload = jwt.decode(credentials.credentials, settings.jwt_secret, algorithms=[ALGORITHM])
        user_id = int(payload["sub"])
        token_version = int(payload.get("ver", 0))
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        raise unauthorized
    async with SessionLocal() as session:
        user = await session.get(User, user_id)
        if not user or not user.is_active or user.token_version != token_version:
            raise unauthorized
        return user


async def optional_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> User | None:
    if credentials is None:
        return None
    try:
        payload = jwt.decode(credentials.credentials, settings.jwt_secret, algorithms=[ALGORITHM])
        user_id = int(payload["sub"])
        token_version = int(payload.get("ver", 0))
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        raise HTTPException(status_code=401, detail="Недействительный токен", headers={"WWW-Authenticate": "Bearer"})
    async with SessionLocal() as session:
        user = await session.get(User, user_id)
        if not user or not user.is_active or user.token_version != token_version:
            raise HTTPException(status_code=401, detail="Недействительный токен", headers={"WWW-Authenticate": "Bearer"})
        return user


def require_permission(permission_key: str):
    async def check(user: User = Depends(current_user)) -> User:
        async with SessionLocal() as session:
            permission = await session.scalar(
                select(Permission.id)
                .join(role_permissions, role_permissions.c.permission_id == Permission.id)
                .join(Role, Role.id == role_permissions.c.role_id)
                .join(user_roles, user_roles.c.role_id == Role.id)
                .where(user_roles.c.user_id == user.id, Permission.key == permission_key)
                .limit(1)
            )
            if permission is None:
                raise HTTPException(status_code=403, detail="Недостаточно прав для этой операции")
        return user
    return check
