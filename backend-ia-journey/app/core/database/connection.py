from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from uuid import UUID 
from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict
class Settings(BaseSettings):
    TEST_ENTERPRISE_ID: Optional[UUID]=None
    DATABASE_URL: str
    SECRET_KEY:str
    ALGORITHM:str= "HS256"
    # CORRIGE : ajout du 'S' pour correspondre aux variables d'environnement Docker/.env
    ACCESS_TOKEN_EXPIRE_MINUTES:int=60
    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
        env_ignore_empty=True,
    )
settings = Settings()
DATABASE_URL = settings.DATABASE_URL
engine = create_engine(
    DATABASE_URL,pool_pre_ping=True
)
SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False
)

class Base(DeclarativeBase):
    pass