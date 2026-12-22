#!/usr/bin/env python3
"""Publish exact committed Cargo versions, respecting registry backoff."""
import argparse
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

REGISTRY = "https://crates.io"
TOKEN_ENDPOINT = REGISTRY + "/api/v1/trusted_publishing/tokens"
USER_AGENT = "F000NKKK-crates-publish/1.0 (https://github.com/F000NKKK)"
RATE_LIMIT = re.compile(r"(?:status|HTTP)\s+429\b|429\s+too many requests|too many requests", re.IGNORECASE)
DATE = r"(?:[A-Za-z]{3},\s+\d{1,2}\s+[A-Za-z]{3}\s+\d{4}\s+\d{2}:\d{2}:\d{2}\s+(?:GMT|UTC|[+-]\d{4}))"
HINT = re.compile(r"retry-after\s*:\s*(\d+|" + DATE + r")|try again after\s+(" + DATE + r")", re.IGNORECASE)
EXISTS = re.compile(r"already (?:uploaded|exists on crates\.io)", re.IGNORECASE)
TOKEN_EXPIRED = re.compile(r"(?:status|HTTP)\s+401\b|401\s+unauthorized|expired token", re.IGNORECASE)

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

OPENER = build_opener(NoRedirect())

def retry_delay(value, now):
    if not value:
        return None
    if value.isascii() and value.isdigit():
        return int(value)
    try:
        date = parsedate_to_datetime(value)
        if date.tzinfo is None:
            date = date.replace(tzinfo=timezone.utc)
        return max(0, math.ceil((date - now).total_seconds()))
    except (ValueError, TypeError, OverflowError):
        return None

def backoff(text, attempt, *, header=None, now=None):
    now = now or datetime.now(timezone.utc)
    values = [header] + [m.group(1) or m.group(2) for m in HINT.finditer(text)]
    delays = [d for value in values if (d := retry_delay(value, now)) is not None]
    # Do not shorten a registry-provided delay. If none is available, wait
    # conservatively rather than sending another immediate request.
    return max(delays) + 1 if delays else min(60 * 2 ** min(attempt, 4), 900)

def pause(seconds, deadline):
    if time.monotonic() + seconds >= deadline:
        raise RuntimeError(f"Registry requests a {seconds}s cooldown beyond this job's remaining budget; resume the same versions later")
    print(f"Registry cooldown: waiting {seconds}s before trying again.", flush=True)
    time.sleep(seconds)

def get_json(url, deadline, *, method="GET", headers=None, payload=None, not_found=False):
    for attempt in range(10):
        data = None if payload is None else json.dumps(payload).encode()
        h = {"Accept":"application/json","User-Agent":USER_AGENT,**(headers or {})}
        if data is not None:
            h["Content-Type"]="application/json"
        try:
            with OPENER.open(Request(url, data=data, headers=h, method=method), timeout=30) as reply:
                return json.load(reply) if method != "DELETE" else None
        except HTTPError as error:
            if error.code == 404 and not_found:
                return None
            if error.code != 429:
                raise RuntimeError(f"Registry/identity request returned HTTP {error.code}") from None
            # Only use the header/body to calculate the delay; never print them.
            detail = error.read(8192).decode("utf-8", "replace")
            pause(backoff(detail, attempt, header=error.headers.get("Retry-After")), deadline)
        except URLError:
            raise RuntimeError("Registry/identity request failed") from None
    raise RuntimeError("Registry rate-limit retry budget exhausted")

def index_url(name):
    name = name.lower()
    if len(name) == 1: prefix = "1"
    elif len(name) == 2: prefix = "2"
    elif len(name) == 3: prefix = "3/" + name[0]
    else: prefix = name[:2] + "/" + name[2:4]
    return f"https://index.crates.io/{prefix}/{name}"

def registry_state(name, version, deadline):
    url = index_url(name)
    for attempt in range(10):
        try:
            with OPENER.open(Request(url, headers={"User-Agent":USER_AGENT,"Cache-Control":"no-cache"}),timeout=30) as reply:
                rows = (json.loads(line) for line in reply if line.strip())
                found = next((row for row in rows if row["vers"] == version), None)
                if found is None: return False
                if found.get("yanked"): raise RuntimeError(f"{name}@{version} is yanked; a published version cannot be overwritten")
                return True
        except HTTPError as error:
            if error.code == 404: return False
            if error.code != 429: raise RuntimeError(f"Index lookup for {name} returned HTTP {error.code}") from None
            pause(backoff("", attempt, header=error.headers.get("Retry-After")), deadline)
        except URLError:
            raise RuntimeError(f"Index lookup for {name} failed") from None
    raise RuntimeError("Index rate-limit retry budget exhausted")

def acquire_token(deadline):
    # The runner supplies this short-lived identity endpoint to jobs with
    # id-token: write. Do not fetch arbitrary URLs or follow redirects.
    url = urlsplit(os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"])
    if url.scheme != "https" or not url.hostname or not url.hostname.endswith(".actions.githubusercontent.com") or url.username or url.password:
        raise RuntimeError("Unexpected GitHub OIDC endpoint")
    query = [(k,v) for k,v in parse_qsl(url.query,keep_blank_values=True) if k != "audience"]
    query.append(("audience","crates.io"))
    url = urlunsplit(url._replace(query=urlencode(query)))
    jwt = get_json(url, deadline, headers={"Authorization":"Bearer "+os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]})["value"]
    if not jwt or any(c in jwt for c in "\r\n"):
        raise RuntimeError("Invalid GitHub OIDC response")
    if os.environ.get("GITHUB_ACTIONS") == "true": print("::add-mask::"+jwt, flush=True)
    token = get_json(TOKEN_ENDPOINT,deadline,method="POST",payload={"jwt":jwt})["token"]
    if not token or any(c in token for c in "\r\n"):
        raise RuntimeError("Invalid crates.io temporary token")
    if os.environ.get("GITHUB_ACTIONS") == "true": print("::add-mask::"+token, flush=True)
    return token

