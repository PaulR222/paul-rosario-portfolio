#!/usr/bin/env python3
"""Scan the index, each outgoing commit, or the checked-out CI revision."""

import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
SCANNER = HERE / "gitleaks"
BLOCKED = re.compile(
    r"(?i)(?:^|/)(?:\.env[^/]*|[^/]+\.env(?:\.[^/]*)?|\.dev\.vars[^/]*|"
    r"\.(?:npmrc|netrc|pgpass)|id_(?:rsa|ed25519|ecdsa|dsa)|"
    r"(?:\.aws|\.ssh|\.vercel|\.wrangler|\.gnupg|\.kube|node_modules)/.*|"
    r"(?:credentials|service[-_]?account|[^/]*firebase-adminsdk)[^/]*\.json|"
    r"[^/]*\.(?:pem|p8|key|p12|pfx|jks|keystore|sqlite\d*|db|dump|har|log|pdf|tfstate)(?:\.\w+)?"
    r")$"
)
ZERO = "0" * 40


def git(*args):
    return subprocess.check_output(["git", *args])


def scan(args, data=None):
    # Use an explicit policy and empty ignore directory, even on branches
    # containing a .gitleaksignore or inline allow comments.
    scanner = str(SCANNER) if SCANNER.is_file() else shutil.which("gitleaks")
    if not scanner:
        sys.exit("Missing Gitleaks. Run scripts/security/install.sh.")
    with tempfile.TemporaryDirectory() as folder:
        report = Path(folder) / "redacted.json"
        result = subprocess.run([
            scanner, *args, "--no-banner", "--redact=100", "--ignore-gitleaks-allow",
            "--config", str(HERE / "gitleaks.toml"), "--gitleaks-ignore-path", folder,
            "--max-archive-depth=2", "--max-decode-depth=3", "--report-path", str(report),
        ], input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if result.returncode:
            for hit in (json.loads(report.read_text()) if report.exists() else [])[:20]:
                print("Blocked", hit["RuleID"], ascii(hit["File"]), "line", hit["StartLine"], file=sys.stderr)
            sys.exit("Secret scan failed. Inspect privately and remove any credentials before publishing.")


def check_tree(revision=None):
    listing = git("ls-tree", "-rz", revision) if revision else git("ls-files", "--stage", "-z")
    for entry in listing.split(b"\0"):
        if not entry:
            continue
        info, path = entry.split(b"\t", 1)
        name = os.fsdecode(path)
        if name == ".env.example":
            oid = info.split()[2 if revision else 1].decode()
            for line in git("cat-file", "blob", oid).splitlines():
                if line.strip() and not line.lstrip().startswith(b"#") and not re.fullmatch(rb"[A-Z][A-Z0-9_]*=", line):
                    sys.exit("Only empty placeholders are allowed in .env.example.")
        elif BLOCKED.search(name):
            sys.exit("Sensitive file type blocked: " + ascii(name))
        if name.startswith("public/") and info.startswith(b"120000 "):
            sys.exit("Symlinks in the public directory are blocked.")


def check_commits(tip, before=None, local=False):
    if not re.fullmatch("[a-f0-9]{40}", tip):
        sys.exit("Expected a commit ID.")
    revisions = [tip]
    if before and before != ZERO and re.fullmatch("[a-f0-9]{40}", before):
        if subprocess.run(["git", "cat-file", "-e", before], capture_output=True).returncode == 0:
            revisions = [before + ".." + tip]
    if local and revisions == [tip]:
        revisions += ["--not", "--remotes"]
    # Scan committed bytes, including intermediate commits removed from the final diff.
    # In CI, rescan all reachable history for secrets on every run.
    history = revisions if local else [tip]
    scan(["git", "--log-opts=" + " ".join(["--full-history", "-m", *history]), "."])
    scan(["stdin"], git("log", "--format=%B", *history))
    check_tree(tip)
    if local or revisions != [tip]:
        for commit in git("rev-list", *revisions).decode().splitlines():
            if commit != tip:
                check_tree(commit)


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "ci"
    if mode == "pre-commit":
        check_tree()
        scan(["git", "--pre-commit", "--staged", "."])
    elif mode == "pre-push":
        for line in sys.stdin:
            _, tip, _, before = line.split()
            if tip != ZERO:
                check_commits(tip, before, local=True)
    elif mode == "ci":
        check_commits(git("rev-parse", "HEAD").decode().strip(), os.getenv("BASE_SHA"))
    else:
        sys.exit("Unknown scan mode")
    print("Secret and private-file checks passed.")
