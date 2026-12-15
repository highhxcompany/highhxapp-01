"""Dedicated TLS listener that serves only collaboration rooms."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import ssl
from threading import BoundedSemaphore, Lock, Thread
from time import monotonic
from urllib.parse import urlsplit

from highhxapp.resources import asset
from highhxapp.sync_peer import SnapshotPeer
from highhxapp.mobile_workspace import MobileVault
from highhxapp.sync_transport import TRANSPORT_LIMIT


class RoomHTTPServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address, access, origin, context, peer=None, mobile=None):
        self.access,self.origin,self.context=access,origin,context
        self.peer=peer
        self.mobile=mobile
        self.capacity=BoundedSemaphore(36)
        self.guard=Lock()
        self.activity={}
        super().__init__(address,RoomHandler)

    def get_request(self):
        client,address=super().get_request()
        client.settimeout(8)
        try:return self.context.wrap_socket(client,server_side=True,do_handshake_on_connect=False),address
        except Exception:
            client.close()
            raise

    def process_request(self,request,address):
        if not self.capacity.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:super().process_request(request,address)
        except BaseException:
            self.capacity.release()
            raise

    def process_request_thread(self,request,address):
        try:super().process_request_thread(request,address)
        finally:self.capacity.release()

    def allow(self,address,bucket):
        now=monotonic()
        with self.guard:
            if len(self.activity)>=1000:
                self.activity={key:value for key,value in self.activity.items() if now-value[0]<60}
                if len(self.activity)>=1000:return False
            key=(address,bucket)
            started,count=self.activity.get(key,(now,0))
            if now-started>=60:started,count=now,0
            self.activity[key]=(started,count+1)
            return count < (12 if bucket=="join" else 500)


class RoomHandler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        return

    def respond(self,status,content,media="application/json"):
        body=content.encode()
        self.send_response(status)
        self.send_header("Content-Type",media+"; charset=utf-8")
        self.send_header("Content-Length",str(len(body)))
        self.send_header("Cache-Control","no-store")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data: blob:; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(body)

    def host_ok(self):
        return self.headers.get("Host","").lower()==urlsplit(self.server.origin).netloc.lower()

    def snapshot(self,write=False):
        peer=self.server.peer
        if not peer or not self.host_ok() or not peer.authorized(self.headers):
            return self.respond(401,"{}")
        if not self.server.allow(self.client_address[0],"sync"):
            return self.respond(429,"{}")
        try:
            if write:
                size=int(self.headers.get("Content-Length","0"))
                if self.headers.get("Transfer-Encoding") or not 0<size<=TRANSPORT_LIMIT:
                    return self.respond(413,"{}")
                self.connection.settimeout(30)
                body=self.rfile.read(size)
                if len(body)!=size:return self.respond(400,"{}")
                tag=peer.write(self.headers,body)
                if tag is None:return self.respond(412,"{}")
                payload=b""
            else:
                payload,tag=peer.read()
                if payload is None:return self.respond(404,"{}")
            self.send_response(201 if write else 200)
            self.send_header("Content-Type","application/octet-stream")
            self.send_header("Content-Length",str(len(payload)))
            self.send_header("Cache-Control","no-store")
            self.send_header("ETag",tag)
            self.end_headers()
            if payload:self.wfile.write(payload)
        except ValueError:
            self.respond(400,"{}")

    def do_PUT(self):
        if self.path=="/sync-snapshot":return self.snapshot(True)
        self.respond(404,"{}")

    def do_GET(self):
        if self.path=="/sync-snapshot":return self.snapshot()
        routes={"/":("collaboration_client.html","text/html"),"/room.js":("collaboration_client.js","text/javascript"),
                "/room-entry.js":("collaboration_entry.js","text/javascript"),"/room.css":("collaboration_client.css","text/css")}
        if self.server.mobile:
            routes.update({"/mobile":("mobile_client.html","text/html"),
                           "/mobile.js":("mobile_client.js","text/javascript"),
                           "/mobile.css":("mobile_client.css","text/css"),
                           "/mobile-sw.js":("mobile_sw.js","text/javascript"),
                           "/mobile-icon.svg":("mobile-icon.svg","image/svg+xml"),
                           "/mobile.webmanifest":("mobile.webmanifest","application/manifest+json")})
        route=routes.get(self.path)
        if route and self.host_ok():self.respond(200,asset("frontend/"+route[0]),route[1])
        else:self.respond(404,"{}")

    def mobile(self):
        vault=self.server.mobile
        if not vault or not self.host_ok() or self.headers.get("Origin")!=self.server.origin or self.headers.get("X-HIGHHX-Mobile")!="1":
            return self.respond(403,"{}")
        if not vault.authorized(self.headers.get("Authorization","")):
            return self.respond(401,json.dumps({"error":"Enter the mobile workspace access token."}))
        if not self.server.allow(self.client_address[0],"mobile"):
            return self.respond(429,json.dumps({"error":"Too many mobile requests. Try again shortly."}))
        try:
            size=int(self.headers.get("Content-Length",0))
            if self.headers.get("Transfer-Encoding") or not 0<size<=3500000:raise ValueError("Invalid mobile request size.")
            data=json.loads(self.rfile.read(size))
            if not isinstance(data,dict):raise ValueError("Invalid mobile request.")
            response=vault.action(data)
        except (OSError,ValueError,KeyError,TypeError,AttributeError) as error:
            return self.respond(400,json.dumps({"error":str(error) if isinstance(error,ValueError) else "The mobile operation could not complete."}))
        self.respond(200,json.dumps(response))

    def do_POST(self):
        if self.path=="/mobile-api":return self.mobile()
        if (self.path!="/room" or not self.host_ok() or self.headers.get("Origin")!=self.server.origin
                or self.headers.get("X-HIGHHX-Room")!="1" or self.headers.get("Transfer-Encoding")):
            return self.respond(403,json.dumps({"error":"A same-origin collaboration session is required."}))
        try:
            length=int(self.headers.get("Content-Length","0"))
            if not 0<length<=1100000:raise ValueError("Invalid room request size.")
            data=json.loads(self.rfile.read(length))
            if not isinstance(data,dict):raise ValueError("Invalid room request.")
            bucket="join" if data.get("action")=="join" else "request"
            if not self.server.allow(self.client_address[0],bucket):
                return self.respond(429,json.dumps({"error":"Too many room requests. Try again in a minute."}))
            header=self.headers.get("Authorization","")
            token=header[7:] if header.startswith("Bearer ") else ""
            body=json.dumps(self.server.access.action(data,False,token))
        except (ValueError,TypeError,KeyError,AttributeError) as error:
            return self.respond(400,json.dumps({"error":str(error) if isinstance(error,ValueError) else "Invalid room fields."}))
        except OSError:
            return self.respond(500,json.dumps({"error":"Could not read the collaboration request."}))
        self.respond(200,body)


class CollaborationListener:
    def __init__(self,store):
        self.store=store
        self.server=None
        self.origin=""
        self.failure=""

    def start(self):
        url=os.environ.get("HIGHHX_COLLAB_URL","")
        interface=os.environ.get("HIGHHX_COLLAB_BIND","")
        if not url and not interface:return
        try:
            parsed=urlsplit(url)
            if parsed.scheme!="https" or not parsed.hostname or parsed.username or parsed.password or parsed.path not in ("","/") or parsed.query or parsed.fragment:
                raise ValueError("Set HIGHHX_COLLAB_URL to an HTTPS origin for invitation links.")
            address,port=interface.rsplit(":",1)
            if not address or not 1<=int(port)<=65535:raise ValueError("Set HIGHHX_COLLAB_BIND to an address and port.")
            certificate,key=os.environ.get("HIGHHX_COLLAB_CERT",""),os.environ.get("HIGHHX_COLLAB_KEY","")
            if not certificate or not key:raise ValueError("Set the collaboration TLS certificate and private key paths.")
            context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.minimum_version=ssl.TLSVersion.TLSv1_2
            context.load_cert_chain(certificate,key)
            self.origin=f"https://{parsed.netloc}"
            token=os.environ.get("HIGHHX_PEER_TOKEN")
            peer=SnapshotPeer(self.store.db.path.parent,token) if token else None
            mobile_folder=os.environ.get("HIGHHX_MOBILE_FOLDER","")
            mobile_token=os.environ.get("HIGHHX_MOBILE_TOKEN","")
            mobile=MobileVault(self.store.db.path.parent,mobile_folder,mobile_token) if mobile_folder or mobile_token else None
            self.server=RoomHTTPServer((address,int(port)),self.store,self.origin,context,peer,mobile)
            Thread(target=self.server.serve_forever,name="collaboration-listener",daemon=True).start()
        except (OSError,ValueError) as error:
            self.failure=str(error);self.origin=""

    def close(self):
        if self.server:
            self.server.shutdown();self.server.server_close();self.server=None
