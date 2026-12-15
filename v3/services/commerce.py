"""Server-side only. WSGI requires a trusted authentication middleware for account requests."""
import hashlib
import json
import os
import secrets
import sqlite3
import time
from contextlib import closing
from dataclasses import dataclass
from typing import Protocol

PLANS = ("Free", "Pro", "Premium", "Lifetime")
ROUTES = {"account", "subscriptions", "restore", "invoices", "license", "trial", "cancel",
          "refund", "promotion", "flags", "checkout"}


@dataclass(frozen=True)
class Policy:
    enabled: bool = False
    gates: tuple = ()
    flags: tuple = ()

    @classmethod
    def environment(cls):
        if os.getenv("HIGHHX_MONETIZATION") != "enabled":
            return cls()
        gates=json.loads(os.getenv("HIGHHX_PLAN_GATES","{}"))
        flags=json.loads(os.getenv("HIGHHX_FEATURE_FLAGS","{}"))
        if set(gates.values())-set(PLANS) or any(type(value)!=bool for value in flags.values()):
            raise ValueError("Invalid entitlement policy")
        return cls(True,tuple(gates.items()),tuple(flags.items()))

    def permits(self,feature,plan="Free"):
        if not self.enabled:
            return True
        return dict(self.flags).get(feature,True) and PLANS.index(plan)>=PLANS.index(dict(self.gates).get(feature,"Free"))


class Provider(Protocol):
    def checkout(self,account,plan,request_id,coupon): ...
    def cancel(self,reference,request_id): ...
    def refund(self,reference,request_id): ...
    def restore(self,account): ...


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


