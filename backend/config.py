from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    database_url: str
    jwt_secret: str
    anthropic_api_key: str
    ai_model: str = "claude-sonnet-5-5"
    fedapay_secret_key: str
    fedapay_base_url: str = "https://sandbox-api.fedapay.com/v1"
    price_xof: int = 500
    app_url: str = "http://localhost:5173"
    cors_origins: str = "http://localhost:5173"

settings = Settings()
