"""Application settings, read from environment variables (and .env files in development)."""

from decimal import Decimal
from functools import lru_cache
from typing import Literal
from urllib.parse import quote_plus

from pydantic import Field, SecretStr, computed_field, field_validator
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
    # Hosted MySQL services such as TiDB Cloud require TLS. MYSQL_SSL_CA is optional: a CA file path, else system roots.
    mysql_ssl: bool = False
    mysql_ssl_ca: str = ""

    redis_url: str = "redis://localhost:6379/0"

    cors_origins: str = "http://localhost:3000"

    # Listing limits shared with the frontend contract.
    max_page_size: int = Field(default=48, ge=1)
    default_page_size: int = Field(default=12, ge=1)

    # --- Auth ---
    # Signs access tokens. Required: at least 32 characters, e.g. `python -c "import secrets; print(secrets.token_urlsafe(48))"`.
    jwt_secret: SecretStr = SecretStr("")
    access_token_minutes: int = Field(default=15, ge=1, le=60)
    refresh_token_days: int = Field(default=30, ge=1, le=90)
    # Secure cookies need HTTPS. Unset means "secure in production only".
    cookie_secure: bool | None = None
    # Set to the parent domain (e.g. .example.com) when the site and the API are on different subdomains.
    cookie_domain: str | None = None

    # --- Commerce rules (INR). The frontend shows these; only the backend applies them. ---
    max_quantity_per_line: int = Field(default=10, ge=1)
    free_shipping_threshold: Decimal = Decimal("999.00")
    shipping_fee: Decimal = Decimal("99.00")

    # --- Payments (Cashfree). With no app id or secret key, payments are off and paying returns 503. ---
    cashfree_env: Literal["sandbox", "production"] = "sandbox"
    cashfree_app_id: str = ""
    cashfree_secret_key: SecretStr = SecretStr("")
    cashfree_api_version: str = "2023-08-01"
    # Where Cashfree sends the customer back to (the storefront), and where it posts webhooks.
    # The webhook URL must be reachable from the internet; localhost works only for the sync endpoint.
    site_url: str = "http://localhost:3001"
    public_api_url: str = "http://localhost:8001"

    # --- Admin uploads ---
    # Where uploaded product images are written, and the public URL they are served from
    # (FastAPI serves media_dir at {api_prefix}/media). Set MEDIA_BASE_URL to the API's public origin.
    media_dir: str = "media"
    media_base_url: str = "http://localhost:8000/api/v1/media"
    max_upload_bytes: int = Field(default=5 * 1024 * 1024, ge=1024)

    @field_validator("jwt_secret")
    @classmethod
    def _jwt_secret_strength(cls, value: SecretStr) -> SecretStr:
        if len(value.get_secret_value()) < 32:
            raise ValueError("JWT_SECRET must be set to at least 32 characters.")
        return value

    @property
    def cashfree_base_url(self) -> str:
        return "https://api.cashfree.com/pg" if self.cashfree_env == "production" else "https://sandbox.cashfree.com/pg"

    @property
    def payments_configured(self) -> bool:
        return bool(self.cashfree_app_id and self.cashfree_secret_key.get_secret_value())

    @property
    def secure_cookies(self) -> bool:
        return self.is_production if self.cookie_secure is None else self.cookie_secure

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
