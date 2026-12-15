"""Read-only machine and process telemetry from supported local interfaces."""

import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from time import time


def system_command(executable, *args):
    result = subprocess.run([executable, *args], capture_output=True, text=True,
                            errors="replace", timeout=4, check=False)
    if result.returncode:
        raise ValueError(result.stderr.strip() or "System metrics are unavailable.")
    return result.stdout


def mac_memory():
    try:
        memory = int(system_command("/usr/sbin/sysctl", "-n", "hw.memsize"))
    except (ValueError, OSError):
        memory = None
    raw = system_command("/usr/bin/vm_stat")
    size = re.search(r"page size of (\d+) bytes", raw)
    counters = dict(re.findall(r"^([^:]+):\s*(\d+)\.", raw, re.M))
    available = (sum(int(counters.get(name, 0)) for name in
                     ("Pages free", "Pages inactive", "Pages speculative")) * int(size[1])
                 if size else None)
    return {"total": memory, "available": available}


def linux_memory():
    counters = {}
    for line in Path("/proc/meminfo").read_text().splitlines():
        match = re.match(r"^(\w+):\s+(\d+) kB$", line)
        if match:
            counters[match[1]] = int(match[2]) * 1024
    return {"total": counters.get("MemTotal"), "available": counters.get("MemAvailable"),
            "swap_total": counters.get("SwapTotal"), "swap_free": counters.get("SwapFree")}


def processes():
    found = []
    for line in system_command("/bin/ps", "-axo", "pid=,pcpu=,rss=,comm=").splitlines():
        fields = line.strip().split(None, 3)
        if len(fields) != 4:
            continue
        pid, cpu, resident, name = fields
        try:
            found.append({"pid": int(pid), "cpu": float(cpu), "rss": int(resident) * 1024,
                          "app": name.partition(".app/")[0]+".app" if ".app/" in name else name, "name": Path(name).name})
        except ValueError:
            continue
    return sorted(found, key=lambda row: row["cpu"], reverse=True)


def snapshot(root, sensors=True):
    errors = []
    result = {"platform": sys.platform, "time": time(), "logical_cpus": os.cpu_count(),
              "load": list(os.getloadavg()) if hasattr(os, "getloadavg") else None,
              "memory": None, "uptime": None, "processes": []}
    disk = shutil.disk_usage(root)
    result["disk"] = {"total": disk.total, "used": disk.used, "free": disk.free}
    if sys.platform == "darwin":
        try:
            result["memory"] = mac_memory()
            boot = re.search(r"sec\s*=\s*(\d+)", system_command("/usr/sbin/sysctl", "-n", "kern.boottime"))
            result["uptime"] = int(result["time"] - int(boot[1])) if boot else None
        except (ValueError, OSError, subprocess.TimeoutExpired) as error:
            errors.append(f"macOS metrics: {error}")
    elif sys.platform.startswith("linux"):
        try:
            result["memory"] = linux_memory()
            result["uptime"] = int(float(Path("/proc/uptime").read_text().split()[0]))
        except (ValueError, OSError) as error:
            errors.append(f"Linux metrics: {error}")
    else:
        errors.append("This platform exposes disk capacity and logical CPU count in this build.")
    if sys.platform == "darwin" or sys.platform.startswith("linux"):
        try:
            result["processes"] = processes()
        except (ValueError, OSError, subprocess.TimeoutExpired) as error:
            errors.append(f"Process inventory: {error}")
    sources = {}
    if sys.platform == "darwin":
        sources = {"ticks": mac_ticks, "battery": mac_power, "network": mac_network,
                   "activity": mac_activity, "gpu": mac_gpu, "swap": mac_swap}
        if sensors:
            sources["sensors"] = mac_sensors
    elif sys.platform.startswith("linux"):
        sources = {"ticks": linux_ticks, "network": linux_network}
    for key, read in sources.items():
        try:
            result[key] = read()
        except (OSError, ValueError, subprocess.TimeoutExpired, AttributeError) as error:
            errors.append(f"{key}: {error}")
    if result.get("memory"):
        result["memory"].update(result.get("swap", {}))
    return result | {"errors": errors}


def mac_ticks():
    """Read cumulative Mach CPU states, releasing the out-of-line kernel buffer."""
    import ctypes as c
    lib = c.CDLL("/usr/lib/libSystem.B.dylib")
    host = lib.mach_host_self()
    cores, count = c.c_uint(), c.c_uint()
    ticks = c.POINTER(c.c_uint)()
    task = c.c_uint.in_dll(lib, "mach_task_self_")
    try:
        if lib.host_processor_info(host, 2, c.byref(cores), c.byref(ticks), c.byref(count)):
            raise ValueError("Processor counters unavailable")
        try:
            if count.value != 4 * cores.value:
                raise ValueError("Unexpected CPU counter format")
            return [[sum(ticks[i:i + 4]), ticks[i + 2]] for i in range(0, count.value, 4)]
        finally:
            lib.vm_deallocate(task, ticks, c.c_size_t(count.value * 4))
    finally:
        lib.mach_port_deallocate(task, host)