def revoke_token(token):
    try:
        get_json(TOKEN_ENDPOINT,time.monotonic()+15,method="DELETE",headers={"Authorization":"Bearer "+token})
    except (RuntimeError,KeyError):
        # The token still expires automatically; never prolong the release
        # or print a credential because its cleanup failed.
        print("Temporary token revocation could not be confirmed; it will expire automatically.",file=sys.stderr)

def clean_env(token=None):
    env = dict(os.environ)
    for k in ("ACTIONS_ID_TOKEN_REQUEST_URL","ACTIONS_ID_TOKEN_REQUEST_TOKEN","CARGO_REGISTRY_TOKEN","CARGO_REGISTRIES_CRATES_IO_TOKEN"):
        env.pop(k,None)
    if token: env["CARGO_REGISTRY_TOKEN"]=token
    return env

def metadata(workspace, names):
    raw=subprocess.check_output(["cargo","metadata","--locked","--no-deps","--format-version","1"],cwd=workspace,env=clean_env(),text=True)
    meta=json.loads(raw)
    members=set(meta["workspace_members"])
    eligible={p["name"]:p for p in meta["packages"] if p["id"] in members and (p["publish"] is None or "crates-io" in p["publish"])}
    if not names or len(names)!=len(set(names)) or any(not re.fullmatch(r"[A-Za-z0-9_-]+", n) or n not in eligible for n in names):
        raise RuntimeError("Select distinct, public workspace crates explicitly")
    return {n:eligible[n]["version"] for n in names}

def cargo_publish(workspace, pending, *, dry_run, token=None):
    args=["cargo","publish","--locked","--registry","crates-io"]
    if dry_run: args.append("--dry-run")
    for name in pending: args += ["-p",name]
    result=subprocess.run(args,cwd=workspace,env=clean_env(token),stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,errors="replace")
    output=result.stdout.replace(token,"[REDACTED]") if token else result.stdout
    print(output, end="" if output.endswith("\n") else "\n", flush=True)
    return result.returncode,output

def wait_for_index(versions, deadline):
    # Cargo can return success before the sparse index has propagated.
    # Once the upload succeeded, only read the index; never upload again.
    deadline = min(deadline, time.monotonic() + 300)
    pending = dict(versions)
    for delay in (0, 5, 10, 20, 40, 60, 60, 60):
        if time.monotonic() + delay >= deadline:
            break
        if delay:
            print(f"Waiting for {len(pending)} published version(s) to appear in the index.", flush=True)
            pause(delay, deadline)
        for name, version in list(pending.items()):
            if time.monotonic() >= deadline:
                break
            if registry_state(name, version, deadline):
                del pending[name]
        if not pending:
            return
    missing = ", ".join(f"{name}@{version}" for name, version in pending.items())
    raise RuntimeError(f"Cargo returned success but the index has not confirmed {missing}; resume the same versions")


def publish(workspace, versions, *, dry_run, deadline):
    attempt=0
    while True:
        if time.monotonic() >= deadline: raise RuntimeError("Publication budget expired; resume the same versions")
        pending=[name for name,version in versions.items() if not registry_state(name,version,deadline)]
        print(f"{len(versions)-len(pending)}/{len(versions)} already present; {len(pending)} pending.",flush=True)
        if not pending: return
        token=None
        started=time.monotonic()
        try:
            if not dry_run: token=acquire_token(deadline)
            status,out=cargo_publish(workspace,pending,dry_run=dry_run,token=token)
        finally:
            if token: revoke_token(token)
        if status==0:
            if dry_run:return
            wait_for_index(versions, deadline)
            return
        attempt+=1
        if attempt>10: raise RuntimeError("Publication retry budget exhausted")
        if RATE_LIMIT.search(out):
            pause(backoff(out,attempt-1),deadline)
            continue
        if EXISTS.search(out) and any(registry_state(n,versions[n],deadline) for n in pending):
            continue
        if not dry_run and TOKEN_EXPIRED.search(out) and time.monotonic()-started>=25*60:
            # A long publish can outlive a temporary token. Exchange a fresh
            # assertion and re-read the index; do not retry an early auth error.
            continue
        raise RuntimeError("Cargo publish failed for a non-rate-limit reason; inspect the preceding diagnostic")

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace",default=".")
    parser.add_argument("--selection",required=True)
    parser.add_argument("--dry-run",action="store_true")
    args=parser.parse_args()
    names=Path(args.selection).read_text().splitlines()
    versions=metadata(args.workspace,names)
    publish(args.workspace,versions,dry_run=args.dry_run,deadline=time.monotonic()+75*60)

if __name__=="__main__":
    try: main()
    except (RuntimeError,KeyError,ValueError,OSError,subprocess.CalledProcessError) as err:
        # Never echo credential-bearing raw responses.
        print(str(err) if isinstance(err,RuntimeError) else f"Publication failed: {type(err).__name__}",file=sys.stderr)
        sys.exit(1)
