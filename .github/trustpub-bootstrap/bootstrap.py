#!/usr/bin/env python3
"""One-shot setup for a reviewed crates.io Trusted Publishing plan."""
import argparse
import getpass
import json
import os
import re
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

BASE = "https://crates.io/api/v1/trusted_publishing/github_configs"
OWNER = "F000NKKK"
USER_ID = 404347
FIELDS = ("crate", "repository_owner", "repository_name", "workflow_filename", "environment")

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

class Api:
    def __init__(self, token):
        if not token:
            raise ValueError("Missing scoped setup token")
        self.token = token
        self.opener = build_opener(NoRedirect())
        self.last = 0

    def request(self, url, payload=None):
        target = urlsplit(url)
        if target.scheme != "https" or target.netloc != "crates.io" or target.path != urlsplit(BASE).path:
            raise ValueError("Unexpected registry URL")
        time.sleep(max(0, 1.1 - (time.monotonic() - self.last)))
        self.last = time.monotonic()
        headers = {"Authorization": self.token, "User-Agent": "F000NKKK-trustpub-bootstrap/1.0 (https://github.com/F000NKKK)", "Accept": "application/json"}
        data = None
        if payload is not None:
            data = json.dumps(payload).encode()
            headers["Content-Type"] = "application/json"
        with self.opener.open(Request(url, data=data, headers=headers), timeout=30) as reply:
            return json.load(reply)

    def list(self):
        url = BASE + "?" + urlencode({"user_id": USER_ID, "per_page": 100})
        configs = []
        seen = set()
        while url:
            if url in seen:
                raise ValueError("Repeated registry pagination cursor")
            seen.add(url)
            page = self.request(url)
            configs.extend(page["github_configs"])
            next_page = page["meta"]["next_page"]
            if next_page and not next_page.startswith("?"):
                raise ValueError("Unexpected registry pagination URL")
            url = BASE + next_page if next_page else None
        return configs

def key(config):
    return tuple(config[field].casefold() if field == "repository_owner" else config[field] for field in FIELDS)

def load_plan(path):
    plan = json.loads(Path(path).read_text())
    seen = set()
    for item in plan:
        if set(item) != set(FIELDS) or item["repository_owner"] != OWNER:
            raise ValueError("Unexpected plan entry")
        if not re.fullmatch(r"[a-zA-Z0-9_-]+", item["crate"]):
            raise ValueError("Invalid crate name")
        if not re.fullmatch(r"[a-zA-Z0-9_.-]+", item["repository_name"]):
            raise ValueError("Invalid repository name")
        if item["workflow_filename"] != "publish-crates.yml" or item["environment"] != "crates-io":
            raise ValueError("Unexpected workflow or environment")
        if item["crate"] in seen:
            raise ValueError("Duplicate crate in plan")
        seen.add(item["crate"])
    return plan

def run(api, plan, apply):
    existing = {key(config) for config in api.list()}
    pending = [item for item in plan if key(item) not in existing]
    print(f"{len(plan)} planned; {len(plan) - len(pending)} configured; {len(pending)} pending", flush=True)
    for item in pending:
        print(f"{item['crate']} -> {OWNER}/{item['repository_name']} / {item['workflow_filename']}", flush=True)
    if not apply:
        return
    failed = []
    for item in pending:
        try:
            actual = api.request(BASE, {"github_config": item})["github_config"]
            if key(actual) != key(item):
                raise ValueError("Unexpected configuration returned")
            print(f"Configured: {item['crate']}", flush=True)
        except (HTTPError, URLError, TimeoutError, ValueError, KeyError) as error:
            status = f"HTTP {error.code}" if isinstance(error, HTTPError) else type(error).__name__
            print(f"Failed: {item['crate']} ({status})", file=sys.stderr, flush=True)
            failed.append(item["crate"])
            if isinstance(error, HTTPError) and error.code in (401, 403, 429):
                raise ValueError("Authorization or rate limit failure; retry after resolving") from None
    final = {key(config) for config in api.list()}
    missing = [item["crate"] for item in plan if key(item) not in final]
    print(f"Verified {len(plan)-len(missing)}/{len(plan)} mappings")
    if missing:
        raise ValueError("Unverified crates: " + ", ".join(missing))

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plan")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    plan = load_plan(args.plan)
    token = os.environ.get("CRATES_TRUSTPUB_SETUP_TOKEN")
    if not token:
        token = getpass.getpass("Scoped crates.io setup token: ")
    run(Api(token), plan, args.apply)

if __name__ == "__main__":
    try:
        main()
    except (HTTPError, URLError, TimeoutError, ValueError, KeyError) as error:
        # Never echo HTTP response bodies or credentials.
        if isinstance(error, HTTPError):
            print(f"Registry request failed: HTTP {error.code}", file=sys.stderr)
        elif isinstance(error, ValueError):
            print(str(error), file=sys.stderr)
        else:
            print(f"Setup failed: {type(error).__name__}", file=sys.stderr)
        sys.exit(1)