def mac_power():
    raw = system_command("/usr/bin/pmset", "-g", "batt")
    match = re.search(r"(\d+)%;\s*([^;\n]+)", raw)
    if match:
        return {"percent": int(match[1]), "status": match[2]}


def mac_network():
    rows = [line.split() for line in system_command("/usr/sbin/netstat", "-ibn").splitlines()]
    links = [row for row in rows if len(row) >= 10 and row[2].startswith("<Link#")
             and re.fullmatch(r"en\d+", row[0])]
    if not links:
        raise ValueError("No Ethernet or Wi-Fi counters available")
    return [sum(int(row[6]) for row in links), sum(int(row[9]) for row in links)]


def linux_ticks():
    result = []
    for line in Path("/proc/stat").read_text().splitlines():
        if re.match(r"cpu\d+ ", line):
            states = list(map(int, line.split()[1:9]))
            result.append([sum(states), sum(states[3:5])])
    return result


def linux_network():
    rows = [line.split(":", 1)[1].split() for line in Path("/proc/net/dev").read_text().splitlines()
            if ":" in line and line.split(":")[0].strip() != "lo"]
    return [sum(int(row[i]) for row in rows) for i in (0, 8)]


def widget_readings(data):
    if sys.platform != "darwin":
        raise ValueError("Native menu bar readings require macOS.")
    selected = data.get("widgets", [])
    if not isinstance(selected, list):
        raise ValueError("Choose menu widgets.")
    result = {"time":time(), "errors":{}}
    for key, read in (("CPU",mac_ticks),("RAM",mac_memory),("Battery",mac_power),("Network",mac_network)):
        if key in selected:
            try:
                result[key] = read()
            except (ValueError, OSError, subprocess.TimeoutExpired) as error:
                result["errors"][key] = str(error)
    return result


def registry_rows(kind):
    import plistlib
    output = subprocess.run(["/usr/sbin/ioreg", "-a", "-r", "-d", "1", "-c", kind],
                            capture_output=True, timeout=2)
    if output.returncode or not output.stdout:
        return []
    try:
        return plistlib.loads(output.stdout) or []
    except plistlib.InvalidFileException:
        return []


def mac_activity():
    stats = [r["Statistics"] for r in registry_rows("IOBlockStorageDriver")
             if "Bytes (Read)" in r.get("Statistics", {}) and "Bytes (Write)" in r["Statistics"]]
    if stats:
        return [sum(row[key] for row in stats) for key in ("Bytes (Read)", "Bytes (Write)")]


def mac_gpu():
    result = []
    for row in registry_rows("IOAccelerator"):
        busy = row.get("PerformanceStatistics", {}).get("Device Utilization %")
        if isinstance(busy, (float, int)) and 0 <= busy <= 100:
            result.append(busy)
    return result


def mac_sensors():
    result = {}
    for battery in registry_rows("AppleSmartBattery"):
        design, capacity = battery.get("DesignCapacity"), battery.get("AppleRawMaxCapacity", battery.get("NominalChargeCapacity"))
        if design and capacity:
            result["Battery capacity vs design"] = f"{capacity/design:.1%}"
        if "CycleCount" in battery:
            result["Battery cycles"] = str(battery["CycleCount"])
        if 1000 < battery.get("Temperature", 0) < 4500:
            result["Battery temperature"] = f'{battery["Temperature"]/10-273.15:.1f} °C'
    for kind, unit in (("IOHWSensor", "°C"), ("IOHWControl", "RPM")):
        for idx, row in enumerate(registry_rows(kind)):
            if row.get("type") != ("temperature" if unit == "°C" else "fan-rpm"):
                continue
            reading = row.get("current-value")
            if isinstance(reading, int):
                value = reading / 65536 if unit == "°C" else reading
                if -50 <= value <= (160 if unit == "°C" else 30000):
                    result[str(row.get("location", kind+str(idx)))] = f"{value:g} {unit}"
    return result


def mac_swap():
    raw = system_command("/usr/sbin/sysctl", "-n", "vm.swapusage")
    values = {name: int(float(amount)*1024**("BKMGT".index(unit)))
              for name, amount, unit in re.findall(r"(total|free)\s*=\s*([\d.]+)([BKMGT])", raw)}
    return {"swap_"+key: value for key, value in values.items()}
