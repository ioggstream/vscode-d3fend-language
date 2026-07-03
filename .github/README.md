# Github Workflows Instructions

Github workflows must be secured with zizmor.
Actions must be pinned to a specific commit SHA (not a tag) to avoid supply chain attacks.

Consider having a grace period of 1-2 weeks before updating the pinned SHA to a newer version of the action, to allow time for security reviews and testing.

Resolve tag SHAs with `git ls-remote` (checkout v4.3.1, setup-python v5.6.0, setup-node v4.4.0, upload-artifact v4.6.2, create-pull-request v7.0.11) and pinned
  node:22-alpine by digest in Dockerfile/docker-compose. 
  
zizmor inline suppressions must START
the comment: `# zizmor: ignore[rule] explanation` —
  a `# v4.4.0; zizmor: ignore[...]` prefix is not recognized.
