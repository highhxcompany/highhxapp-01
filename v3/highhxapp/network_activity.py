"""Local socket inventory and application counters. No remote probes."""
from concurrent.futures import ThreadPoolExecutor
import csv
import ipaddress
import re
import socket
from subprocess import TimeoutExpired
from time import time

from .port_inventory import PortInventory
from .system_monitor import system_command

resolver=ThreadPoolExecutor(max_workers=2)


def dns(name):
    try:
        address=str(ipaddress.ip_address(name))
    except ValueError:
        if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9.-]{0,251}', name):
            raise ValueError("Enter a hostname or IP address.")
        return sorted({r[4][0] for r in socket.getaddrinfo(name,None)})
    return [socket.gethostbyaddr(address)[0]]


def sockets(output):
    pid=0
    name=''
    for line in output.splitlines():
        if line.startswith('p') and line[1:].isdigit():pid=int(line[1:])
        elif line.startswith('c'):name=line[1:]
        elif line.startswith('n') and '->' in line:
            local,peer=line[1:].split('->',1)
            ip,_,port=peer.rpartition(':')
            yield dict(pid=pid,app=name,local=local,ip=ip.strip('[]'),port=port)


def counters(raw):
    for row in csv.reader(raw.splitlines()):
        if len(row)<3:continue
        app,_,pid=row[0].rpartition('.')
        if pid.isdigit() and row[1].isdigit() and row[2].isdigit():
            yield dict(app=app,pid=int(pid),received=int(row[1]),sent=int(row[2]))


def activity(data,environment):
    if data.get('action')=='dns':
        try:return {'answers':resolver.submit(dns,data['name']).result(timeout=4)}
        except (OSError,TimeoutError) as exc:raise ValueError("DNS lookup unavailable or timed out.") from exc
    result={'time':time(),'connections':[],'usage':[],'errors':[]}
    try:
        raw=PortInventory(environment).command(['lsof','-nP','-iTCP','-iUDP','-Fpcn'],allow_empty=True)
        result['connections']=list(sockets(raw))[:2500]
    except (OSError,ValueError,TimeoutError,TimeoutExpired) as e:result['errors'].append(str(e))
    try:
        result['usage']=list(counters(system_command('/usr/bin/nettop','-P','-L','1','-n','-x','-J','bytes_in,bytes_out')))
    except (OSError,ValueError,TimeoutError,TimeoutExpired) as e:result['errors'].append(str(e))
    return result
