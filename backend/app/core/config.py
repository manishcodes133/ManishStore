"""Application settings, read from environment variables (and .env files in development)."""

from functools import lru_cache
from typing import Literal
from urllib.parse import quote_plus

from pydantic import Field, SecretStr, computed_field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        # Looked up relative to the working directory: backend/.env, then the repo-root .env.
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ManishStore API"
    app_env: Literal["development", "test", "production"] = "development"
    log_level: str = "INFO"
    api_prefix: str = "/api/v1"

    mysql_host: str = "localhost"
    mysql_port: int = 3306
    mysql_database: str = "manishstore"
    mysql_test_database: str = "manishstore_test"
    mysql_user: str = "manishstore"
    mysql_password: SecretStr = SecretStr("")

    redis_url: str = "redis://localhost:6379/0"

    cors_origins: str = "http://localhost:3000"

    # Listing limits shared with the frontend contract.
    max_page_size: int = Field(default=48, ge=1)
    default_page_size: int = Field(default=12, ge=1)

    def database_url(self, database: str | None = None) -> str:
        password = quote_plus(self.mysql_password.get_secret_value())
        user = quote_plus(self.mysql_user)
        name = database or self.mysql_database
        return f"mysql+pymysql://{user}:{password}@{self.mysql_host}:{self.mysql_port}/{name}?charset=utf8mb4"

    @computed_field  # type: ignore[prop-decorator]
    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
