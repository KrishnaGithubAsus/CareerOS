"""Provider-agnostic LLM client abstraction supporting OpenAI, Gemini, and Groq."""

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_openai import ChatOpenAI
from pydantic import BaseModel

from app.core.config import Settings
from app.core.logging import get_logger

logger = get_logger(__name__)


def get_chat_model(settings: Settings, *, temperature: float = 0.0) -> BaseChatModel | None:
    """Instantiate configured chat model, or return None if API credentials are unset."""
    if settings.llm_provider == "openai" and settings.openai_api_key:
        return ChatOpenAI(
            model=settings.openai_model,
            api_key=settings.openai_api_key,  # type: ignore[arg-type]
            base_url=settings.openai_base_url,
            temperature=temperature,
            timeout=settings.external_request_timeout_seconds,
            max_retries=2,
        )
    if settings.llm_provider == "groq" and settings.groq_api_key:
        return ChatOpenAI(
            model=settings.groq_model,
            api_key=settings.groq_api_key,  # type: ignore[arg-type]
            base_url=settings.groq_base_url,
            temperature=temperature,
            timeout=settings.external_request_timeout_seconds,
            max_retries=2,
        )
    if settings.llm_provider == "gemini" and settings.gemini_api_key:
        return ChatGoogleGenerativeAI(
            model=settings.gemini_model,
            google_api_key=settings.gemini_api_key,
            temperature=temperature,
            timeout=settings.external_request_timeout_seconds,
            max_retries=2,
        )
    return None


def invoke_structured[SchemaT: BaseModel](
    model: BaseChatModel,
    schema: type[SchemaT],
    system_prompt: str,
    user_prompt: str,
) -> SchemaT:
    """Run a structured-output LLM invocation validated against a Pydantic schema."""
    structured = model.with_structured_output(schema)
    result = structured.invoke(
        [
            ("system", system_prompt),
            ("human", user_prompt),
        ]
    )
    if isinstance(result, schema):
        return result
    return schema.model_validate(result)
