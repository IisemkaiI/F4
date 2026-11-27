from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from .config import settings

pool_options = {}
if not settings.database_url.startswith("sqlite"):
    pool_options = {"pool_size": settings.db_pool_size, "max_overflow": settings.db_max_overflow, "pool_timeout": 30, "pool_recycle": 1800}
engine = create_async_engine(settings.database_url, pool_pre_ping=True, **pool_options)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def get_session():
    async with SessionLocal() as session:
        yield session
