"""Composition and dispatch for owner-only workspace APIs."""

from dataclasses import dataclass
from typing import Any, Callable, Mapping


@dataclass(frozen=True)
class RequestContext:
    role: str
    session: str


@dataclass(frozen=True)
class Route:
    operation: Callable[[dict, RequestContext], Any]
    errors: str = "Invalid workspace request."


class OwnerAPI:
    def __init__(self, routes: Mapping[str, Route]):
        self.routes = dict(routes)

    def has(self, path: str) -> bool:
        return path in self.routes

    def act(self, path: str, data: dict, context: RequestContext):
        if context.role != "owner":
            raise ValueError("This operation requires the local owner session.")
        route = self.routes[path]
        try:
            return route.operation(data, context)
        except (KeyError, TypeError, AttributeError, OverflowError, RecursionError) as error:
            raise ValueError(route.errors) from error


def unary(operation, error="Invalid workspace request."):
    return Route(lambda data, context: operation(data), error)


def validate_json(value: dict, *, max_nodes: int = 1_000_000, max_depth: int = 64) -> None:
    """Bound nested API payloads without recursively walking attacker-controlled data."""
    def children(item):
        return item.values() if isinstance(item, dict) else item
    stack = [iter(value.values())]
    count = 0
    sentinel = object()
    while stack:
        child = next(stack[-1], sentinel)
        if child is sentinel:
            stack.pop()
            continue
        count += 1
        if count > max_nodes or len(stack) > max_depth:
            raise ValueError("Request data is too deeply nested or contains too many items.")
        if isinstance(child, (dict, list)):
            stack.append(iter(children(child)))
