from typing import Annotated, Generic, TypeVar

from fastapi import Query
from pydantic import BaseModel
from sqlalchemy.orm import Query as ORMQuery


PageNumber = Annotated[int | None, Query(ge=1, le=1_000_000)]
PageSize = Annotated[int | None, Query(ge=1, le=100)]


T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    page: int
    page_size: int
    total: int
    total_pages: int


def list_or_page(query: ORMQuery, order, page: int | None, page_size: int | None):
    if page is None and page_size is None:
        return query.order_by(*order).all()

    page = page or 1
    page_size = page_size or 12
    total = query.count()
    return {
        "items": query.order_by(*order).offset((page - 1) * page_size).limit(page_size).all(),
        "page": page,
        "page_size": page_size,
        "total": total,
        "total_pages": (total + page_size - 1) // page_size,
    }
