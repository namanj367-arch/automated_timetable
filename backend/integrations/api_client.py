"""Reusable HTTP client for external university APIs with pagination, retries, and validation."""

from dataclasses import dataclass
import logging
import time
from typing import Any, Iterator

from django.conf import settings
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

logger = logging.getLogger("integrations.api_client")


class ExternalApiError(Exception):
    """Base exception for external university API integration errors."""


class ApiConfigurationError(ExternalApiError):
    """Raised when an external API endpoint URL is missing or invalid."""


class ApiConnectionError(ExternalApiError):
    """Raised on HTTP, timeout, or network connection failures."""


class ApiResponseValidationError(ExternalApiError):
    """Raised when an API response has invalid JSON or an unexpected structure."""


@dataclass
class ApiPage:
    """Validated single page returned from a paginated external API."""

    records: list[dict[str, Any]]
    count: int | None
    limit: int
    offset: int
    has_more: bool


def get_configured_api_url(setting_key: str) -> str:
    """Retrieve a configured external API URL from Django settings."""
    api_config = getattr(settings, "EXTERNAL_APIS", {})
    url = (api_config.get(setting_key) or "").strip()
    if not url:
        raise ApiConfigurationError(
            f"External API URL '{setting_key}' is not configured in settings.EXTERNAL_APIS."
        )
    return url


