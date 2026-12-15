"""Owner-only file transfers. Credentials stay in Keychain and curl's stdin."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
import os
from pathlib import Path, PurePosixPath
import re
import signal
import shutil
import stat
import subprocess
from tempfile import TemporaryDirectory
from threading import Lock
import time
from urllib.parse import quote, unquote, urlsplit
from uuid import uuid4
import xml.etree.ElementTree as ET

from .credentials import platform_credentials
from .local_database import LocalDatabase

PORTS = dict(sftp=22,scp=22,ftp=21,ftps=21,webdav=443,s3=443)
SCHEMA = (("CREATE TABLE profiles (id TEXT PRIMARY KEY, data TEXT)",
           "CREATE TABLE history (id TEXT PRIMARY KEY, data TEXT)"),)


def remote_path(value):
    if not isinstance(value,str) or not value.startswith('/') or '..' in value.split('/') or not re.fullmatch(r'/[\w ./@+-]{0,1023}',value):
        raise ValueError("Choose an absolute remote path without traversal or shell special characters.")
    return '/'+str(PurePosixPath(value)).lstrip('/')


def digest(path):
    with path.open('rb') as stream:
        result=sha256()
        for chunk in iter(lambda:stream.read(1024*1024),b''):
            result.update(chunk)
        return result.hexdigest()


class Endpoint:
    def __init__(self, profile, limit=0):
        self.profile=profile
        self.kind=profile['protocol']
        self.host=profile['host']
        self.user=profile['user']
        self.ssh=self.kind in ('sftp','scp')
        self.limit=limit
        self.proc=None
        self.progress={}
        self.paused=False
        self.cancelled=False

    def terminate(self):
        self.cancelled=True
        proc=self.proc
        if proc and proc.poll() is None:
            proc.kill()

    def run(self,args,payload=b'',watch=None):
        if self.cancelled:
            raise ValueError("Transfer cancelled.")
        with TemporaryDirectory() as folder:
            out=Path(folder)/'output'
            with out.open('wb') as stream:
                process=subprocess.Popen(args,stdin=subprocess.PIPE,stdout=stream,stderr=subprocess.DEVNULL)
                self.proc=process
                try:
                    if self.cancelled:
                        raise ValueError("Transfer cancelled.")
                    start=time.monotonic()
                    while True:
                        try:
                            process.communicate(payload,timeout=.3)
                            break
                        except subprocess.TimeoutExpired:
                            payload=None
                            if watch and watch.exists(): self.progress['bytes']=watch.stat().st_size
                            if out.stat().st_size>8_000_000 or time.monotonic()-start>7200:
                                raise ValueError("Transfer timeout or directory listing too large.")
                    if process.returncode:
                        raise OSError(f"{self.kind} exited {process.returncode}. Check path, trusted host, credentials and permissions.")
                finally:
                    if process.poll() is None:
                        process.kill()
                        process.wait()
                    self.proc=None
                    self.paused=False
            if out.stat().st_size>8_000_000:
                raise ValueError("Directory listing too large.")
            return out.read_bytes()

    def batch(self,command):
        p=self.profile
        args=['/usr/bin/sftp','-F','/dev/null','-oStrictHostKeyChecking=yes','-oUpdateHostKeys=no','-oBatchMode=yes',
              '-oConnectTimeout=12','-P',str(p['port']),'-b','-']
        if self.limit: args+=['-l',str(self.limit*8)]
        return self.run(args+[self.user+'@'+self.host],(command+'\n').encode(),getattr(self,'watch',None))

    def curl(self,path,args,query='',watch=None):
        p=self.profile
        password=platform_credentials().get('transfer-'+p['id'])
        if not password or any(ord(c)<32 for c in password):
            raise ValueError("No usable Keychain credential for this profile.")
        secret=(self.user+':'+password).replace('\\','\\\\').replace('"','\\"')
        scheme='ftp' if self.kind in ('ftp','ftps') else 'https'
        url=f"{scheme}://{self.host}:{p['port']}"+quote(path,safe='/')+query
        flags=['/usr/bin/curl','-q','-fsS','--connect-timeout','12','--max-time','7200','--config','-']
        if scheme=='https': flags+=['--write-out','%{response_code}']
        if self.kind=='ftps':flags+=['--ssl-reqd']
        if self.kind=='s3':flags+=['--aws-sigv4','aws:amz:'+p['region']+':s3']
        if self.limit:flags+=['--limit-rate',str(self.limit)+'K']
        raw=self.run(flags+args+[url],('user = "'+secret+'"\n').encode(),watch)
        if scheme=='https':
            if raw[-3:-2]!=b'2':raise ValueError("Expected successful HTTPS response. Redirects are disabled.")
            return raw[:-3]
        return raw

    def listing(self,path):
        base=remote_path(path).rstrip('/')+'/'
        rows=[]
        def add(name,directory,size=0):
            name=name.rstrip('/')
            if not name or '/' in name or name in ('.','..'):return
            try: remote_path(base+name)
            except ValueError:return
            rows.append(dict(name=name,directory=directory,size=int(size or 0)))
        if self.ssh:
            for line in self.batch('ls -la "'+base+'"').decode().splitlines():
                parts=line.split(None,8)
                if len(parts)==9 and line[0] in 'd-' and parts[4].isdigit():
                    add(parts[8].removeprefix(base),line[0]=='d',parts[4])
        elif self.kind in ('ftp','ftps'):
            for line in self.curl(base,['-X','MLSD']).decode().splitlines():
                facts,_,name=line.partition(' ')
                meta=dict(pair.split('=',1) for pair in facts.lower().split(';') if '=' in pair)
                if meta.get('type') in ('dir','file'):add(name,meta['type']=='dir',meta.get('size'))
        elif self.kind=='webdav':
            tree=ET.fromstring(self.curl(base,['-X','PROPFIND','-H','Depth: 1']))
            for row in tree.findall('{*}response'):
                href=unquote(urlsplit(row.findtext('{*}href','')).path)
                if href.startswith(base):
                    add(href[len(base):],row.find('.//{*}collection') is not None,row.findtext('.//{*}getcontentlength'))
        else:
            bucket,_,prefix=base[1:].partition('/')
            if not bucket:raise ValueError("Use /bucket/ or /bucket/path for S3.")
            tree=ET.fromstring(self.curl('/'+bucket,[],'?delimiter=%2F&list-type=2&prefix='+quote(prefix,safe='')))
            if tree.findtext('{*}IsTruncated')=='true':raise ValueError("Choose a smaller S3 prefix.")
            for row in tree.findall('{*}Contents'):
                add(row.findtext('{*}Key').removeprefix(prefix),False,row.findtext('{*}Size'))
            for row in tree.findall('{*}CommonPrefixes'):
                add(row.findtext('{*}Prefix').removeprefix(prefix),True)
        return rows

    def change(self,path,mode):
        path=remote_path(path)
        if mode and not re.fullmatch('[0-7]{3}',mode):raise ValueError('Use three octal permission digits.')
        if self.ssh:self.batch(('chmod '+mode if mode else 'mkdir')+' "'+path+'"')
        elif self.kind in ('ftp','ftps'):
            self.curl('/', ['-Q',('SITE CHMOD '+mode+' ' if mode else 'MKD ')+path,'-I'])
        elif mode:raise ValueError('POSIX permissions unavailable.')
        elif self.kind=='webdav':self.curl(path,['-X','MKCOL'])
        else:self.curl(path.rstrip('/')+'/', ['-X','PUT','-H','Content-Length: 0','-H','If-None-Match: *'])

    def move(self,path,file,upload,create=False):
        path=remote_path(path)
        self.watch=None if upload else file
        if self.kind=='scp':
            if not re.fullmatch(r'/[a-zA-Z0-9_./@+-]+',path):raise ValueError("Legacy SCP needs a simple path.")
            args=['/usr/bin/scp','-O','-B','-F','/dev/null','-oStrictHostKeyChecking=yes','-oUpdateHostKeys=no','-oConnectTimeout=12','-P',str(self.profile['port'])]
            if self.limit:args+=['-l',str(self.limit*8)]
            remote=self.user+'@'+self.host+':'+path
            self.run(args+([str(file),remote] if upload else [remote,str(file)]),watch=self.watch)
        elif self.ssh:
            if any(c in str(file) for c in '\r\n"\\*?[]'):raise ValueError("Unsupported local SFTP path.")
            self.batch(f'put "{file}" "{path}"' if upload else f'get "{path}" "{file}"')
        else:
            opts=['-T',str(file)] if upload else ['-o',str(file)]
            if create and self.kind in ('s3','webdav'):opts+=['-H','If-None-Match: *']
            self.curl(path,opts,watch=self.watch)


class Transfers:
    def __init__(self):
        self.jobs={}
        self.pool=ThreadPoolExecutor(max_workers=3)
        self.lock=Lock()

    def action(self,root,validate,data):
        db=LocalDatabase(root/'.highhx-transfers.sqlite3',SCHEMA)
        action=data['action']
        with db.transaction() as conn:
            profiles={row['id']:json.loads(row['data']) for row in conn.execute("SELECT * FROM profiles")}
            if action=='state':
                history=[json.loads(row['data']) for row in conn.execute("SELECT data FROM history ORDER BY rowid DESC LIMIT 100")]
                with self.lock:active=[dict(e.progress,paused=e.paused,running=e.proc is not None) for e in self.jobs.values()]
                return dict(profiles=list(profiles.values()),history=history,active=active)
            if action=='save':
                p={k:data[k].strip() for k in ('host','user','protocol','region')}
                kind=p['protocol']
                if kind not in PORTS or not re.fullmatch('[a-zA-Z0-9][a-zA-Z0-9.-]{0,252}',p['host']) or not re.fullmatch('[a-zA-Z0-9_][a-zA-Z0-9._@+-]{0,120}',p['user']):
                    raise ValueError("Check protocol, host and account.")
                if kind in ('scp','sftp') and '@' in p['user']:raise ValueError('Use an SSH account name.')
                p.update(id=uuid4().hex,port=int(data.get('port') or PORTS[kind]))
                if not 1<=p['port']<=65535 or not re.fullmatch('[a-z0-9-]{1,50}',p['region']):raise ValueError('Invalid region or port.')
                if kind not in ('scp','sftp'):
                    if not data.get('password'):raise ValueError('Enter a credential.')
                    platform_credentials().set('transfer-'+p['id'],data['password'])
                conn.execute("INSERT INTO profiles VALUES(?,?)",(p['id'],json.dumps(p)))
                return p
            if action in ('pause','resume','cancel'):
                with self.lock:
                    endpoint=self.jobs.get(data['job'])
                    if endpoint and action=='cancel':
                        endpoint.terminate()
                        return {}
                    if not endpoint or not endpoint.proc or endpoint.proc.poll() is not None:raise ValueError('No running transfer.')
                    endpoint.proc.send_signal(signal.SIGSTOP if action=='pause' else signal.SIGCONT)
                    endpoint.paused=action=='pause'
                return {}
            if action=='local-folder':
                path=Path(data['path'])
                if data.get('confirm') is not True or not path.is_absolute() or validate(path)!=path:
                    raise ValueError('Confirm a folder without symbolic links.')
                path.mkdir(mode=0o700)
                return {}
            if action=='local':
                path=validate(data['path'] or str(Path.home()))
                return dict(path=str(path),items=[dict(name=f.name,directory=f.is_dir(),size=f.stat().st_size)
                    for f in path.iterdir() if not f.is_symlink() and (f.is_dir() or f.is_file())])
            p=profiles.get(data.get('profile'))
            if not p:raise ValueError('Select a profile.')
            if action=='forget' and data.get('confirm') is True:
                if p['protocol'] not in ('sftp','scp'):platform_credentials().delete('transfer-'+p['id'])
                conn.execute("DELETE FROM profiles WHERE id=?",(p['id'],))
                return {}
        if p['protocol']=='ftp' and data.get('insecure') is not True:raise ValueError("Acknowledge plaintext FTP.")
        endpoint=Endpoint(p,max(0,min(100000,int(data.get('limit') or 0))))
        remote=remote_path(data['remote'])
        if action=='browse':return dict(items=endpoint.listing(remote))
        if action=='edit':
            with TemporaryDirectory() as folder:
                file=Path(folder)/'edit'
                endpoint.move(remote,file,False)
                if file.stat().st_size>500000:raise ValueError('Choose a UTF-8 file below 500 KB.')
                return dict(text=file.read_bytes().decode(),version=digest(file))
        if data.get('confirm') is not True:raise ValueError("Confirm the operation.")
        if action in ('chmod','mkdir'):
            endpoint.change(remote,data['mode'] if action=='chmod' else '')
            return {}
        if action=='write':
            with TemporaryDirectory() as folder:
                file=Path(folder)/'edit'
                endpoint.move(remote,file,False)
                if digest(file)!=data['version']:raise ValueError('Remote file changed. Reload before editing.')
                file.write_bytes(data['text'].encode())
                endpoint.move(remote,file,True)
                copy=Path(folder)/'verify'
                endpoint.move(remote,copy,False)
                if digest(copy)!=digest(file):raise ValueError('Remote verification failed.')
                return {}
        if action not in ('upload','download'):raise ValueError('Invalid action.')
        local=Path(data['local']).expanduser()
        if not local.is_absolute() or validate(local)!=local or not local.parent.is_dir() or local.is_symlink():
            raise ValueError('Choose a regular path without links.')
        upload=action=='upload'
        if upload and not local.is_file():raise ValueError('Choose an existing file.')
        def stamp(info):
            return info.st_dev,info.st_ino,info.st_size,info.st_mtime_ns,info.st_ctime_ns
        identity=stamp(local.lstat()) if upload else None
        if not upload and local.exists():raise ValueError('Choose a new local filename.')
        job=uuid4().hex
        state=endpoint.progress=dict(id=job,host=p['host'],remote=remote,action=action,stage='Queued',bytes=0)
        def worker():
            try:
                for attempt in range(3):
                    try:
                        if endpoint.cancelled:raise ValueError('Transfer cancelled.')
                        state.update(attempt=attempt+1,stage='Checking',bytes=0)
                        if validate(local)!=local or local.is_symlink():raise ValueError("Local path changed.")
                        with TemporaryDirectory(dir=None if upload else local.parent) as folder:
                            file=Path(folder)/'payload'
                            if upload:
                                if any(r['name']==PurePosixPath(remote).name for r in endpoint.listing(str(PurePosixPath(remote).parent))):
                                    raise ValueError('Remote name exists. Choose a new name.')
                                source=Path(folder)/'source'
                                with os.fdopen(os.open(local,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK),'rb') as original:
                                    info=os.fstat(original.fileno())
                                    if stamp(info)!=identity or not stat.S_ISREG(info.st_mode):
                                        raise ValueError('Upload source changed since queueing.')
                                    with source.open('xb') as snapshot:
                                        shutil.copyfileobj(original,snapshot)
                                    if stamp(os.fstat(original.fileno()))!=identity:
                                        raise ValueError('Upload source changed while reading.')
                                state.update(stage='Uploading',total=source.stat().st_size)
                                endpoint.move(remote,source,True,True)
                                state.update(stage='Verifying')
                                endpoint.move(remote,file,False)
                                if digest(source)!=digest(file):raise ValueError('Uploaded bytes differ.')
                            else:
                                state.update(stage='Downloading')
                                endpoint.move(remote,file,False)
                                state.update(stage='Verifying',total=file.stat().st_size)
                                check=Path(folder)/'check'
                                endpoint.move(remote,check,False)
                                if digest(check)!=digest(file):raise ValueError('Source changed during transfer.')
                                if validate(local)!=local:raise ValueError('Destination changed.')
                                if endpoint.cancelled:raise ValueError("Transfer cancelled.")
                                os.link(file,local)
                            state.update(stage='Verified',bytes=file.stat().st_size)
                        break
                    except OSError:
                        if endpoint.cancelled or attempt==2:raise
                        time.sleep(2**attempt)
            except Exception as exc:state.update(stage='Failed',error=str(exc))
            finally:
                state['time']=time.time()
                if endpoint.cancelled and state['stage']!='Verified':
                    state.update(stage='Cancelled',error='Check the destination for partial data.')
                try:
                    with db.transaction() as conn:
                        conn.execute("INSERT INTO history VALUES(?,?)",(job,json.dumps(state)))
                finally:
                    with self.lock:self.jobs.pop(job,None)
        with self.lock:
            if len(self.jobs)>=100 or any(e.progress['host']==p['host'] and e.progress['remote']==remote for e in self.jobs.values()):
                raise ValueError('Queue full or path busy.')
            self.jobs[job]=endpoint
        self.pool.submit(worker)
        return dict(id=job)

    def close(self):
        with self.lock:
            for endpoint in self.jobs.values():
                endpoint.terminate()
        self.pool.shutdown(wait=False,cancel_futures=True)