class Ledger:
    def __init__(self,path):
        self.path=path
        with closing(self.connect()) as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS grants(
                    provider TEXT, reference TEXT, account TEXT, plan TEXT, until_time INTEGER,
                    state TEXT, updated INTEGER, PRIMARY KEY(provider,reference));
                CREATE INDEX IF NOT EXISTS by_account ON grants(account);
                CREATE TABLE IF NOT EXISTS events(provider TEXT,id TEXT,created INTEGER,PRIMARY KEY(provider,id));
                CREATE TABLE IF NOT EXISTS invoices(provider TEXT, id TEXT, account TEXT, amount INTEGER,
                    currency TEXT, state TEXT, created INTEGER, PRIMARY KEY(provider,id));
                CREATE TABLE IF NOT EXISTS promotions(code TEXT PRIMARY KEY,plan TEXT,days INTEGER,expires INTEGER,uses INTEGER);
                CREATE TABLE IF NOT EXISTS redeemed(account TEXT,code TEXT,PRIMARY KEY(account,code));
                CREATE TABLE IF NOT EXISTS licenses(hash TEXT PRIMARY KEY,account TEXT,plan TEXT,expires INTEGER,revoked INTEGER DEFAULT 0);
            """)

    def connect(self):
        db=sqlite3.connect(self.path,timeout=6)
        db.row_factory=sqlite3.Row
        return db

    def grant(self,db,provider,ref,account,plan,end,state,stamp):
        if not account or not ref or plan not in PLANS or state not in ("active","canceled","refunded","expired"):
            raise ValueError("Invalid grant")
        if state=="active" and not end and plan!="Lifetime":
            raise ValueError("A renewable plan requires an expiration")
        db.execute("""INSERT INTO grants VALUES (?,?,?,?,?,?,?)
            ON CONFLICT(provider,reference) DO UPDATE SET plan=excluded.plan,until_time=excluded.until_time,
            state=excluded.state,updated=excluded.updated WHERE grants.account=excluded.account
            AND grants.state!='refunded' AND (excluded.updated>grants.updated OR
            (excluded.updated=grants.updated AND excluded.state!='active'))""",
            (provider,ref,account,plan,end,state,stamp))

    def offer(self,code,plan,days,expires,uses):
        if plan not in PLANS[1:3] or min(days,uses)<1 or len(code)<8:raise ValueError("Invalid offer")
        with closing(self.connect()) as db,db:
            db.execute("INSERT INTO promotions VALUES(?,?,?,?,?)",(digest(code),plan,days,expires,uses))

    def issue(self,account,plan,expires=0):
        if not account or plan not in PLANS[1:] or (not expires and plan!="Lifetime"):raise ValueError("Invalid license")
        code=secrets.token_urlsafe(32)
        with closing(self.connect()) as db,db:
            db.execute("INSERT INTO licenses(hash,account,plan,expires) VALUES(?,?,?,?)",(digest(code),account,plan,expires))
        return code

    def revoke(self,code):
        with closing(self.connect()) as db,db:
            db.execute("UPDATE licenses SET revoked=1 WHERE hash=?",(digest(code),))
            db.execute("UPDATE grants SET state='refunded' WHERE provider='license' AND reference=?",(digest(code),))

    def redeem(self,account,action,code=""):
        now=int(time.time())
        with closing(self.connect()) as db,db:
            db.execute("BEGIN IMMEDIATE")
            if action=="trial":
                ref=digest("trial:"+account)
                db.execute("INSERT INTO redeemed VALUES (?,?)",(account,ref))
                plan,end="Pro",now+14*86400
            elif action=="promotion":
                hashed=digest(code)
                promo=db.execute("SELECT * FROM promotions WHERE code=? AND expires>? AND uses>0",(hashed,now)).fetchone()
                if not promo:raise ValueError("Expired or invalid promotion")
                db.execute("INSERT INTO redeemed VALUES (?,?)",(account,hashed))
                db.execute("UPDATE promotions SET uses=uses-1 WHERE code=?",(hashed,))
                ref=digest(account+hashed)
                plan,end=promo["plan"],now+promo["days"]*86400
            elif action=="license":
                ref=digest(code)
                row=db.execute("SELECT * FROM licenses WHERE account=? AND hash=? AND revoked=0 AND (expires=0 OR expires>?)",
                               (account,ref,now)).fetchone()
                if not row:raise ValueError("Invalid license")
                plan,end=row["plan"],row["expires"]
            else:raise ValueError("Unknown redemption")
            self.grant(db,action,ref,account,plan,end,"active",now)

    def account(self,account,policy):
        with closing(self.connect()) as db:
            rows=[dict(r) for r in db.execute("SELECT provider,plan,state,until_time FROM grants WHERE account=?",(account,))]
            invoices=[dict(r) for r in db.execute("SELECT * FROM invoices WHERE account=? ORDER BY created DESC LIMIT 200",(account,))]
        valid=[r["plan"] for r in rows if r["state"]=="active" and (not r["until_time"] or r["until_time"]>time.time())]
        plan=max(["Free",*valid],key=PLANS.index)
        return dict(plan=plan,subscriptions=rows,invoices=invoices,
                    features={f:policy.permits(f,plan) for f in dict(policy.gates+policy.flags)})

    def event(self,provider,event):
        with closing(self.connect()) as db,db:
            if not db.execute("INSERT OR IGNORE INTO events VALUES(?,?,?)",(provider,event["id"],event["created"])).rowcount:return
            if "invoice" in event:
                inv=event["invoice"]
                db.execute("""INSERT INTO invoices VALUES(?,?,?,?,?,?,?) ON CONFLICT(provider,id) DO UPDATE SET
                    state=excluded.state,amount=excluded.amount,created=excluded.created WHERE excluded.created>=invoices.created""",
                    (provider,inv["id"],event["account"],inv["amount"],inv["currency"],inv["state"],event["created"]))
            if "plan" in event:
                self.grant(db,provider,event["reference"],event["account"],event["plan"],event["end"],event["state"],event["created"])


class Stripe:
    """Load the official SDK only inside a configured direct-distribution service."""
    def __init__(self):
        import stripe
        self.sdk=stripe
        self.client=stripe.StripeClient(os.environ["STRIPE_SECRET_KEY"]).v1
        self.prices=json.loads(os.environ["HIGHHX_STRIPE_PRICES"])
        self.base=os.environ["HIGHHX_CHECKOUT_RETURN"]
        if not self.base.startswith("https://"):raise ValueError("HTTPS return required")

    def checkout(self,account,plan,request_id,coupon):
        if plan not in PLANS[1:]:raise ValueError("Invalid plan")
        recurring=plan!="Lifetime"
        metadata={"account":account,"plan":plan}
        params={"mode":"subscription" if recurring else "payment","metadata":metadata,
                "line_items":[{"quantity":1,"price":self.prices[plan]}],
                "success_url":self.base,"cancel_url":self.base,"allow_promotion_codes":True}
        params["subscription_data" if recurring else "payment_intent_data"]={"metadata":metadata}
        return {"url":self.client.checkout.sessions.create(params,options={"idempotency_key":request_id}).url}

    def cancel(self,reference,request_id):
        self.client.subscriptions.update(reference,{"cancel_at_period_end":True},options={"idempotency_key":request_id})
        return {"cancelAtPeriodEnd":True}

    def refund(self,reference,request_id):
        receipt=self.client.refunds.create({"payment_intent":reference},options={"idempotency_key":request_id})
        return {"status":receipt.status}

    def parse(self,obj,kind,stamp,identity):
        meta=obj.get("metadata",{})
        if kind.startswith("invoice."):
            meta=(obj.get("parent") or {}).get("subscription_details",{}).get("metadata",{}) or obj.get("subscription_details",{}).get("metadata",{})
        if not meta.get("account"):return None
        row={"id":identity,"created":stamp,"account":meta["account"]}
        if kind.startswith("invoice."):
            row["invoice"]=dict(id=obj["id"],amount=obj["amount_paid"],currency=obj["currency"],state=obj["status"])
        elif kind.startswith("customer.subscription."):
            item=obj["items"]["data"][0]
            plan=next((k for k,v in self.prices.items() if item["price"]["id"]==v),None)
            row.update(reference=obj["id"],plan=plan,end=item.get("current_period_end") or obj.get("current_period_end"),
                       state="active" if obj["status"] in ("active","trialing") else "canceled")
        elif kind=="checkout.session.completed" and obj.get("payment_status")=="paid" and meta.get("plan")=="Lifetime":
            row.update(reference=obj["payment_intent"],plan="Lifetime",end=0,state="active",
                       invoice=dict(id=obj["payment_intent"],amount=obj["amount_total"],currency=obj["currency"],state="paid"))
        elif kind=="charge.refunded" and obj["refunded"] and meta.get("plan")=="Lifetime":
            row.update(reference=obj["payment_intent"],plan="Lifetime",end=0,state="refunded",
                       invoice=dict(id=obj["payment_intent"],amount=0,currency=obj["currency"],state="refunded"))
        else:return None
        return row

    def webhook(self,raw,signature):
        event=self.sdk.Webhook.construct_event(raw,signature,os.environ["STRIPE_WEBHOOK_SECRET"],tolerance=300)
        return self.parse(event["data"]["object"],event["type"],event["created"],event["id"])

    def restore(self,account):
        stamp=int(time.time())
        for sub in self.client.subscriptions.list({"status":"all","limit":100}).auto_paging_iter():
            if sub.metadata.get("account")==account:
                yield self.parse(sub,"customer.subscription.updated",stamp,"restore:"+sub.id+":"+str(stamp))


def application(environ,start_response):
    def respond(code,data):
        start_response(code,[("Content-Type","application/json"),("Cache-Control","no-store")])
        return [json.dumps(data).encode()]
    policy=Policy.environment()
    if not policy.enabled:return respond("404 Not Found",{})
    route=environ["PATH_INFO"]
    if environ["REQUEST_METHOD"]!="POST" or environ.get("wsgi.url_scheme")!="https":return respond("403 Forbidden",{})
    try:
        n=int(environ.get("CONTENT_LENGTH") or 0)
        if n<0 or n>1048576:return respond("413 Payload Too Large",{})
        raw=environ["wsgi.input"].read(n)
        ledger=Ledger(os.environ["HIGHHX_LEDGER"])
        if route=="/webhooks/stripe":
            event=Stripe().webhook(raw,environ.get("HTTP_STRIPE_SIGNATURE",""))
            if event:ledger.event("stripe",event)
            return respond("200 OK",{})
        action=route.removeprefix("/billing/")
        if action not in ROUTES or route!="/billing/"+action:return respond("404 Not Found",{})
        account=environ.get("REMOTE_USER")
        if not account or environ.get("highhx.csrf_verified") is not True:return respond("403 Forbidden",{})
        data=json.loads(raw or b"{}")
        if action in ("promotion","license","trial"):ledger.redeem(account,action,data.get("code",""))
        if action=="restore":
            for event in Stripe().restore(account):
                if event:ledger.event("stripe",event)
        if action in ("cancel","refund","checkout"):
            service=Stripe()
            rid=digest(json.dumps([account,action,data],sort_keys=True))
            if action=="checkout":return respond("200 OK",service.checkout(account,data["plan"],rid,None))
            reference=data["reference"]
            with closing(ledger.connect()) as db:
                if not db.execute("SELECT 1 FROM grants WHERE account=? AND provider='stripe' AND reference=?",(account,reference)).fetchone():
                    return respond("403 Forbidden",{})
            if action=="refund" and environ.get("highhx.refund_approved") is not True:return respond("403 Forbidden",{})
            return respond("200 OK",getattr(service,action)(reference,rid))
        return respond("200 OK",ledger.account(account,policy))
    except (ValueError,TypeError,sqlite3.IntegrityError):
        return respond("400 Bad Request",{"error":"Invalid or duplicate operation"})
    except Exception:
        return respond("503 Service Unavailable",{"error":"Billing provider unavailable"})