class ExternalApiClient:
    """Reusable HTTP GET client supporting retries, timeouts, rate limiting, and dynamic pagination."""

    def __init__(
        self,
        timeout: int | float | None = None,
        max_retries: int = 3,
        backoff_factor: float = 0.5,
        rate_limit_delay: float = 0.0,
    ) -> None:
        configured_timeout = getattr(settings, "EXTERNAL_APIS", {}).get("REQUEST_TIMEOUT", 30)
        self.timeout = float(timeout if timeout is not None else configured_timeout)
        self.rate_limit_delay = max(0.0, float(rate_limit_delay))
        self.session = self._build_session(max_retries=max_retries, backoff_factor=backoff_factor)

    @staticmethod
    def _build_session(max_retries: int, backoff_factor: float) -> requests.Session:
        session = requests.Session()
        retry_strategy = Retry(
            total=max_retries,
            connect=max_retries,
            read=max_retries,
            status=max_retries,
            backoff_factor=backoff_factor,
            status_forcelist=(429, 500, 502, 503, 504),
            allowed_methods=frozenset(["GET"]),
            raise_on_status=False,
        )
        adapter = HTTPAdapter(max_retries=retry_strategy)
        session.mount("https://", adapter)
        session.mount("http://", adapter)
        session.headers.update({"Accept": "application/json"})
        return session

    def fetch_page(
        self,
        url: str,
        limit: int = 500,
        offset: int = 0,
        params: dict[str, Any] | None = None,
    ) -> ApiPage:
        """Fetch and validate a single paginated response from an external API."""
        if not url or not url.strip():
            raise ApiConfigurationError("Target API URL must not be empty.")

        query_params = dict(params or {})
        query_params["limit"] = limit
        query_params["offset"] = offset

        logger.info("Fetching %s (limit=%s, offset=%s)", url, limit, offset)
        try:
            response = self.session.get(url, params=query_params, timeout=self.timeout)
        except requests.RequestException as exc:
            logger.error("Network error fetching %s: %s", url, exc)
            raise ApiConnectionError(f"Request to {url} failed: {exc}") from exc

        if not (200 <= response.status_code < 300):
            body_preview = response.text[:300] if response.text else ""
            logger.error("HTTP %s from %s: %s", response.status_code, url, body_preview)
            raise ApiConnectionError(
                f"HTTP {response.status_code} received from {url}: {body_preview}"
            )

        try:
            payload = response.json()
        except ValueError as exc:
            logger.error("Invalid JSON from %s: %s", url, exc)
            raise ApiResponseValidationError(f"Invalid JSON response from {url}: {exc}") from exc

        return self._parse_paginated_payload(url, payload, requested_limit=limit, requested_offset=offset)

    @staticmethod
    def _parse_paginated_payload(
        url: str,
        payload: Any,
        requested_limit: int,
        requested_offset: int,
    ) -> ApiPage:
        """Validate pagination structure and extract records without assuming fixed counts."""
        if isinstance(payload, dict):
            if "results" not in payload:
                raise ApiResponseValidationError(
                    f"Unexpected dict response from {url}: missing 'results' key. Keys: {list(payload.keys())}"
                )

            results = payload["results"]
            if not isinstance(results, list):
                raise ApiResponseValidationError(
                    f"Invalid 'results' type from {url}: expected list, got {type(results).__name__}"
                )

            for idx, item in enumerate(results):
                if not isinstance(item, dict):
                    raise ApiResponseValidationError(
                        f"Invalid record at index {idx} from {url}: expected dict, got {type(item).__name__}"
                    )

            # Offset/limit pagination (count, limit, offset, results)
            if "count" in payload:
                count = payload["count"]
                if not isinstance(count, int) or count < 0:
                    raise ApiResponseValidationError(
                        f"Invalid 'count' value from {url}: {count!r}"
                    )
                actual_limit = payload.get("limit", requested_limit)
                actual_offset = payload.get("offset", requested_offset)
                if not isinstance(actual_limit, int) or actual_limit <= 0:
                    actual_limit = requested_limit
                if not isinstance(actual_offset, int) or actual_offset < 0:
                    actual_offset = requested_offset

                next_offset = actual_offset + len(results)
                has_more = len(results) > 0 and next_offset < count
                if payload.get("next"):
                    has_more = True

                return ApiPage(
                    records=results,
                    count=count,
                    limit=actual_limit,
                    offset=actual_offset,
                    has_more=has_more,
                )

            # Fallback for cursor/link-only pagination with next
            if "next" in payload:
                return ApiPage(
                    records=results,
                    count=None,
                    limit=requested_limit,
                    offset=requested_offset,
                    has_more=bool(payload.get("next")) and len(results) > 0,
                )

            raise ApiResponseValidationError(
                f"Unrecognized pagination structure from {url}. Keys: {list(payload.keys())}"
            )

        if isinstance(payload, list):
            for idx, item in enumerate(payload):
                if not isinstance(item, dict):
                    raise ApiResponseValidationError(
                        f"Invalid record at index {idx} from {url}: expected dict, got {type(item).__name__}"
                    )
            return ApiPage(
                records=payload,
                count=len(payload),
                limit=len(payload),
                offset=0,
                has_more=False,
            )

        raise ApiResponseValidationError(
            f"Unexpected top-level JSON type from {url}: {type(payload).__name__}"
        )

    def iter_pages(
        self,
        url: str,
        page_size: int = 500,
        params: dict[str, Any] | None = None,
    ) -> Iterator[ApiPage]:
        """Yield all validated pages dynamically until all records are retrieved."""
        offset = 0
        while True:
            page = self.fetch_page(url=url, limit=page_size, offset=offset, params=params)
            yield page

            if not page.has_more:
                break

            if not page.records:
                logger.warning(
                    "Stopping pagination for %s at offset=%s: received empty page despite has_more=True",
                    url,
                    offset,
                )
                break

            next_offset = page.offset + len(page.records)
            if next_offset <= offset:
                raise ApiResponseValidationError(
                    f"Pagination did not advance for {url} (offset={offset}, next_offset={next_offset})."
                )
            offset = next_offset

            if self.rate_limit_delay > 0:
                time.sleep(self.rate_limit_delay)

    def fetch_all(
        self,
        url: str,
        page_size: int = 500,
        params: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        """Fetch all records across all pages for an endpoint."""
        all_records: list[dict[str, Any]] = []
        for page in self.iter_pages(url=url, page_size=page_size, params=params):
            all_records.extend(page.records)
        return all_records

