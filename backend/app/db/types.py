"""Dialect-safe SQLAlchemy column types supporting PostgreSQL extensions and test portability."""

from pgvector.sqlalchemy import Vector
from sqlalchemy import JSON, Text
from sqlalchemy.dialects.postgresql import JSONB, TSVECTOR

JSONBType = JSON().with_variant(JSONB(), "postgresql")
TSVectorType = Text().with_variant(TSVECTOR(), "postgresql")
EmbeddingType = JSON().with_variant(Vector(384), "postgresql")
