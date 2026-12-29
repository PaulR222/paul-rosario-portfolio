# Security for this public repository

Treat every commit, branch, pull request and build log as public. Keep credentials in the hosting provider’s server-side secrets or in ignored local files. Keep the example environment file empty except for comments and variable names. Do not put server values in browser variables, Next.js configuration exports, screenshots or logs.

## Before pushing

On a trusted checkout, run the following once per clone and again after reviewing changes to the installer or scanner policy.

    scripts/security/install.sh

The macOS and Linux installer checks the Gitleaks download against its pinned SHA-256 digest. It places the scanner and a copy of the policy under Git’s hooks directory. Existing unrelated hooks are left alone. The commit hook checks staged content. The push hook scans outgoing commits and their messages, including changes removed again before the final commit. Use a GitHub-provided noreply commit email to keep personal addresses out of new commits.

Resolve a warning locally before pushing. For a false positive, use a narrow expression and file match in the scanner policy and test the change. Avoid broad exclusions. Never paste a flagged value into a PR or issue.

## Checks on GitHub and Vercel

GitHub push protection covers supported patterns. The Website security workflow runs after pushes and on pull requests. It scans Git history, checks dependency advisories and builds with synthetic server credentials. High and critical advisories fail the dependency job. These jobs have read-only repository access and receive no production credentials. Review changes to build scripts, dependencies and workflows before authorizing external contributions.

Direct pushes can deploy before the GitHub jobs finish. The Vercel build separately checks public assets and rendered output for known server values and verifies the encrypted download on the primary production site. Other deployments without the key keep the download locked. A failed build blocks that deployment. Run the synthetic build check locally with the following command.

    node scripts/security/test-build.mjs

## Updating the gated download

Keep the original PDF outside the checkout. Supply PORTFOLIO_RESUME_KEY as a separate, random 32-byte hex secret via a trusted environment. Use the same secret in production. Keep a private recovery copy in a password manager when provisioning a new key. To replace the download, run the command below and commit only the ciphertext. Coordinate key rotation with the corresponding file update.

    node scripts/encrypt-resume.mjs /path/outside/checkout/document.pdf

## Responding to exposure

If a credential reaches GitHub, revoke or rotate it at the provider immediately. Review provider usage and access logs, replace the deployed secret, and verify the new deployment. Removing a file from the latest commit leaves earlier history, forks and clones intact. Use private vulnerability reporting on the Security tab to report a problem without publishing sensitive details.
