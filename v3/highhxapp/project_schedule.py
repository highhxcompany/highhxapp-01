"""Dependency validation and critical-path calculations for local project tasks."""

from collections import defaultdict, deque
from datetime import date


def _topological(ids, predecessors):
    remaining = {item: len(predecessors[item]) for item in ids}
    children = defaultdict(list)
    for item, dependencies in predecessors.items():
        for dependency in dependencies:
            if dependency not in remaining:
                raise ValueError("A project relationship points outside the project.")
            children[dependency].append(item)
    ready = deque(item for item in ids if not remaining[item])
    ordered = []
    while ready:
        item = ready.popleft()
        ordered.append(item)
        for child in children[item]:
            remaining[child] -= 1
            if remaining[child] == 0:
                ready.append(child)
    if len(ordered) != len(ids):
        raise ValueError("Task dependencies and parent relationships cannot contain cycles.")
    return ordered, children


def validate_task_graph(tasks):
    ids = [task["id"] for task in tasks]
    _topological(ids, {task["id"]: task["dependencies"] for task in tasks})
    _topological(ids, {task["id"]: [task["parent"]] if task["parent"] else [] for task in tasks})


def schedule_tasks(tasks):
    """Calculate elapsed calendar days and zero-slack tasks against the dependency DAG."""
    if not tasks:
        return {"days": 0, "tasks": {}}
    by_id = {task["id"]: task for task in tasks}
    predecessors = {task["id"]: task["dependencies"] for task in tasks}
    ordered, successors = _topological(list(by_id), predecessors)
    dates = [date.fromisoformat(task["start"]) for task in tasks if task["start"]]
    origin = min(dates) if dates else date.today()
    earliest, finish, duration = {}, {}, {}
    for task_id in ordered:
        task = by_id[task_id]
        start = date.fromisoformat(task["start"]) if task["start"] else None
        due = date.fromisoformat(task["due"]) if task["due"] else None
        duration[task_id] = max(1, (due - start).days + 1) if start and due else 1
        constraint = (start - origin).days if start else 0
        earliest[task_id] = max(constraint, max((finish[dep] for dep in predecessors[task_id]), default=0))
        finish[task_id] = earliest[task_id] + duration[task_id]
    total = max(finish.values())
    latest = {}
    for task_id in reversed(ordered):
        latest[task_id] = min((latest[child] for child in successors[task_id]), default=total) - duration[task_id]
    return {"days": total, "origin": origin.isoformat(), "tasks": {
        task_id: {"start": earliest[task_id], "end": finish[task_id], "critical": earliest[task_id] == latest[task_id]}
        for task_id in ordered
    }}
