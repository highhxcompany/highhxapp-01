#!/usr/bin/env python3
"""Backward-compatible HIGHHXAPP launcher."""

from highhxapp import runtime


def __getattr__(name: str):
    return getattr(runtime, name)


if __name__ == "__main__":
    runtime.main()
