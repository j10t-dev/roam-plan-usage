#!/bin/bash
# Puts ChatGPT's usage into the folder Plan usage reads, asked through CLIProxyAPI with the sign-in it holds: its
# management API sends one request and fills in the token itself, so this script never sees it. Limits, times, the
# plan's name and its credits are kept of the answer; nothing that names the account.
set -euo pipefail

folder=/run/plan-usage
management="${CLIPROXYAPI_URL:?}/v0/management"

# The management key goes to curl on its standard input, where no list of processes shows it.
ask() {
  jq -r '"header = \"Authorization: Bearer \(.management_key)\""' "$CREDENTIALS_DIRECTORY/keys.json" |
    curl --silent --show-error --fail --max-time 30 --config - "$@"
}

credential=$(ask "$management/auth-files" | jq -er 'first(.files[] | select(.provider == "codex" and .disabled == false)).auth_index')
request=$(jq -nc --arg credential "$credential" '{
  auth_index: $credential,
  method: "GET",
  url: "https://chatgpt.com/backend-api/wham/usage",
  header: {Authorization: "Bearer $TOKEN$", Accept: "application/json", "User-Agent": "roam-plan-usage"}
}')
new=$(mktemp "$folder/.chatgpt.XXXXXX")
trap 'rm -f "$new"' EXIT
ask --json "$request" "$management/api-call" | jq -ce '
  def window: if . == null then null else {used_percent, limit_window_seconds, reset_at, reset_after_seconds} end;
  def limit: if . == null then null else {primary_window: (.primary_window | window), secondary_window: (.secondary_window | window)} end;
  if .status_code != 200 then error("ChatGPT answered \(.status_code)") else .body | fromjson end
  | {readAt: (now | floor), answer: {
      plan_type,
      rate_limit: (.rate_limit | limit),
      code_review_rate_limit: (.code_review_rate_limit | limit),
      credits: (.credits | if . == null then null else {balance, has_credits, unlimited} end),
      rate_limit_reset_credits: (.rate_limit_reset_credits | if . == null then null else
        {available_count, credits: [.credits[]? | {status, title, expires_at}]} end),
      additional_rate_limits: [.additional_rate_limits[]? | {limit_name, rate_limit: (.rate_limit | limit)}]
    }}' >"$new"
chmod 644 "$new"
mv "$new" "$folder/chatgpt.json"
